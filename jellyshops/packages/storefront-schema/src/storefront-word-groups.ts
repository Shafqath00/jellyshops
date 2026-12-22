import { STOREFRONT_WORDS, type StorefrontWordKey } from "./storefront-words.js";

/** The parts of the shop, in the order the editor's Shop words panel lists them, each with its word prefixes. */
const GROUPS: ReadonlyArray<{ id: string; label: string; prefixes: readonly string[] }> = [
  { id: "header", label: "Header and menus", prefixes: ["header", "menu"] },
  { id: "footer", label: "Footer, policies and cookies", prefixes: ["footer", "cookies"] },
  { id: "lists", label: "Product lists and filters", prefixes: ["list"] },
  { id: "cards", label: "Product cards and quick view", prefixes: ["card", "quickView"] },
  { id: "product", label: "Product page", prefixes: ["product", "option", "gallery", "personalise", "delivery", "set", "dimensions"] },
  { id: "reviews", label: "Reviews", prefixes: ["reviews"] },
  { id: "bag", label: "Bag", prefixes: ["cart"] },
  { id: "search", label: "Search", prefixes: ["search"] },
  { id: "compare", label: "Compare products", prefixes: ["compare"] },
  { id: "forms", label: "Forms and emails", prefixes: ["form", "stock"] },
  { id: "sections", label: "Slideshows, countdowns and other sections", prefixes: ["slides", "countdown", "section", "visit"] },
  { id: "pages", label: "Blog and page not found", prefixes: ["blog", "notFound"] },
  { id: "common", label: "Used in several places", prefixes: ["common"] },
];

export interface StorefrontWordGroup { id: string; label: string; keys: StorefrontWordKey[] }

/** Every built-in word, grouped by the part of the shop it shows in. */
export function storefrontWordGroups(): StorefrontWordGroup[] {
  const keys = Object.keys(STOREFRONT_WORDS) as StorefrontWordKey[];
  return GROUPS.map(({ id, label, prefixes }) => ({ id, label, keys: keys.filter((key) => prefixes.includes(key.split(".")[0])) }));
}
