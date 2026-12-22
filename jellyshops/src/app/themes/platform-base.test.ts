import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(__dirname, "platform-base.css"), "utf8");
const OFF = '[data-jelly-legacy-styles="off"]';

/** Every selector of every rule (inside @media too), comments removed. */
function selectors(source: string): string[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: string[] = [];
  for (const match of text.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    const selector = match[1].trim().replace(/^@media[^{]*\{?/, "").trim();
    if (!selector) continue;
    let depth = 0; let current = "";
    for (const char of selector) {
      if (char === "(" || char === "[") depth += 1;
      if (char === ")" || char === "]") depth -= 1;
      if (char === "," && depth === 0) { out.push(current.trim()); current = ""; } else current += char;
    }
    out.push(current.trim());
  }
  return out;
}

describe("Platform base design (platform-base.css)", () => {
  it("only reaches themes on the platform defaults", () => {
    const outside = selectors(css).filter((selector) => !selector.startsWith(OFF));
    expect(outside).toEqual([]);
    expect(selectors(css).length).toBeGreaterThan(300);
  });

  it("loads after the shared base and before every theme file, on the live store and in the CLI preview", () => {
    // globals.css, platform.css, themes.css; the CLI preview loads the first two.
    const lists = ["platform.css", "themes.css"].map((file) => readFileSync(path.join(__dirname, file), "utf8")).join("\n");
    const order = ["./storefront-base.css", "./platform-base.css", "./jelly-minimal.css", "./jelly-resthaven.css"].map((file) => lists.indexOf(file));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const app = path.join(__dirname, "..");
    const imports = (file: string) => [...readFileSync(file, "utf8").matchAll(/^import "[^"]*?([\w-]+\.css)";/gm)].map(([, name]) => name);
    expect(imports(path.join(app, "layout.tsx"))).toEqual(["globals.css", "platform.css", "themes.css", "shadcn-theme.css"]);
    expect(imports(path.join(app, "..", "..", "packages/theme-cli/preview/frame.tsx"))).toEqual(["globals.css", "platform.css", "frame.css"]);
  });

  it("reads tokens for colours (only two fallback shades and white over a photo are written out)", () => {
    expect(css.match(/#[0-9a-f]{3,6}\b/gi)?.sort()).toEqual(["#10131c", "#10131c", "#fff", "#fff", "#fff"]);
  });
});
