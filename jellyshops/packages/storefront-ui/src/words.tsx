import { createContext, useContext, useMemo, type ReactNode } from "react";
import { storefrontWord, type StorefrontWordKey, type StoreWords, type WordLookup } from "@jelly/storefront-schema";

/** The language the shopper reads the store in (null = the main language). Set by RegistrySectionRenderer. */
export const StorefrontLanguage = createContext<string | null>(null);

/** The owner's own words (theme settings > Shop words); null = the built-in words only. Set once around a store. */
export const StoreWordsContext = createContext<StoreWords | null>(null);

/**
 * Editor only: remembers which built-in word each drawn text is, so a click on "Sort by" in the preview can offer that
 * word. Texts are kept as drawn (values filled in); two words with the same text ("Search") are both offered.
 */
export class DrawnWords {
  private readonly keys = new Map<string, Set<StorefrontWordKey>>();
  record(text: string, key: StorefrontWordKey) {
    const drawn = tidy(text);
    if (drawn) this.keys.set(drawn, (this.keys.get(drawn) ?? new Set()).add(key));
  }
  keysOf(text: string | null | undefined): StorefrontWordKey[] { return text ? [...this.keys.get(tidy(text)) ?? []] : []; }
}
const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
export const DrawnWordsContext = createContext<DrawnWords | null>(null);

/** A word lookup for one language and the owner's words; `drawn` notes every word it gives out. */
export function createWordLookup(language: string | null, own: StoreWords | null, drawn?: DrawnWords | null): WordLookup {
  return (key, values) => {
    const text = storefrontWord(key, language, values, own);
    drawn?.record(text, key);
    return text;
  };
}

/** Built-in words (buttons, list toolbars, the bag, search): the owner's own word, else the shopper's language, else English. */
export function useWords(): WordLookup {
  const language = useContext(StorefrontLanguage);
  const own = useContext(StoreWordsContext);
  const drawn = useContext(DrawnWordsContext);
  return useMemo(() => createWordLookup(language, own, drawn), [language, own, drawn]);
}

/** One built-in word as text, for places that are not components themselves. */
export function Word({ k, values }: { k: StorefrontWordKey; values?: Record<string, string | number> }): ReactNode {
  return useWords()(k, values);
}

/** A word with one value drawn as an element: `Order in {time} for delivery` with a bold time. */
export function WordAround({ k, name, children }: { k: StorefrontWordKey; name: string; children: ReactNode }): ReactNode {
  const word = useWords();
  const drawn = useContext(DrawnWordsContext);
  const [before, after] = word(k).split(`{${name}}`, 2);
  // Each side is its own piece of text on the page, so a click on either finds the word.
  drawn?.record(before, k);
  if (after === undefined) return before; // the owner left the value out
  drawn?.record(after, k);
  return <>{before}{children}{after}</>;
}

/**
 * The built-in words a click landed on: the text under the pointer, else the name of the button or field it belongs to
 * (an icon button's label, a search box's placeholder).
 */
export function wordsAt(target: Element | null, drawn: DrawnWords): StorefrontWordKey[] {
  if (!target) return [];
  const control = target.closest("a, button, summary, input, textarea, select, [role=button], [role=img]");
  const texts = [...[...target.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent), control?.getAttribute("aria-label"), control?.getAttribute("placeholder")];
  for (const text of texts) { const keys = drawn.keysOf(text); if (keys.length) return keys; }
  return [];
}
