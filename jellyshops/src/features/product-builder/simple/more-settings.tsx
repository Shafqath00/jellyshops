"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { quantityRuleProblems, quantityRuleText } from "@jelly/storefront-schema";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DigitalProductSettings } from "@/features/commerce/components/digital-product-settings";
import type { ProductOption } from "@/lib/domain";
import type { ProductDraft } from "../draft";
import { GuidedOptions } from "../guided/guided-options";
import { UnitFields } from "../guided/guided-parts";
import { ProductSheetContent } from "../product-sheet";
import { CategorySection } from "../sections/category-section";
import { MetafieldsSection } from "../sections/metafields-section";
import { OrganizationSection } from "../sections/organization-section";
import { PersonalisationSection } from "../sections/personalisation-section";
import { PhotosSection } from "../sections/photos-section";
import { QuantityRuleSection } from "../sections/quantity-rule-section";
import { SeoSection } from "../sections/seo-section";
import { LENGTH_UNITS, countryOptions, type LengthUnit } from "../shipping";
import type { ProductBuilderState } from "../use-product-builder";
import type { PanelId } from "./saved-product";
import "../guided/guided.css";

const PANELS: Record<PanelId, { title: string; hint: string }> = {
  photos: { title: "Photo details", hint: "Say what each photo shows, change the order, or pick one you added before." },
  choices: { title: "How shoppers choose", hint: "Add an extra cost, change a colour’s dot, or offer something optional like gift wrap." },
  category: { title: "Category", hint: "The kind of thing this is. It helps shoppers and search engines find it." },
  organise: { title: "Type, brand and tags", hint: "Handy for filters in your shop and for finding products yourself." },
  details: { title: "Product details", hint: "Shown to shoppers as a small table. One detail on each line." },
  codes: { title: "Barcode and low stock", hint: "For scanning, and for a warning before you run out." },
  unit: { title: "Price by weight or size", hint: "For food, drink and refills, like £2.00 per 100 g." },
  parcel: { title: "Parcel and customs", hint: "Saved with each order, for packing and for posting abroad." },
  limits: { title: "Order limits", hint: "Set the fewest, the most, or packs of a number." },
  questions: { title: "Name or message", hint: "Text shoppers type for this item, like a name to print." },
  google: { title: "Google and web address", hint: "How it looks in search results, and its address in your shop." },
  custom: { title: "Extra fields", hint: "Details you set up yourself and use on many products." },
  downloads: { title: "Download limits", hint: "How many times a file can be downloaded, and for how long." },
};

const count = (number: number, one: string) => `${number} ${one}${number === 1 ? "" : "s"}`;

/** The rarer settings as one short list: what each one is, and what it is set to now. */
export function MoreSettings({ b, onOpen }: { b: ProductBuilderState; onOpen: (id: PanelId) => void }) {
  const { draft, combinations } = b;
  const { shipping, quantityRule: rule } = draft;
  const lines = (draft.specificationsText ?? "").split("\n").filter((line) => line.trim()).length;
  const labels = [draft.productType, draft.vendor, ...(draft.tags ?? [])].filter(Boolean).join(", ");
  const parcel = [shipping.length && shipping.width && shipping.height ? `${shipping.length} × ${shipping.width} × ${shipping.height} ${shipping.dimensionUnit}` : "", shipping.countryOfOrigin ? `made in ${countryOptions().find((country) => country.code === shipping.countryOfOrigin)?.name ?? shipping.countryOfOrigin}` : ""].filter(Boolean).join(", ");
  const rows: Array<[PanelId, string, boolean?]> = [
    ["category", b.category?.label ?? "Not chosen"],
    ["organise", labels || "None yet"],
    ["details", lines ? count(lines, "detail") : "None yet"],
    ["questions", draft.personalisation?.length ? draft.personalisation.map((field) => field.label).join(", ") : "Shoppers aren’t asked for anything"],
    ["codes", [draft.barcode, draft.lowStockThreshold && `warn me at ${draft.lowStockThreshold}`].filter(Boolean).join(", ") || "Not set", !combinations],
    ["unit", draft.unitPricing.totalAmount ? `${draft.unitPricing.totalAmount} ${draft.unitPricing.totalUnit}, shown per ${draft.unitPricing.baseAmount} ${draft.unitPricing.baseUnit}` : "Not shown", !combinations],
    ["parcel", parcel || "Not set", draft.physical && !combinations],
    ["limits", rule && !quantityRuleProblems(rule).length ? quantityRuleText(rule) : "Shoppers can buy any number"],
    ["downloads", "How often and how long a file can be downloaded", !draft.physical],
    ["google", draft.seoTitle || draft.seoDescription ? "Your own words" : "Uses the name and description"],
    ["custom", b.metafields.productDefinitions.length ? count(b.metafields.productDefinitions.length, "field") : "None yet", Boolean(b.api)],
  ];
  return <ul className="ap-settings">{rows.filter(([, , shown]) => shown !== false).map(([id, value]) => (
    <li key={id}><button type="button" id={`ap-open-${id}`} aria-haspopup="dialog" onClick={() => onOpen(id)}><span><strong>{PANELS[id].title}</strong><span>{value}</span></span><ChevronRight size={18} aria-hidden="true" /></button></li>
  ))}</ul>;
}

