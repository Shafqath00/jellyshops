import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTRACT_SCHEMES, contractSchemeRoles, CONTRACT_BREAKPOINTS, CONTRACT_PHONE_TOKENS, CONTRACT_SPACE, CONTRACT_TABLET_TOKENS, CONTRACT_TOKENS, CONTRACT_TYPE_PRESETS, contractTokenCss, isContractToken } from "./contract-tokens";
import { resolveStorefrontThemeTokens } from "./storefront-theme-tokens";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const themesCss = join(appRoot, "src/app/themes");
const read = (path: string) => readFileSync(path, "utf8");

function filesUnder(directory: string, pattern: RegExp): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "dist" ? [] : filesUnder(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

describe("design contract tokens", () => {
  it("has the scales the contract documents", () => {
    expect(Object.values(CONTRACT_SPACE)).toEqual([2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96]);
    expect(CONTRACT_BREAKPOINTS).toEqual({ phoneMax: 767, tabletMax: 1023 });
    for (const preset of CONTRACT_TYPE_PRESETS) {
      for (const part of ["size", "line", "track", "case", "font"]) expect(isContractToken(`--j-type-${preset}-${part}`)).toBe(true);
    }
    for (const name of ["--j-page-edge", "--j-page-margin", "--j-section-md", "--j-color-text", "--j-font-heading", "--j-radius-card", "--j-touch-target"]) expect(isContractToken(name)).toBe(true);
    expect(Object.keys(CONTRACT_TABLET_TOKENS).every(isContractToken)).toBe(true);
    expect(Object.keys(CONTRACT_PHONE_TOKENS).every(isContractToken)).toBe(true);
  });

  it("only refers to contract tokens or existing token layers inside its own values", () => {
    for (const value of Object.values(CONTRACT_TOKENS)) {
      for (const [, name] of value.matchAll(/var\((--j-[a-z0-9-]+)/g)) expect(isContractToken(name), `${name} in ${value}`).toBe(true);
    }
  });

  it("is written into its storefront-base part exactly (node scripts/generate-contract-css.mjs)", () => {
    const css = read(join(themesCss, "base/01-contract-tokens.css")).replace(/\r\n/g, "\n");
    expect(css).toContain(`\n${contractTokenCss()}\n/* contract-tokens:end */`);
  });

  it("every --j-* name used by themes, shared CSS and the renderer is a contract token", () => {
    const files = [
      ...filesUnder(themesCss, /\.css$/),
      join(appRoot, "src/app/globals.css"),
      ...filesUnder(join(appRoot, "packages"), /\.(css|tsx?)$/).filter((file) => !/\.test\.|contract-tokens\.ts$/.test(file)),
    ];
    // A name followed by `${` is a template prefix (`--j-space-${gap}`); the layout primitives build names that way.
    const unknown = files.flatMap((file) => [...read(file).matchAll(/(--j-[a-z0-9-]+)(\$\{)?/g)].filter(([, , template]) => !template).map(([, name]) => name).filter((name) => !isContractToken(name)).map((name) => `${name} (${file.slice(appRoot.length + 1)})`));
    expect([...new Set(unknown)]).toEqual([]);
  });
  it("gives every colour scheme the full set of colour roles", () => {
    for (const scheme of CONTRACT_SCHEMES) {
      const roles = contractSchemeRoles(scheme);
      expect(Object.keys(roles).every(isContractToken)).toBe(true);
      // A section with its own colours keeps the highlight it had: there is no telling whether it can be read there.
      expect(Object.keys(roles).sort()).toEqual([...(scheme === "custom" ? [] : ["--j-color-accent"]), "--j-color-bg", "--j-color-border", "--j-color-muted", "--j-color-on-primary", "--j-color-on-secondary", "--j-color-primary", "--j-color-secondary", "--j-color-surface", "--j-color-text"]);
      expect(contractTokenCss()).toContain(`[data-scheme="${scheme}"] {`);
    }
    expect(contractSchemeRoles("scheme3")["--j-color-bg"]).toContain("--jelly-scheme-3-bg");
    expect(contractSchemeRoles("soft")["--j-color-text"]).toContain("--jelly-scheme-soft-text");
    expect(contractSchemeRoles("custom")["--j-color-bg"]).toBe("var(--section-bg)");
    // A scheme's own optional colours replace the tints only when set (T7).
    expect(contractSchemeRoles("scheme12")["--j-color-muted"]).toBe("var(--jelly-scheme-12-muted, color-mix(in srgb, var(--j-color-text) 82%, var(--j-color-bg)))");
    expect(contractSchemeRoles("custom")["--j-color-secondary"]).toBe("var(--j-color-text)");
  });

  it("gives up the highlight colour on a scheme it cannot be read on", () => {
    const tokens = resolveStorefrontThemeTokens("jelly-origin", { colors: { accent: "#2F4A66" }, colorSchemes: { scheme3: { background: "#2F4A66", text: "#FFFFFF" } } }) as Record<string, string>;
    expect(tokens["--jelly-scheme-3-accent"]).toBe("var(--jelly-scheme-3-text)");
    expect(tokens["--jelly-scheme-1-accent"]).toBeUndefined();
    expect(contractSchemeRoles("scheme3")["--j-color-accent"]).toBe("var(--jelly-scheme-3-accent, var(--theme-accent, var(--j-color-text)))");
  });
});
