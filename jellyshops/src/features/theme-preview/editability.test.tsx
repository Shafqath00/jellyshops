import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DrawnWords, DrawnWordsContext, StoreWordsContext, wordsAt } from "@jelly/storefront-renderer";
import { getBlockDefinition, listSectionDefinitions } from "@jelly/storefront-registry";
import { STOREFRONT_WORDS, type StorefrontWordKey } from "@jelly/storefront-schema";
import { baselineMenus, baselinePhotos, baselineSections, BASELINE_GROUPS, BaselineSections, fuzzedBaselineSections } from "./section-baseline";
import { jellyMinimalPreview } from "./configs";
import { allPreviewEntries } from "./preset-previews";
import { SAMPLE_ARTICLES, sampleArticle } from "./sample-articles";
import { TemplatePreview } from "./template-preview";
import { snapshotFromStarterPack } from "./preview-fixtures";
import { sampleReviews } from "./sample-reviews";
import { getStarterPack } from "@jelly/storefront-themes";

/**
 * Editability check (F2 of docs/plans/2026-12-21-template-architecture.md): everything a shopper reads can be changed
 * by the merchant. Every shop word is replaced by a marked text, every section is drawn, and any text left over that
 * is neither the merchant's content nor sample data is fixed in the code: give it a word in `storefront-words.ts`.
 */
const MARKED = Object.fromEntries((Object.keys(STOREFRONT_WORDS) as StorefrontWordKey[]).map((key) => [key, `⟦${key}⟧; ${(STOREFRONT_WORDS[key].match(/\{\w+\}/g) ?? []).join("; ")}`]));
const words = { main: MARKED };

vi.setConfig({ testTimeout: 60_000 });
afterEach(cleanup);

/** Text fields a merchant can fill in, as they start: a component's own fallback for one of them is still a setting. */
const settingDefaults = (() => {
  const texts: unknown[] = [];
  const node = (definition: { defaults?: unknown; controls?: readonly unknown[] } | undefined) => { if (definition) texts.push(definition.defaults, (definition.controls as Array<{ defaultValue?: unknown; placeholder?: unknown }> | undefined)?.map((control) => [control.defaultValue, control.placeholder])); };
  for (const section of listSectionDefinitions()) { node(section as never); for (const type of section.allowedBlockTypes ?? []) node(getBlockDefinition(type) as never); }
  return texts;
})();

const strings = (value: unknown, into: string[] = [], seen = new Set<unknown>()): string[] => {
  if (typeof value === "string" || typeof value === "number") into.push(String(value));
  else if (value && typeof value === "object" && !seen.has(value)) { seen.add(value); for (const [key, child] of Object.entries(value)) { into.push(key); strings(child, into, seen); } }
  return into;
};
const PIECES = /[·:,()/→©\n]|\s-\s|\s–\s|\{\w+\}|\d[\d,.]*/;
const NUMBER_FIRST = /^(?:©|–|-)?\s*\d+[.,]?\s*/;

/** The merchant's content and the sample data: a text must be one of these pieces, or (when long) part of one. */
class Known {
  private readonly pieces = new Set<string>();
  private readonly all: string;
  constructor(...values: unknown[]) {
    for (const text of strings(values)) for (const line of [text, ...text.split("\n"), ...text.split(PIECES)]) this.pieces.add(tidy(line).toLowerCase());
    this.all = [...this.pieces].join("\n");
  }
  has(text: string) { const wanted = tidy(text).toLowerCase(); return this.pieces.has(wanted) || (wanted.length >= 15 && this.all.includes(wanted)); }
}
const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
const ATTRIBUTES = ["aria-label", "placeholder", "alt", "title", "aria-roledescription", "aria-valuetext"];

/** Headings and buttons that start with a text while their own setting is empty: typing in that setting replaces them. */
const SETTING_FALLBACKS = {
  "Welcome to our store": "announcement-bar text", "Image with text": "image-with-text heading", "A closer look": "image-mosaic heading", "From the journal": "journal-teaser heading",
  "Join our newsletter": "newsletter heading, footer newsletterHeading", "Subscribe": "newsletter buttonLabel", "Frequently asked questions": "faq heading", "Customer reviews": "product-reviews heading",
  "Send message": "contact-form buttonLabel", "Learn more": "product finance financeLinkLabel", "Friendly support": "trust-strip points", "Carefully packed": "trust-strip points", "Secure checkout": "trust-strip points",
  "New arrivals": "category-grid cards", "Best sellers": "category-grid cards", "For the home": "category-grid cards", "Gifts": "category-grid cards",
  "Storefront": "store name (Settings > General)",
};

interface Drawn { text: string; element: Element; attribute?: string }
function drawnTexts(root: Element): Drawn[] {
  const found: Drawn[] = [];
  for (const element of root.querySelectorAll("*")) {
    // Notes for the merchant only show in the editor; the labels above each baseline section belong to the page.
    if (element.closest("style, script, .jelly-editor-hint, .jelly-overlay-note, .jelly-section-empty, .jelly-newsletter-note, .jelly-recently-viewed-note, .jelly-review-website, [data-empty='true'], [data-baseline-label], .jelly-video-block[data-empty]")) continue;
    for (const node of element.childNodes) if (node.nodeType === 3 && tidy(node.textContent ?? "")) found.push({ text: tidy(node.textContent!), element });
    for (const attribute of ATTRIBUTES) { const text = element.getAttribute(attribute); if (text && tidy(text)) found.push({ text: tidy(text), element, attribute }); }
  }
  return found;
}

