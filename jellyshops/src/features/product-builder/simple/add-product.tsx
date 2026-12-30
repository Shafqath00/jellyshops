"use client";

import { ArrowLeft, ChevronDown, CircleAlert, Eye, Lightbulb, Loader2, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { plainTextToRichTextDocument } from "@jelly/storefront-schema";
import { MoreActions, StatusBadge } from "@/components/admin";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import Link, { adminPagePath, useAdminRouter, useShopAdminHref } from "@/features/admin/admin-routing";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";
import { useLaunchStatus } from "@/features/launch/api";
import { shopPreviewAddress } from "@/features/launch/shop-preview";
import { FlatMascot } from "@/features/mascot/flat-mascot";
import { formatMoney, majorToMinor, type Currency, type Product, type ProductOption, type ProductVariant } from "@/lib/domain";
import { BuyerPreview } from "../buyer-preview";
import { effectiveHandle, validateBuilderDraft, type DraftErrors, type ProductDraft } from "../draft";
import { currencySymbol } from "../guided/guided-options";
import { useDraftBackup } from "../guided/use-draft-backup";
import { profitSummary } from "../pricing";
import { ProductSheetContent } from "../product-sheet";
import { ProductSurface } from "../product-surface";
import { productReadiness } from "../readiness";
import { DescriptionEditor } from "../sections/description-editor";
import { FIELD_IDS, useProductBuilder } from "../use-product-builder";
import { LINE_STARTERS, TIPS, cleanMoney, inPlainWords, priceFollowers, shareField, shareWithNew, sharedFieldErrors, withStarter, type SharedField, type TipId } from "./add-product-model";
import { DownloadFile } from "./download-file";
import { MoreSettings, SettingPanel } from "./more-settings";
import { ProductChoices, startChoice } from "./product-choices";
import { ProductExtras, filledExtras, type ExtraId } from "./product-extras";
import { ProductPhotos } from "./product-photos";
import { PANEL_OF, openSaved, ownFields, plainWords, readShared, type PanelId } from "./saved-product";
import { VersionList } from "./version-list";
import "./add-product.css";

/** One in stock, so a product put on sale straight away can be bought. */
const START = { stock: "1" };
/** These have a panel of their own on a saved product. */
const IN_PANELS: ExtraId[] = ["message", "google"];
const PHONE = "(max-width: 767px)";
const phoneQuery = () => typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(PHONE) : null;
const watchPhone = (changed: () => void) => { const query = phoneQuery(); query?.addEventListener?.("change", changed); return () => query?.removeEventListener?.("change", changed); };
const usePhone = () => useSyncExternalStore(watchPhone, () => phoneQuery()?.matches ?? false, () => false);

/**
 * "Add a product" on one page. Only a name and a price are needed; the rest can wait. It saves a draft on its own once
 * it has both, and "Add to shop" puts it on sale. Rarer settings live on the product's own page once it is saved.
 */
export function AddProduct() { return <ProductPage />; }

/** A saved product on the same page, with everything it holds. The rarer settings are a list at the end, each in a panel. */
export function EditProduct({ product }: { product: Product }) { return <ProductPage initial={product} />; }

const isFormatted = (draft: ProductDraft) => Boolean(draft.descriptionDoc) && plainWords(draft.descriptionDoc) === null;

function ProductPage({ initial }: { initial?: Product }) {
  const editing = Boolean(initial);
  const router = useAdminRouter();
  const adminHref = useShopAdminHref();
  const phone = usePhone();
  const [tip, setTip] = useState<TipId>("start");
  const [openParts, setOpenParts] = useState<ReadonlySet<string>>(new Set());
  const [panel, setPanel] = useState<{ id: PanelId; focusId: string | null } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const previewButton = useRef<HTMLButtonElement>(null);
  /** The versions that follow the price at the top, noted when the merchant starts typing in it. */
  const [followers, setFollowers] = useState<ReadonlySet<string>>();
  const [files, setFiles] = useState<number | null>(null);
  const [fileError, setFileError] = useState("");
  /** Pressed while a photo or a background save was still running; it goes ahead as soon as that is finished. */
  const [waiting, setWaiting] = useState(false);
  const [done, setDone] = useState(false);
  const lastChoices = useRef<ProductOption[]>([]);
  const toggle = (part: string) => setOpenParts((current) => { const next = new Set(current); if (!next.delete(part)) next.add(part); return next; });

  /** On a phone the field may sit in a folded part: open that part, then go to it. */
  function goTo(id: string) {
    const folded = document.getElementById(id)?.closest<HTMLElement>("[data-part][hidden]")?.dataset.part;
    if (folded) setOpenParts((current) => new Set(current).add(folded));
    window.requestAnimationFrame(() => document.getElementById(id)?.focus());
  }
  const b = useProductBuilder(initial, {
    startWith: START,
    openWith: openSaved,
    onInvalid: (field) => {
      const id = editing && field ? PANEL_OF[field] : undefined;
      if (id) setPanel({ id, focusId: field === "personalisation" ? "pb-personalisation-missing" : FIELD_IDS[field!] });
      else goTo(field ? FIELD_IDS[field] : "ap-problems");
      return true;
    },
  });
  const { draft, change, currency, dirty, saving, uploading, save, setDraft, combinations: versions, shownErrors, limitError, problems, api, storeId, productId, changeOptions, confirmation, startAnother, touch, saveError, autosaveError, setUploading, form } = b;
  // What is open on the page starts from what the product already has.
  const [extras, setExtras] = useState<ExtraId[]>(() => editing ? filledExtras(draft) : []);
  const [wasOpen, setWasOpen] = useState(editing && draft.compareAtPrice !== "");
  const [costOpen, setCostOpen] = useState(editing && draft.cost !== "");
  const [many, setMany] = useState(draft.options.length > 0);
  const [formatted, setFormatted] = useState(() => isFormatted(draft));
  /** Goes up when changes are discarded, so fields that keep their own text start again. */
  const [round, setRound] = useState(0);
  function showWhatIsSet(from: ProductDraft) {
    setMany(from.options.length > 0); setWasOpen(Boolean(from.compareAtPrice)); setCostOpen(Boolean(from.cost)); setExtras(filledExtras(from)); setFormatted(isFormatted(from));
  }
  const live = draft.published, archived = Boolean(draft.archived);
  const differs = useMemo(() => ownFields(draft), [draft]);
  const check = useMemo(() => validateBuilderDraft(draft), [draft]);
  const own = useMemo(() => sharedFieldErrors(draft), [draft]);
  const errors = inPlainWords({ ...shownErrors, ...own });
  const complete = Object.keys(check.fields).length === 0 && check.problems.length === 0 && Object.keys(own).length === 0 && !limitError;

  // A draft saves itself a moment after the merchant stops typing. Once it is in the shop, changes wait for the button.
  const failedDraft = useRef<ProductDraft | null>(null);
  const autosavable = Boolean(api) && !done && !waiting && !live && !archived && draft.title.trim() !== "" && complete;
  useEffect(() => {
    if (!autosavable || !dirty || saving || uploading || failedDraft.current === draft) return;
    const timer = window.setTimeout(() => { void save(false, true).then((saved) => { if (!saved) failedDraft.current = draft; }); }, 2000);
    return () => window.clearTimeout(timer);
  }, [autosavable, dirty, saving, uploading, draft, save]);

  const backup = useDraftBackup({ storeId, draft, step: 0, active: dirty && !done && !productId });
  const clearBackup = backup.clear;
  const savedOnline = Boolean(productId) && !dirty;
  useEffect(() => { if (savedOnline) clearBackup(); }, [savedOnline, clearBackup]);

  /** Changes a field that every size and colour shares. */
  function changeShared<K extends keyof ProductDraft>(field: K, value: ProductDraft[K], shared: SharedField) {
    change(field, value);
    setDraft((current) => shareField({ ...current, price: draft.price }, current, shared, followers));
  }
  async function changeChoices(options: ProductOption[]) {
    const known = new Set(draft.variants.map((variant) => variant.id));
    await changeOptions(options);
    setDraft((current) => shareWithNew(current, known));
  }
  function changeVersions(update: (variants: ProductVariant[]) => ProductVariant[]) {
    setDraft((current) => readShared({ ...current, variants: update(current.variants) }));
    touch();
  }
  async function chooseMany(yes: boolean) {
    setTip(yes ? "choices" : "stock");
    if (yes === many) return;
    if (editing && !yes && !(await confirmation.ask({ title: "Sell it as just one?", description: "Its sizes and colours go away, with the price and stock of each one. Nothing changes in your shop until you save.", confirmLabel: "Yes, just one", destructive: true }))) return;
    setMany(yes);
    if (yes) void changeChoices(lastChoices.current.length ? lastChoices.current : [startChoice("size", 0, ["Small", "Large"])]);
    else { lastChoices.current = draft.options; void changeChoices([]); }
  }
  function choosePhysical(physical: boolean) {
    setTip(physical ? "delivery" : "file");
    if (physical === draft.physical) return;
    setFileError("");
    change("physical", physical);
    // A download never runs out.
    changeShared("trackInventory", physical, "trackInventory");
  }
  const describe = (text: string) => { change("description", text); change("descriptionDoc", text.trim() ? plainTextToRichTextDocument(text) : null); };

  async function addToShop() {
    if (Object.keys(own).length) { goTo(FIELD_IDS[Object.keys(own)[0] as keyof DraftErrors]); return; }
    const ready = Object.keys(validateBuilderDraft(draft).fields).length === 0;
    if (ready && !draft.physical && !files) {
      setFileError(files === null && productId ? "" : "Add the file shoppers will get.");
      if (files !== null || !productId) { goTo("ap-file"); return; }
    }
    // The first time it goes on sale is worth a page of its own; later changes just say they are saved.
    if (await save(true)) { clearBackup(); if (!live) setDone(true); }
  }
  useEffect(() => {
    if (!waiting || saving || uploading) return;
    const timer = window.setTimeout(() => { setWaiting(false); void addToShop(); }, 0);
    return () => window.clearTimeout(timer);
  });
  const press = () => { if (archived) void save(); else if (saving || uploading) setWaiting(true); else void addToShop(); };
  async function undo() {
    const back = await b.discard();
    if (back) { showWhatIsSet(back); setRound((current) => current + 1); }
  }

  /** A file belongs to a saved product, so the draft is brought up to date before the file is sent. */
  async function prepareForFile(): Promise<string | null> {
    if (!dirty) return null;
    if (live) return "Save your changes first, then add the file.";
    return await save(false, true) ? null : "Finish the name and price first, then add the file.";
  }

  async function leave(event: React.MouseEvent) {
    if (!dirty && !uploading) return;
    event.preventDefault();
    if (autosavable && !uploading && !saving && await save(false, true)) { router.push("/admin/products"); return; }
    const kept = !productId && !uploading;
    if (kept || await confirmation.ask({ title: "Leave without saving?", description: "Your latest changes to this product have not been saved.", confirmLabel: "Leave", destructive: true })) router.push("/admin/products");
  }

  function again() {
    if (editing) { router.push("/admin/products/new"); return; }
    startAnother();
    // The saved product keeps its address; this one starts at the "new" address again.
    if (adminPagePath(window.location.pathname).startsWith("/admin/products")) window.history.replaceState(null, "", adminHref("/admin/products/new"));
    lastChoices.current = [];
    setDone(false); setMany(false); setWasOpen(false); setCostOpen(false); setExtras([]); setFormatted(false); setFiles(null); setFileError(""); setTip("start"); setOpenParts(new Set());
    window.scrollTo?.({ top: 0 });
    window.requestAnimationFrame(() => document.getElementById("pb-title")?.focus());
  }
  function carryOn() {
    const kept = backup.offer?.draft;
    if (!kept) return;
    setDraft(kept); touch(); backup.dismissOffer();
    showWhatIsSet(kept);
  }

  const money = (minor: number) => formatMoney(minor, currency as Currency);
  const priceMinor = majorToMinor(draft.price), wasMinor = majorToMinor(draft.compareAtPrice);
  const priceText = money(priceMinor > 0 ? priceMinor : 0);
  const showWas = (wasOpen || draft.compareAtPrice !== "") && !differs.compareAtPrice, showCost = (costOpen || draft.cost !== "") && !differs.cost;
  const profit = showCost && !errors.cost ? profitSummary(draft.price, draft.cost) : null;
  const missing = editing && tip === "start" ? productReadiness(draft).items.find((item) => !item.done) : undefined;
  const hint = !editing || tip !== "start" ? TIPS[tip] : archived ? { title: "Selling it again?", text: "Bring it back as a draft, check it over, then add it to your shop." } : missing ? { title: "One thing to add", text: missing.hint } : { title: "It has everything it needs", text: "Change anything here. Shoppers see it once you save." };
  const counted = draft.physical && draft.trackInventory !== false;
  const name = draft.title.trim() || "Your product";
  const status = saving ? "Saving…" : uploading ? "Adding your photo…"
    : autosaveError && dirty ? `Not saved. ${autosaveError}`
    : archived ? dirty ? "Changes not saved yet" : "Archived. Shoppers can’t see it."
    : live ? dirty ? "Changes not saved yet" : "Saved. Shoppers can see it."
    : !dirty && productId ? "Draft saved. Only you can see it."
    : autosavable && dirty ? "Saving…"
    : dirty ? "Kept on this device until it has a name and a price" : "Saves as you type";

  const moneyField = (id: string, label: string, value: string, error: string | undefined, onChange: (value: string) => void, focusTip: TipId) => (
    <div className="ap-field">
      <label htmlFor={id} className="ap-label">{label}</label>
      <span className="ap-money"><span aria-hidden="true">{currencySymbol(currency)}</span>
        <input id={id} className="ap-input" inputMode="decimal" placeholder="0.00" value={value} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${id}-error` : undefined} aria-required={id === "pb-price" || undefined} onFocus={() => { setTip(focusTip); if (id === "pb-price") setFollowers(priceFollowers(draft)); }} onBlur={() => { setFollowers(undefined); }} onChange={(event) => onChange(cleanMoney(event.target.value))} /></span>
    </div>
  );
  const problem = (id: string, message?: string) => message ? <p id={`${id}-error`} role="alert" className="ap-error"><CircleAlert size={15} aria-hidden="true" />{message}</p> : null;

  if (done) return (
    <ProductSurface className="ap">
      <Added name={name} handle={effectiveHandle(draft)} onAgain={again} onEdit={() => { setDone(false); setTip("start"); }} />
    </ProductSurface>
  );

  const basics = (
    <section key="basics" className="ap-section" aria-labelledby="ap-basics">
      <h2 id="ap-basics">What are you selling?</h2>
      <div className="ap-field">
        <label htmlFor="pb-title" className="ap-label">Name</label>
        <input id="pb-title" className="ap-input" value={draft.title} placeholder="Enamel mug" aria-required="true" aria-invalid={Boolean(errors.title) || undefined} aria-describedby={errors.title ? "pb-title-error" : undefined} onFocus={() => setTip("name")} onChange={(event) => change("title", event.target.value)} />
        {problem("pb-title", errors.title)}
      </div>
      <Fold id="description" title="Description" summary={draft.description.trim() || "What it is, and why they’d love it"} phone={phone} open={openParts.has("description")} onToggle={toggle}>
        {formatted ? <div className="ap-field ap-embed"><span className="ap-label" aria-hidden="true">Describe it</span>
          <DescriptionEditor key={round} id="pb-description" label="Describe it" value={draft.descriptionDoc ?? null} fallbackText={draft.description} onChange={(document, words) => { change("descriptionDoc", document); change("description", words); }} /></div>
        : <div className="ap-field">
          <label htmlFor="pb-description" className="ap-label">Describe it</label>
          <textarea id="pb-description" rows={4} className="ap-input" value={draft.description} placeholder="What is it, and why would someone love it?" onFocus={() => setTip("description")} onChange={(event) => describe(event.target.value)} />
          <div className="ap-starters"><span>Add a line about</span>{LINE_STARTERS.map((line) => <button key={line.label} type="button" className="ap-text-button" onClick={() => {
            const text = withStarter(draft.description, line.text);
            describe(text); setTip("description");
            window.requestAnimationFrame(() => { const box = document.getElementById("pb-description") as HTMLTextAreaElement | null; box?.focus(); box?.setSelectionRange(text.length, text.length); });
          }}>{line.label}</button>)}
            {editing && <button type="button" className="ap-text-button" onClick={() => setFormatted(true)}>Add bold, lists or links</button>}</div>
        </div>}
      </Fold>
    </section>
  );
  const photos = (
    <section key="photos" className="ap-section" aria-labelledby="ap-photos">
      <div><h2 id="ap-photos">Photos</h2><p className="ap-hint">Three is plenty. The first one shows on your shop page.</p></div>
      <ProductPhotos media={draft.media ?? []} onBusy={setUploading} onFailed={() => setWaiting(false)} onFocus={() => setTip("photo")}
        onUpload={api && storeId ? (file, progress) => api!.uploadMedia(storeId!, file, progress) : undefined}
        onAdd={(photo) => { setDraft((current) => { const list = current.media ?? []; if (list.some((item) => item.id === photo.id)) return current; const media = [...list, { ...photo, appliesTo: {}, position: list.length }]; return { ...current, media, imageUrl: media[0].url }; }); touch(); }}
        onChange={(media) => { setDraft((current) => ({ ...current, media: media.map((photo, position) => ({ ...photo, position })), imageUrl: media[0]?.url ?? "" })); touch(); }} />
      {editing && (draft.media?.length ?? 0) > 0 && <button type="button" className="ap-text-button ap-start" aria-haspopup="dialog" onClick={() => setPanel({ id: "photos", focusId: null })}>Describe or change your photos</button>}
    </section>
  );

  return (
    <ProductSurface className="ap">
      <form ref={form} aria-label={editing ? "Change this product" : "Add a product"} noValidate onSubmit={(event) => event.preventDefault()}>
        <div className="ap-bar">
          <Link href="/admin/products" className="ap-back" onClick={(event: React.MouseEvent) => void leave(event)}><ArrowLeft size={18} aria-hidden="true" />Products</Link>
          <span role="status" className={`ap-status ${autosaveError && dirty ? "is-wrong" : ""}`}>{status}</span>
          {editing && dirty && (live || archived) && <button type="button" className="ap-text-button" disabled={saving || uploading} onClick={() => void undo()}>Undo changes</button>}
          <button type="button" className="ap-button is-main" disabled={waiting || ((live || archived) && !dirty) || (archived && (saving || uploading))} onClick={press}>{waiting && <Loader2 size={16} className="ap-spin" aria-hidden="true" />}{waiting ? "Just a moment…" : live || archived ? "Save changes" : "Add to shop"}</button>
        </div>
        {editing ? <div className="ap-head is-saved">
          <div className="ap-title"><h1>{name}</h1><StatusBadge kind="product" value={archived ? "ARCHIVED" : live ? "ACTIVE" : "DRAFT"} /></div>
          <div className="ap-head-actions">
            <button type="button" ref={previewButton} className="jk-button" aria-haspopup="dialog" onClick={() => setPreviewing(true)}><Eye size={16} aria-hidden="true" />See it as a shopper</button>
            <MoreActions actions={[
              { label: dirty ? "Make a copy (save first)" : "Make a copy", disabled: saving || dirty, onAction: () => void b.duplicate() },
              ...(live ? [{ label: dirty ? "Take it off sale (save first)" : "Take it off sale", disabled: saving || dirty, onAction: () => void save(false) }] : []),
              ...(archived ? [] : [{ label: "Archive", destructive: true, disabled: saving, onAction: () => void b.archive() }]),
            ]} />
          </div>
        </div> : <div className="ap-head"><h1>Add a product</h1>
          {phone && <><p className="ap-hint">You only need a name and a price.</p><button type="button" className="ap-text-button" onClick={() => document.getElementById("ap-preview")?.scrollIntoView?.({ behavior: "smooth" })}><Eye size={16} aria-hidden="true" />See the preview</button></>}
        </div>}
        {archived && <div className="ap-note"><span>You archived this product, so shoppers can’t see it.</span><button type="button" className="ap-button" disabled={saving || dirty} onClick={() => void b.restore()}>Bring it back as a draft</button></div>}
        {b.copy && <div role="status" className="ap-note"><span>Your copy is saved as a draft.</span><Link href={`/admin/products/${b.copy.id}`} className="ap-text-button">Open {b.copy.title}</Link></div>}
        {saveError && <div role="alert" className="ap-note is-wrong"><CircleAlert size={18} aria-hidden="true" /><span><strong>{live ? "Your changes aren’t saved." : editing ? "That didn’t work." : "It isn’t in your shop yet."}</strong> {saveError}</span></div>}
        {(problems.length > 0 || limitError) && <div id="ap-problems" tabIndex={-1} role="alert" className="ap-note is-wrong"><CircleAlert size={18} aria-hidden="true" /><span>{limitError || problems.map((item) => item.message).join(" ")}</span></div>}
        {backup.offer && !dirty && !productId && backup.offer.draft.title.trim() && (
          <div role="region" aria-label="Unfinished product" className="ap-note"><span>You started <strong>{backup.offer.draft.title}</strong> earlier.</span>
            <button type="button" className="ap-button" onClick={carryOn}>Carry on</button><button type="button" className="ap-text-button" onClick={backup.clear}>Start fresh</button></div>
        )}

        <div className="ap-columns">
          <div className="ap-sheet">
            {phone ? [photos, basics] : [basics, photos]}

            <section className="ap-section" aria-labelledby="ap-price">
              <h2 id="ap-price">Price</h2>
              <div className="ap-row">
                {moneyField("pb-price", "What shoppers pay", draft.price, errors.price, (value) => changeShared("price", value, "price"), "price")}
                {showWas && moneyField("pb-compare", "Price before", draft.compareAtPrice, errors.compareAtPrice, (value) => { setWasOpen(true); changeShared("compareAtPrice", value, "compareAtPrice"); }, "was")}
                {showCost && moneyField("pb-cost", "What it cost you", draft.cost, errors.cost, (value) => { setCostOpen(true); changeShared("cost", value, "cost"); }, "cost")}
              </div>
              {problem("pb-price", errors.price)}{showWas && problem("pb-compare", errors.compareAtPrice)}{showCost && problem("pb-cost", errors.cost)}
              {profit && <p className="ap-hint" role="status">{profit.profitMinor >= 0 ? <>You make <strong>{money(profit.profitMinor)}</strong> on each one.</> : <>You lose <strong>{money(-profit.profitMinor)}</strong> on each one.</>} Only you can see this.</p>}
              {(differs.price || differs.compareAtPrice || differs.cost) && <p className="ap-hint">Some sizes or colours have their own {[differs.price && "price", differs.compareAtPrice && "price before a sale", differs.cost && "cost"].filter(Boolean).join(" and ")}. Change those in the list below.</p>}
              {((!showWas && !differs.compareAtPrice) || (!showCost && !differs.cost)) && <div className="ap-chips">
                {!showWas && !differs.compareAtPrice && <button type="button" className="ap-chip" onClick={() => { setWasOpen(true); goTo("pb-compare"); }}><Plus size={16} aria-hidden="true" />Price before a sale</button>}
                {!showCost && !differs.cost && <button type="button" className="ap-chip" onClick={() => { setCostOpen(true); goTo("pb-cost"); }}><Plus size={16} aria-hidden="true" />What it cost you</button>}
              </div>}
            </section>

            <Fold section id="choices" title="Does it come in sizes or colours?" phone={phone} open={openParts.has("choices")} onToggle={toggle}
              summary={versions ? `${draft.variants.length} ${draft.variants.length === 1 ? "version" : "versions"}` : counted ? `Just one, ${draft.stock.trim() || "0"} in stock` : "Just one"}>
              <div role="group" aria-label="Does it come in sizes or colours?" className="ap-two">
                <Option title="No, just one" hint="One price, one stock count" on={!many} onPick={() => void chooseMany(false)} />
                <Option title="Yes, it does" hint="Small and large, blue and white" on={many} onPick={() => void chooseMany(true)} />
              </div>
              {!versions && draft.physical && <div className="ap-row">
                <div className="ap-field"><label htmlFor="pb-stock" className="ap-label">How many do you have?</label>
                  <input id="pb-stock" className="ap-input is-price" inputMode="numeric" value={counted ? draft.stock : ""} disabled={!counted} aria-invalid={Boolean(errors.stock) || undefined} aria-describedby={errors.stock ? "pb-stock-error" : undefined} onFocus={() => setTip("stock")} onChange={(event) => change("stock", event.target.value)} /></div>
              </div>}
              {!versions && problem("pb-stock", errors.stock)}
              {many && <ProductChoices key={round} options={draft.options} money={editing ? money : undefined}
                list={editing && versions ? <VersionList key={round} options={draft.options} variants={draft.variants} photos={draft.media ?? []} physical={draft.physical} currency={currency} custom={b.metafields} customContext={b.metafieldContext} onChange={changeVersions} /> : undefined}
                variants={versions ? draft.variants.filter((variant) => Object.keys(variant.options ?? {}).length > 0) : []} counted={counted} priceText={draft.price} priceMinor={priceMinor}
                onChange={(options) => void changeChoices(options)} onFocus={() => setTip("choices")}
                onStock={(id, stock) => { setDraft((current) => ({ ...current, variants: current.variants.map((variant) => variant.id === id ? { ...variant, stock } : variant) })); touch(); }} />}
              {limitError && editing && <p role="alert" className="ap-error">{limitError}</p>}
              {editing && many && <button type="button" className="ap-text-button ap-start" aria-haspopup="dialog" onClick={() => setPanel({ id: "choices", focusId: null })}>Extra costs, colours and how shoppers choose</button>}
              {draft.physical
                ? <label className="ap-tick"><input type="checkbox" checked={!counted} onChange={(event) => changeShared("trackInventory", !event.target.checked, "trackInventory")} />Don’t count stock</label>
                : <p className="ap-hint">A download never runs out, so there is no stock to count.</p>}
            </Fold>

            <Fold section id="delivery" title="How do shoppers get it?" summary={draft.physical ? "I post it" : "They download it"} phone={phone} open={openParts.has("delivery")} onToggle={toggle}>
              <div role="group" aria-label="How do shoppers get it?" className="ap-two">
                <Option title="I post it" hint="Uses your delivery charge" on={draft.physical} onPick={() => choosePhysical(true)} />
                <Option title="They download it" hint="A file, sent by email" on={!draft.physical} onPick={() => choosePhysical(false)} />
              </div>
              {!draft.physical && <DownloadFile productId={productId} error={fileError} prepare={prepareForFile} onCount={setFiles} onFocus={() => setTip("file")} />}
            </Fold>

            <Fold section id="extras" title={editing ? "More about it" : "Anything else?"} hint={editing ? "Each one shows what it is set to now." : "Skip this for now if you like. You can add it any time."} summary={editing ? "Category, collection, weight and more" : "Collection, weight and more"} phone={phone} open={openParts.has("extras")} onToggle={toggle}>
              <ProductExtras draft={draft} errors={errors} open={extras} hasVersions={versions} hidden={editing ? [...IN_PANELS, ...(differs.weight ? ["weight" as const] : [])] : undefined} onOpen={(id) => setExtras((current) => [...current, id])} onChange={change} onTip={setTip}
                onWeight={(shipping) => changeShared("shipping", shipping, "weight")} />
              {editing && <MoreSettings b={b} onOpen={(id) => setPanel({ id, focusId: null })} />}
              {!editing && productId && !dirty && !saving && <p className="ap-hint">Looking for category, barcode or something rarer? <Link href={`/admin/products/${productId}`} className="ap-text-button">Open all settings</Link></p>}
            </Fold>
          </div>

          <aside className="ap-side" aria-label="Preview and help">
            <div id="ap-preview" className="ap-sheet ap-preview">
              <span className="ap-preview-title">What shoppers will see</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {draft.media?.[0] ? <img src={draft.media[0].url} alt="" /> : <span className="ap-preview-empty">Your photo goes here</span>}
              <strong className="ap-preview-name">{name}</strong>
              <span className="ap-preview-price">{priceText}{wasMinor > priceMinor && <s>{money(wasMinor)}</s>}</span>
              {many && draft.options.filter((option) => option.values.length).map((option) => <span key={option.id} className="ap-preview-options">{option.values.map((value) => <span key={value.id}>{value.label}</span>)}</span>)}
              <span className="ap-preview-button" aria-hidden="true">Add to bag</span>
            </div>
            <div className="ap-tip"><Lightbulb size={20} aria-hidden="true" /><div><strong>{hint.title}</strong><p>{hint.text}</p></div></div>
          </aside>
        </div>
      </form>
      {editing && <SettingPanel b={b} open={panel?.id ?? null} focusId={panel?.focusId ?? null} onOptions={(options) => void changeChoices(options)} onClose={() => { setPanel(null); setMany(draft.options.length > 0); }} />}
      {editing && <Sheet open={previewing} onOpenChange={setPreviewing}>
        <ProductSheetContent className="ap ap-panel overflow-y-auto" onCloseAutoFocus={(event) => { event.preventDefault(); previewButton.current?.focus(); }}>
          <SheetTitle>What shoppers will see</SheetTitle>
          <SheetDescription className="ap-hint">Try the choices. Nothing is ordered.</SheetDescription>
          <BuyerPreview mediaEnabled={b.taggingEnabled} draft={draft} currency={currency} categoryLabel={b.category?.label} />
        </ProductSheetContent>
      </Sheet>}
      {confirmation.dialog}
    </ProductSurface>
  );
}

/** Two large answers to one question. */
function Option({ title, hint, on, onPick }: { title: string; hint: string; on: boolean; onPick: () => void }) {
  return <button type="button" className="ap-option" aria-pressed={on} onClick={onPick}><strong>{title}</strong><span>{hint}</span></button>;
}

/** A part of the page. On a phone it folds to one row that says what is set; on a larger screen it is simply open. */
function Fold({ id, title, hint, summary, phone, open, onToggle, section = false, children }: { id: string; title: string; hint?: string; summary: string; phone: boolean; open: boolean; onToggle: (id: string) => void; section?: boolean; children: ReactNode }) {
  const body = `ap-part-${id}`;
  const row = phone && <button type="button" className="ap-fold" aria-expanded={open} aria-controls={body} onClick={() => onToggle(id)}><span><strong>{title}</strong>{!open && <span>{summary}</span>}</span><ChevronDown size={20} aria-hidden="true" /></button>;
  const content = <div id={body} data-part={id} className="ap-stack" hidden={phone && !open}>{!phone && section && <div><h2>{title}</h2>{hint && <p className="ap-hint">{hint}</p>}</div>}{children}</div>;
  return section ? <section className="ap-section" aria-label={title}>{phone ? <h2>{row}</h2> : null}{content}</section> : <>{row}{content}</>;
}

/** After "Add to shop": it worked, and what they can do next. */
function Added({ name, handle, onAgain, onEdit }: { name: string; handle: string; onAgain: () => void; onEdit: () => void }) {
  const { session, activeStore } = useAuth();
  const router = useAdminRouter();
  const { status } = useLaunchStatus();
  const [opening, setOpening] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { window.scrollTo?.({ top: 0 }); heading.current?.focus(); }, []);
  async function see() {
    if (!activeStore || !session) return;
    setOpening(true);
    const { address, published } = await shopPreviewAddress({ apiOrigin: authApiOrigin(), storeId: activeStore.id, slug: activeStore.slug, token: session.access_token, here: window.location.href, path: `/products/${handle}` });
    // A shop with no design yet has nothing to show; its owner starts with the design instead.
    if (published) window.location.assign(address); else router.push("/admin/online-store/editor");
  }
  return (
    <div className="ap-done">
      <FlatMascot state="celebrate" size={132} />
      <div><h1 ref={heading} tabIndex={-1}>{name} is in your shop</h1><p>{status?.state === "live" ? "Shoppers can buy it now." : "Shoppers see it as soon as your shop is open."}</p></div>
      <div className="ap-done-actions">
        <button type="button" className="ap-button is-main" onClick={onAgain}>Add another product</button>
        <button type="button" className="ap-button" disabled={opening} onClick={() => void see()}>{opening ? "Opening…" : "See it in your shop"}</button>
        <button type="button" className="ap-text-button" onClick={onEdit}>Keep editing</button>
      </div>
    </div>
  );
}
