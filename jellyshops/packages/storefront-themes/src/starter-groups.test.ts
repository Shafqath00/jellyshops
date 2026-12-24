import { describe, expect, it } from "vitest";
import { type V4StarterPack } from "@jelly/storefront-registry";
import type { SectionNode } from "@jelly/storefront-schema";
import { createStarterPack, getStarterPack, listOfferedStarterPacks, listStarterPacks, validateStarterPack, withGroupsInTemplates } from "./starter-packs";
import { starterFileSchema } from "./starter-file-schema";
import { validateThemeProject } from "./validate-theme-project";
import { getThemeDefinition } from "./theme-registry";
import starterJson from "./themes/jelly-origin/starter.json";
import type { DiscoveredTheme } from "./types";

/** Starters with header, footer and overlay groups (plan 2026-12-21, F3): the templates hold page sections only. */
type Starter = NonNullable<DiscoveredTheme["starter"]>;
const manifest = getThemeDefinition("jelly-origin").manifest as unknown as DiscoveredTheme["manifest"];
const starter = () => structuredClone(starterJson) as unknown as Starter;
const pack = (change: (draft: Starter) => void = () => {}): V4StarterPack => { const draft = starter(); change(draft); return createStarterPack({ manifest, starter: draft })!; };
const problems = (candidate: V4StarterPack) => validateStarterPack(candidate).map((issue) => issue.code);
const projectErrors = (change: (draft: Starter) => void) => { const draft = starter(); change(draft); return validateThemeProject({ manifest, starter: draft }).filter((issue) => issue.level === "error").map((issue) => issue.code); };

describe("starter section groups", () => {
  it("turns the groups into shared section ids and keeps them out of every template", () => {
    const built = pack();
    expect(built.sectionGroups).toEqual({ header: ["origin-announcement", "origin-header"], footer: ["origin-newsletter", "origin-footer"], overlay: ["origin-bag"] });
    expect(built.globalSections.map((entry) => entry.key).sort()).toEqual(["announcement", "bag", "footer", "header", "newsletter"]);
    for (const template of built.templates) expect(template.layout.sections.every((placement) => placement.kind === "inline"), template.type).toBe(true);
    expect(starterFileSchema.safeParse(starter()).success).toBe(true);
    expect(problems(built)).toEqual([]);
  });

  it("leaves starters without groups as they were", () => {
    for (const other of listStarterPacks()) if (other.id !== "jelly-origin") expect(other.sectionGroups, other.id).toBeUndefined();
    const resthaven = getStarterPack("jelly-resthaven");
    expect(withGroupsInTemplates(resthaven)).toBe(resthaven);
  });

  it("places the groups around every page for places that only know templates", () => {
    const flat = withGroupsInTemplates(pack());
    expect(flat.sectionGroups).toBeUndefined();
    for (const template of flat.templates) {
      const shared = template.layout.sections.flatMap((placement) => placement.kind === "global" ? [placement.globalSectionId] : []);
      expect(shared, template.type).toEqual(["origin-announcement", "origin-header", "origin-newsletter", "origin-footer"]);
    }
    expect(flat.globalSections.some((entry) => entry.section.type === "cart-drawer")).toBe(false);
  });

  it("refuses groups that cannot be drawn", () => {
    const grid: SectionNode = { id: "grid", type: "collection-product-grid", enabled: true, settings: {}, blocks: [] };
    const cases: Array<[string, (draft: Starter) => void]> = [
      ["a shared section in no group", (draft) => { draft.groups!.footer = ["footer"]; }],
      ["a group without its header", (draft) => { draft.groups!.header = ["announcement"]; }],
      ["a page's own section in the footer", (draft) => { draft.globalSections.grid = grid; draft.groups!.footer.unshift("grid"); }],
      ["a header placed in a template as well", (draft) => { draft.templates.home.sections.unshift({ kind: "global", globalSectionId: "header" }); }],
    ];
    for (const [name, change] of cases) {
      expect(problems(pack(change)), name).not.toEqual([]);
      if (name !== "a shared section in no group") expect(projectErrors(change), name).not.toEqual([]);
    }
    expect(projectErrors((draft) => { draft.groups!.footer.push("nothing"); })).toContain("MISSING_GLOBAL_SECTION");
    expect(projectErrors((draft) => { draft.groups!.footer.push("header"); })).toContain("BAD_GROUP");
  });

  it("does not offer a design that is still being made", () => {
    expect(listStarterPacks().map((entry) => entry.id)).toContain("jelly-origin");
    expect(listOfferedStarterPacks().map((entry) => entry.id)).not.toContain("jelly-origin");
    expect(listOfferedStarterPacks()).toHaveLength(listStarterPacks().length - 1);
  });
});
