"use client";

import { useState } from "react";
import { ChevronDown, ImageIcon, Wand2 } from "lucide-react";
import type { ProductMediaLike } from "@jelly/storefront-schema";
import { type ProductOption, type ProductVariant } from "@/lib/domain";
import { applyBulk, type BulkScope } from "../bulk";
import { isUnlimitedStock } from "../draft";
import type { InputContext } from "../metafields/metafield-input";
import type { ProductMetafields } from "../metafields/use-product-metafields";
import { VariantDetails } from "../sections/variant-details";
import { MoneyBox } from "./guided-options";
import { groupVersions, versionParts } from "./option-presets";

type Props = {
  options: ProductOption[];
  variants: ProductVariant[];
  currency: string;
  photos: ProductMediaLike[];
  physical: boolean;
  custom?: ProductMetafields;
  customContext?: InputContext;
  onChange: (variants: ProductVariant[]) => void;
};

/** Price, stock and selling for every version, as simple rows. The rarer details open under each row. */
export function GuidedVersions({ options, variants, currency, photos, physical, custom, customContext, onChange }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const groups = groupVersions(options, variants);
  const patch = (id: string, change: Partial<ProductVariant>) => onChange(variants.map((variant) => variant.id === id ? { ...variant, ...change } : variant));
  const selling = variants.filter((variant) => variant.sellable !== false).length;

  if (variants.length === 0) return null;
  return (
    <section id="pb-variant-list" className="gp-versions gp-rise" aria-labelledby="gp-versions-title" tabIndex={-1}>
      <div className="gp-versions-head">
        <div>
          <h2 id="gp-versions-title">Price and stock for each version</h2>
          <p className="gp-hint">Shoppers pick one of these. {selling < variants.length ? `${selling} of ${variants.length} on sale.` : "Switch one off to stop selling it."}</p>
        </div>
      </div>

      <SetForAll options={options} variants={variants} onChange={onChange} />

      <div className="gp-version-table" role="table" aria-label="Versions">
        <div className="gp-version-row is-head" role="row">
          <span role="columnheader">Version</span>
          <span role="columnheader">Price</span>
          <span role="columnheader">{physical ? "Stock" : "Limit"}</span>
          <span role="columnheader">On sale</span>
          <span role="columnheader"><span className="gp-sr">More</span></span>
        </div>
        {groups.map((group) => (
          <div key={group.label ?? "all"} role="rowgroup" className="gp-version-group">
            {group.label && <div className="gp-version-group-label" role="row"><span role="rowheader">{group.label}</span><span className="gp-hint">{group.variants.length} {group.variants.length === 1 ? "version" : "versions"}</span></div>}
            {group.variants.map((variant) => {
              const parts = versionParts(options, variant);
              const label = parts.join(" / ") || variant.name;
              const photo = photos.find((item) => item.id === variant.mediaId);
              const open = openId === variant.id;
              const off = variant.sellable === false;
              const tracked = variant.trackInventory !== false && !isUnlimitedStock(variant.stock);
              return (
                <div key={variant.id} className={`gp-version ${off ? "is-off" : ""} ${open ? "is-open" : ""}`}>
                  <div className="gp-version-row" role="row">
                    <span role="cell" className="gp-version-name">
                      <button type="button" className="gp-version-photo" aria-label={`Photo for ${label}`} onClick={() => setOpenId(variant.id)}>
                        {photo
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={photo.url} alt="" />
                          : <ImageIcon size={16} aria-hidden="true" />}
                      </button>
                      <span>
                        <strong>{group.label ? parts.slice(1).join(" / ") || label : label}</strong>
                        {off && <span className="gp-tag">Not on sale</span>}
                      </span>
                    </span>
                    <span role="cell" data-label="Price">
                      <MoneyBox id={`gp-price-${variant.id}`} label={`Price for ${label}`} currency={currency} minor={variant.priceMinor} onCommit={(priceMinor) => patch(variant.id, { priceMinor })} />
                    </span>
                    <span role="cell" data-label={physical ? "Stock" : "Limit"}>
                      {tracked
                        ? <StockBox label={`Stock for ${label}`} stock={variant.stock} onCommit={(stock) => patch(variant.id, { stock })} />
                        : <button type="button" className="gp-link is-small" onClick={() => patch(variant.id, { trackInventory: true, stock: 0 })}>Not counted</button>}
                    </span>
                    <span role="cell" data-label="On sale">
                      <button type="button" role="switch" aria-checked={!off} aria-label={`Sell ${label}`} className="gp-switch is-small" onClick={() => patch(variant.id, { sellable: off ? true : false })}><span /></button>
                    </span>
                    <span role="cell">
                      <button type="button" className="gp-icon-button" aria-expanded={open} aria-controls={`gp-version-more-${variant.id}`} aria-label={`${open ? "Hide" : "More"} for ${label}`} onClick={() => setOpenId(open ? null : variant.id)}>
                        <ChevronDown size={18} className="gp-chevron" />
                      </button>
                    </span>
                  </div>
                  {open && (
                    <div id={`gp-version-more-${variant.id}`} className="gp-version-more gp-fade">
                      <div className="gp-version-more-grid">
                        <div className="gp-field">
                          <label className="gp-label" htmlFor={`gp-compare-${variant.id}`}>Original price</label>
                          <MoneyBox id={`gp-compare-${variant.id}`} currency={currency} placeholder="Optional" minor={variant.compareAtPriceMinor}
                            invalid={variant.compareAtPriceMinor != null && variant.compareAtPriceMinor > 0 && variant.compareAtPriceMinor <= variant.priceMinor}
                            onCommit={(minor) => patch(variant.id, { compareAtPriceMinor: minor > 0 ? minor : undefined })} />
                          <span className="gp-hint">Shown crossed out. Must be higher than the price.</span>
                        </div>
                        <div className="gp-field">
                          <label className="gp-label" htmlFor={`gp-sku-${variant.id}`}>Stock code (SKU)</label>
                          <input id={`gp-sku-${variant.id}`} className="gp-input" value={variant.sku} placeholder="Optional" onChange={(event) => patch(variant.id, { sku: event.target.value })} />
                        </div>
                      </div>
                      {physical && (
                        <label className="gp-check-row">
                          <input type="checkbox" checked={variant.trackInventory === false} onChange={(event) => patch(variant.id, { trackInventory: !event.target.checked, ...(!event.target.checked && variant.stock >= Number.MAX_SAFE_INTEGER ? { stock: 0 } : {}) })} />
                          Don&apos;t count stock for this version (made to order, always available)
                        </label>
                      )}
                      <VariantDetails variant={variant} photos={photos} physical={physical} currency={currency} custom={custom} customContext={customContext} compact onPatch={(change) => patch(variant.id, change)} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function StockBox({ label, stock, onCommit }: { label: string; stock: number; onCommit: (stock: number) => void }) {
  const [text, setText] = useState(String(stock));
  const [seen, setSeen] = useState(stock);
  if (seen !== stock && Number(text) !== stock) { setSeen(stock); setText(String(stock)); }
  const invalid = text.trim() !== "" && !/^\d{1,9}$/.test(text.trim());
  return (
    <input aria-label={label} inputMode="numeric" className="gp-input is-small is-stock" aria-invalid={invalid || undefined} value={text}
      onChange={(event) => { setText(event.target.value); if (/^\d{1,9}$/.test(event.target.value.trim())) { const next = Number(event.target.value); setSeen(next); onCommit(next); } }} />
  );
}

/** One quick tool: give many versions the same price or stock. */
function SetForAll({ options, variants, onChange }: { options: ProductOption[]; variants: ProductVariant[]; onChange: (variants: ProductVariant[]) => void }) {
  const [scopeKey, setScopeKey] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const axes = options.filter((option) => option.type === "variant" && option.values.length > 0);
  const [optionId, valueId] = scopeKey.split("|");
  const scope: BulkScope = optionId && valueId ? { optionId, valueId } : null;
  const scopeName = scope ? `every ${axes.find((option) => option.id === optionId)?.values.find((value) => value.id === valueId)?.label} version` : "every version";

  function run(field: "price" | "stock", value: string) {
    const result = applyBulk(variants, scope, field, value);
    if ("error" in result) { setMessage({ text: result.error, error: true }); return; }
    onChange(result.variants);
    setMessage({ text: `${field === "price" ? "Price" : "Stock"} set for ${scopeName}.`, error: false });
    if (field === "price") setPrice(""); else setStock("");
  }

  if (variants.length < 2) return null;
  return (
    <div className="gp-set-all">
      <span className="gp-set-all-title"><Wand2 size={16} aria-hidden="true" className="gp-accent" />Set the same for</span>
      <select aria-label="Which versions" className="gp-input is-small" value={scopeKey} onChange={(event) => setScopeKey(event.target.value)}>
        <option value="">All versions</option>
        {axes.map((option) => option.values.map((value) => <option key={`${option.id}|${value.id}`} value={`${option.id}|${value.id}`}>Only {value.label}</option>))}
      </select>
      <form className="gp-set-all-field" onSubmit={(event) => { event.preventDefault(); run("price", price); }}>
        <input aria-label="Price for these versions" inputMode="decimal" className="gp-input is-small" placeholder="Price" value={price} onChange={(event) => setPrice(event.target.value)} />
        <button type="submit" className="gp-button is-small" disabled={!price.trim()}>Apply</button>
      </form>
      <form className="gp-set-all-field" onSubmit={(event) => { event.preventDefault(); run("stock", stock); }}>
        <input aria-label="Stock for these versions" inputMode="numeric" className="gp-input is-small" placeholder="Stock" value={stock} onChange={(event) => setStock(event.target.value)} />
        <button type="submit" className="gp-button is-small" disabled={!stock.trim()}>Apply</button>
      </form>
      {message && <p role={message.error ? "alert" : "status"} className={message.error ? "gp-error" : "gp-hint gp-ok"}>{message.text}</p>}
    </div>
  );
}

