"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useAdminCatalog, type CollectionRow } from "@/features/admin/api/catalog-api";
import type { DraftErrors, ProductDraft } from "../draft";
import { WEIGHT_UNITS, type WeightUnit } from "../shipping";
import { specLine, withSpecLine, type TipId } from "./add-product-model";

export type ExtraId = "collection" | "weight" | "sku" | "care" | "message" | "google";
const EXTRAS: Array<{ id: ExtraId; label: string }> = [
  { id: "collection", label: "Collection" }, { id: "weight", label: "Weight" }, { id: "sku", label: "Stock code (SKU)" },
  { id: "care", label: "Materials and care" }, { id: "message", label: "Name or message" }, { id: "google", label: "How it looks on Google" },
];
/** Extras made of more than one field; the others are named by their own label. */
const GROUPED: ExtraId[] = ["collection", "care", "google"];
const FIRST_FIELD: Record<ExtraId, string> = { collection: "ap-collections", weight: "pb-weight", sku: "pb-sku", care: "ap-material", message: "ap-message", google: "ap-google-title" };

/** Extras that already hold something, so a product carried on from earlier shows what it has. */
export function filledExtras(draft: ProductDraft): ExtraId[] {
  return EXTRAS.filter(({ id }) => id === "collection" ? draft.collectionIds?.length : id === "weight" ? draft.shipping.weight : id === "sku" ? draft.sku
    : id === "care" ? draft.specificationsText?.trim() : id === "message" ? draft.personalisation?.length : draft.seoTitle || draft.seoDescription).map(({ id }) => id);
}

type Props = {
  draft: ProductDraft;
  errors: DraftErrors;
  open: ExtraId[];
  hasVersions: boolean;
  /** Extras kept somewhere else on this page. */
  hidden?: ExtraId[];
  onOpen: (id: ExtraId) => void;
  onChange: <K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => void;
  onWeight: (shipping: ProductDraft["shipping"]) => void;
  onTip: (tip: TipId) => void;
};

