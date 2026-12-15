"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Banknote, Camera, Check, CircleAlert, Download, FileText, Layers, PencilLine, SlidersHorizontal, Tag, Truck } from "lucide-react";
import { DigitalProductSettings } from "@/features/commerce/components/digital-product-settings";
import { formatMoney, majorToMinor, type Currency } from "@/lib/domain";
import { productReadiness } from "../readiness";
import type { ProductBuilderState } from "../use-product-builder";
import { versionsSentence } from "./option-presets";
import type { GuidedStep } from "./steps";

type Props = {
  b: ProductBuilderState;
  onChange: (step: GuidedStep) => void;
  onExtras: () => void;
};

/** A card for one part of a saved product: what it is now, and a Change button. */
function SummaryCard({ icon: Icon, title, onChange, children, action = "Change", tone }: { icon: LucideIcon; title: string; onChange: () => void; children: ReactNode; action?: string; tone?: "warn" }) {
  return (
    <section className={`gp-sum-card ${tone === "warn" ? "is-warn" : ""}`} aria-label={title}>
      <span className="gp-sum-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.8} /></span>
      <div className="gp-sum-body">
        <h2>{title}</h2>
        <div className="gp-sum-value">{children}</div>
      </div>
      <button type="button" className="gp-button is-small" onClick={onChange} aria-label={`${action} ${title.toLowerCase()}`}><PencilLine size={15} aria-hidden="true" />{action}</button>
    </section>
  );
}

const plain = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
};

/** The page for a saved product: every part at a glance, each with its own Change button. */
export function ProductSummary({ b, onChange, onExtras }: Props) {
  const { draft, combinations, currency } = b;
  const money = (minor: number) => formatMoney(minor, currency as Currency);
  const priceMinor = majorToMinor(draft.price);
  const wasMinor = majorToMinor(draft.compareAtPrice);
  const onSale = draft.compareAtPrice.trim() !== "" && wasMinor > priceMinor;
  const photos = draft.media ?? [];
  const readiness = productReadiness(draft);
  const sentence = versionsSentence(draft.options);
  const tracked = draft.variants.filter((variant) => variant.trackInventory !== false && variant.sellable !== false);
  const totalStock = tracked.reduce((sum, variant) => sum + (Number.isFinite(variant.stock) && variant.stock < 1e9 ? variant.stock : 0), 0);
  const stock = /^\d{1,9}$/.test(draft.stock.trim()) ? Number(draft.stock.trim()) : 0;
  const collections = draft.collectionIds?.length ?? 0;
  const tags = draft.tags?.length ?? 0;
  const extras = [
    collections > 0 && `${collections} ${collections === 1 ? "collection" : "collections"}`,
    tags > 0 && `${tags} ${tags === 1 ? "tag" : "tags"}`,
    (draft.personalisation?.length ?? 0) > 0 && "personalisation",
    draft.quantityRule && "order limits",
    (draft.seoTitle || draft.seoDescription) && "search listing",
  ].filter(Boolean) as string[];

  return (
    <div className="gp-summary">
      <div className="gp-sum-main">
        <SummaryCard icon={Tag} title="Basics" onChange={() => onChange("basics")}>
          <strong>{draft.title || "No name yet"}</strong>
          <span className="gp-hint">{draft.physical ? "Something you post" : "A download"} · {b.category?.label ?? "No category"}</span>
        </SummaryCard>

        <SummaryCard icon={Camera} title="Photos" onChange={() => onChange("photos")} tone={photos.length === 0 ? "warn" : undefined}>
          {photos.length === 0
            ? <span className="gp-hint">No photos yet. Products with photos sell better.</span>
            : <>
              <ul className="gp-sum-photos" aria-label="First photos">
                {photos.slice(0, 5).map((photo, index) => (
                  <li key={photo.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt={photo.altText || `Photo ${index + 1}`} />
                  </li>
                ))}
                {photos.length > 5 && <li className="gp-sum-more" aria-hidden="true">+{photos.length - 5}</li>}
              </ul>
              <span className="gp-hint">{photos.length} {photos.length === 1 ? "photo" : "photos"}</span>
            </>}
        </SummaryCard>

        <SummaryCard icon={FileText} title="Description" onChange={() => onChange("description")} tone={draft.description.trim() ? undefined : "warn"}>
          {draft.description.trim() ? <span>{plain(draft.description, 160)}</span> : <span className="gp-hint">No description yet.</span>}
        </SummaryCard>

        <SummaryCard icon={Banknote} title="Price" onChange={() => onChange("price")}>
          <strong className="gp-sum-price">{Number.isFinite(priceMinor) && priceMinor > 0 ? money(priceMinor) : "No price yet"}{onSale && <s>{money(wasMinor)}</s>}</strong>
          {combinations && <span className="gp-hint">The starting price. Each version can have its own.</span>}
        </SummaryCard>

        <SummaryCard icon={Layers} title="Sizes and colours" onChange={() => onChange("choices")} action={draft.options.length === 0 ? "Add" : "Change"}>
          {draft.options.length === 0
            ? <span className="gp-hint">None. It comes in one version.</span>
            : <>
              <strong>{draft.options.map((option) => option.name.trim() || "Unnamed").join(", ")}</strong>
              {sentence && <span className="gp-hint">{sentence}</span>}
            </>}
        </SummaryCard>

        {draft.physical
          ? (
            <SummaryCard icon={Truck} title="Stock" onChange={() => onChange(combinations ? "choices" : "stock")}>
              {combinations
                ? <><strong>{totalStock} in stock</strong><span className="gp-hint">Counted across {tracked.length} {tracked.length === 1 ? "version" : "versions"}</span></>
                : draft.trackInventory === false
                  ? <span>Stock is not counted. Always available.</span>
                  : <><strong>{stock} in stock</strong>{stock === 0 && <span className="gp-hint">Shoppers can&apos;t buy it while this is 0.</span>}</>}
            </SummaryCard>
          )
          : (
            <section className="gp-sum-card gp-sum-file" aria-label="Download file">
              <span className="gp-sum-icon" aria-hidden="true"><Download size={20} strokeWidth={1.8} /></span>
              <div className="gp-sum-body"><h2>Download file</h2></div>
              {b.productId && <div className="gp-sum-file-body"><DigitalProductSettings productId={b.productId} /></div>}
            </section>
          )}

        <SummaryCard icon={SlidersHorizontal} title="Extras" onChange={onExtras} action="Open">
          {extras.length > 0 ? <span>{extras.join(", ")}</span> : <span className="gp-hint">Collections, tags, search listing, personalisation.</span>}
        </SummaryCard>
      </div>

      <aside className="gp-sum-side" aria-label="Product status">
        <div className="gp-card">
          <strong className="gp-card-title">{readiness.ready ? <Check size={18} aria-hidden="true" className="gp-ok" /> : <CircleAlert size={18} aria-hidden="true" className="gp-warn" />}{readiness.summary}</strong>
          <ul className="gp-checks">{readiness.items.map((item) => <li key={item.id} className={item.done ? "is-done" : item.essential ? "is-missing" : ""}>{item.done ? <Check size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}<span>{item.done ? item.label : item.hint}</span></li>)}</ul>
        </div>
      </aside>
    </div>
  );
}
