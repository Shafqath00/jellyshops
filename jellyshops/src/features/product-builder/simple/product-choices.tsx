"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { majorToMinor, type ProductOption, type ProductVariant } from "@/lib/domain";
import { MAX_VARIANT_AXES } from "@/lib/product-builder";
import { newChoice, newValue, withAddedValues, withoutValue } from "../choices";
import { versionParts } from "../guided/option-presets";
import { QUICK_CHOICES, choiceKind, inQuickOrder } from "./add-product-model";

const sameLabel = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plural = { size: "Sizes", colour: "Colours" };

/** A size or colour choice with the first values already picked. */
export function startChoice(kind: "size" | "colour", position: number, picked: string[]): ProductOption {
  const base = { ...newChoice(position, "variant"), name: kind === "size" ? "Size" : "Colour", display: kind === "size" ? "buttons" as const : "color" as const };
  return { ...base, values: QUICK_CHOICES[kind].filter((item) => picked.includes(item.label)).map((item, index) => ({ ...newValue(item.label, index), ...(item.color ? { color: item.color } : {}) })) };
}

type Props = {
  options: ProductOption[];
  variants: ProductVariant[];
  /** False when stock is not counted (or the product is a download). */
  counted: boolean;
  priceText: string;
  priceMinor: number;
  onChange: (options: ProductOption[]) => void;
  onStock: (variantId: string, stock: number) => void;
  onFocus: () => void;
  /** A saved product lists its versions with a price each; a new one only asks for the stock. */
  list?: ReactNode;
  money?: (minor: number) => string;
};

/** Sizes and colours as things to tap, and one row per version for its stock. */
export function ProductChoices({ options, variants, counted, priceText, priceMinor, onChange, onStock, onFocus, list, money }: Props) {
  const has = (kind: "size" | "colour") => options.some((option) => choiceKind(option) === kind);
  const place = (list: ProductOption[]) => list.map((option, position) => ({ ...option, position }));
  const full = options.filter((option) => option.type === "variant").length >= MAX_VARIANT_AXES;
  const samePrice = variants.every((variant) => variant.priceMinor === priceMinor);
  return (
    <div className="ap-stack" onFocus={onFocus}>
      {options.map((option) => <ChoiceGroup key={option.id} option={option} money={money} removable={options.length > 1}
        onChange={(next) => onChange(options.map((item) => item.id === next.id ? next : item))}
        onRemove={() => onChange(place(options.filter((item) => item.id !== option.id)))} />)}
      {!full && <div className="ap-chips">
        {(["size", "colour"] as const).filter((kind) => !has(kind)).map((kind) => <button key={kind} type="button" className="ap-chip" onClick={() => onChange([...options, startChoice(kind, options.length, kind === "size" ? ["Small", "Large"] : ["Blue"])])}><Plus size={16} aria-hidden="true" />{plural[kind]} too</button>)}
        <button type="button" className="ap-chip" onClick={() => onChange([...options, newChoice(options.length, "variant")])}><Plus size={16} aria-hidden="true" />Something else</button>
      </div>}
      {variants.length > 0 && list}
      {variants.length > 0 && !list && counted && (
        <table className="ap-versions">
          <thead><tr><th scope="col">{variants.length} {variants.length === 1 ? "version" : "versions"}</th><th scope="col">In stock</th></tr></thead>
          <tbody>{variants.map((variant) => {
            const name = versionParts(options, variant).join(", ") || variant.name;
            return <tr key={Object.values(variant.options ?? {}).join("|") || variant.id}><th scope="row">{name}</th><td><StockBox label={`Stock for ${name}`} stock={variant.stock} onCommit={(stock) => onStock(variant.id, stock)} /></td></tr>;
          })}</tbody>
        </table>
      )}
      {variants.length > 0 && !list && <p className="ap-hint">{!Number.isFinite(majorToMinor(priceText)) ? "They all cost the price you set above." : samePrice ? "They all cost the same." : "Some of these have their own price."} You can change the price of one later.</p>}
    </div>
  );
}