type PanelProps = {
  b: ProductBuilderState;
  open: PanelId | null;
  /** The field to start in, when the panel was opened to fix something. */
  focusId: string | null;
  onOptions: (options: ProductOption[]) => void;
  onClose: () => void;
};

/** One setting in a panel beside the page. Changes land in the product straight away and are saved with it. */
export function SettingPanel({ b, open, focusId, onOptions, onClose }: PanelProps) {
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => { if (open) return; const back = opener.current; opener.current = null; if (back) window.requestAnimationFrame(() => back.focus()); }, [open]);
  if (!open) return null;
  const { draft, change } = b;
  const body: Record<PanelId, () => ReactNode> = {
    photos: () => <PhotosSection media={draft.media ?? []} options={draft.options} taggingEnabled={b.taggingEnabled} onBusy={b.setUploading}
      onChange={(media) => { b.setDraft((current) => ({ ...current, media, imageUrl: media[0]?.url ?? "", variants: current.variants.map((variant) => variant.mediaId && !media.some((photo) => photo.id === variant.mediaId) ? { ...variant, mediaId: undefined } : variant) })); b.touch(); }}
      onDelete={b.api && b.storeId ? (mediaId) => b.api!.deleteMedia(b.storeId!, mediaId) : undefined}
      onUpload={b.api && b.storeId ? (file, progress) => b.api!.uploadMedia(b.storeId!, file, progress) : undefined}
      onList={b.api?.listMedia && b.storeId ? () => b.api!.listMedia!(b.storeId!) : undefined} />,
    choices: () => <div className="gp"><GuidedOptions options={draft.options} templates={b.templates} categoryName={b.categoryName} limitError={b.limitError} currency={b.currency} onChange={onOptions} /></div>,
    category: () => <CategorySection taxonomy={b.taxonomy} loading={b.taxonomyLoading} error={b.taxonomyError} selectedId={draft.categoryId} onSelect={(id) => change("categoryId", id)}
      onCreate={b.taxonomyClient && b.storeId ? async (input) => { const created = await b.taxonomyClient!.createCategory(b.storeId!, input); b.setTaxonomy((current) => current ? { ...current, categories: [...current.categories, created] } : current); return created; } : undefined} />,
    organise: () => <OrganizationSection hidePublishing hideCollections draft={draft} onChange={change} categories={b.categoryPaths} brands={b.storeId ? b.repository.getBrands?.(b.storeId) ?? [] : []} />,
    details: () => <div className="ap-field"><label htmlFor="pb-specs" className="ap-label">Details</label>
      <textarea id="pb-specs" rows={8} maxLength={12000} className="ap-input" placeholder={"Material: Cotton\nCare: Machine wash at 30°C"} value={draft.specificationsText ?? ""} onChange={(event) => change("specificationsText", event.target.value)} />
      <p className="ap-hint">Write the name, a colon, then the detail: “Material: Cotton”.</p></div>,
    codes: () => <>
      <TextField id="pb-barcode" label="Barcode" maxLength={64} value={draft.barcode} error={b.shownErrors.barcode} onChange={(value) => change("barcode", value)} />
      <TextField id="pb-low-stock" label="Warn me when stock drops to" inputMode="numeric" placeholder="3" value={draft.lowStockThreshold} error={b.shownErrors.lowStockThreshold} onChange={(value) => change("lowStockThreshold", value)} />
    </>,
    unit: () => <div className="gp"><UnitFields draft={draft} errors={b.shownErrors} currency={b.currency} onChange={change} /></div>,
    parcel: () => <ParcelFields b={b} />,
    limits: () => <QuantityRuleSection rule={draft.quantityRule ?? null} onChange={(rule) => change("quantityRule", rule)} />,
    questions: () => <PersonalisationSection fields={draft.personalisation ?? []} onChange={(fields) => change("personalisation", fields)} />,
    google: () => <SeoSection draft={draft} errors={b.shownErrors} storeName={b.activeStore?.name ?? ""} storeSlug={b.activeStore?.slug ?? ""} saved={draft.published} onChange={change} />,
    custom: () => <MetafieldsSection state={b.metafields} context={b.metafieldContext} />,
    downloads: () => b.productId ? <DigitalProductSettings productId={b.productId} /> : null,
  };
  return (
    <Sheet open onOpenChange={(next) => { if (!next) onClose(); }}>
      <ProductSheetContent className="ap ap-panel gp-sheet overflow-y-auto" onCloseAutoFocus={(event) => event.preventDefault()} onOpenAutoFocus={(event) => {
        event.preventDefault();
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const panel = event.currentTarget as HTMLElement;
        ((focusId && document.getElementById(focusId)) || panel.querySelector<HTMLElement>(".gp-sheet-body :is(input:not([type=file]), select, textarea)") || panel).focus();
      }}>
        <SheetTitle>{PANELS[open].title}</SheetTitle>
        <SheetDescription className="ap-hint">{PANELS[open].hint}</SheetDescription>
        <div className="gp-sheet-body ap-embed">{body[open]()}</div>
        <div className="gp-sheet-foot"><button type="button" className="ap-button is-main" onClick={onClose}>Done</button></div>
      </ProductSheetContent>
    </Sheet>
  );
}

