/**
 * Theme presets: whole looks of one theme for different kinds of shop (docs/plans/2026-12-21-template-architecture.md,
 * phase F5), like the presets of a Shopify theme. A preset is a file `themes/<id>/presets/<preset>.json`: theme settings
 * that differ from the theme's own, other words, links and photos for the starter's sections (by section or block id),
 * and its own main menu. Its sample products are in `presets/<preset>.demo-content.json`. There is no second stylesheet
 * and no second set of pages: every preset is the same design.
 *
 * A preset is installed as a starter pack of its own, `<theme id>:<preset id>` (for example `jelly-origin:home`). The
 * default preset is the theme as it is and has no pack id of its own.
 */
import type { V4StarterPack } from "@jelly/storefront-registry";
import type { SectionNode } from "@jelly/storefront-schema";
import { isBrandBinding } from "./brand-bindings.js";
import { discoveredPresets } from "./themes/presets.generated.js";

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  /** The kind of shop it is made for, in one lowercase word. */
  category: string;
  /** The theme as it is: no changes of its own. */
  default?: boolean;
  /** Four colours for the swatch: background, text, button, accent. */
  swatches: [string, string, string, string];
  /** Theme settings that differ from the theme's defaults. */
  settings?: Record<string, unknown>;
  /** New values for settings of the starter's sections and blocks, by their id. */
  starter?: Record<string, Record<string, unknown>>;
  /** Home page sections this look leaves out. */
  omit?: string[];
  /** The home page's sections in this look's order (all that are left). */
  homeOrder?: string[];
  menus?: V4StarterPack["menus"];
}

const SEPARATOR = ":";
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The pack id of a theme's preset; the default preset is the theme's own pack. */
export function presetPackId(themeId: string, preset: Pick<ThemePreset, "id" | "default">): string {
  return preset.default ? themeId : `${themeId}${SEPARATOR}${preset.id}`;
}

/** Splits `jelly-origin:home` into its theme and preset. */
export function splitPackId(packId: string): { themeId: string; presetId: string | null } {
  const at = packId.indexOf(SEPARATOR);
  return at === -1 ? { themeId: packId, presetId: null } : { themeId: packId.slice(0, at), presetId: packId.slice(at + 1) };
}

/** A theme's presets, the default one first (none for most themes). Fresh copies every call. */
export function listThemePresets(themeId: string | null | undefined): ThemePreset[] {
  return themeId ? structuredClone((discoveredPresets as Record<string, ThemePreset[]>)[themeId] ?? []) : [];
}

/** The preset a pack id names, or null for a theme's own pack and for unknown ids. */
export function presetOfPack(packId: string): ThemePreset | null {
  const { themeId, presetId } = splitPackId(packId);
  return presetId ? listThemePresets(themeId).find((preset) => preset.id === presetId && !preset.default) ?? null : null;
}

/** Pack ids of every preset that is not its theme's default. */
export function listPresetPackIds(): string[] {
  return Object.keys(discoveredPresets).flatMap((themeId) => listThemePresets(themeId).filter((preset) => !preset.default).map((preset) => presetPackId(themeId, preset)));
}

/** A new value in place of an old one: a store-kit binding keeps its slot, a photo keeps how it fills its frame. */
function replaced(old: unknown, next: unknown): unknown {
  if (isBrandBinding(old)) return { ...old, fallback: replaced(old.fallback, next) };
  return isRecord(old) && isRecord(next) && "url" in old && "fit" in old && !("fit" in next) ? { fit: old.fit, ...next } : next;
}

function patched<T extends { id: string; settings: Record<string, unknown>; blocks?: unknown }>(node: T, patches: Record<string, Record<string, unknown>>): T {
  const patch = patches[node.id];
  const settings = patch ? { ...node.settings, ...Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, replaced(node.settings[key], value)])) } : node.settings;
  return { ...node, settings, ...(Array.isArray(node.blocks) ? { blocks: node.blocks.map((block) => patched(block, patches)) } : {}) } as T;
}

