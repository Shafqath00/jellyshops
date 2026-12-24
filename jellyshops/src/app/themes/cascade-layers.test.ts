import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type Container, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

/**
 * Storefront cascade layers (docs/plans/2026-12-21-template-architecture.md, F1). CSS outside a layer beats every layer
 * whatever its weight, so every rule that can reach a storefront must be in one: one unlayered rule in an app-wide sheet
 * would override the themes and the merchant's own choices. platform.css, storefront-base.css and themes.css say which
 * file is in which layer; moving one changes which rules win (check with e2e/style-snapshot.spec.ts).
 */
const app = path.join(__dirname, "..");
const read = (file: string) => readFileSync(path.join(app, file), "utf8");
const imports = (file: string) => [...read(file).matchAll(/^@import "([^"]+)"(?: layer\(([\w.]+)\))?;/gm)].map(([, name, layer]) => ({ name: path.basename(name), layer }));
const listed = ["themes/platform.css", "themes/storefront-base.css", "themes/themes.css"].flatMap(imports);

function unlayered(css: string): Rule[] {
  const rules: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (let parent = rule.parent as Container | undefined; parent; parent = parent.parent as Container | undefined) {
      if (parent.type === "atrule" && ["layer", "keyframes", "theme"].includes((parent as AtRule).name)) return;
    }
    rules.push(rule);
  });
  return rules;
}

function rulesOf(css: string): Rule[] {
  const rules: Rule[] = [];
  postcss.parse(css).walkRules((rule) => { if (!(rule.parent?.type === "atrule" && (rule.parent as AtRule).name === "keyframes")) rules.push(rule); });
  return rules;
}

describe("storefront cascade layers", () => {
  it("sets the order once, in the first stylesheet, before any layered rule", () => {
    const css = read("globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/^@import "tailwindcss";\s*@layer jelly\.tokens, jelly\.defaults, jelly\.components, jelly\.theme, jelly\.owner;/);
    expect(read("layout.tsx").match(/^import ".*\.css";/m)?.[0]).toBe('import "./globals.css";');
  });

  it("gives every storefront file a layer", () => {
    for (const { name, layer } of listed) if (name !== "storefront-base.css") expect(layer, name).toMatch(/^jelly\.(tokens|defaults|components|theme|owner)$/);
    const files = [...readdirSync(__dirname), ...readdirSync(path.join(__dirname, "base"))].filter((file) => file.endsWith(".css") && !["platform.css", "themes.css"].includes(file));
    expect(listed.map((entry) => entry.name).sort()).toEqual(files.sort());
    const weak = (layer: string) => listed.filter((entry) => entry.layer === layer).map((entry) => entry.name);
    expect(weak("jelly.tokens")).toEqual(["01-contract-tokens.css"]);
    expect(weak("jelly.defaults")).toEqual(["section-defaults.css", "03-section-defaults.css"]);
    expect(unlayered(read("../features/checkout/checkout.css")).map((rule) => rule.selector)).toEqual([]);
  });

  it("puts the merchant's choices, and only those, above the themes", () => {
    const owner = listed.filter((entry) => entry.layer === "jelly.owner").map((entry) => entry.name);
    expect(owner).toEqual(["06-phone-and-tablet-values.css", "18-header-layouts.css", "19-product-card-styles.css", "20-hero-layouts.css", "22-collection-layouts.css", "34-theme-options.css", "35-text-roles.css", "38-minimal-product-card.css", "41-announcement-styles.css", "42-section-and-option-choices.css"]);
    // A rule here beats every theme, so it must depend on something the merchant chose; plain component looks belong in jelly.components.
    const choice = /\[data-(theme-options|type-roles|secondary-button|card-layout|card-fit|card-style|header-layout|layout|align|display|custom-gap|phone-(gap|order|first)|show-on|section-(style|tablet|mobile)|(block|direction)-(mobile|tablet))|\[style\*="--(group|custom|split)-gap-|\.jelly-announcement--(rotating|marquee)/;
    const plain: string[] = [];
    for (const name of owner) for (const rule of rulesOf(read(`themes/base/${name}`))) for (const selector of rule.selectors) if (!choice.test(selector)) plain.push(`${name}: ${selector}`);
    expect(plain).toEqual([]);
  });

  it("keeps a theme's plain element rules out of the theme layer", () => {
    // In jelly.theme, `p { margin }` would beat every component's own spacing. Those rules are in <theme>-base.css (generated for folder themes).
    const themes = imports("themes/themes.css");
    const moved = themes.filter((entry) => entry.layer === "jelly.theme").map((entry) => entry.name);
    expect(moved).toEqual(["theme-kit.css", "jelly-minimal.css", "jelly-avenue.css", "jelly-resthaven.css", "jelly-forma.css", "jelly-halo.css", "jelly-diode.css", "jelly-origin.css", "theme-kit-late.css"]);
    // Nothing else shares the list: a new theme joins the theme layer, with its -base.css before it.
    expect(themes.filter((entry) => entry.layer !== "jelly.theme" && !entry.name.endsWith("-base.css")).map((entry) => entry.name)).toEqual(["app-storefront-late.css"]);
    for (const name of moved) {
      expect(themes).toContainEqual({ name: name.replace(".css", "-base.css"), layer: "jelly.components" });
      const inTheme = (selector: string) => selector.replace(/^(:is\((\[data-jelly-theme="[^"]+"\](, )?)+\)|\[data-jelly-theme="[^"]+"\])/, "");
      const plain = rulesOf(read(`themes/${name}`)).flatMap((rule) => rule.selectors).filter((selector) => /\s/.test(inTheme(selector)) && !/[.[]/.test(inTheme(selector).replace(/:where\([^()]*\)/g, "")));
      expect(plain, name).toEqual([]);
    }
  });

  it("keeps the app-wide sheets away from storefronts", () => {
    const leaks: string[] = [];
    for (const file of ["globals.css", "shadcn-theme.css"]) {
      for (const rule of unlayered(read(file))) for (const selector of rule.selectors) {
        if (selector.includes(":where(:not([data-jelly-theme], [data-jelly-theme] *))")) continue;
        // The password page has no theme; .jelly-window and .jelly-sticker belong to the old marketing page.
        const storefront = /\[data-jelly-|\.theme-preview-viewport|\.signature-|\.jelly-(?!password|window|sticker)/.test(selector);
        const generic = !/[.#]/.test(selector) && !/^(:root|html|body)\b/.test(selector);
        if (storefront || generic) leaks.push(`${file}: ${selector}`);
      }
    }
    expect(leaks).toEqual([]);
  });
});
