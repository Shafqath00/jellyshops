import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import baseline from "./admin-card-rule.baseline.json";

/**
 * One card style: boxes in the admin come from the kit's `Card` (and `jk-card`), not from a hand-made
 * "rounded border" Tailwind box (use `jk-panel` for a box inside a card). Hand-made boxes drift (corners, borders, dark mode). The files below still hold
 * some, from before the kit; they may not get more, and no other file may start. Fixing one? Lower its number (or
 * delete the line) in `admin-card-rule.baseline.json`.
 */
const BOX = /<(?:div|section|fieldset|p|li|AnimatedDetails|details)\b[^>]*className="[^"]*(?:rounded-(?:xl|2xl|lg)[^"]*\bborder\b|\bborder\b[^"]*rounded-(?:xl|2xl|lg))/g;
const SKIP = /store-editor|storefront|theme-preview|\.test\.|payment-element-checkout|[\\/]sites[\\/]/;

function adminFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) adminFiles(path, found);
    else if (path.endsWith(".tsx") && !SKIP.test(path) && /[\\/](app[\\/]admin|features)[\\/]/.test(path)) found.push(path);
  }
  return found;
}

describe("admin card style", () => {
  const counts = new Map<string, number>();
  for (const file of adminFiles(join(process.cwd(), "src"))) {
    const n = (readFileSync(file, "utf8").match(BOX) ?? []).length;
    if (n) counts.set(file.replace(/\\/g, "/").replace(/^.*?\/(src\/)/, "$1"), n);
  }
  const allowed = baseline as Record<string, number>;

  it("has no new hand-made boxes: use Card from the admin kit", () => {
    const worse = [...counts].filter(([file, n]) => n > (allowed[file] ?? 0)).map(([file, n]) => `${file}: ${n} (allowed ${allowed[file] ?? 0})`);
    expect(worse, "Use <Card> from @/components/admin instead of a hand-made rounded border box").toEqual([]);
  });

  it("keeps the list honest: fixed files are removed from the baseline", () => {
    const stale = Object.entries(allowed).filter(([file, n]) => (counts.get(file) ?? 0) < n).map(([file]) => file);
    expect(stale, "Lower these numbers in admin-card-rule.baseline.json").toEqual([]);
  });
});
