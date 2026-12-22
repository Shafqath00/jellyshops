"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MAX_STORE_WORD_LENGTH, ownStoreWord, storefrontWord, storefrontWordGroups, STOREFRONT_WORDS, withStoreWord, type StorefrontWordKey, type StoreWords } from "@jelly/storefront-schema";

export interface ShopWordsProps {
  /** The saved `words` of the theme settings. */
  words: unknown;
  /** The language being edited (null = the store's main language) and its name. */
  language: string | null;
  languageName?: string;
  onChange(words: StoreWords): void;
}

const GROUPS = storefrontWordGroups();
const groupOf = (key: StorefrontWordKey) => GROUPS.find((group) => group.keys.includes(key))?.label ?? "";
const markers = (text: string) => text.match(/\{\w+\}/g) ?? [];

/** One built-in word: its usual text as the label, the shop's own text in the box. An empty box means the usual text. */
export function ShopWordField({ wordKey, words, language, onChange, area = false }: Omit<ShopWordsProps, "languageName"> & { wordKey: StorefrontWordKey; /** Say which part of the shop the word is in. */ area?: boolean }) {
  const id = useId();
  const usual = storefrontWord(wordKey, language);
  const own = ownStoreWord(words, language, wordKey) ?? "";
  const missing = own.trim() ? markers(STOREFRONT_WORDS[wordKey]).filter((marker) => !own.includes(marker)) : [];
  return <div className="space-y-1">
    <label htmlFor={id} className="block text-[12px] font-medium text-foreground">{usual}{area && <span className="font-normal text-[var(--ink-soft)]"> · {groupOf(wordKey)}</span>}</label>
    <div className="flex gap-2">
      <input id={id} type="text" value={own} placeholder={usual} maxLength={MAX_STORE_WORD_LENGTH} aria-describedby={missing.length ? `${id}-note` : undefined}
        onChange={(event) => onChange(withStoreWord(words, language, wordKey, event.currentTarget.value))}
        className="min-h-9 w-full min-w-0 rounded-lg border border-[var(--line)] bg-card px-3 text-[13px] text-foreground" />
      {own && <button type="button" aria-label={`Use the usual text: ${usual}`} onClick={() => onChange(withStoreWord(words, language, wordKey, ""))} className="shrink-0 rounded-lg px-2 text-[12px] font-medium text-[var(--te-accent)]">Reset</button>}
    </div>
    {missing.length > 0 && <p id={`${id}-note`} className="text-[12px] text-[var(--ink-soft)]">Add {missing.join(" and ")} to show that detail. Without it, shoppers don&apos;t see it.</p>}
  </div>;
}

/** Theme settings > Shop words: every text the shop draws by itself ("Add to cart", "Sort by"), in the shop's own words. */
export function ShopWordsPanel({ words, language, languageName, onChange }: ShopWordsProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const searchId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Opened from "All shop words", the panel is below the other theme settings: bring it into view once.
  useEffect(() => { root.current?.closest("details")?.scrollIntoView?.({ block: "start" }); }, []);
  const wanted = query.trim().toLowerCase();
  const matches = wanted ? GROUPS.flatMap((group) => group.keys.filter((key) => [STOREFRONT_WORDS[key], storefrontWord(key, language), ownStoreWord(words, language, key) ?? "", group.label].some((text) => text.toLowerCase().includes(wanted)))) : [];
  const field = (key: StorefrontWordKey, area = false) => <ShopWordField key={`${key}:${language}`} wordKey={key} words={words} language={language} onChange={onChange} area={area} />;
  return <div ref={root} className="space-y-3 px-4 pb-4">
    <p className="text-[12px] text-[var(--ink-soft)]">Buttons, labels and messages your shop shows by itself{language ? `, in ${languageName || language}` : ""}. Leave a box empty to keep the usual text.</p>
    <label htmlFor={searchId} className="sr-only">Search shop words</label>
    <input id={searchId} type="search" value={query} placeholder="Search, for example: Add to cart" onChange={(event) => setQuery(event.currentTarget.value)} className="min-h-9 w-full rounded-lg border border-[var(--line)] bg-card px-3 text-[13px] text-foreground" />
    {wanted
      ? matches.length ? <div className="space-y-3">{matches.map((key) => field(key, true))}</div> : <p role="status" className="text-[13px] text-[var(--ink-soft)]">No shop words match &ldquo;{query.trim()}&rdquo;.</p>
      : GROUPS.map((group) => {
          const changed = group.keys.filter((key) => ownStoreWord(words, language, key)).length;
          return <details key={group.id} className="rounded-lg border border-[var(--line)]" onToggle={(event) => { const isOpen = event.currentTarget.open; setOpen((current) => ({ ...current, [group.id]: isOpen })); }}>
            <summary className="cursor-pointer px-3 py-2 text-[13px] font-medium text-foreground">{group.label}{changed > 0 && <span className="font-normal text-[var(--ink-soft)]"> · {changed} changed</span>}</summary>
            {/* Drawn only while open: there are a few hundred words. */}
            {open[group.id] && <div className="space-y-3 border-t border-[var(--line)] p-3">{group.keys.map((key) => field(key))}</div>}
          </details>;
        })}
  </div>;
}

/** Shown above the settings when the merchant clicks a built-in text in the preview. */
export function ClickedWordCard({ keys, words, language, onChange, onShowAll }: Omit<ShopWordsProps, "languageName"> & { keys: StorefrontWordKey[]; onShowAll(): void }) {
  return <section aria-label="Text you clicked" className="space-y-3 border-b border-[var(--line)] bg-[var(--te-accent-soft)] p-4">
    <h3 className="text-[13px] font-semibold text-foreground">Text you clicked</h3>
    {keys.map((key) => <ShopWordField key={`${key}:${language}`} wordKey={key} words={words} language={language} onChange={onChange} area={keys.length > 1} />)}
    <p className="text-[12px] text-[var(--ink-soft)]">Changes this text everywhere in your shop. <button type="button" onClick={onShowAll} className="font-medium text-[var(--te-accent)] underline">All shop words</button></p>
  </section>;
}
