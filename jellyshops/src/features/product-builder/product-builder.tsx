"use client";

import { AnimatedDetails } from "./animated-details";
import Link from "@/features/admin/admin-routing";
import { Banner, Card, MoreActions, StatusBadge } from "@/components/admin";
import { TemplatePicker } from "@/features/store-editor/components/template-picker";
import { Sheet, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { OrganizationSection } from "./sections/organization-section";
import { DigitalProductSettings } from "@/features/commerce/components/digital-product-settings";
import { PhotosSection } from "./sections/photos-section";
import { productReadiness } from "./readiness";
import { ReadinessCard } from "./readiness-card";
import { ArrowLeft, Eye, Loader2 } from "lucide-react";
import type { Product } from "@/lib/domain";
import { BuyerPreview } from "./buyer-preview";
import { BasicsSection } from "./sections/basics-section";
import { CategorySection } from "./sections/category-section";
import { ChoicesSection } from "./sections/choices-section";
import { PersonalisationSection } from "./sections/personalisation-section";
import { QuantityRuleSection } from "./sections/quantity-rule-section";
import { InventorySection } from "./sections/inventory-section";
import { PricingSection } from "./sections/pricing-section";
import { ShippingSection } from "./sections/shipping-section";
import { VariantsSection } from "./sections/variants-section";
import { MetafieldsSection } from "./sections/metafields-section";
import { SeoSection } from "./sections/seo-section";
import { ProductSurface } from "./product-surface";
import { ProductSheetContent } from "./product-sheet";
import { useProductBuilder } from "./use-product-builder";

/**
 * Single-page product builder: basics, category, choices, combinations and price.
 * Pass `initial` to edit a saved product; otherwise it creates one.
 */
export function ProductBuilder({ initial }: { initial?: Product }) {
  const { repository, confirmation, activeStore, api, taxonomyClient, storeId, currency, draft, setDraft, productId, problems, limitError, taxonomy, setTaxonomy, taxonomyLoading, taxonomyError, taggingEnabled, uploading, setUploading, saving, previewTrigger, previewOpen, setPreviewOpen, saveError, justSaved, dirty, copy, form, touch, metafields, metafieldContext, shownErrors, change, changeOptions, categoryPaths, category, categoryName, templates, combinations, canPublish, save, restore, archive, duplicate, discard, startAnother, upload } = useProductBuilder(initial);

  return (
    <ProductSurface>
    <form ref={form} aria-label="Product editor" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }} className="jk-builder">
      <header className="jk-page-header jk-builder-header">
        <div className="jk-page-title">
          <Link href="/admin/products" className="jk-back" aria-label="Back to products"><ArrowLeft size={16} aria-hidden="true" /></Link>
          <div className="min-w-0"><div className="jk-title-row"><h1>{productId ? draft.title || "Edit product" : "Add product"}</h1>
            {productId && <StatusBadge kind="product" value={draft.archived ? "ARCHIVED" : draft.published ? "ACTIVE" : "DRAFT"} />}</div>{!productId && <p className="jk-builder-subtitle">Start with a name and price. Everything else is optional. <Link href="/admin/products/new?guided=1" className="jk-link">Prefer steps? Guide me</Link></p>}</div>
        </div>
        <div className="jk-page-actions">
          <button type="button" className="jk-button" ref={previewTrigger} onClick={() => setPreviewOpen(true)}><Eye size={15} aria-hidden="true" />Preview</button>
          {productId && <MoreActions actions={[
            { label: dirty ? "Duplicate (save first)" : "Duplicate", disabled: saving || dirty, onAction: () => void duplicate() },
            draft.archived ? { label: "Restore", disabled: saving, onAction: () => void restore() } : { label: "Archive", destructive: true, disabled: saving, onAction: () => void archive() },
          ]} />}
        </div>
      </header>
      <div className="jk-builder-main">
        {justSaved && (
          <Banner tone="success" title="Product saved successfully">
            <span className="jk-row" style={{ gap: 16 }}>
              <Link href="/admin/products" className="jk-link">Back to products</Link>
              <button type="button" onClick={startAnother} className="jk-link">Add another</button>
            </span>
          </Banner>
        )}
        {copy && <Banner tone="success" title="Copy saved as a draft."><Link href={`/admin/products/${copy.id}`} className="jk-link">Open {copy.title}</Link></Banner>}
        {saveError && <Banner tone="critical" title="Not saved">{saveError}</Banner>}
        {problems.length > 0 && (
          <div role="alert" tabIndex={-1} data-problems className="jk-banner jk-tone-critical jk-problems">
            <p className="jk-strong">Fix {problems.length === 1 ? "this" : "these"} before saving:</p>
            <ul className="jk-bullets" style={{ color: "inherit" }}>{problems.map((problem, index) => <li key={`${problem.code}-${index}`}>{problem.message}</li>)}</ul>
          </div>
        )}

        <div id="pb-details" className="jk-builder-group"><BasicsSection draft={draft} errors={shownErrors} onChange={change} onUpload={upload} hidePhoto />

        <PhotosSection media={draft.media ?? []} options={draft.options} taggingEnabled={taggingEnabled} onChange={(media) => { setDraft((current) => ({ ...current, media, imageUrl: media[0]?.url ?? "", variants: current.variants.map((variant) => variant.mediaId && !media.some((photo) => photo.id === variant.mediaId) ? { ...variant, mediaId: undefined } : variant) })); touch(); }} onBusy={setUploading} onDelete={api && storeId ? (mediaId) => api.deleteMedia(storeId, mediaId) : undefined} onUpload={api && storeId ? (file, progress) => api.uploadMedia(storeId, file, progress) : undefined} onList={api?.listMedia && storeId ? () => api.listMedia!(storeId) : undefined} />
        </div>
        <div id="pb-selling" className="jk-builder-group">
          <PricingSection draft={draft} errors={shownErrors} currency={currency} hasCombinations={combinations} onChange={change} />
          {!combinations && <InventorySection draft={draft} errors={shownErrors} hasCombinations={combinations} onChange={change} />}
        </div>
        <div id="pb-variants" className="jk-builder-group">
        <ChoicesSection options={draft.options} templates={templates} categoryName={categoryName} limitError={limitError} onChange={changeOptions} />
        {combinations && <div id="pb-variant-list"><VariantsSection photos={draft.media ?? []} physical={draft.physical} custom={metafields} customContext={metafieldContext} media={taggingEnabled ? draft.media : undefined} options={draft.options} variants={draft.variants} currency={currency} onChange={(variants) => { setDraft((current) => ({ ...current, variants })); touch(); }} /></div>}
        </div>
        <div id="pb-shipping"><ShippingSection draft={draft} errors={shownErrors} hasCombinations={combinations} onChange={change} /></div>
        <div id="pb-more" className="jk-builder-group">
          <div className="jk-builder-group-heading"><h2>More options</h2></div>
        <AnimatedDetails className="jk-card jk-disclosure"><summary>Product specifications</summary><label className="jk-field mt-3">Specifications<textarea rows={4} maxLength={12000} value={draft.specificationsText??""} placeholder={"Material: Cotton\nCare: Machine wash cold"} onChange={event=>change("specificationsText",event.target.value)} /><small>One detail per line, for example Material: Cotton.</small></label></AnimatedDetails>
          <PersonalisationSection collapsible fields={draft.personalisation ?? []} onChange={(fields) => change("personalisation", fields)} />
          <QuantityRuleSection collapsible rule={draft.quantityRule ?? null} onChange={(rule) => change("quantityRule", rule)} />


        {api && <MetafieldsSection collapsible state={metafields} context={metafieldContext} />}
        <SeoSection draft={draft} errors={shownErrors} storeName={activeStore?.name ?? ""} storeSlug={activeStore?.slug ?? ""} saved={Boolean(productId) && draft.published} onChange={change} />

        </div>
      </div>

      <OrganizationSection category={<><ReadinessCard readiness={productReadiness(draft)} /><CategorySection
          taxonomy={taxonomy}
          loading={taxonomyLoading}
          error={taxonomyError}
          selectedId={draft.categoryId}
          onSelect={(id) => change("categoryId", id)}
          onCreate={taxonomyClient && storeId ? async (input) => {
            const created = await taxonomyClient.createCategory(storeId, input);
            setTaxonomy((current) => current ? { ...current, categories: [...current.categories, created] } : current);
            return created;
          } : undefined}
        /></>} key={productId??"new"} draft={draft} onChange={change} categories={categoryPaths} brands={storeId ? repository.getBrands?.(storeId) ?? [] : []}
        extra={productId && api && storeId ? <Card title="Online store"><TemplatePicker api={api} storeId={storeId} resourceType="product" resourceId={productId} /></Card> : undefined} />
      {(!productId || dirty || saving || (!draft.published && !draft.archived)) && <div className={`jk-builder-bar ${dirty ? "is-dirty" : ""}`}>
        <div className="jk-builder-save-state"><span role="status">{saving ? "Saving product…" : dirty ? "Unsaved changes" : justSaved ? "All changes saved" : productId ? "No unsaved changes" : "New product"}</span><small>{draft.archived ? "Archived · hidden from customers" : draft.published ? "Active · visible when saved" : "Draft · hidden from customers"}</small></div>
        <div className="jk-builder-save-actions">
          {dirty && <button type="button" className="jk-button" disabled={saving || uploading} onClick={discard}>Discard</button>}
          {!productId && <button type="button" className="jk-button" disabled={saving || uploading} onClick={() => void save(false)}>Save draft</button>}
          {productId && !draft.published && !draft.archived && <button type="submit" className="jk-button" disabled={saving || uploading}>Save changes</button>}
          <button type={canPublish ? "button" : "submit"} onClick={canPublish ? () => void save(true) : undefined} disabled={saving || uploading} className="jk-button jk-button-primary">
            {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {canPublish ? "Publish product" : "Save changes"}
          </button>
        </div>
      </div>}
      <Sheet open={previewOpen} onOpenChange={setPreviewOpen}><ProductSheetContent onCloseAutoFocus={event => { event.preventDefault(); previewTrigger.current?.focus(); }} className="jk-sheet overflow-y-auto">
        <SheetTitle>Shopper preview</SheetTitle><SheetDescription className="jk-muted">Try the options. Nothing is ordered.</SheetDescription>
        <BuyerPreview mediaEnabled={taggingEnabled} draft={draft} currency={currency} categoryLabel={category?.label} />
      </ProductSheetContent></Sheet>
    </form>
    {productId && <div className="mt-6"><DigitalProductSettings productId={productId} /></div>}
    {confirmation.dialog}
    </ProductSurface>
  );
}
