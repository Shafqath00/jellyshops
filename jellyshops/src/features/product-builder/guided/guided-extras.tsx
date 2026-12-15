"use client";

import { ChevronDown, Eye, FolderTree, Layers, Search, Sparkles, Wrench, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ProductBuilderState } from "../use-product-builder";
import { MetafieldsSection } from "../sections/metafields-section";
import { OrganizationSection } from "../sections/organization-section";
import { PersonalisationSection } from "../sections/personalisation-section";
import { QuantityRuleSection } from "../sections/quantity-rule-section";
import { SeoSection } from "../sections/seo-section";

type RowId = "status" | "organisation" | "search" | "personalisation" | "quantity" | "custom";

function ExtraRow({ icon: Icon, title, summary, open, onToggle, children }: { icon: LucideIcon; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className={`gp-extra${open ? " is-open" : ""}`}>
      <button type="button" className="gp-extra-head" aria-expanded={open} onClick={onToggle}>
        <span className="gp-extra-icon"><Icon size={18} aria-hidden="true" /></span>
        <span className="gp-extra-text"><strong>{title}</strong><span className="gp-hint">{summary}</span></span>
        <ChevronDown size={18} aria-hidden="true" className="gp-extra-chevron" />
      </button>
      {open && <div className="gp-extra-body">{children}</div>}
    </div>
  );
}

/** Every optional setting as one calm list: a row each, one open at a time, with a line saying what is set. */
export function GuidedExtras({ b }: { b: ProductBuilderState }) {
  const { draft, change } = b;
  const [open, setOpen] = useState<RowId | null>(null);
  const toggle = (id: RowId) => setOpen((current) => current === id ? null : id);
  const status = draft.archived ? "ARCHIVED" : draft.published ? "ACTIVE" : "DRAFT";
  const organised = [draft.productType, draft.vendor, ...(draft.tags ?? [])].filter(Boolean).length + (draft.collectionIds?.length ?? 0);
  const personalised = draft.personalisation?.length ?? 0;
  return (
    <div className="gp-extras">
      <ExtraRow icon={Eye} title="Status" summary={status === "ACTIVE" ? "Active. Shoppers can buy it." : status === "DRAFT" ? "Draft. Hidden from your store." : "Archived. Hidden from your store."} open={open === "status"} onToggle={() => toggle("status")}>
        <label className="gp-label" htmlFor="pb-published">Product status</label>
        <select id="pb-published" className="gp-input" value={status} onChange={(event) => { change("published", event.target.value === "ACTIVE"); change("archived", event.target.value === "ARCHIVED"); }}>
          <option value="ACTIVE">Active</option>
          <option value="DRAFT">Draft</option>
          {draft.archived && <option value="ARCHIVED">Archived</option>}
        </select>
        <p className="gp-hint">Active products are visible in your online store once saved.</p>
      </ExtraRow>
      <ExtraRow icon={FolderTree} title="Collections, tags and brand" summary={organised ? `${organised} set` : "Group and find your products."} open={open === "organisation"} onToggle={() => toggle("organisation")}>
        <OrganizationSection hidePublishing draft={draft} onChange={change} categories={b.categoryPaths} brands={b.storeId ? b.repository.getBrands?.(b.storeId) ?? [] : []} />
      </ExtraRow>
      <ExtraRow icon={Search} title="Search listing" summary={draft.seoTitle || draft.seoDescription ? "Custom title or description set." : "How it looks on Google and when shared."} open={open === "search"} onToggle={() => toggle("search")}>
        <SeoSection draft={draft} errors={b.shownErrors} storeName={b.activeStore?.name ?? ""} storeSlug={b.activeStore?.slug ?? ""} saved={false} onChange={change} />
      </ExtraRow>
      <ExtraRow icon={Sparkles} title="Personalisation" summary={personalised ? `${personalised} field${personalised === 1 ? "" : "s"} for shoppers to fill in.` : "Ask for an engraving, message or other text."} open={open === "personalisation"} onToggle={() => toggle("personalisation")}>
        <PersonalisationSection fields={draft.personalisation ?? []} onChange={(fields) => change("personalisation", fields)} />
      </ExtraRow>
      <ExtraRow icon={Layers} title="Quantity rules" summary={draft.quantityRule ? "A rule is set." : "Minimums, packs or purchase limits."} open={open === "quantity"} onToggle={() => toggle("quantity")}>
        <QuantityRuleSection rule={draft.quantityRule ?? null} onChange={(rule) => change("quantityRule", rule)} />
      </ExtraRow>
      {b.api && <ExtraRow icon={Wrench} title="Custom data" summary="Materials, care instructions and other details." open={open === "custom"} onToggle={() => toggle("custom")}>
        <MetafieldsSection state={b.metafields} context={b.metafieldContext} />
      </ExtraRow>}
    </div>
  );
}

