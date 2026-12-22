import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { demoPackProblems, getDemoPack, listDemoPackThemeIds } from "./demo-content.js";
import { applyThemeStyle, getStarterPack, getThemeDefinition, isStarterPackId, listPresetPackIds, listStarterPacks, listThemePresets, listThemeStyles, presetPackId, resolveStorefrontThemeTokens, resolveTheme, splitPackId, themePresetProblems, validateStarterPack, validateThemeSettings } from "./index.js";
import { applyThemePresetToPack, type ThemePreset } from "./theme-presets.js";

const here = dirname(fileURLToPath(import.meta.url));
const themes = join(here, "themes");
const themed = readdirSync(themes, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(themes, entry.name, "presets"))).map((entry) => entry.name);
const settingsOf = (themeId: string) => (getThemeDefinition(themeId).manifest as { settingsDefaults: Record<string, unknown> }).settingsDefaults;
const packs = listPresetPackIds();
/** Every web address of a photo anywhere in a value. */
const photosIn = (value: unknown): string[] => [...JSON.stringify(value).matchAll(/"(\/themes\/[^"]+?)"/g)].map((match) => match[1]);
const inTheme = (address: string) => existsSync(join(themes, address.split("/")[2], "assets", address.split("/").slice(3).join("/")));

describe("theme presets", () => {
  it("lists the looks in the theme folders, the default one first", () => {
    const printed = execFileSync(process.execPath, [join(here, "../../../../scripts/generate-theme-index.mjs"), "--dir", themes], { encoding: "utf8" });
    const generated = readFileSync(join(themes, "presets.generated.ts"), "utf8").replace(/\r\n/g, "\n");
    expect(printed.includes(generated), "run node scripts/generate-theme-index.mjs").toBe(true);
    expect(themed).toContain("jelly-origin");
    for (const themeId of themed) {
      const presets = listThemePresets(themeId);
      expect(presets.map((preset) => Boolean(preset.default)), themeId).toEqual(presets.map((_, index) => index === 0));
      expect(new Set(presets.map((preset) => preset.name)).size, themeId).toBe(presets.length);
    }
    expect(listThemePresets("jelly-diode")).toEqual([]);
    expect(listThemePresets(undefined)).toEqual([]);
  });

  it.each(themed)("%s: every look fits the theme's own pages", (themeId) => {
    for (const preset of listThemePresets(themeId)) expect(themePresetProblems(getStarterPack(themeId), preset), preset.id).toEqual([]);
  });

  it.each(packs)("%s installs as a starter pack of its own", (packId) => {
    const { themeId } = splitPackId(packId);
    const pack = getStarterPack(packId);
    expect(isStarterPackId(packId)).toBe(true);
    expect(validateStarterPack(pack)).toEqual([]);
    expect(pack).toMatchObject({ id: packId, version: getStarterPack(themeId).version, theme: { themeId } });
    expect(validateThemeSettings(themeId, resolveTheme(themeId, pack.theme.settings).settings)).toEqual([]);
    expect(pack.sectionGroups).toEqual(getStarterPack(themeId).sectionGroups);
    expect(photosIn(pack).filter((address) => !inTheme(address))).toEqual([]);
    const own = new Set(photosIn(getStarterPack(themeId)).filter((address) => address.endsWith(".webp")));
    expect(photosIn(pack).filter((address) => own.has(address)), "photos of the default look").toEqual([]);
  });

  it.each([...themed, ...packs])("%s has a sample shop of its own, and every link in the design finds something in it", (packId) => {
    const { themeId } = splitPackId(packId);
    const shop = getDemoPack(packId)!;
    expect(listDemoPackThemeIds()).toContain(packId);
    expect(demoPackProblems(shop, (name) => inTheme(`/themes/${themeId}/${name}.webp`))).toEqual([]);
    // Starters link to searches, which work before a shop has collections of its own.
    const searches = [...new Set([...JSON.stringify(getStarterPack(packId)).matchAll(/"\/search\?q=([^"]+)"/g)].map((match) => decodeURIComponent(match[1]).toLowerCase()))];
    // The same rule as the live search (backend/src/catalog/postgres-repository.ts): part of a name, or the start of a word in a tag, type or brand.
    const finds = (search: string) => shop.products.some((product) => product.title.toLowerCase().includes(search) || [product.type, product.vendor, ...product.tags].some((text) => ` ${text.toLowerCase()}`.includes(` ${search}`)));
    expect(searches.length).toBeGreaterThan(0);
    expect(searches.filter((search) => !finds(search))).toEqual([]);
    const known = new Set([...shop.collections.map((entry) => `/collections/${entry.handle}`), ...shop.products.map((entry) => `/products/${entry.handle}`)]);
    expect([...JSON.stringify(getStarterPack(packId)).matchAll(/"(\/(?:collections|products)\/[^"?#]+)/g)].map((match) => match[1]).filter((link) => !known.has(link))).toEqual([]);
  });

  it("offers the looks as theme styles that never leave a leftover of the one before", () => {
    for (const themeId of themed) {
      const styles = listThemeStyles(themeId);
      expect(styles.map((style) => style.packId)).toEqual(listThemePresets(themeId).map((preset) => presetPackId(themeId, preset)));
      const base = settingsOf(themeId);
      const tokens = (settings: Record<string, unknown>) => resolveStorefrontThemeTokens(themeId, settings);
      expect(tokens(applyThemeStyle(base, styles[0]))).toEqual(tokens(base));
      for (const from of styles) for (const to of styles) expect(applyThemeStyle(applyThemeStyle(base, from), to), `${from.id} to ${to.id}`).toEqual(applyThemeStyle(base, to));
      for (const style of styles) expect(tokens(applyThemeStyle(base, style)), style.id).toEqual(tokens(resolveTheme(themeId, getStarterPack(style.packId!).theme.settings).settings));
    }
  });

  it("knows no other presets, and does not list them as designs of their own", () => {
    expect(isStarterPackId("jelly-origin:nope")).toBe(false);
    expect(isStarterPackId("jelly-diode:home")).toBe(false);
    expect(listStarterPacks().some((pack) => pack.id.includes(":"))).toBe(false);
  });

  it("puts new words in place and keeps what a photo and a store-kit answer need", () => {
    const pack = getStarterPack("jelly-origin");
    const home = pack.templates.find((template) => template.type === "home")!.layout.sections.flatMap((placement) => placement.kind === "inline" ? [placement.section] : []);
    const hero = home[0];
    const preset: ThemePreset = { id: "trial", name: "Trial", description: "A trial look.", category: "trial", swatches: ["#ffffff", "#000000", "#000000", "#123456"], settings: { typography: { headingFont: "Lora" } }, starter: { [String(hero.id)]: { image: { url: "/themes/jelly-origin/look.webp", alt: "" } } }, omit: [String(home[1].id)], homeOrder: [...home.slice(2), hero].map((section) => String(section.id)) };
    expect(themePresetProblems(pack, preset)).toEqual([]);
    const result = applyThemePresetToPack(pack, preset);
    const sections = result.templates.find((template) => template.type === "home")!.layout.sections.flatMap((placement) => placement.kind === "inline" ? [placement.section] : []);
    expect(sections.map((section) => section.id)).toEqual(preset.homeOrder);
    // How the photo fills its frame stays; where its subject is does not, because it is another photo.
    expect(sections.at(-1)!.settings.image).toEqual({ fit: "cover", url: "/themes/jelly-origin/look.webp", alt: "" });
    expect(sections.at(-1)!.settings.layout).toBe(hero.settings.layout);
    expect(result.theme.settings).toEqual({ typography: { headingFont: "Lora" } });
    expect(pack.id).toBe("jelly-origin");
  });

  it("explains what is wrong with a look", () => {
    const pack = getStarterPack("jelly-origin");
    const broken = { id: "Bad Id", name: "", description: "", category: "", swatches: ["red"], starter: { nowhere: { text: "x" } }, omit: ["origin-footer"], homeOrder: ["one"] } as unknown as ThemePreset;
    expect(themePresetProblems(pack, broken)).toHaveLength(6);
    expect(themePresetProblems(pack, { id: "own", name: "Own", description: "Own", category: "own", default: true, swatches: ["#ffffff", "#000000", "#000000", "#000000"], settings: {} })).toEqual(["The default preset is the theme as it is, so it cannot change anything."]);
  });
});
