"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ArrowRight, Banknote, Camera, Check, CircleAlert, Cloud, Download, Eye, FileText, Layers, Loader2, Minus, Package, PencilLine, Plus, Send, Sparkles, Tag, TrendingUp, Truck, X } from "lucide-react";
import Link, { useAdminRouter } from "@/features/admin/admin-routing";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DigitalProductSettings } from "@/features/commerce/components/digital-product-settings";
import { MoreActions, StatusBadge } from "@/components/admin";
import { formatMoney, majorToMinor, type Currency, type Product } from "@/lib/domain";
import { validateBuilderDraft, type DraftErrors } from "../draft";
import { profitSummary } from "../pricing";
import { productReadiness } from "../readiness";
import { BuyerPreview } from "../buyer-preview";
import { ProductSurface } from "../product-surface";
import { ProductSheetContent } from "../product-sheet";
import { FIELD_IDS, useProductBuilder } from "../use-product-builder";
import { CategorySection } from "../sections/category-section";
import { DescriptionEditor } from "../sections/description-editor";
import { MetafieldsSection } from "../sections/metafields-section";
import { OrganizationSection } from "../sections/organization-section";
import { PersonalisationSection } from "../sections/personalisation-section";
import { PhotosSection } from "../sections/photos-section";
import { QuantityRuleSection } from "../sections/quantity-rule-section";
import { SeoSection } from "../sections/seo-section";
import { ShippingSection } from "../sections/shipping-section";
import { GuidedOptions } from "./guided-options";
import { GuidedVersions } from "./guided-versions";
import { versionsSentence } from "./option-presets";
import { ChoiceCard, CostAndUnitFields, GuidedField, MoreOptionsButton, StepHeading } from "./guided-parts";
import { FIELD_PLACES, GUIDED_STEPS, OPTIONAL_STEPS, blockingFields, canVisit, stepLabel, stepProblem, type GuidedStep } from "./steps";
import { suggestCategories } from "./category-suggestions";
import { ProductSummary } from "./guided-summary";
import { useDraftBackup } from "./use-draft-backup";
import "./guided.css";

const STEP_ICONS: Record<GuidedStep, LucideIcon> = { basics: Tag, photos: Camera, description: FileText, price: Banknote, choices: Layers, stock: Truck, review: Eye };
const SHEET_TITLES: Partial<Record<GuidedStep, string>> = { basics: "Category", description: "Description extras", price: "Price extras", stock: "Stock and delivery extras", review: "Extras" };
const MORE_HINTS: Partial<Record<GuidedStep, string>> = { description: "Specifications", price: "Cost, price per unit", stock: "SKU, low stock, weight, customs" };

