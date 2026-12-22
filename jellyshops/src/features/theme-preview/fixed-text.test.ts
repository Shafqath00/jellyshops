import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { STOREFRONT_WORDS } from "@jelly/storefront-schema";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * The other half of the editability check: the drawing check only sees a page as it first opens, so this one reads the
 * source of everything shoppers see (forms, dialogs, the slide-out bag, error messages) for text written in the code.
 * A text found here needs a shop word (`storefront-words.ts`) or, when only the merchant sees it, a place in EDITOR_ONLY.
 */
const root = process.cwd();
const folder = (dir: string) => readdirSync(path.join(root, dir)).filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file)).map((file) => `${dir}/${file}`);
const STORE = "src/features/storefront/components";
const files = [
  ...folder("packages/storefront-renderer/src"), ...folder("packages/storefront-renderer/src/sections"), ...folder("packages/storefront-ui/src"),
  ...["theme-cart-drawer", "compare-view", "compare-page", "compare-tray", "store-privacy", "storefront-frame"].map((name) => `${STORE}/${name}.tsx`),
  "src/features/storefront/storefront-language.tsx",
];

/** Classes of the notes only the merchant sees, in the editor. */
const NOTE_CLASS = /jelly-(editor-hint|overlay-note|newsletter-note|recently-viewed-note|section-empty|block-group-empty|shop-look-placeholder|review-website)/;
const EDITOR = /(^|[\s.(&])editor($|[\s)&])|mode === "preview"/;
/** Texts allowed in the code, with the reason. */
const EDITOR_ONLY: Record<string, string> = {
  "Unsupported section:": "never drawn on a live store",
  "Free delivery on orders over": "the slide-out bag's picture in the editor; the live bag uses the delivery words",
  "Products will appear here once you add them to your store.": "start of the section's \"Empty message\" setting",
  "404": "shown when there is no shop, so no shop words",
  "This store isn’t here.": "shown when there is no shop",
  "Check the storefront URL and try again.": "shown when there is no shop",
  "Back to Jellyshop": "shown when there is no shop",
};
const LABELS = new Set(["aria-label", "placeholder", "title", "alt", "aria-roledescription", "aria-valuetext"]);
const readable = (text: string) => /\p{L}{2}/u.test(text);

/** Every piece of text the JSX draws that is written in the code: plain text, readable attributes, and choices between texts. */
export function fixedTexts(source: string, name = "file.tsx"): string[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const add = (text: string) => { const tidy = text.replace(/\s+/g, " ").trim(); if (readable(tidy)) found.push(tidy); };
  /** Texts an expression can end up as: "a" , x ? "a" : "b", x || "a", `a ${b}`. */
  const results = (node: ts.Expression): void => {
    if (ts.isStringLiteralLike(node)) add(node.text);
    else if (ts.isTemplateExpression(node)) add([node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" "));
    else if (ts.isParenthesizedExpression(node)) results(node.expression);
    else if (ts.isConditionalExpression(node)) { results(node.whenTrue); results(node.whenFalse); }
    else if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.PlusToken].includes(node.operatorToken.kind)) { results(node.left); results(node.right); }
  };
  const isNote = (node: ts.Node): boolean => {
    for (let at: ts.Node | undefined = node; at; at = at.parent) {
      const opening = ts.isJsxElement(at) ? at.openingElement : undefined;
      if (opening && NOTE_CLASS.test(opening.attributes.getText(file))) return true;
      // Drawn only in the editor: editor ? <p>…</p> : null, or editor && <p>…</p>.
      const parent: ts.Node | undefined = at.parent;
      if (parent && ts.isConditionalExpression(parent) && parent.whenTrue === at && EDITOR.test(parent.condition.getText(file))) return true;
      if (parent && ts.isBinaryExpression(parent) && parent.right === at && EDITOR.test(parent.left.getText(file))) return true;
    }
    return false;
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node) && !isNote(node)) add(node.text.replace(/&[a-z]+;/g, "’"));
    if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent) && !isNote(node)) results(node.expression);
    if (ts.isJsxAttribute(node) && LABELS.has(node.name.getText(file)) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) add(node.initializer.text);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) results(node.initializer.expression);
    }
    // Messages kept in state and shown later: setError("…"), { ok: false, message: "…" }.
    if (ts.isCallExpression(node) && /^set(Error|Message|Problem|Status)/.test(node.expression.getText(file))) for (const argument of node.arguments) if (!/Status/.test(node.expression.getText(file))) results(argument);
    if (ts.isPropertyAssignment(node) && node.name.getText(file) === "message") results(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe("text written in the code of the storefront", () => {
  it("finds fixed text wherever it is drawn", () => {
    expect(fixedTexts('const A = () => <p className="x" title="Two words">Hello <b>{open ? "Shut" : `Open ${n}`}</b>{word("cart.title")}</p>;')).toEqual(["Two words", "Hello", "Shut", "Open"]);
    expect(fixedTexts('const A = () => <p className="jelly-editor-hint">Add a photo</p>;')).toEqual([]);
  });

  it.each(files)("%s has no text a merchant can't change", (file) => {
    const texts = fixedTexts(readFileSync(path.join(root, file), "utf8"), file).filter((text) => !(text in EDITOR_ONLY));
    expect(texts).toEqual([]);
  });

  it("has no text in the stylesheets", () => {
    const sheets = [...["src/app/themes", "src/app/themes/base"].flatMap((dir) => readdirSync(path.join(root, dir)).filter((name) => name.endsWith(".css")).map((name) => `${dir}/${name}`)), "src/app/globals.css"];
    const texts = sheets.flatMap((sheet) => [...readFileSync(path.join(root, sheet), "utf8").matchAll(/content:\s*"([^"]*\p{L}{2}[^"]*)"/gu)].map((match) => `${sheet}: ${match[1]}`));
    expect(texts).toEqual([]);
  });

  it("uses only words that exist", () => {
    const used = files.flatMap((file) => [...readFileSync(path.join(root, file), "utf8").matchAll(/\bword\("([^"]+)"/g)].map((match) => match[1]));
    expect(used.length).toBeGreaterThan(200);
    expect(used.filter((key) => !(key in STOREFRONT_WORDS))).toEqual([]);
  });
});
