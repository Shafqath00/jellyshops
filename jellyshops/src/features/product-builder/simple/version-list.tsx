"use client";

import { ChevronDown, ListChecks } from "lucide-react";
import { useState } from "react";
import type { ProductMediaLike } from "@jelly/storefront-schema";
import { majorToMinor, minorToMajor, type ProductOption, type ProductVariant } from "@/lib/domain";
import { createVariantCombinationKey } from "@/lib/product-variants";
import { applyBulk, type BulkScope } from "../bulk";
import { currencySymbol } from "../guided/guided-options";
import { versionParts } from "../guided/option-presets";
import type { InputContext } from "../metafields/metafield-input";
import type { ProductMetafields } from "../metafields/use-product-metafields";
import { VariantDetails } from "../sections/variant-details";
import { cleanMoney } from "./add-product-model";
import { StockBox } from "./product-choices";
import { isCounted } from "./saved-product";

type Props = {
  options: ProductOption[];
  variants: ProductVariant[];
  photos: ProductMediaLike[];
  physical: boolean;
  currency: string;
  custom?: ProductMetafields;
  customContext?: InputContext;
  onChange: (update: (variants: ProductVariant[]) => ProductVariant[]) => void;
};

const keyOf = (variant: ProductVariant) => createVariantCombinationKey(variant.options ?? {});

