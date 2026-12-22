// Starter packs need recipe sections in the section registry and checked manifests.
import { withoutBrandBindings } from "./brand-bindings.js";
import "./theme-registry-checks.js";
import { sectionLabel, getV4StarterPack, isV4StarterPackId, listV4StarterPacks, validateV4StarterPack, type V4StarterPack } from "@jelly/storefront-registry";
import { discoveredThemes as discoveredManifests } from "./themes/index.generated.js";
import { discoveredStarters } from "./themes/starters.generated.js";
import { applyThemePresetToPack, listPresetPackIds, presetOfPack, splitPackId } from "./theme-presets.js";

/** Folder themes with their starters (only installing, upgrading and previewing load the starters file). */
const discoveredThemes: DiscoveredTheme[] = discoveredManifests.map((entry) => ({ ...entry, ...discoveredStarters[entry.manifest.id] }));
import { getThemeDefinition, isManuallyRegistered, registerFolderTheme, setFolderThemeComplete } from "./theme-registry.js";
import type { SectionNode } from "@jelly/storefront-schema";
import type { DiscoveredTheme } from "./types.js";
import { compareThemeVersions } from "@jelly/storefront-schema";

const TEMPLATE_NAMES: Record<string, string> = { home: "Home page", product: "Product page", collection: "Collection page", cart: "Cart", search: "Search", page: "Information page", "not-found": "Page not found" };
const GLOBAL_NAMES: Record<string, string> = { announcement: "Announcement bar", header: "Header", footer: "Footer" };

/** Turns a theme folder (theme.json + starter.json) into the pack a new store installs. */
const node = (id: string, type: string): SectionNode => ({ id, type, enabled: true, settings: {}, blocks: [] });

export function createStarterPack({ manifest, starter }: DiscoveredTheme): V4StarterPack | null {
  if (!starter) return null;
  // Placements name a shared section by its key (announcement, header, footer); packs refer to its id.
  const idOf = (key: string) => starter.globalSections[key]?.id ?? key;
  const templates = Object.entries(starter.templates).map(([key, template]) => ({
    key, type: template.type, handle: "default" as const, name: TEMPLATE_NAMES[key] ?? key,
    layout: { sections: template.sections.map((placement) => placement.kind === "global" ? { kind: "global" as const, globalSectionId: idOf(placement.globalSectionId) } : placement) },
  }));
  // With groups the header and footer are drawn around every page, so the templates hold page sections only.
  const sectionGroups = starter.groups && { header: starter.groups.header.map(idOf), footer: starter.groups.footer.map(idOf), overlay: (starter.groups.overlay ?? []).map(idOf) };
  const frame = sectionGroups ? [] : ["announcement", "header", "footer"].filter((key) => starter.globalSections[key]);
  const around = (middle: SectionNode[]) => [
    ...frame.filter((key) => key !== "footer").map((key) => ({ kind: "global" as const, globalSectionId: idOf(key) })),
    ...middle.map((section) => ({ kind: "inline" as const, section })),
    ...frame.filter((key) => key === "footer").map((key) => ({ kind: "global" as const, globalSectionId: idOf(key) })),
  ];
  // Blog pages are required for every pack; a theme that does not design them gets the plain ones.
  if (!templates.some((template) => template.type === "blog")) templates.push({ key: "blog", type: "blog", handle: "default", name: "Blog", layout: { sections: around([node(`${manifest.id}-blog-header`, "blog-header"), node(`${manifest.id}-article-list`, "article-list")]) } });
  if (!templates.some((template) => template.type === "article")) templates.push({ key: "article", type: "article", handle: "default", name: "Article", layout: { sections: around([node(`${manifest.id}-article-header`, "article-header"), node(`${manifest.id}-article-content`, "article-content")]) } });
  const preview = manifest.assets?.preview?.path ?? manifest.previewAsset ?? "";
  return {
    id: manifest.id,
    version: manifest.version,
    name: manifest.name,
    description: manifest.description ?? manifest.name,
    summary: manifest.description ?? manifest.name,
    tags: [],
    previewAsset: preview,
    theme: { themeId: manifest.id, settings: {} },
    globalSections: (sectionGroups ? Object.keys(starter.globalSections) : Object.keys(GLOBAL_NAMES))
      .filter((key) => starter.globalSections[key])
      .map((key) => ({ key, name: GLOBAL_NAMES[key] ?? sectionLabel(starter.globalSections[key].type), section: starter.globalSections[key] })),
    ...(sectionGroups ? { sectionGroups } : {}),
    menus: starter.menus ? structuredClone(starter.menus) : [{ key: "main", name: "Main menu", handle: "main", items: [
      { id: `${manifest.id}-menu-home`, label: "Home", target: { kind: "home" }, children: [] },
      { id: `${manifest.id}-menu-search`, label: "Search", target: { kind: "search" }, children: [] },
    ] }],
    templates,
    resourceReferences: [],
  };
}

