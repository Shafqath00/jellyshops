"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { markets, type SetupMarket } from "@/features/auth/api/onboarding-api";

/** Small drawn flags (Windows shows flag emoji as two letters, so they are drawn here). Unknown codes get their letters. */
export function CountryFlag({ code }: { code: string }) {
  const frame = { className: "nsf-flag", viewBox: "0 0 30 20", "aria-hidden": true } as const;
  if (code === "GB") return <svg {...frame}><rect width="30" height="20" fill="#012169" /><path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" /><path d="M0 0l30 20M30 0L0 20" stroke="#C8102E" strokeWidth="1.6" /><path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" /><path d="M15 0v20M0 10h30" stroke="#C8102E" strokeWidth="3.4" /></svg>;
  if (code === "US") return <svg {...frame}><rect width="30" height="20" fill="#fff" />{Array.from({ length: 7 }, (_, row) => <rect key={row} y={(row * 2 * 20) / 13} width="30" height={20 / 13} fill="#B22234" />)}<rect width="13" height={(7 * 20) / 13} fill="#3C3B6E" /></svg>;
  if (code === "IN") return <svg {...frame}><rect width="30" height="6.67" fill="#FF9933" /><rect y="6.67" width="30" height="6.67" fill="#fff" /><rect y="13.33" width="30" height="6.67" fill="#138808" /><circle cx="15" cy="10" r="2.4" fill="none" stroke="#000080" strokeWidth=".7" /></svg>;
  return <span className="nsf-flag nsf-flag-letters" aria-hidden="true">{code}</span>;
}

const COUNTRIES = (Object.keys(markets) as SetupMarket[]).map((code) => ({ code, ...markets[code] })).sort((a, b) => a.label.localeCompare(b.label));

/**
 * Where the business is based: a button that opens a searchable list with flags and each country's currency.
 * Arrow keys move, Enter chooses, Escape closes without changing anything.
 */
export function CountryPicker({ id, value, onChange }: { id: string; value: SetupMarket; onChange(code: SetupMarket): void }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const chosen = COUNTRIES.find((country) => country.code === value) ?? COUNTRIES[0];
  const needle = query.trim().toLowerCase();
  const matches = needle ? COUNTRIES.filter((country) => `${country.label} ${country.code} ${country.currency}`.toLowerCase().includes(needle)) : COUNTRIES;
  const activeIndex = Math.min(active, Math.max(matches.length - 1, 0));

  useEffect(() => { if (open) search.current?.focus(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function show() { setQuery(""); setActive(Math.max(COUNTRIES.findIndex((country) => country.code === value), 0)); setOpen(true); }
  function close() { setOpen(false); button.current?.focus(); }
  function choose(code: SetupMarket) { onChange(code); close(); }
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(Math.min(activeIndex + 1, matches.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(activeIndex - 1, 0)); }
    else if (event.key === "Enter") { event.preventDefault(); if (matches[activeIndex]) choose(matches[activeIndex].code); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === "Tab") setOpen(false);
  }

  return <div className="nsf-country" ref={root}>
    <button ref={button} id={id} type="button" className="nsf-country-button" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${id}-label ${id}-value`}
      onClick={() => open ? close() : show()}
      onKeyDown={(event) => { if (event.key === "ArrowDown" && !open) { event.preventDefault(); show(); } }}>
      <CountryFlag code={chosen.code} />
      <span className="nsf-country-name" id={`${id}-value`}>{chosen.label}</span>
      <span className="nsf-country-currency">{chosen.currency}</span>
      <ChevronDown size={18} aria-hidden="true" className="nsf-country-chevron" />
    </button>
    {open && <div className="nsf-country-pop">
      <label className="nsf-country-search">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Search countries</span>
        <input ref={search} type="text" role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={matches[activeIndex] ? `${listId}-${matches[activeIndex].code}` : undefined}
          placeholder="Search countries" value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={keys} />
      </label>
      <ul id={listId} role="listbox" aria-label="Countries" className="nsf-country-list">
        {matches.map((country, index) => <li key={country.code} id={`${listId}-${country.code}`} role="option" aria-selected={country.code === value}
          data-active={index === activeIndex || undefined} onPointerMove={() => setActive(index)} onClick={() => choose(country.code)}>
          <CountryFlag code={country.code} />
          <span className="nsf-country-name">{country.label}</span>
          <span className="nsf-country-currency">{country.currency}</span>
          {country.code === value ? <Check size={16} aria-hidden="true" className="nsf-country-tick" /> : <span className="nsf-country-tick" />}
        </li>)}
        {!matches.length && <li className="nsf-country-empty" role="presentation">No country matches. We sell in {COUNTRIES.map((country) => country.label).join(", ")} for now.</li>}
      </ul>
    </div>}
  </div>;
}
