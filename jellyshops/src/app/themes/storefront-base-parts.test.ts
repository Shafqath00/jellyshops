import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readStorefrontBase } from "./read-theme-css";

/** storefront-base.css is only an ordered list of its parts under ./base/ (docs/plans/2026-12-21-template-architecture.md, F1). */
describe("storefront-base.css parts", () => {
  const index = readFileSync(path.join(__dirname, "storefront-base.css"), "utf8");
  const withoutComments = index.replace(/\/\*[\s\S]*?\*\//g, "");
  const imports = [...withoutComments.matchAll(/^@import "\.\/base\/([^"]+)" layer\(jelly\.[a-z]+\);\r?$/gm)].map(([, file]) => file);
  const parts = readdirSync(path.join(__dirname, "base")).filter((file) => file.endsWith(".css")).sort();

  it("holds nothing but imports", () => {
    expect(withoutComments.replace(/^@import "[^"]+" layer\(jelly\.[a-z]+\);\r?$/gm, "").trim()).toBe("");
  });

  it("imports every part once, in the order of their numbers", () => {
    expect(imports).toEqual(parts);
    for (const file of parts) expect(file).toMatch(/^\d{2}-[a-z0-9-]+\.css$/);
  });

  it("has no imports inside the parts", () => {
    for (const file of parts) expect(readFileSync(path.join(__dirname, "base", file), "utf8")).not.toMatch(/^@import /m);
  });

  it("reads back as one stylesheet with the generated blocks in place", () => {
    const css = readStorefrontBase();
    expect(css).toContain("/* contract-tokens:end */");
    expect(css).toContain("/* text-roles:end */");
    expect(css.indexOf("contract-tokens:end")).toBeLessThan(css.indexOf("text-roles:start"));
  });
});