/**
 * The same pack with its header and footer groups placed in every template, for places that only know templates (a
 * database without the section groups column, a page drawn on its own in a test). Overlays have no place there.
 */
export function withGroupsInTemplates(pack: V4StarterPack): V4StarterPack {
  const { sectionGroups, ...rest } = pack;
  if (!sectionGroups) return pack;
  const place = (ids: string[]) => ids.map((globalSectionId) => ({ kind: "global" as const, globalSectionId }));
  return {
    ...rest,
    globalSections: rest.globalSections.filter((entry) => !sectionGroups.overlay.includes(entry.section.id)),
    templates: rest.templates.map((template) => ({ ...template, layout: { sections: [...place(sectionGroups.header), ...template.layout.sections, ...place(sectionGroups.footer)] } })),
  };
}

/** A pack with its own header and footer draws the whole store chrome itself. */
const hasOwnChrome = (pack: V4StarterPack | null): boolean => Boolean(pack && pack.globalSections.some((entry) => entry.section.type === "header") && pack.globalSections.some((entry) => entry.section.type === "footer"));

const discoveredPacks: V4StarterPack[] = discoveredThemes
  .filter((entry) => !isManuallyRegistered(entry.manifest.id))
  .map(createStarterPack)
  .filter((pack): pack is V4StarterPack => pack !== null);

for (const pack of discoveredPacks) setFolderThemeComplete(pack.id, hasOwnChrome(pack), pack.version);

/** Ids of starter packs that come from theme folders (not the built-in ones). */
export const DISCOVERED_STARTER_PACK_IDS: string[] = discoveredPacks.map((pack) => pack.id);

/** The designs merchants can choose: every starter pack except those of themes still being made (`draft` in theme.json). */
export function listOfferedStarterPacks(): V4StarterPack[] {
  return listStarterPacks().filter((pack) => (getThemeDefinition(pack.theme.themeId).manifest as { draft?: boolean }).draft !== true);
}

export function listStarterPacks(): V4StarterPack[] {
  const newest = new Map<string, V4StarterPack>();
  for (const pack of discoveredPacks) if (!newest.has(pack.id) || compareThemeVersions(pack.version, newest.get(pack.id)!.version) >= 0) newest.set(pack.id, pack);
  return withoutBrandBindings([...listV4StarterPacks(), ...structuredClone([...newest.values()])]);
}
export function isStarterPackId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return isV4StarterPackId(value) || DISCOVERED_STARTER_PACK_IDS.includes(value) || (presetOfPack(value) !== null && isStarterPackId(splitPackId(value).themeId));
}
/** A starter pack by id: a theme's own, or one of its presets (`jelly-origin:home`, see theme-presets.ts). */
export function getStarterPack(id: string, version?: string | null): V4StarterPack {
  const preset = presetOfPack(id);
  if (preset) return applyThemePresetToPack(getStarterPack(splitPackId(id).themeId, version), preset);
  const pack = isV4StarterPackId(id) ? getV4StarterPack(id) : version ? discoveredPacks.find((candidate) => candidate.id === id && candidate.version === version) : listStarterPacks().find((candidate) => candidate.id === id);
  if (pack && version && pack.version !== version) throw new Error(`Unknown starter pack: ${id}@${version}`);
  if (!pack) throw new Error(`Unknown starter pack: ${id}`);
  return withoutBrandBindings(structuredClone(pack));
}
/** Checks a pack the same way for built-in and discovered ones. */
export function validateStarterPack(value: unknown) {
  return validateV4StarterPack(value, [...DISCOVERED_STARTER_PACK_IDS, ...listPresetPackIds()]);
}

/**
 * Registers a theme folder (theme.json + optional starter.json) at run time: the theme, and its
 * starter pack when it has one. Registering the same id again replaces it, so a dev server can
 * reload edits. Returns the pack (or null when the folder has no starter).
 */
export function registerThemeProject(source: DiscoveredTheme): V4StarterPack | null {
  const entry = structuredClone(source);
  registerFolderTheme(entry.manifest);
  const pack = createStarterPack(entry);
  setFolderThemeComplete(entry.manifest.id, hasOwnChrome(pack), entry.manifest.version);
  const index = discoveredPacks.findIndex((candidate) => candidate.id === entry.manifest.id && candidate.version === entry.manifest.version);
  if (!pack) {
    if (index !== -1) discoveredPacks.splice(index, 1);
    if (!discoveredPacks.some((candidate) => candidate.id === entry.manifest.id)) { const idIndex = DISCOVERED_STARTER_PACK_IDS.indexOf(entry.manifest.id); if (idIndex !== -1) DISCOVERED_STARTER_PACK_IDS.splice(idIndex, 1); }
    return null;
  }
  if (index === -1) { discoveredPacks.push(pack); if (!DISCOVERED_STARTER_PACK_IDS.includes(pack.id)) DISCOVERED_STARTER_PACK_IDS.push(pack.id); } else discoveredPacks[index] = pack;
  return structuredClone(pack);
}