/** "Add product" as seven short steps, one question at a time, ending in a full preview. */
export function GuidedProductBuilder({ initial }: { initial?: Product } = {}) {
  const router = useAdminRouter();
  const editing = Boolean(initial);
  const previewButton = useRef<HTMLButtonElement>(null);
  /** A saved product opens on its summary; "Change" opens one step, "Done" returns here. */
  const [view, setView] = useState<"summary" | "step">(initial ? "summary" : "step");
  const [index, setIndex] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [sheet, setSheet] = useState<GuidedStep | null>(null);
  const [stepErrors, setStepErrors] = useState<DraftErrors>({});
  const [mode, setMode] = useState<"publish" | "draft">("publish");
  const [done, setDone] = useState<"publish" | "draft" | null>(null);
  const focusTarget = useRef<string | null>(null);
  const sheetOpener = useRef<HTMLElement | null>(null);

  function openSheet(target: GuidedStep) {
    sheetOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSheet(target);
  }
  function closeSheet() {
    setSheet(null);
    const opener = sheetOpener.current;
    window.requestAnimationFrame(() => opener?.focus());
  }

  function goTo(target: number, focusId: string | null = null) {
    setDirection(target < index ? "back" : "forward");
    setIndex(target);
    setView("step");
    setFurthest((current) => Math.max(current, target));
    setSheet(null);
    focusTarget.current = focusId;
  }

  const b = useProductBuilder(initial, {
    onInvalid: (field) => {
      if (!field) return false;
      const place = FIELD_PLACES[field];
      goTo(GUIDED_STEPS.indexOf(place.step), FIELD_IDS[field]);
      if (place.more) { sheetOpener.current = null; setSheet(place.step); }
      return true;
    },
  });
  const { draft, change, combinations, currency } = b;
  const step = GUIDED_STEPS[index];
  const backup = useDraftBackup({ storeId: b.storeId, draft, step: index, active: b.dirty && !done && !editing && !b.productId });
  const check = useMemo(() => validateBuilderDraft(draft), [draft]);
  const live = check.fields;
  const complete = Object.keys(check.fields).length === 0 && check.problems.length === 0;

  // A draft is saved to the store on its own a moment after the merchant stops typing. A product that is already
  // live is never saved this way: its changes go out only when the merchant presses Save.
  const { dirty, saving, uploading, save } = b;
  const autosaveSkip = useRef<typeof draft | null>(null);
  const autosavable = Boolean(b.api) && !done && !draft.published && !draft.archived && draft.title.trim() !== "" && complete;
  useEffect(() => {
    if (!autosavable || !dirty || saving || uploading || autosaveSkip.current === draft) return;
    const timer = window.setTimeout(() => {
      void save(false, true).then((saved) => { if (!saved) autosaveSkip.current = draft; });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [autosavable, dirty, saving, uploading, draft, save]);
  // Once the store holds the draft, the copy kept on this device is no longer needed.
  const savedOnline = Boolean(b.productId) && !dirty && !b.autosaveError;
  const clearBackup = backup.clear;
  useEffect(() => { if (savedOnline) clearBackup(); }, [savedOnline, clearBackup]);
  const errors = useMemo(() => {
    const shown: DraftErrors = { ...b.shownErrors };
    for (const field of Object.keys(stepErrors) as Array<keyof DraftErrors>) if (live[field]) shown[field] = live[field];
    return shown;
  }, [b.shownErrors, stepErrors, live]);
  // Categories the product name points to, until one is chosen.
  const suggestions = useMemo(() => draft.categoryId ? [] : suggestCategories(draft.title, b.categoryPaths), [draft.categoryId, draft.title, b.categoryPaths]);
  const [wantsChoices, setWantsChoices] = useState(draft.options.length > 0);

  // A new step (or a problem found on save) moves focus to its heading or the field that needs fixing.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const id = focusTarget.current;
      // An open panel has already taken focus (and the field it needed); leave it there.
      if (document.querySelector(".gp-sheet")) return;
      focusTarget.current = null;
      document.getElementById(id ?? `gp-heading-${editing && view === "summary" ? "summary" : step}`)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [index, step, done, view, editing]);

  const money = (minor: number) => formatMoney(minor, currency as Currency);
  const priceMinor = majorToMinor(draft.price);
  const wasMinor = majorToMinor(draft.compareAtPrice);
  const onSale = draft.compareAtPrice.trim() !== "";
  const [saleOpen, setSaleOpen] = useState(onSale);
  const profit = profitSummary(draft.price, draft.cost);
  const stock = /^\d{1,9}$/.test(draft.stock.trim()) ? Number(draft.stock.trim()) : 0;
  const readiness = productReadiness(draft);
  const photoUrl = draft.media?.[0]?.url || draft.imageUrl;

  async function next() {
    if (step === "review") {
      const saved = await b.save(mode === "publish");
      if (saved) { backup.clear(); setDone(mode); }
      return;
    }
    const problem = stepProblem(step, live, combinations);
    if (problem) {
      const found: DraftErrors = {};
      for (const field of blockingFields(step, combinations)) if (live[field]) found[field] = live[field];
      setStepErrors((current) => ({ ...current, ...found }));
      document.getElementById(FIELD_IDS[problem])?.focus();
      return;
    }
    if (editing) { setView("summary"); return; }
    goTo(index + 1);
  }

  async function leave() {
    if (b.dirty && !(await b.confirmation.ask(editing
      ? { title: "Leave without saving?", description: "Your changes to this product have not been saved.", confirmLabel: "Leave", destructive: true }
      : { title: "Leave this product?", description: b.productId ? "Your latest changes are not saved yet. The draft you have so far is in your products." : "It stays on this device, so you can carry on next time you add a product.", confirmLabel: "Leave" }))) return;
    router.push("/admin/products");
  }

  function chooseChoices(yes: boolean) {
    setWantsChoices(yes);
    if (!yes && draft.options.length) void b.changeOptions([]);
  }

  function startAnother() {
    b.startAnother();
    setDone(null); setMode("publish"); setStepErrors({}); setWantsChoices(false); setSaleOpen(false);
    setIndex(0); setFurthest(0); setDirection("forward");
  }

  const nextLabel = step === "review" ? (mode === "publish" ? "Publish" : "Save draft") : index === GUIDED_STEPS.length - 2 ? "Review" : "Continue";
  const NextIcon = b.saving ? Loader2 : step === "review" ? (mode === "publish" ? Send : PencilLine) : ArrowRight;
  const sixthIcon = draft.physical ? Truck : Download;

  /** Leaves a step: the step's own problems stay visible, so Done is the way back when it is fine. */
  function tryBackToSummary() { setView("summary"); }
  const productStatus = draft.archived ? "ARCHIVED" : draft.published ? "ACTIVE" : "DRAFT";

  return (
    <ProductSurface>
      {editing && view === "summary" ? (
      <div className="gp">
        <header className="gp-top">
          <button type="button" className="gp-icon-button" aria-label="Back to products" onClick={() => void leave()}><ArrowLeft size={20} aria-hidden="true" /></button>
          <strong className="gp-top-title">{draft.title || "Product"}</strong>
          <StatusBadge kind="product" value={productStatus} />
          <span className="gp-spacer" />
          <button type="button" className="gp-button is-small" ref={previewButton} onClick={() => b.setPreviewOpen(true)}><Eye size={16} aria-hidden="true" />Preview</button>
          <MoreActions actions={[
            { label: b.dirty ? "Duplicate (save first)" : "Duplicate", disabled: b.saving || b.dirty, onAction: () => void b.duplicate() },
            ...(b.productId && draft.published ? [{ label: b.dirty ? "Move to draft (save first)" : "Move to draft", disabled: b.saving || b.dirty, onAction: () => void b.save(false) }] : []),
            draft.archived ? { label: "Restore", disabled: b.saving, onAction: () => void b.restore() } : { label: "Archive", destructive: true, disabled: b.saving, onAction: () => void b.archive() },
          ]} />
        </header>
        <div className="gp-body is-wide">
          <main className="gp-main gp-sum-page">
            <StepHeading id="gp-heading-summary" icon={Package} eyebrow="Your product" title={draft.title || "Edit product"} hint="Change any part, then save." />
            {b.justSaved && <div role="status" className="gp-banner gp-rise"><Check size={20} aria-hidden="true" /><span>{draft.published ? "Saved. Your changes are in your store." : "Saved."}</span></div>}
            {b.copy && <div role="status" className="gp-banner gp-rise"><Check size={20} aria-hidden="true" /><span>Copy saved as a draft.</span><Link href={`/admin/products/${b.copy.id}`} className="gp-button is-small">Open {b.copy.title}</Link></div>}
            {b.saveError && <div role="alert" className="gp-alert"><CircleAlert size={18} aria-hidden="true" /><span>{b.saveError}</span></div>}
            {b.problems.length > 0 && <div role="alert" className="gp-alert"><CircleAlert size={18} aria-hidden="true" /><span>Fix {b.problems.length === 1 ? "this" : "these"} first: {b.problems.map((problem) => problem.message).join(" ")}</span></div>}
            <ProductSummary b={b} onChange={(target) => goTo(GUIDED_STEPS.indexOf(target))} onExtras={() => openSheet("review")} />
          </main>
        </div>
        {(b.dirty || b.saving || b.canPublish) && (
          <div className={`gp-savebar ${b.dirty ? "is-dirty" : ""}`}>
            <span role="status">{b.saving ? "Saving…" : b.dirty ? (autosavable ? "Saving your draft…" : "You have unsaved changes") : draft.archived ? "Archived. Hidden from your store." : "Draft saved. Not in your store yet."}</span>
            <span className="gp-spacer" />
            {b.dirty && <button type="button" className="gp-button is-ghost" disabled={b.saving || b.uploading} onClick={() => void b.discard()}>Discard</button>}
            {b.dirty && !b.canPublish && <button type="button" className="gp-button is-primary" disabled={b.saving || b.uploading} onClick={() => void b.save()}>{b.saving ? "Saving…" : "Save changes"}</button>}
            {b.dirty && b.canPublish && <button type="button" className="gp-button" disabled={b.saving || b.uploading} onClick={() => void b.save()}>Save draft</button>}
            {b.canPublish && <button type="button" className="gp-button is-primary" disabled={b.saving || b.uploading} onClick={() => void b.save(true)}><Send size={16} aria-hidden="true" />Publish product</button>}
          </div>
        )}
      </div>
      ) : (
      <div className="gp">
        <header className="gp-top">
          {editing
            ? <button type="button" className="gp-icon-button" aria-label="Back to the product" onClick={() => tryBackToSummary()}><ArrowLeft size={20} aria-hidden="true" /></button>
            : <button type="button" className="gp-icon-button" aria-label="Close and go back to products" onClick={() => void leave()}><X size={20} aria-hidden="true" /></button>}
          <strong className="gp-top-title">{editing ? `Change ${stepLabel(step, draft.physical).toLowerCase()}` : "New product"}</strong>
          {!editing && <nav aria-label="Steps" className="gp-steps">
            <ol>
              {GUIDED_STEPS.map((entry, position) => {
                const Icon = entry === "stock" ? sixthIcon : STEP_ICONS[entry];
                const isNow = position === index && !done;
                const isDone = Boolean(done) || position < index;
                const reached = !isDone && !isNow && position <= furthest;
                const label = stepLabel(entry, draft.physical);
                return (
                  <li key={entry} className="gp-step-item">
                    {position > 0 && <span className={`gp-step-line ${position <= Math.max(index, done ? 7 : 0) ? "is-on" : ""}`} aria-hidden="true" />}
                    <button type="button" className={`gp-dot ${isNow ? "is-now" : isDone ? "is-done" : reached ? "is-reached" : ""}`} aria-current={isNow ? "step" : undefined} aria-label={`Step ${position + 1}: ${label}${isNow ? ", current" : isDone ? ", done" : reached ? ", visited" : ""}`} disabled={Boolean(done) || !canVisit(position, furthest)} onClick={() => goTo(position)}>
                      {isDone && !isNow ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <Icon size={17} strokeWidth={1.8} aria-hidden="true" />}
                    </button>
                    {isNow && <span className="gp-step-name" aria-hidden="true">{label}</span>}
                  </li>
                );
              })}
            </ol>
          </nav>}
          {editing && <span className="gp-spacer" />}
          <span role="status" className={`gp-saved ${b.dirty ? "is-kept" : ""}`}>
            {b.saving ? <Loader2 size={15} className="gp-spin" aria-hidden="true" /> : <Cloud size={15} aria-hidden="true" />}
            {b.saving ? "Saving…" : b.autosaveError && b.dirty ? "Not saved. Kept on this device" : editing ? (b.dirty ? (autosavable ? "Saving soon…" : "Not saved yet") : draft.published ? "Saved" : "Draft saved") : done ? "Saved" : b.dirty ? (autosavable ? "Saving soon…" : "Kept on this device") : savedOnline ? "Draft saved" : "Not started"}
          </span>
        </header>
        {!editing && <div className="gp-progress" aria-hidden="true"><span style={{ width: `${Math.round(((done ? 7 : index) / 7) * 100)}%` }} /></div>}

        {done ? (
          <main className="gp-done">
            <span className="gp-done-badge" aria-hidden="true"><Check size={44} strokeWidth={2.6} /></span>
            <h1 id={`gp-heading-${step}`} tabIndex={-1} className="gp-rise" style={{ animationDelay: "380ms" }}>{done === "publish" ? "Your product is live" : "Saved as a draft"}</h1>
            <p className="gp-lead gp-rise" style={{ animationDelay: "460ms" }}>{done === "publish" ? `${draft.title} is in your store now.` : "Only you can see it until you publish it."}</p>
            {!draft.physical && b.productId && <div className="gp-rise gp-done-file" style={{ animationDelay: "520ms" }}><DigitalProductSettings productId={b.productId} /></div>}
            <div className="gp-done-actions gp-rise" style={{ animationDelay: "560ms" }}>
              {b.productId && <Link href={`/admin/products/${b.productId}`} className="gp-button"><PencilLine size={18} aria-hidden="true" />Open the product</Link>}
              <button type="button" className="gp-button is-quiet" onClick={startAnother}><Plus size={18} aria-hidden="true" />Add another product</button>
            </div>
          </main>
        ) : (
          <div className={`gp-body ${step === "review" ? "is-wide" : ""}`}>
            <main className="gp-main">
              {!editing && backup.offer && !b.dirty && index === 0 && backup.offer.draft.title.trim() && (
                <div className="gp-banner gp-rise" role="region" aria-label="Unfinished product">
                  <Cloud size={20} aria-hidden="true" />
                  <span>You have an unfinished product: <strong>{backup.offer.draft.title}</strong></span>
                  <button type="button" className="gp-button is-small" onClick={() => { const saved = backup.offer!; b.setDraft(saved.draft); b.touch(); setWantsChoices(saved.draft.options.length > 0); setSaleOpen(saved.draft.compareAtPrice.trim() !== ""); backup.dismissOffer(); setFurthest(saved.step); goTo(saved.step); }}>Carry on</button>
                  <button type="button" className="gp-button is-small is-quiet" onClick={backup.clear}>Start fresh</button>
                </div>
              )}

              <div key={step} className={`gp-pane is-${direction}`}>
                {step === "basics" && <>
                  <StepHeading id="gp-heading-basics" icon={Tag} eyebrow="Step 1 of 7" title="What are you selling?" />
                  <GuidedField id="pb-title" label="Product name" error={errors.title}>
                    <input id="pb-title" className={`gp-input is-large ${errors.title ? "gp-shake" : ""}`} placeholder="e.g. Linen shirt" value={draft.title} aria-required="true" aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "pb-title-error" : undefined} onChange={(event) => change("title", event.target.value)} />
                  </GuidedField>
                  <fieldset className="gp-fieldset">
                    <legend className="gp-label">What kind of product is it?</legend>
                    <div role="radiogroup" aria-label="What kind of product is it?" className="gp-choices is-two">
                      <ChoiceCard icon={Package} title="Something I post" hint="You pack it and send it" selected={draft.physical} onSelect={() => change("physical", true)} />
                      <ChoiceCard icon={Download} title="A download" hint="A file shoppers get by email" selected={!draft.physical} onSelect={() => change("physical", false)} />
                    </div>
                  </fieldset>
                  <div className="gp-inline-row">
                    <Tag size={18} aria-hidden="true" className="gp-accent" />
                    <span>Category: <strong>{b.category?.label ?? "None yet"}</strong></span>
                    <button type="button" className="gp-link" onClick={() => openSheet("basics")}>{b.category ? "Change" : "Choose"}</button>
                  </div>
                  <div aria-live="polite">
                    {suggestions.length > 0 && <div className="gp-suggest gp-fade" role="group" aria-label="Suggested categories">
                      <Sparkles size={15} aria-hidden="true" className="gp-accent" />
                      <span className="gp-hint">Looks like:</span>
                      {suggestions.map((path) => <button key={path.id} type="button" className="gp-chip is-add" onClick={() => change("categoryId", path.id)}><Plus size={13} aria-hidden="true" />{path.label}</button>)}
                    </div>}
                  </div>
                  <p className="gp-hint">A category suggests sizes and colours for the next steps.</p>
                </>}

                {step === "photos" && <>
                  <StepHeading id="gp-heading-photos" icon={Camera} eyebrow="Step 2 of 7 · optional" title="Add a few photos" hint="The first photo is the one shoppers see first." />
                  <div id="pb-photos" className="gp-embed">
                    <PhotosSection media={draft.media ?? []} options={draft.options} taggingEnabled={b.taggingEnabled} onChange={(media) => { b.setDraft((current) => ({ ...current, media, imageUrl: media[0]?.url ?? "", variants: current.variants.map((variant) => variant.mediaId && !media.some((photo) => photo.id === variant.mediaId) ? { ...variant, mediaId: undefined } : variant) })); b.touch(); }} onBusy={b.setUploading} onDelete={b.api && b.storeId ? (mediaId) => b.api!.deleteMedia(b.storeId!, mediaId) : undefined} onUpload={b.api && b.storeId ? (file, progress) => b.api!.uploadMedia(b.storeId!, file, progress) : undefined} onList={b.api?.listMedia && b.storeId ? () => b.api!.listMedia!(b.storeId!) : undefined} />
                  </div>
                </>}

                {step === "description" && <>
                  <StepHeading id="gp-heading-description" icon={FileText} eyebrow="Step 3 of 7 · optional" title="Describe it in a few lines" hint="What is it, what is it made of, who is it for?" />
                  <DescriptionEditor id="pb-description" value={draft.descriptionDoc ?? null} fallbackText={draft.description} onChange={(document, plainText) => { change("descriptionDoc", document); change("description", plainText); }} />
                </>}

                {step === "price" && <>
                  <StepHeading id="gp-heading-price" icon={Banknote} eyebrow="Step 4 of 7" title="What does it cost?" hint={combinations ? "The starting price. Each size or colour can have its own price." : "The price shoppers pay."} />
                  <GuidedField id="pb-price" label={`Price (${currency})`} error={errors.price}>
                    <input id="pb-price" className={`gp-input is-price ${errors.price ? "gp-shake" : ""}`} inputMode="decimal" placeholder="0.00" value={draft.price} aria-required="true" aria-invalid={Boolean(errors.price)} aria-describedby={errors.price ? "pb-price-error" : undefined} onChange={(event) => change("price", event.target.value)} />
                  </GuidedField>
                  <button type="button" role="switch" aria-checked={saleOpen} className="gp-toggle-row" onClick={() => { if (saleOpen) change("compareAtPrice", ""); setSaleOpen(!saleOpen); }}>
                    <span className="gp-tile is-sale" aria-hidden="true">%</span>
                    <span className="gp-toggle-text"><strong>It&apos;s on sale</strong><span className="gp-hint">Show the old price crossed out</span></span>
                    <span className="gp-switch" aria-hidden="true"><span /></span>
                  </button>
                  {saleOpen && <div className="gp-rise"><GuidedField id="pb-compare" label="Original price" error={errors.compareAtPrice}>
                    <input id="pb-compare" className="gp-input" inputMode="decimal" value={draft.compareAtPrice} aria-invalid={Boolean(errors.compareAtPrice)} aria-describedby={errors.compareAtPrice ? "pb-compare-error" : undefined} onChange={(event) => change("compareAtPrice", event.target.value)} />
                  </GuidedField></div>}
                  <div className="gp-profit">
                    <TrendingUp size={22} aria-hidden="true" />
                    <span>{profit ? `You make ${money(profit.profitMinor)} per sale${profit.marginPercent !== null ? ` (${profit.marginPercent}%)` : ""}.` : "Add what it costs you to see your profit."}</span>
                    <button type="button" className="gp-link" onClick={() => openSheet("price")}>{profit ? "Change" : "Add cost"}</button>
                  </div>
                </>}

                {step === "choices" && <>
                  <StepHeading id="gp-heading-choices" icon={Layers} eyebrow="Step 5 of 7" title="Does it come in sizes or colours?" />
                  <div role="radiogroup" aria-label="Does it come in sizes or colours?" className="gp-choices is-two">
                    <ChoiceCard icon={Package} title="No, just one" hint="One price and one stock count" selected={!wantsChoices} onSelect={() => chooseChoices(false)} />
                    <ChoiceCard icon={Layers} title="Yes, it has choices" hint="Like S, M, L or Oat, Sage" selected={wantsChoices} onSelect={() => chooseChoices(true)} />
                  </div>
                  {wantsChoices && <div className="gp-embed gp-rise">
                    <OptionsGuide stage={draft.options.length === 0 ? 0 : combinations ? 2 : 1} />
                    <GuidedOptions options={draft.options} templates={b.templates} categoryName={b.categoryName} limitError={b.limitError} currency={currency} onChange={(options) => void b.changeOptions(options)} />
                    {versionsSentence(draft.options) && <p className="gp-formula" aria-live="polite"><Layers size={18} aria-hidden="true" className="gp-accent" />{versionsSentence(draft.options)}</p>}
                    {combinations && <GuidedVersions photos={draft.media ?? []} physical={draft.physical} custom={b.metafields} customContext={b.metafieldContext} options={draft.options} variants={draft.variants} currency={currency} onChange={(variants) => { b.setDraft((current) => ({ ...current, variants })); b.touch(); }} />}
                  </div>}
                </>}

                {step === "stock" && (draft.physical ? <>
                  <StepHeading id="gp-heading-stock" icon={Truck} eyebrow="Step 6 of 7" title="Stock and delivery" />
                  {combinations ? (
                    <div className="gp-inline-row"><Layers size={18} aria-hidden="true" className="gp-accent" /><span>Stock is set for each size and colour.</span><button type="button" className="gp-link" onClick={() => goTo(GUIDED_STEPS.indexOf("choices"))}>Change stock</button></div>
                  ) : <>
                    <div className="gp-stock">
                      <span className="gp-tile" aria-hidden="true"><Package size={20} /></span>
                      <span className="gp-toggle-text"><label htmlFor="pb-stock"><strong>How many do you have?</strong></label><span className="gp-hint">{draft.trackInventory === false ? "Stock is not counted" : stock === 0 ? "Shoppers can't buy it while this is 0" : "In stock"}</span></span>
                      {draft.trackInventory !== false && <span className="gp-stepper">
                        <button type="button" aria-label="One fewer" onClick={() => change("stock", String(Math.max(0, stock - 1)))}><Minus size={16} aria-hidden="true" /></button>
                        <input id="pb-stock" inputMode="numeric" value={draft.stock} placeholder="0" aria-invalid={Boolean(errors.stock)} aria-describedby={errors.stock ? "pb-stock-error" : undefined} onChange={(event) => change("stock", event.target.value)} />
                        <button type="button" aria-label="One more" onClick={() => change("stock", String(stock + 1))}><Plus size={16} aria-hidden="true" /></button>
                      </span>}
                    </div>
                    {errors.stock && <p id="pb-stock-error" role="alert" className="gp-error">{errors.stock}</p>}
                    <label className="gp-check"><input type="checkbox" checked={draft.trackInventory === false} onChange={(event) => change("trackInventory", !event.target.checked)} />Don&apos;t count stock for this product</label>
                  </>}
                  <div className="gp-inline-row"><Truck size={18} aria-hidden="true" className="gp-accent" /><span>Shoppers pay your store&apos;s delivery charge. Add a weight for parcels and customs.</span></div>
                </> : <>
                  <StepHeading id="gp-heading-stock" icon={Download} eyebrow="Step 6 of 7" title="The file shoppers get" hint="You upload it straight after saving. Shoppers get a private download link by email once they pay." />
                  <div className="gp-inline-row"><CircleAlert size={18} aria-hidden="true" className="gp-accent" /><span>One file, up to 50 MB. You can limit how many times it is downloaded.</span></div>
                </>)}

                {step === "review" && <>
                  <StepHeading id="gp-heading-review" icon={Eye} tone="lime" eyebrow="Step 7 of 7" title="Looks good?" hint="This is your product page as shoppers see it. Try the options. Use the steps at the top to change anything." />
                  {b.saveError && <div role="alert" className="gp-alert"><CircleAlert size={18} aria-hidden="true" />{b.saveError}</div>}
                  {b.problems.length > 0 && <div role="alert" className="gp-alert"><CircleAlert size={18} aria-hidden="true" /><span>Fix {b.problems.length === 1 ? "this" : "these"} first: {b.problems.map((problem) => problem.message).join(" ")}</span></div>}
                  <div className="gp-review">
                    <div className="gp-review-page"><BuyerPreview mediaEnabled={b.taggingEnabled} draft={draft} currency={currency} categoryLabel={b.category?.label} /></div>
                    <div className="gp-review-side">
                      <div className="gp-card">
                        <strong className="gp-card-title">{readiness.ready ? <Check size={18} aria-hidden="true" className="gp-ok" /> : <CircleAlert size={18} aria-hidden="true" className="gp-warn" />}{readiness.summary}</strong>
                        <ul className="gp-checks">{readiness.items.map((item) => <li key={item.id} className={item.done ? "is-done" : item.essential ? "is-missing" : ""}>{item.done ? <Check size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}<span>{item.done ? item.label : item.hint}</span></li>)}</ul>
                      </div>
                      <MoreOptionsButton label="Extras (optional)" hint="Collections, Google" onOpen={() => openSheet("review")} />
                      <fieldset className="gp-fieldset">
                        <legend className="gp-label">When should it go live?</legend>
                        <div role="radiogroup" aria-label="When should it go live?" className="gp-pills">
                          <button type="button" role="radio" aria-checked={mode === "publish"} className="gp-pill" onClick={() => setMode("publish")}><Send size={15} aria-hidden="true" />Publish now</button>
                          <button type="button" role="radio" aria-checked={mode === "draft"} className="gp-pill" onClick={() => setMode("draft")}><PencilLine size={15} aria-hidden="true" />Keep as draft</button>
                        </div>
                      </fieldset>
                    </div>
                  </div>
                </>}

                {MORE_HINTS[step] && <MoreOptionsButton hint={MORE_HINTS[step]!} onOpen={() => openSheet(step)} />}
              </div>

              <div className="gp-nav">
                {!editing && index > 0 && <button type="button" className="gp-button is-ghost" onClick={() => goTo(index - 1)}><ArrowLeft size={18} aria-hidden="true" />Back</button>}
                <span className="gp-spacer" />
                {!editing && OPTIONAL_STEPS.has(step) && <button type="button" className="gp-button is-ghost" onClick={() => goTo(index + 1)}>Skip</button>}
                <button type="button" className="gp-button is-primary" disabled={b.saving || b.uploading} onClick={() => void next()}>
                  {b.saving ? "Saving…" : editing ? "Done" : nextLabel}{editing ? <Check size={18} aria-hidden="true" /> : <NextIcon size={18} aria-hidden="true" className={b.saving ? "gp-spin" : undefined} />}
                </button>
              </div>
            </main>

            {step !== "review" && <aside className="gp-preview" aria-label="Live preview">
              <span className="gp-preview-label"><Eye size={16} aria-hidden="true" />Live preview</span>
              <div className="gp-preview-card">
                <div className="gp-preview-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {photoUrl ? <img src={photoUrl} alt="" /> : <Camera size={56} strokeWidth={1} aria-hidden="true" />}
                  {onSale && wasMinor > priceMinor && <span className="gp-sale-badge">Sale</span>}
                </div>
                <strong>{draft.title.trim() || "Your product"}</strong>
                <span className="gp-preview-price"><strong>{Number.isFinite(priceMinor) && priceMinor > 0 ? money(priceMinor) : "No price yet"}</strong>{onSale && wasMinor > priceMinor && <s>{money(wasMinor)}</s>}</span>
                <span className="gp-hint gp-preview-line">{draft.physical ? <Truck size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}{!draft.physical ? "Instant download" : draft.trackInventory === false || combinations || stock > 0 ? "In stock · ready to send" : "No stock yet"}</span>
              </div>
            </aside>}
          </div>
        )}
      </div>
      )}

      {editing && <Sheet open={b.previewOpen} onOpenChange={b.setPreviewOpen}>
        <ProductSheetContent className="gp gp-sheet overflow-y-auto" onCloseAutoFocus={(event) => { event.preventDefault(); previewButton.current?.focus(); }}>
          <SheetTitle>Shopper preview</SheetTitle>
          <SheetDescription className="gp-hint">Try the options. Nothing is ordered.</SheetDescription>
          <div className="gp-sheet-body"><BuyerPreview mediaEnabled={b.taggingEnabled} draft={draft} currency={currency} categoryLabel={b.category?.label} /></div>
        </ProductSheetContent>
      </Sheet>}

      {sheet !== null && <Sheet open onOpenChange={(open) => { if (!open) closeSheet(); }}>
        <ProductSheetContent className="gp gp-sheet overflow-y-auto" onCloseAutoFocus={(event) => event.preventDefault()} onOpenAutoFocus={(event) => {
          // Start in the field that needs fixing, else the first field, never on a help icon.
          event.preventDefault();
          const panel = event.currentTarget as HTMLElement;
          const id = focusTarget.current;
          focusTarget.current = null;
          const target = (id && document.getElementById(id)) || panel.querySelector<HTMLElement>(".gp-sheet-body :is(input, select, textarea)") || panel;
          target.focus();
        }}>
          <SheetTitle>{sheet ? SHEET_TITLES[sheet] : ""}</SheetTitle>
          <SheetDescription className="gp-hint">All optional. Leave anything empty.</SheetDescription>
          <div className="gp-sheet-body">
            {sheet === "basics" && <CategorySection taxonomy={b.taxonomy} loading={b.taxonomyLoading} error={b.taxonomyError} selectedId={draft.categoryId} onSelect={(id) => change("categoryId", id)} onCreate={b.taxonomyClient && b.storeId ? async (input) => { const created = await b.taxonomyClient!.createCategory(b.storeId!, input); b.setTaxonomy((current) => current ? { ...current, categories: [...current.categories, created] } : current); return created; } : undefined} />}
            {sheet === "description" && <GuidedField id="pb-specs" label="Specifications" hint="One detail per line, for example Material: Cotton. Shown as a table.">
              <textarea id="pb-specs" className="gp-input is-area" rows={5} maxLength={12000} value={draft.specificationsText ?? ""} placeholder={"Material: Cotton\nCare: Machine wash at 30°C"} onChange={(event) => change("specificationsText", event.target.value)} />
            </GuidedField>}
            {sheet === "price" && <CostAndUnitFields draft={draft} errors={errors} currency={currency} onChange={change} />}
            {sheet === "stock" && <>
              {!combinations && <>
                <GuidedField id="pb-sku" label="Stock code (SKU)" error={errors.sku} hint="Your own code, for example MUG-001."><input id="pb-sku" className="gp-input" value={draft.sku} onChange={(event) => change("sku", event.target.value)} /></GuidedField>
                <GuidedField id="pb-barcode" label="Barcode" error={errors.barcode}><input id="pb-barcode" className="gp-input" maxLength={80} value={draft.barcode} onChange={(event) => change("barcode", event.target.value)} /></GuidedField>
                <GuidedField id="pb-low-stock" label="Warn me when stock drops to" error={errors.lowStockThreshold}><input id="pb-low-stock" className="gp-input" inputMode="numeric" placeholder="5" value={draft.lowStockThreshold} onChange={(event) => change("lowStockThreshold", event.target.value)} /></GuidedField>
              </>}
              <ShippingSection draft={draft} errors={errors} hasCombinations={combinations} onChange={change} />
            </>}
            {sheet === "review" && <>
              <OrganizationSection draft={draft} onChange={change} categories={b.categoryPaths} brands={b.storeId ? b.repository.getBrands?.(b.storeId) ?? [] : []} />
              <SeoSection draft={draft} errors={errors} storeName={b.activeStore?.name ?? ""} storeSlug={b.activeStore?.slug ?? ""} saved={false} onChange={change} />
              <PersonalisationSection collapsible fields={draft.personalisation ?? []} onChange={(fields) => change("personalisation", fields)} />
              <QuantityRuleSection collapsible rule={draft.quantityRule ?? null} onChange={(rule) => change("quantityRule", rule)} />
              {b.api && <MetafieldsSection collapsible state={b.metafields} context={b.metafieldContext} />}
            </>}
          </div>
          <div className="gp-sheet-foot"><button type="button" className="gp-button is-primary" onClick={closeSheet}><Check size={18} aria-hidden="true" />Done</button></div>
        </ProductSheetContent>
      </Sheet>}
      {b.confirmation.dialog}
    </ProductSurface>
  );
}

const GUIDE_STEPS = ["Pick what shoppers choose", "Add the options", "Set price and stock"];

/** Three small steps at the top of "Sizes and colours", so it is clear what comes next. */
function OptionsGuide({ stage }: { stage: number }) {
  return (
    <ol className="gp-guide" aria-label="How versions work">
      {GUIDE_STEPS.map((label, position) => (
        <li key={label} className={position < stage ? "is-done" : position === stage ? "is-now" : ""} aria-current={position === stage ? "step" : undefined}>
          <span className="gp-guide-mark" aria-hidden="true">{position < stage ? "✓" : position + 1}</span>{label}
        </li>
      ))}
    </ol>
  );
}
