import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The admin's page layout rules (docs/admin-design-guide.md), so every page lines up the same way:
 * 1. A page with a Back arrow (one product, order, discount, page…) is `detail` (1000px) or `narrow`, never full width,
 *    unless it is itself a list (holds an IndexTable or table).
 * 2. Settings pages are `narrow` (the Settings index itself is a page of topics, not a form).
 * 3. A page draws its title through AdminPage only: no hand-made <h1> (full-screen tools are listed below).
 */
const root = process.cwd();
const ADMIN_ROUTES = path.join(root, "src/app/admin/s");
const FEATURES = path.join(root, "src/features");

/** Full-screen tools with their own header, on purpose. */
const OWN_HEADER = new Set([
  "src/app/admin/s/[shop]/online-store/editor/page.tsx",
  "src/app/admin/s/[shop]/online-store/preview/[templateId]/page.tsx",
]);

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return full.endsWith(".tsx") && !full.includes(".test.") ? [full] : [];
  });
}
const rel = (file: string) => path.relative(root, file).split(path.sep).join("/");

/** Every `<AdminPage …>` opening tag in a file, read with braces and quotes in mind (attributes hold JSX and arrows). */
function adminPageTags(source: string): string[] {
  const found: string[] = [];
  let at = 0;
  while ((at = source.indexOf("<AdminPage", at)) >= 0) {
    if (/[A-Za-z]/.test(source[at + 10] ?? "")) { at += 1; continue; }
    let end = at + 10, depth = 0, quote: string | null = null;
    for (; end < source.length; end++) {
      const char = source[end];
      if (quote) { if (char === quote && source[end - 1] !== "\\") quote = null; continue; }
      if (char === "\"" || char === "'" || char === "`") quote = char;
      else if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    found.push(source.slice(at, end + 1));
    at = end;
  }
  return found;
}
const widthOf = (tag: string) => tag.match(/\swidth="(\w+)"/)?.[1] ?? "full";

const pageFiles = [...files(ADMIN_ROUTES), ...files(FEATURES)].filter((file) => fs.readFileSync(file, "utf8").includes("<AdminPage"));

describe("admin page layout rules", () => {
  it("finds the admin pages it checks", () => {
    expect(pageFiles.length).toBeGreaterThan(30);
    expect(adminPageTags(`<AdminPage title="A" back={{ href: "/x", label: "X" }} primaryAction={{ onAction: () => go(">") }} width="detail">`)).toHaveLength(1);
  });

  it("draws pages with a Back arrow at detail or narrow width, unless they are lists", () => {
    const wrong = pageFiles.flatMap((file) => {
      const source = fs.readFileSync(file, "utf8");
      if (/<IndexTable\b|<table\b/.test(source)) return [];
      return adminPageTags(source).filter((tag) => /\sback=\{/.test(tag) && widthOf(tag) === "full").map(() => rel(file));
    });
    expect(wrong).toEqual([]);
  });

  it("draws settings pages narrow", () => {
    const settings = pageFiles.filter((file) => rel(file).includes("/settings/") && !rel(file).includes("/settings/preferences/") && !rel(file).endsWith("/settings/page.tsx"));
    expect(settings.length).toBeGreaterThan(5);
    const wrong = settings.flatMap((file) => adminPageTags(fs.readFileSync(file, "utf8")).filter((tag) => widthOf(tag) !== "narrow").map(() => rel(file)));
    expect(wrong).toEqual([]);
  });

  it("gives every page its title through AdminPage, not a hand-made <h1>", () => {
    const own = files(ADMIN_ROUTES).filter((file) => !OWN_HEADER.has(rel(file)) && /<h1[\s>]/.test(fs.readFileSync(file, "utf8")));
    const inPages = pageFiles.filter((file) => /<h1[\s>]/.test(fs.readFileSync(file, "utf8")));
    expect([...own, ...inPages].map(rel)).toEqual([]);
  });
});
