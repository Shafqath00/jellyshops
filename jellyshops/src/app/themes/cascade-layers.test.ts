import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Platform cascade layers (docs/plans/2026-12-21-template-architecture.md, F1). CSS outside a layer beats every layer
 * whatever its weight, so while the themes and globals.css are unlayered only files that already lose to all of them
 * may be layered. Moving another file in changes which rules win: check it with e2e/style-snapshot.spec.ts, and by hand
 * for what no preview draws (theme options, text roles, showroom, pop-ups, checkout).
 */
const LAYERED: Record<string, string> = {
  "section-defaults.css": "jelly.defaults",
  "base/01-contract-tokens.css": "jelly.tokens",
  "base/03-section-defaults.css": "jelly.defaults",
};
const read = (file: string) => readFileSync(path.join(__dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();
const files = [...readdirSync(__dirname), ...readdirSync(path.join(__dirname, "base")).map((file) => `base/${file}`)].filter((file) => file.endsWith(".css"));

describe("platform cascade layers", () => {
  it("sets the order once, before any layered rule", () => {
    const order = "@layer jelly.tokens, jelly.defaults, jelly.components, jelly.theme, jelly.owner;";
    expect(read("section-defaults.css").startsWith(order)).toBe(true);
    expect(files.filter((file) => read(file).includes(order))).toEqual(["section-defaults.css"]);
  });

  it("layers exactly the files that are safe to layer, each as a whole", () => {
    expect(files.filter((file) => /@layer jelly\.[a-z]+ \{/.test(read(file))).sort()).toEqual(Object.keys(LAYERED).sort());
    for (const [file, layer] of Object.entries(LAYERED)) {
      const css = read(file).replace(/^@layer [^{;]+;\s*/, "");
      expect(css.startsWith(`@layer ${layer} {`), file).toBe(true);
      let depth = 0;
      const closes = [...css].findIndex((char) => { if (char === "{") depth += 1; if (char === "}") depth -= 1; return char === "}" && depth === 0; });
      expect(closes, `${file} has rules outside its layer`).toBe(css.length - 1);
    }
  });
});