function ChoiceGroup({ option, money, removable, onChange, onRemove }: { option: ProductOption; money?: (minor: number) => string; removable: boolean; onChange: (option: ProductOption) => void; onRemove: () => void }) {
  const [text, setText] = useState("");
  const kind = choiceKind(option);
  const [named, setNamed] = useState(Boolean(option.name));
  const title = kind ? plural[kind] : option.name.trim() || "Your own choice";
  const one = kind ?? (option.name.trim().toLowerCase() || "option");
  // A bed's Single and King have nothing to do with Small and Large, so those are only offered beside their own kind.
  const [offerQuick] = useState(() => !money || !option.values.length || Boolean(kind && option.values.some((value) => QUICK_CHOICES[kind].some((item) => sameLabel(item.label, value.label)))));
  const suggest = kind && named && offerQuick ? QUICK_CHOICES[kind] : [];
  const quick = kind && named ? QUICK_CHOICES[kind].filter((item) => !option.values.some((value) => sameLabel(value.label, item.label))) : [];
  const id = `ap-choice-${option.id}`;

  const addQuick = (item: { label: string; color?: string }) => onChange(inQuickOrder({ ...option, values: [...option.values, { ...newValue(item.label, option.values.length), ...(item.color ? { color: item.color } : {}) }] }));
  function addTyped() { if (!text.trim()) return; onChange(inQuickOrder(withAddedValues(option, text))); setText(""); }
  /** The pills in a steady order, picked or not, so nothing jumps when one is tapped. */
  const pills = [
    ...suggest.map((item) => ({ ...item, value: option.values.find((value) => sameLabel(value.label, item.label)) })),
    ...option.values.filter((value) => !suggest.some((item) => sameLabel(item.label, value.label))).map((value) => ({ label: value.label, color: value.color, value })),
  ];
  return (
    <div role="group" aria-labelledby={`${id}-title`} className="ap-choice">
      <div className="ap-choice-head">
        <span id={`${id}-title`} className="ap-label">{title}</span>
        {removable && <button type="button" className="ap-text-button" aria-label={`Remove ${title.toLowerCase()}`} onClick={onRemove}><Trash2 size={14} aria-hidden="true" />Remove</button>}
      </div>
      {(!named || (!kind && !money)) && <div className="ap-field"><label htmlFor={`${id}-name`} className="ap-label is-light">What do shoppers choose?</label>
        <input id={`${id}-name`} className="ap-input is-medium" value={option.name} placeholder="Scent" onBlur={() => setNamed(Boolean(option.name.trim()))} onChange={(event) => onChange({ ...option, name: event.target.value })} /></div>}
      {pills.length > 0 && <div className="ap-pills">{pills.map((pill) => {
        const on = Boolean(pill.value);
        const last = on && option.values.length === 1;
        return <button key={pill.label.toLowerCase()} type="button" className="ap-pill" aria-pressed={on} aria-disabled={last || undefined} title={last ? "Keep at least one" : undefined}
          onClick={() => { if (last) return; if (pill.value) onChange(withoutValue(option, pill.value.id)); else addQuick(pill); }}>
          {option.display === "color" && pill.color && <span className="ap-dot" style={{ background: pill.color }} aria-hidden="true" />}{pill.label}{money && pill.value?.priceAdjustmentMinor ? ` +${money(pill.value.priceAdjustmentMinor)}` : ""}</button>;
      })}</div>}
      <div className="ap-add-row">
        <label htmlFor={`${id}-add`} className="ap-sr">{quick.length || option.values.length ? `Another ${one}` : `Add a ${one}`}</label>
        <input id={`${id}-add`} className="ap-input is-medium" value={text} placeholder={kind === "size" ? "Another size, like 350 ml" : kind === "colour" ? "Another colour" : "Lavender, Rose"} onChange={(event) => setText(event.target.value)}
          onBlur={addTyped} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addTyped(); } }} />
        <button type="button" className="ap-button" disabled={!text.trim()} onClick={addTyped}>Add</button>
      </div>
    </div>
  );
}

export function StockBox({ label, stock, onCommit }: { label: string; stock: number; onCommit: (stock: number) => void }) {
  const [text, setText] = useState(String(stock));
  const [seen, setSeen] = useState(stock);
  if (seen !== stock) { setSeen(stock); if (Number(text) !== stock) setText(String(stock)); }
  const wrong = text.trim() !== "" && !/^\d{1,9}$/.test(text.trim());
  return <input aria-label={label} inputMode="numeric" className="ap-input is-small" value={text} aria-invalid={wrong || undefined}
    onBlur={() => { if (wrong || !text.trim()) setText(String(stock)); }}
    onChange={(event) => { setText(event.target.value); if (/^\d{1,9}$/.test(event.target.value.trim())) onCommit(Number(event.target.value)); }} />;
}
