"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { compareRows, type CompareItem } from "../compare-table";
import { useWords } from "@jelly/storefront-renderer";

/**
 * The compare tray: the ticked products with a remove button each, and the way to the compare page from two products
 * up. Its height is written to `--jelly-compare-tray-height` so the product page's sticky buy bar sits above it and
 * the page can scroll past it.
 */
export function CompareTrayView({ items, max, compareHref, onRemove, onClear, onOpen }: { items: CompareItem[]; max: number; compareHref: string; onRemove(id: string): void; onClear(): void; /** Opens the compare page in place of following the link (theme preview). */ onOpen?: () => void }) {
  const word = useWords();
  const tray = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = tray.current;
    if (!element) return;
    const root = element.ownerDocument.documentElement;
    const update = () => root.style.setProperty("--jelly-compare-tray-height", `${element.offsetHeight}px`);
    update();
    const View = element.ownerDocument.defaultView as (Window & typeof globalThis) | null;
    const observer = View && "ResizeObserver" in View ? new View.ResizeObserver(update) : null;
    observer?.observe(element);
    return () => { observer?.disconnect(); root.style.removeProperty("--jelly-compare-tray-height"); };
  }, [items.length]);
  if (!items.length) return null;
  return <section ref={tray} className="jelly-compare-tray" aria-label={word("compare.tray")}>
    <div className="jelly-compare-tray-inner">
      <p className="jelly-compare-tray-count">{word("compare.compare")} <span>{items.length}/{max}</span></p>
      <ul className="jelly-compare-tray-items">
        {items.map((item) => <li key={item.id}>
          {item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className="jelly-compare-tray-placeholder" aria-hidden="true" />}
          <span className="jelly-compare-tray-name">{item.name}</span>
          <button type="button" onClick={() => onRemove(item.id)} aria-label={word("compare.removeProduct", { name: item.name })}>×</button>
        </li>)}
      </ul>
      <div className="jelly-compare-tray-actions">
        <button type="button" className="jelly-compare-tray-clear" onClick={onClear}>{word("compare.clear")}</button>
        {items.length >= 2
          ? <a className="jelly-button" href={compareHref} onClick={onOpen ? (event) => { event.preventDefault(); onOpen(); } : undefined}>{word("compare.now")}</a>
          : <span className="jelly-compare-tray-hint">{word("compare.oneMore")}</span>}
      </div>
    </div>
  </section>;
}

/**
 * The compare page: products side by side with price, brand, stock and every specification, rows that differ marked,
 * and a switch to show only the differences.
 */
export function ComparePageView({ items, max, shopHref, onRemove }: { items: CompareItem[]; max: number; shopHref: string; onRemove(id: string): void }) {
  const word = useWords();
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const rows = compareRows(items, word);
  const shown = onlyDifferences ? rows.filter((row) => row.differs) : rows;
  return <main className="jelly-section jelly-compare-page">
    <div className="jelly-container">
      <header className="jelly-compare-head">
        <h1>{word("compare.title")}</h1>
        {items.length > 1 && <label className="jelly-compare-differences">
          <input type="checkbox" checked={onlyDifferences} onChange={(event) => setOnlyDifferences(event.target.checked)} />
          <span>{word("compare.differences")}</span>
        </label>}
      </header>
      {items.length === 0
        ? <div className="jelly-empty-state"><p>{word("compare.empty", { count: max })}</p><a className="jelly-button" href={shopHref}>{word("compare.browse")}</a></div>
        : <div className="jelly-compare-scroll" tabIndex={0} role="region" aria-label={word("compare.table")}>
          <table className="jelly-compare-table" style={{ "--jelly-compare-columns": items.length } as CSSProperties}>
            <caption className="jelly-visually-hidden">{word("compare.caption", { names: items.map((item) => item.name).join(", ") })}</caption>
            <thead>
              <tr>
                <td />
                {items.map((item) => <th key={item.id} scope="col">
                  <a href={item.href}>
                    {item.imageUrl ? <img src={item.imageUrl} alt="" /> : null}
                    <span>{item.name}</span>
                  </a>
                  <button type="button" className="jelly-compare-remove" onClick={() => onRemove(item.id)}>{word("compare.remove")}<span className="jelly-visually-hidden"> {item.name}</span></button>
                </th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => <tr key={row.label} data-differs={row.differs ? "true" : undefined}>
                <th scope="row">{row.label}{row.differs && <span className="jelly-visually-hidden"> {word("compare.differs")}</span>}</th>
                {row.values.map((value, index) => <td key={items[index]!.id}>{value}</td>)}
              </tr>)}
              {!shown.length && <tr><td colSpan={items.length + 1}>{word("compare.same")}</td></tr>}
            </tbody>
          </table>
        </div>}
      {items.length === 1 && <p className="jelly-compare-hint">{word("compare.another")}</p>}
    </div>
  </main>;
}