const DATES = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)? ?\d{0,2} ?(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)\w*,?(?: \d{1,2},)?(?: \d{4})?[ –]*)+$/i;

/** What is left of a text once shop words, known content, numbers, prices and dates are taken out. */
function leftover(text: string, known: Known): string {
  const rest = text.replace(/⟦[^⟧]+⟧/g, "\n").split(/[\n;]/).map(tidy).filter((part) => /\p{L}{2}/u.test(part) && !known.has(part) && !known.has(part.replace(NUMBER_FIRST, "")));
  return rest.filter((part) => !/^[\d\s.,:£$€%+×x*–-]*(cm|in|GBP)?$/i.test(part) && !DATES.test(part)
    // Several known pieces in one text ("Size: Double", "Linen, photo 2").
    && part.split(PIECES).some((piece) => /\p{L}{2}/u.test(piece) && !known.has(piece) && !known.has(tidy(piece).replace(NUMBER_FIRST, "")))).join(" | ");
}
const problems = (root: Element, known: Known) => [...new Set(drawnTexts(root).flatMap(({ text, element, attribute }) => {
  const rest = leftover(text, known);
  return rest ? [`${element.closest("[data-section-type]")?.getAttribute("data-section-type") ?? "page"}: ${attribute ? `${attribute}=` : ""}"${rest}"`] : [];
}))].sort();

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
/** Values the sample pages make up. "Colour" names the swatch filter of sample products, which have no filter data (live products always do). */
const SAMPLE_PAGES = ["Free delivery on orders over £50. Taxes included.", "Small", "Medium", "linen", "Colour", "Journal"];
const reviews = await sampleReviews.list("sample", {});
const sampleMenus = ["Home", "Shop all", "New arrivals", "Best sellers", "Gifts", "Under £50", "About"];

describe("editability: the platform's own sections", () => {
  for (const mode of ["published", "editor"] as const) for (const seed of [0, 1, 2]) {
    it(`every text can be changed (${mode}${seed ? `, random settings ${seed}` : ""})`, async () => {
      const photos = baselinePhotos(jellyMinimalPreview);
      const sections = seed ? fuzzedBaselineSections(baselineSections(photos), seed, photos) : baselineSections(photos);
      const library = new Known(settingDefaults, SETTING_FALLBACKS, jellyMinimalPreview, sections.map((entry) => entry.section), baselineMenus, reviews, SAMPLE_PAGES, SAMPLE_ARTICLES, sampleArticle);
      const found: string[] = [];
      for (const [group] of BASELINE_GROUPS) {
        const { container, unmount } = render(<StoreWordsContext.Provider value={words}><BaselineSections group={group} config={jellyMinimalPreview} sections={sections} mode={mode} /></StoreWordsContext.Provider>);
        await settle();
        found.push(...problems(container, library).map((problem) => `${group} ${problem}`));
        unmount();
      }
      expect(found).toEqual([]);
    });
  }

  it("a click on any built-in text finds its shop word", async () => {
    const missed: string[] = [];
    for (const [group] of BASELINE_GROUPS) {
      const drawn = new DrawnWords();
      const { container, unmount } = render(<StoreWordsContext.Provider value={words}><DrawnWordsContext.Provider value={drawn}><BaselineSections group={group} config={jellyMinimalPreview} mode="editor" /></DrawnWordsContext.Provider></StoreWordsContext.Provider>);
      await settle();
      for (const { text, element, attribute } of drawnTexts(container)) {
        if (!text.includes("⟦") || (attribute && !element.matches("a, button, summary, input, textarea, select, [role=button], [role=img]"))) continue;
        if (!wordsAt(element, drawn).length) missed.push(`${group}: ${attribute ?? "text"} "${text}"`);
      }
      unmount();
    }
    expect([...new Set(missed)]).toEqual([]);
  });

  it("every block's text and every photo is inside something the editor can select", async () => {
    const missed: string[] = [];
    for (const [group] of BASELINE_GROUPS) {
      const { container, unmount } = render(<BaselineSections group={group} config={jellyMinimalPreview} mode="editor" />);
      await settle();
      for (const frame of container.querySelectorAll("[data-baseline-section]")) {
        const label = frame.getAttribute("data-baseline-section");
        for (const element of frame.querySelectorAll("img, svg, a, button, h1, h2, h3, h4, p, li, span")) if (!element.closest("[data-editor-section-id], [data-baseline-label]")) missed.push(`${label}: ${element.tagName.toLowerCase()} outside its section`);
      }
      unmount();
    }
    expect([...new Set(missed)]).toEqual([]);
  });
});

describe("editability: every design's pages", () => {
  for (const { path, config } of allPreviewEntries()) {
    it(`${path}: every text can be changed`, async () => {
      const marked = { ...config, themeSettings: { ...config.themeSettings, words } };
      const known = new Known(settingDefaults, SETTING_FALLBACKS, config, snapshotFromStarterPack(config.pack ?? getStarterPack(config.packId), config.themeId, config.themeSettings), sampleMenus, reviews, SAMPLE_PAGES, SAMPLE_ARTICLES, sampleArticle);
      const found: string[] = [];
      for (const template of ["home", "product", "collection", "cart", "search", "page", "blog", "article", "not-found"] as const) {
        const { container, unmount } = render(<TemplatePreview config={marked} template={template} />);
        await settle();
        await settle();
        expect(container.textContent, template).not.toBe("");
        found.push(...problems(container, known).map((problem) => `${template} ${problem}`));
        unmount();
      }
      expect(found).toEqual([]);
    });
  }
});
