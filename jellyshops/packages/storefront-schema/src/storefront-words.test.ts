import { describe, expect, it } from "vitest";
import { englishWord, ownStoreWord, readStoreWords, STOREFRONT_WORDS, STOREFRONT_WORD_TRANSLATIONS, storefrontWord, storeWordsProblem, withStoreWord, type StorefrontWordKey } from "./storefront-words";
import { storefrontWordGroups } from "./storefront-word-groups";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe("built-in storefront words", () => {
  // Newer words are English until someone translates them (a shop can type its own): the languages must agree on which.
  it.each(Object.keys(STOREFRONT_WORD_TRANSLATIONS))("%s translates the same words as French, with the same values to fill in", (language) => {
    const words = STOREFRONT_WORD_TRANSLATIONS[language];
    expect(Object.keys(words).sort()).toEqual(Object.keys(STOREFRONT_WORD_TRANSLATIONS.fr).sort());
    expect(Object.keys(words).filter((key) => !(key in STOREFRONT_WORDS))).toEqual([]);
    for (const key of Object.keys(words) as StorefrontWordKey[]) expect(placeholders(words[key] ?? ""), `${language} ${key}`).toEqual(placeholders(STOREFRONT_WORDS[key]));
  });

  it("looks words up by language, regional codes included, and falls back to English", () => {
    expect(storefrontWord("product.addToCart")).toBe("Add to cart");
    expect(storefrontWord("product.addToCart", "fr")).toBe("Ajouter au panier");
    expect(storefrontWord("product.addToCart", "fr-CA")).toBe("Ajouter au panier");
    expect(storefrontWord("product.addToCart", "ta")).toBe("Add to cart");
    expect(storefrontWord("search.results", "de", { count: 3, query: "Bett" })).toBe("3 Ergebnisse für „Bett“");
    expect(storefrontWord("list.showing", null, { shown: 12 })).toBe("Showing 12 of {total}");
  });

  it("shows the shop's own word first, then the translation, then the shop's main-language word, then English", () => {
    const own = readStoreWords({ words: { main: { "product.addToCart": "Pop it in the bag", "cart.checkOut": "Pay now" }, fr: { "cart.title": "Mon panier" } } });
    expect(storefrontWord("product.addToCart", null, undefined, own)).toBe("Pop it in the bag");
    expect(storefrontWord("cart.title", "fr", undefined, own)).toBe("Mon panier");
    expect(storefrontWord("cart.title", "fr-CA", undefined, own)).toBe("Mon panier");
    expect(storefrontWord("product.addToCart", "fr", undefined, own)).toBe("Ajouter au panier");
    expect(storefrontWord("cart.checkOut", "fr", undefined, own)).toBe("Pay now");
    expect(storefrontWord("cart.viewBag", "fr", undefined, own)).toBe(englishWord("cart.viewBag"));
  });

  it("reads saved words safely and explains what can't be saved", () => {
    expect(readStoreWords({ words: { main: { "cart.title": " ", "no.such": "x", "cart.total": 4 }, fr: "x" } })).toBeNull();
    expect(readStoreWords({ words: "x" })).toBeNull();
    expect(storeWordsProblem(undefined)).toBeNull();
    expect(storeWordsProblem({ main: { "cart.title": "Basket" } })).toBeNull();
    expect(storeWordsProblem([])).toMatch(/list of words/);
    expect(storeWordsProblem({ main: { "cart.title": "x".repeat(301) } })).toBe('"Your bag" can be at most 300 characters.');
  });

  it("changes one word at a time; an empty text goes back to the usual one", () => {
    const words = withStoreWord(withStoreWord(null, null, "cart.title", "Basket"), "fr", "cart.title", "Mon panier");
    expect(words).toEqual({ main: { "cart.title": "Basket" }, fr: { "cart.title": "Mon panier" } });
    expect(ownStoreWord(words, "fr", "cart.title")).toBe("Mon panier");
    expect(ownStoreWord(words, null, "cart.total")).toBeUndefined();
    expect(withStoreWord(words, "fr", "cart.title", "")).toEqual({ main: { "cart.title": "Basket" } });
  });

  it("lists every word once in the editor's groups", () => {
    const listed = storefrontWordGroups().flatMap((group) => group.keys);
    expect(listed.sort()).toEqual(Object.keys(STOREFRONT_WORDS).sort());
  });
});