/** The things that can wait: a button each, which turns into its field. */
export function ProductExtras({ draft, errors, open, hasVersions, hidden = [], onOpen, onChange, onWeight, onTip }: Props) {
  // Each version has its own code, set later; a download has no weight.
  const offered = EXTRAS.filter(({ id }) => !hidden.includes(id) && !(id === "sku" && hasVersions) && !(id === "weight" && !draft.physical));
  const field = draft.personalisation?.[0];
  function show(id: ExtraId) {
    onOpen(id); onTip(id);
    window.requestAnimationFrame(() => document.getElementById(FIRST_FIELD[id])?.focus());
  }
  const body: Record<ExtraId, React.ReactNode> = {
    collection: <CollectionChoice chosen={draft.collectionIds ?? []} onChange={(ids) => onChange("collectionIds", ids)} />,
    weight: <div className="ap-field"><label htmlFor="pb-weight" className="ap-label">Weight</label>
      <div className="ap-row-tight">
        <input id="pb-weight" inputMode="decimal" className="ap-input is-price" placeholder="0.35" value={draft.shipping.weight} aria-invalid={Boolean(errors.weight) || undefined} aria-describedby={errors.weight ? "pb-weight-error" : undefined} onChange={(event) => onWeight({ ...draft.shipping, weight: event.target.value })} />
        <select aria-label="Weight unit" className="ap-input is-unit" value={draft.shipping.weightUnit} onChange={(event) => onWeight({ ...draft.shipping, weightUnit: event.target.value as WeightUnit })}>{WEIGHT_UNITS.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}</select>
      </div>
      {errors.weight && <p id="pb-weight-error" role="alert" className="ap-error">{errors.weight}</p>}</div>,
    sku: <div className="ap-field"><label htmlFor="pb-sku" className="ap-label">Stock code (SKU)</label>
      <input id="pb-sku" className="ap-input is-medium" placeholder="MUG-01" value={draft.sku} aria-invalid={Boolean(errors.sku) || undefined} aria-describedby={errors.sku ? "pb-sku-error" : undefined} onChange={(event) => onChange("sku", event.target.value)} />
      {errors.sku && <p id="pb-sku-error" role="alert" className="ap-error">{errors.sku}</p>}</div>,
    care: <div className="ap-pair">
      <div className="ap-field"><label htmlFor="ap-material" className="ap-label">Made from</label><input id="ap-material" className="ap-input" placeholder="Enamelled steel" value={specLine(draft.specificationsText, "Material")} onChange={(event) => onChange("specificationsText", withSpecLine(draft.specificationsText, "Material", event.target.value))} /></div>
      <div className="ap-field"><label htmlFor="ap-care" className="ap-label">How to look after it</label><input id="ap-care" className="ap-input" placeholder="Dishwasher safe" value={specLine(draft.specificationsText, "Care")} onChange={(event) => onChange("specificationsText", withSpecLine(draft.specificationsText, "Care", event.target.value))} /></div>
    </div>,
    message: <div className="ap-field"><label htmlFor="ap-message" className="ap-label">What should shoppers type?</label>
      <input id="ap-message" className="ap-input" maxLength={80} placeholder="Name to print" value={field?.label ?? ""} onChange={(event) => {
        const label = event.target.value, rest = (draft.personalisation ?? []).slice(1);
        onChange("personalisation", label ? [{ id: `field-${Math.random().toString(36).slice(2, 10)}`, required: false, maxLength: 30, ...field, label }, ...rest] : rest);
      }} />
      <p className="ap-hint">Shoppers can leave it empty. Up to {field?.maxLength ?? 30} characters.</p></div>,
    google: <div className="ap-stack is-close">
      <div className="ap-field"><label htmlFor="ap-google-title" className="ap-label">Title on Google</label><input id="ap-google-title" className="ap-input" maxLength={200} placeholder={draft.title.trim() || "Your product"} value={draft.seoTitle} onChange={(event) => onChange("seoTitle", event.target.value)} /></div>
      <div className="ap-field"><label htmlFor="ap-google-text" className="ap-label">Text under it</label><textarea id="ap-google-text" rows={2} className="ap-input" maxLength={300} placeholder={draft.description.trim().slice(0, 150) || "The start of your description"} value={draft.seoDescription} onChange={(event) => onChange("seoDescription", event.target.value)} /></div>
    </div>,
  };
  return (
    <>
      {offered.filter(({ id }) => open.includes(id)).map(({ id, label }) => <div key={id} {...(GROUPED.includes(id) ? { role: "group", "aria-label": label } : {})} onFocus={() => onTip(id)}>{body[id]}</div>)}
      <div className="ap-chips">{offered.filter(({ id }) => !open.includes(id)).map(({ id, label }) => <button key={id} type="button" className="ap-chip" onClick={() => show(id)}><Plus size={16} aria-hidden="true" />{label}</button>)}</div>
    </>
  );
}

function CollectionChoice({ chosen, onChange }: { chosen: string[]; onChange: (ids: string[]) => void }) {
  const { all, ready } = useAdminCatalog();
  const [rows, setRows] = useState<CollectionRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    void all<CollectionRow>("/collections").then((found) => { if (active) { setRows(found); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [all, ready]);
  return (
    <div className="ap-field">
      <span id="ap-collections" tabIndex={-1} className="ap-label">Collection</span>
      {failed ? <p role="alert" className="ap-error">Your collections didn’t load. You can add this later.</p>
        : !rows ? <p role="status" className="ap-hint">Finding your collections…</p>
        : rows.length === 0 ? <p className="ap-hint">You have no collections yet. You can make one later, under Products.</p>
        : <div className="ap-pills">{rows.map((row) => <button key={row.id} type="button" className="ap-pill" aria-pressed={chosen.includes(row.id)} onClick={() => onChange(chosen.includes(row.id) ? chosen.filter((id) => id !== row.id) : [...chosen, row.id])}>{row.title}</button>)}</div>}
    </div>
  );
}
