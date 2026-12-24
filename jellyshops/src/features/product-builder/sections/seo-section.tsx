"use client";

import { AnimatedDetails } from "../animated-details";
import { useSyncExternalStore } from "react";
import { inputClass } from "@/features/commerce/components/product-form-styles";
import { slugify } from "@/lib/domain";
import { DESCRIPTION_LIMIT, DESCRIPTION_RECOMMENDED_MAX, TITLE_LIMIT, TITLE_RECOMMENDED_MAX, descriptionAdvice, productMetaDescription, productMetaTitle, titleAdvice } from "@/lib/seo";
import { effectiveHandle, type DraftErrors, type ProductDraft } from "../draft";
import { Field, Section } from "./section-parts";
import { storeUrl } from "@jelly/storefront-schema";

type Props = {
  draft: ProductDraft;
  errors: DraftErrors;
  storeName: string;
  storeSlug: string;
  /** True once the product is live: its handle is part of web addresses people may already have. */
  saved: boolean;
  onChange: <K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => void;
};

const noop = () => () => undefined;
/** The address this editor is served from, so the preview looks like the real result. Empty while rendering on the server. */
const useOrigin = () => useSyncExternalStore(noop, () => window.location.origin, () => "");

function Counter({ id, length, recommended, limit }: { id: string; length: number; recommended: number; limit: number }) {
  return <span id={id} className={`text-[12px] tabular-nums ${length > recommended ? "font-semibold text-tint-foreground" : "text-muted-foreground"}`}>{length} characters. Up to {recommended} shows best, {limit} is the most.</span>;
}

/** How the product will look in search results, with the fields that control it. */
export function SeoSection({ draft, errors, storeName, storeSlug, saved, onChange }: Props) {
  const origin = useOrigin();
  const handle = effectiveHandle(draft);
  const name = draft.title.trim() || "Product name";
  const title = productMetaTitle({ name, seoTitle: draft.seoTitle }, storeName);
  const description = productMetaDescription({ description: draft.description || "Your product description appears here.", seoDescription: draft.seoDescription });
  const titleHint = titleAdvice(draft.seoTitle);
  const descriptionHint = descriptionAdvice(draft.seoDescription);
  const path = storeUrl(storeSlug || "your-store", `/products/${handle || "your-product"}`);
  const handleChanged = saved && draft.handleManual && draft.handle.trim() !== draft.initialHandle;
  const hasContent = Boolean(draft.seoTitle || draft.seoDescription || (draft.handleManual && draft.handle !== slugify(draft.title)));

  return (
    <Section title="Search engine listing" hint="Choose the title and description people see on Google and when this product is shared.">
      <div role="img" aria-label="Preview of the search result" className="jk-panel is-plain">
        <p className="truncate text-[12px] text-muted-foreground">{/^https?:\/\//.test(path) ? path : `${origin || "https://yourstore.com"}${path}`}</p>
        <p className="mt-1 truncate text-[18px] leading-6 text-[#1a0dab] [.admin-dark_&]:text-[#8ab4f8]">{title}</p>
        <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{description}</p>
      </div>

      <AnimatedDetails open={hasContent || Boolean(errors.handle)} className="jk-panel">
        <summary className="cursor-pointer text-[13px] font-semibold text-foreground">Write your own</summary>
        <div className="space-y-4 pt-4">
          <div>
            <label htmlFor="pb-seo-title" className="text-[13px] font-semibold text-foreground">Title in search results</label>
            <input id="pb-seo-title" className={inputClass} value={draft.seoTitle} maxLength={TITLE_LIMIT} aria-describedby="pb-seo-title-count" placeholder={`${name} · ${storeName || "Your store"}`} onChange={(event) => onChange("seoTitle", event.target.value)} />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <Counter id="pb-seo-title-count" length={draft.seoTitle.trim().length} recommended={TITLE_RECOMMENDED_MAX} limit={TITLE_LIMIT} />
              {titleHint && <span role="status" className={`text-[12px] ${titleHint.level === "warning" ? "font-semibold text-tint-foreground" : "text-muted-foreground"}`}>{titleHint.message}</span>}
            </div>
          </div>

          <div>
            <label htmlFor="pb-seo-description" className="text-[13px] font-semibold text-foreground">Description in search results</label>
            <textarea id="pb-seo-description" rows={3} className={`${inputClass} h-auto py-2`} value={draft.seoDescription} maxLength={DESCRIPTION_LIMIT} aria-describedby="pb-seo-description-count" placeholder="Leave this empty to use the start of your description." onChange={(event) => onChange("seoDescription", event.target.value)} />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <Counter id="pb-seo-description-count" length={draft.seoDescription.trim().length} recommended={DESCRIPTION_RECOMMENDED_MAX} limit={DESCRIPTION_LIMIT} />
              {descriptionHint && <span role="status" className={`text-[12px] ${descriptionHint.level === "warning" ? "font-semibold text-tint-foreground" : "text-muted-foreground"}`}>{descriptionHint.message}</span>}
            </div>
          </div>

          <Field id="pb-handle" label="Web address ending" error={errors.handle} hint={`Shoppers find it at ${path}`}>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[13px] text-muted-foreground">/products/</span>
              <input id="pb-handle" className={inputClass} value={handle} aria-invalid={Boolean(errors.handle)} aria-describedby={errors.handle ? "pb-handle-error" : undefined}
                onChange={(event) => { onChange("handleManual", true); onChange("handle", event.target.value.toLowerCase().replace(/\s+/g, "-")); }} />
            </div>
          </Field>
          {handleChanged && <p role="note" className="text-[12px] leading-5 text-tint-foreground">This product is already in your shop. If you change its address, links people have saved or shared, and links on Google, will stop working.</p>}
        </div>
      </AnimatedDetails>
    </Section>
  );
}
