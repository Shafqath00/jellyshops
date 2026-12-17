import type { V4StarterPack } from "@jelly/storefront-registry";
import type { BlockNode, SectionNode } from "@jelly/storefront-schema";
import { describe, expect, it } from "vitest";
import { builtInLayoutHistory } from "./builtin-layouts/index";
import { brandSlotsUsed, listKitThemeIds } from "./kit";
import { currentLayoutRevision, detectLayoutRevision, planLayoutUpgrade, type LayoutDraft, type LayoutPlacement } from "./layout-revisions";
import { createStarterPack, getStarterPack } from "./starter-packs";
import { discoveredThemes } from "./themes/index.generated";
import { discoveredStarters } from "./themes/starters.generated";

/**
 * Stores installed before a design had a brand kit have a home page that is not tied to it. The layout upgrade
 * offers them the kit-bound home page, keeping what the merchant already changed. Every design with a kit must
 * record its earlier (unbound) layout as the revision just before the current one.
 */

const rekeyBlocks = (blocks: BlockNode[], prefix: string): BlockNode[] => blocks.map((block) => ({ ...block, id: `${prefix}:${block.id}`, ...(block.blocks ? { blocks: rekeyBlocks(block.blocks, prefix) } : {}) }));
const rekey = (section: SectionNode, prefix: string): SectionNode => ({ ...structuredClone(section), id: `${prefix}:${section.id}`, blocks: rekeyBlocks(structuredClone(section.blocks), prefix) });

function packFor(theme: string, revision: number): V4StarterPack {
  const builtIn = builtInLayoutHistory[theme]?.revisions.find((entry) => entry.revision === revision);
  if (builtIn) return { ...getStarterPack(theme), globalSections: structuredClone(builtIn.globalSections), templates: structuredClone(builtIn.templates) };
  const manifest = discoveredThemes.find((entry) => entry.manifest.id === theme)!.manifest;
  const history = (discoveredStarters[theme].layoutHistory as unknown as { revisions: Array<{ revision: number; globalSections: never; templates: never }> }).revisions;
  const old = history.find((entry) => entry.revision === revision);
  return old ? createStarterPack({ manifest, starter: { globalSections: old.globalSections, templates: old.templates } })! : getStarterPack(theme);
}

function install(pack: V4StarterPack, prefix = "install-1"): LayoutDraft {
  return {
    globals: pack.globalSections.map((entry) => ({ id: `${prefix}:${entry.section.id}`, section: rekey(entry.section, prefix) })),
    templates: pack.templates.map((template) => ({
      id: `${prefix}:${template.key}`, type: template.type, handle: "default",
      layout: { sections: (template.layout.sections as LayoutPlacement[]).map((placement) => placement.kind === "global" ? { kind: "global" as const, globalSectionId: `${prefix}:${placement.globalSectionId}` } : { kind: "inline" as const, section: rekey(placement.section, prefix) }) },
    })),
  };
}

const homeOf = (draft: LayoutDraft) => draft.templates.find((template) => template.type === "home")!.layout.sections.flatMap((placement) => placement.kind === "inline" ? [placement.section] : []);

/** The words a slot falls back to in the current starter, found by walking the home page. */
function fallbackOf(value: unknown, slot: string): unknown {
  if (Array.isArray(value)) { for (const item of value) { const found = fallbackOf(item, slot); if (found !== undefined) return found; } return undefined; }
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  if (record.kind === "dynamic" && (record.binding as { kind?: string; slot?: string } | undefined)?.slot === slot) return record.fallback;
  for (const item of Object.values(record)) { const found = fallbackOf(item, slot); if (found !== undefined) return found; }
  return undefined;
}

/** Replaces the first string equal to `words` anywhere in the value; true when it did. */
function replaceWords(value: unknown, words: string, replacement: string): boolean {
  if (Array.isArray(value)) return value.some((item, index) => typeof item === "string" ? (item === words && (value[index] = replacement, true)) : replaceWords(item, words, replacement));
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  for (const [key, item] of Object.entries(record)) {
    if (item === words) { record[key] = replacement; return true; }
    if (replaceWords(item, words, replacement)) return true;
  }
  return false;
}

describe.each(listKitThemeIds())("%s: refreshing the home page onto the brand kit", (theme) => {
  const current = currentLayoutRevision(theme);
  const before = current - 1;

  it("records the layout without kit bindings as the revision before the current one", () => {
    expect(before).toBeGreaterThanOrEqual(1);
    const old = packFor(theme, before);
    expect(brandSlotsUsed(old.templates.find((template) => template.type === "home")).size).toBe(0);
    expect(brandSlotsUsed(getStarterPack(theme).templates.find((template) => template.type === "home")).size).toBeGreaterThan(0);
  });

  it("recognises an untouched older store and gives it every slot the kit uses", () => {
    const draft = install(packFor(theme, before));
    expect(detectLayoutRevision(theme, draft)).toBe(before);
    const plan = planLayoutUpgrade(theme, draft, before, "refresh-1");
    const wanted = brandSlotsUsed(getStarterPack(theme).templates.find((template) => template.type === "home"));
    expect([...brandSlotsUsed(homeOf(plan.draft))].sort()).toEqual([...wanted].sort());
  });

  it("keeps words the merchant already changed instead of replacing them with the kit", () => {
    const draft = install(packFor(theme, before));
    const words = fallbackOf(getStarterPack(theme).templates.find((template) => template.type === "home"), "tagline");
    expect(typeof words).toBe("string");
    expect(replaceWords(homeOf(draft), words as string, "My own headline")).toBe(true);
    const plan = planLayoutUpgrade(theme, draft, before, "refresh-2");
    const home = JSON.stringify(homeOf(plan.draft));
    expect(home).toContain("My own headline");
    expect(home).not.toContain(JSON.stringify({ kind: "brand", slot: "tagline" }).slice(1, -1));
  });

  it("only swaps words: no section is added, removed or moved, even in a store the merchant rebuilt", () => {
    const draft = install(packFor(theme, before));
    const home = draft.templates.find((template) => template.type === "home")!;
    const inlineAt = home.layout.sections.map((placement, at) => placement.kind === "inline" ? at : -1).filter((at) => at !== -1);
    // The merchant reversed the order of the inline sections, hid one and added one of their own.
    const reversed = inlineAt.map((at) => home.layout.sections[at]!).reverse();
    inlineAt.forEach((at, index) => { home.layout.sections[at] = reversed[index]!; });
    const mine = structuredClone((reversed[0] as { section: SectionNode }).section);
    mine.id = "my-own-section"; mine.type = "rich-text";
    home.layout.sections.splice(inlineAt[0]!, 0, { kind: "inline", section: mine });
    const idsBefore = home.layout.sections.map((placement) => placement.kind === "inline" ? placement.section.id : placement.globalSectionId);
    const plan = planLayoutUpgrade(theme, draft, before, "refresh-3");
    const after = plan.draft.templates.find((template) => template.type === "home")!;
    expect(after.layout.sections.map((placement) => placement.kind === "inline" ? placement.section.id : placement.globalSectionId)).toEqual(idsBefore);
    expect(plan.pages.flatMap((page) => [...page.added, ...page.kept, ...page.removed, ...page.skipped, ...page.combined])).toEqual([]);
    expect(plan.newGlobals).toEqual([]);
    expect(brandSlotsUsed(homeOf(plan.draft)).size).toBeGreaterThan(0);
  });
});