/** The theme's starter pack with a preset's words, photos, menu and settings. */
export function applyThemePresetToPack(pack: V4StarterPack, preset: ThemePreset): V4StarterPack {
  const patches = preset.starter ?? {};
  const omit = new Set(preset.omit ?? []);
  const order = new Map((preset.homeOrder ?? []).map((id, index) => [id, index]));
  const copy = structuredClone(pack);
  return {
    ...copy,
    id: presetPackId(pack.theme.themeId, preset),
    name: preset.name,
    description: preset.description,
    summary: preset.description,
    theme: { ...copy.theme, settings: { ...copy.theme.settings, ...structuredClone(preset.settings ?? {}) } },
    globalSections: copy.globalSections.map((entry) => ({ ...entry, section: patched(entry.section as SectionNode & { id: string }, patches) })),
    menus: preset.menus ? structuredClone(preset.menus) : copy.menus,
    templates: copy.templates.map((template) => {
      const placed = template.layout.sections
        .filter((placement) => !(template.type === "home" && placement.kind === "inline" && omit.has(placement.section.id)))
        .map((placement) => placement.kind === "inline" ? { ...placement, section: patched(placement.section as SectionNode & { id: string }, patches) } : placement);
      // Shared sections (a database without section groups) stay where they are; only the page's own sections move.
      if (template.type !== "home" || !order.size) return { ...template, layout: { ...template.layout, sections: placed } };
      const own = placed.filter((placement) => placement.kind === "inline").sort((a, b) => (order.get(a.section.id) ?? order.size) - (order.get(b.section.id) ?? order.size));
      return { ...template, layout: { ...template.layout, sections: placed.map((placement) => placement.kind === "inline" ? own.shift()! : placement) } };
    }),
  };
}

/** Problems with a preset, in plain words; empty when it fits its theme's starter pack. */
export function themePresetProblems(pack: V4StarterPack, preset: ThemePreset): string[] {
  const problems: string[] = [];
  const known = new Map<string, Record<string, unknown>>();
  const visit = (node: { id: string; settings: Record<string, unknown>; blocks?: unknown }) => { known.set(node.id, node.settings); if (Array.isArray(node.blocks)) node.blocks.forEach(visit); };
  pack.globalSections.forEach((entry) => visit(entry.section as Parameters<typeof visit>[0]));
  pack.templates.forEach((template) => template.layout.sections.forEach((placement) => { if (placement.kind === "inline") visit(placement.section as Parameters<typeof visit>[0]); }));
  const home = pack.templates.find((template) => template.type === "home")?.layout.sections.flatMap((placement) => placement.kind === "inline" ? [placement.section.id] : []) ?? [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(preset.id)) problems.push(`The preset id "${preset.id}" is not lowercase words joined by hyphens.`);
  if (!preset.name?.trim() || !preset.description?.trim()) problems.push("A preset needs a name and a description.");
  if (preset.swatches?.length !== 4 || !preset.swatches.every((colour) => /^#[0-9a-f]{6}$/i.test(colour))) problems.push("A preset needs four swatch colours, like #1f2a44.");
  for (const id of Object.keys(preset.starter ?? {})) if (!known.has(id)) problems.push(`"${id}" is not a section or block of the starter.`);
  for (const id of preset.omit ?? []) if (!home.includes(id)) problems.push(`"${id}" is not a home page section, so it cannot be left out.`);
  if (preset.homeOrder?.length) {
    const left = home.filter((id) => !preset.omit?.includes(id));
    if (JSON.stringify([...preset.homeOrder].sort()) !== JSON.stringify([...left].sort())) problems.push("homeOrder must list every home page section that is left, once each.");
  }
  if (preset.default && (preset.settings || preset.starter || preset.omit?.length || preset.homeOrder?.length || preset.menus)) problems.push("The default preset is the theme as it is, so it cannot change anything.");
  return problems;
}