/** Every size and colour of a saved product: its price and stock at a glance, everything else one tap away. */
export function VersionList({ options, variants, photos, physical, currency, custom, customContext, onChange }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const showStock = physical || variants.some(isCounted);
  return (
    <div className="ap-stack is-close">
      <ul className="ap-version-list" aria-label={`${variants.length} ${variants.length === 1 ? "version" : "versions"}`}>
        {variants.map((variant) => {
          const key = keyOf(variant), name = versionParts(options, variant).join(", ") || variant.name;
          const patch = (change: Partial<ProductVariant>) => onChange((all) => all.map((item) => keyOf(item) === key ? { ...item, ...change } : item));
          const opened = open === key, more = `ap-version-${variant.id}`;
          return (
            <li key={key}>
              <div className="ap-version">
                <span className="ap-version-name"><strong>{name}</strong>{variant.sellable === false && <span>Not for sale</span>}</span>
                <span className="ap-version-field"><span aria-hidden="true">Price</span><MoneyInput label={`Price for ${name}`} currency={currency} minor={variant.priceMinor} onCommit={(minor) => patch({ priceMinor: minor ?? 0 })} /></span>
                {showStock && <span className="ap-version-field"><span aria-hidden="true">In stock</span>{isCounted(variant)
                  ? <StockBox label={`Stock for ${name}`} stock={variant.stock} onCommit={(stock) => patch({ stock })} />
                  : <span className="ap-hint">Not counted</span>}</span>}
                <button type="button" className="ap-text-button ap-version-more" aria-expanded={opened} aria-controls={more} aria-label={`More for ${name}`} onClick={() => setOpen(opened ? null : key)}>More<ChevronDown size={16} aria-hidden="true" /></button>
              </div>
              {opened && (
                <div id={more} role="group" aria-label={`More for ${name}`} className="ap-version-body ap-embed">
                  <div className="ap-pair">
                    <div className="ap-field"><span className="ap-label">Price before a sale</span><MoneyInput label={`Price before a sale for ${name}`} currency={currency} minor={variant.compareAtPriceMinor} optional onCommit={(minor) => patch({ compareAtPriceMinor: minor || undefined })} />
                      {variant.compareAtPriceMinor != null && variant.compareAtPriceMinor <= variant.priceMinor && <p role="alert" className="ap-error">This should be higher than the price.</p>}</div>
                    <div className="ap-field"><label htmlFor={`${more}-sku`} className="ap-label">Stock code (SKU)</label><input id={`${more}-sku`} className="ap-input" value={variant.sku} onChange={(event) => patch({ sku: event.target.value })} /></div>
                  </div>
                  <label className="ap-tick"><input type="checkbox" checked={variant.sellable !== false} onChange={(event) => patch({ sellable: event.target.checked })} />Sell this version</label>
                  {physical && <label className="ap-tick"><input type="checkbox" checked={!isCounted(variant)} onChange={(event) => patch(event.target.checked ? { trackInventory: false } : { trackInventory: true, ...(isCounted({ ...variant, trackInventory: true }) ? {} : { stock: 0 }) })} />Don’t count stock for this version</label>}
                  <VariantDetails compact variant={variant} photos={photos} physical={physical} currency={currency} custom={custom} customContext={customContext} onPatch={patch} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {variants.length > 1 && <SetMany options={options} variants={variants} currency={currency} showStock={showStock} onChange={onChange} />}
    </div>
  );
}

/** One price or stock number for many versions at once. */
function SetMany({ options, variants, currency, showStock, onChange }: Pick<Props, "options" | "variants" | "currency" | "onChange"> & { showStock: boolean }) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<"price" | "stock">("price");
  const [which, setWhich] = useState("");
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ text: string; wrong: boolean } | null>(null);
  const axes = options.filter((option) => option.type === "variant" && option.values.length > 0);
  if (!open) return <div className="ap-chips"><button type="button" className="ap-chip" onClick={() => setOpen(true)}><ListChecks size={16} aria-hidden="true" />Change several at once</button></div>;
  function apply() {
    const [optionId, valueId] = which.split("|");
    const scope: BulkScope = optionId && valueId ? { optionId, valueId } : null;
    const tried = applyBulk(variants, scope, field, text);
    if ("error" in tried) { setResult({ text: field === "price" ? "Use a number, like 12.00." : tried.error, wrong: true }); return; }
    onChange((all) => { const next = applyBulk(all, scope, field, text); return "error" in next ? all : next.variants; });
    const label = axes.find((axis) => axis.id === optionId)?.values.find((value) => value.id === valueId)?.label;
    setResult({ text: `${field === "price" ? "Price" : "Stock"} changed for ${label ? `every ${label}` : "all versions"}.`, wrong: false }); setText("");
  }
  return (
    <div role="group" aria-label="Change several at once" className="ap-stack is-close">
      <div className="ap-row">
        <div className="ap-field"><label htmlFor="ap-many-field" className="ap-label">Change</label><select id="ap-many-field" className="ap-input" value={field} onChange={(event) => { setField(event.target.value as "price" | "stock"); setResult(null); }}><option value="price">Price</option>{showStock && <option value="stock">Stock</option>}</select></div>
        <div className="ap-field"><label htmlFor="ap-many-which" className="ap-label">For</label><select id="ap-many-which" className="ap-input" value={which} onChange={(event) => { setWhich(event.target.value); setResult(null); }}><option value="">All versions</option>{axes.flatMap((axis) => axis.values.map((value) => <option key={`${axis.id}|${value.id}`} value={`${axis.id}|${value.id}`}>Every {value.label}</option>))}</select></div>
        <div className="ap-field"><label htmlFor="ap-many-value" className="ap-label">{field === "price" ? `New price (${currencySymbol(currency)})` : "New stock"}</label><input id="ap-many-value" className="ap-input is-small" inputMode={field === "price" ? "decimal" : "numeric"} value={text} onChange={(event) => setText(field === "price" ? cleanMoney(event.target.value) : event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); apply(); } }} /></div>
        <button type="button" className="ap-button" disabled={!text.trim()} onClick={apply}>Change</button>
      </div>
      {result && <p role={result.wrong ? "alert" : "status"} className={result.wrong ? "ap-error" : "ap-hint"}>{result.text}</p>}
    </div>
  );
}

/** An amount of money. What is typed stays as typed; only a usable amount is passed on, and an unusable one is put back on leaving. */
function MoneyInput({ label, currency, minor, optional = false, onCommit }: { label: string; currency: string; minor: number | undefined; optional?: boolean; onCommit: (minor: number | undefined) => void }) {
  const show = (value: number | undefined) => value == null ? "" : minorToMajor(value);
  const [text, setText] = useState(show(minor));
  const [seen, setSeen] = useState(minor);
  if (seen !== minor) { setSeen(minor); if (majorToMinor(text) !== minor) setText(show(minor)); }
  const value = majorToMinor(text), usable = text.trim() !== "" && Number.isFinite(value) && value >= 0;
  const wrong = text.trim() === "" ? !optional : !usable;
  return (
    <span className="ap-money"><span aria-hidden="true">{currencySymbol(currency)}</span>
      <input aria-label={label} className="ap-input" inputMode="decimal" placeholder="0.00" value={text} aria-invalid={wrong || undefined}
        onBlur={() => { if (wrong) setText(show(minor)); }}
        onChange={(event) => { const next = cleanMoney(event.target.value), amount = majorToMinor(next); setText(next); if (!next.trim()) { if (optional) onCommit(undefined); } else if (Number.isFinite(amount) && amount >= 0) onCommit(amount); }} /></span>
  );
}