function TextField({ id, label, value, error, onChange, ...input }: { id: string; label: string; value: string; error?: string; onChange: (value: string) => void; maxLength?: number; inputMode?: "numeric"; placeholder?: string }) {
  return <div className="ap-field"><label htmlFor={id} className="ap-label">{label}</label>
    <input {...input} id={id} className="ap-input" value={value} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value)} />
    {error && <p id={`${id}-error`} role="alert" className="ap-error">{error}</p>}</div>;
}

/** The size of the box, where it was made and its customs code. The weight is on the page itself. */
function ParcelFields({ b }: { b: ProductBuilderState }) {
  const countries = useMemo(() => countryOptions(), []);
  const { shipping } = b.draft, error = b.shownErrors.dimensions;
  const set = (patch: Partial<ProductDraft["shipping"]>) => b.change("shipping", { ...shipping, ...patch });
  return <>
    <fieldset className="ap-field ap-plain"><legend className="ap-label">Size of the parcel</legend>
      <div className="ap-row-tight">
        {([["pb-length", "length", "Length"], ["pb-width", "width", "Width"], ["pb-height", "height", "Height"]] as const).map(([id, key, label]) => <input key={key} id={id} aria-label={label} placeholder={label} inputMode="decimal" className="ap-input" value={shipping[key]} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? "pb-length-error" : undefined} onChange={(event) => set({ [key]: event.target.value })} />)}
        <select aria-label="Size unit" className="ap-input is-unit" value={shipping.dimensionUnit} onChange={(event) => set({ dimensionUnit: event.target.value as LengthUnit })}>{LENGTH_UNITS.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}</select>
      </div>
      {error && <p id="pb-length-error" role="alert" className="ap-error">{error}</p>}</fieldset>
    <div className="ap-field"><label htmlFor="pb-origin" className="ap-label">Where it was made</label>
      <select id="pb-origin" className="ap-input" value={shipping.countryOfOrigin} onChange={(event) => set({ countryOfOrigin: event.target.value })}><option value="">Not set</option>{countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}</select></div>
    <div><TextField id="pb-hs-code" label="Customs code (HS code)" inputMode="numeric" placeholder="6109.10" value={shipping.hsCode} error={b.shownErrors.hsCode} onChange={(value) => set({ hsCode: value })} />
      <p className="ap-hint">Only needed when you post abroad. 6 to 10 digits.</p></div>
  </>;
}
