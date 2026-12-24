"use client";
import { adminPagePath, useShopAdminHref } from "@/features/admin/admin-routing";
import { isProductMediaEnabled, pruneMediaAssignments } from "@jelly/storefront-schema";
import { useSkuCheck, type FindBySku, type SkuOwner } from "./use-sku-check";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShop } from "@/contexts/shop-context";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { catalogProductToStorefrontProduct } from "@/features/commerce/api/client";
import { createStoreEditorApi } from "@/features/store-editor/api/client";
import type { Product, ProductOption } from "@/lib/domain";
import type { DraftIssue } from "@/lib/product-builder";
import { draftToPayload, emptyDraft, hasVariantAxes, inOptionOrder, productToDraft, validateBuilderDraft, withOptions, type DraftErrors, type PersistedState, type ProductDraft } from "./draft";
import { buildCategoryPaths, createTaxonomyClient, getCategoryTemplates, type Taxonomy } from "./taxonomy";
import { createMetafieldsApi } from "./metafields/api";
import { createLookups } from "./metafields/lookups";
import { useProductMetafields } from "./metafields/use-product-metafields";
import { createVariantCombinationKey } from "@/lib/product-variants";
import { useProductConfirm } from "./use-product-confirm";

const API_URL = process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001";
export const FIELD_IDS: Record<keyof DraftErrors, string> = { title: "pb-title", description: "pb-description", imageUrl: "pb-title", categoryId: "pb-category-search", price: "pb-price", compareAtPrice: "pb-compare", cost: "pb-cost", unitPricing: "pb-unit-total", barcode: "pb-barcode", lowStockThreshold: "pb-low-stock", weight: "pb-weight", dimensions: "pb-length", hsCode: "pb-hs-code", handle: "pb-handle", sku: "pb-sku", stock: "pb-stock", published: "pb-published", personalisation: "pb-personalisation-missing", quantityRule: "pb-quantity-min" };
const NOTHING_SAVED: PersistedState = { variantIds: [], imageUrl: "" };

export type ProductBuilderOptions = {
  /** Called with the first field that blocks saving (null for a problem not tied to one field). Return true to move focus yourself. */
  onInvalid?: (field: keyof DraftErrors | null) => boolean;
  /** What a new product starts with, besides being empty. Pass a constant. */
  startWith?: Partial<ProductDraft>;
  /** How a saved product is put on screen, before anything is changed. Pass a constant. */
  openWith?: (draft: ProductDraft) => ProductDraft;
};

/** Everything the product editors share: the draft, validation, saving, archiving and duplicating. */
export function useProductBuilder(initial?: Product, options: ProductBuilderOptions = {}) {
  const { repository } = useShop();
  const confirmation = useProductConfirm();
  const { session, activeStore } = useAuth();
  const adminHref = useShopAdminHref();
  const token = session?.access_token;
  const storeId = activeStore?.id;
  const currency = activeStore?.currency ?? "INR";
  const api = useMemo(() => token ? createStoreEditorApi({ baseUrl: API_URL, token }) : null, [token]);
  const taxonomyClient = useMemo(() => token ? createTaxonomyClient({ baseUrl: API_URL, token }) : null, [token]);
  const metafieldsApi = useMemo(() => token ? createMetafieldsApi({ baseUrl: API_URL, token }) : null, [token]);
  const lookups = useMemo(() => token ? createLookups({ baseUrl: API_URL, token }) : null, [token]);
  const { startWith, openWith } = options;
  const start = useMemo(() => initial ? openWith ? { ...productToDraft(initial), draft: openWith(productToDraft(initial).draft) } : productToDraft(initial) : { draft: { ...emptyDraft, published: false, media: [], ...startWith }, persisted: { ...NOTHING_SAVED, media: [] } }, [initial, startWith, openWith]);

  const [draft, setDraft] = useState<ProductDraft>(start.draft);
  const [persisted, setPersisted] = useState<PersistedState>(start.persisted);
  const [productId, setProductId] = useState<string | null>(initial?.id ?? null);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [problems, setProblems] = useState<DraftIssue[]>([]);
  const [limitError, setLimitError] = useState("");
  const [taxonomy, setTaxonomy] = useState<Taxonomy | null>(null);
  const [taxonomyLoading, setTaxonomyLoading] = useState(Boolean(token && storeId));
  const [taxonomyError, setTaxonomyError] = useState("");
  const taggingEnabled = isProductMediaEnabled(storeId ?? "", process.env.NEXT_PUBLIC_PRODUCT_MEDIA_STORE_IDS);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [copy, setCopy] = useState<{ id: string; title: string } | null>(null);
  /** Set by a background save of a draft; never shown as a blocking error. */
  const [autosaveError, setAutosaveError] = useState("");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  /** Counts edits, so a save that finishes after the merchant typed more does not mark that newer work as saved. */
  const editCount = useRef(0);
  /** What Discard returns to: the product as opened, then as last saved. */
  const baseline = useRef({ draft: start.draft, persisted: start.persisted });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!taxonomyClient || !storeId) return;
    let cancelled = false;
    taxonomyClient.load(storeId)
      .then((result) => { if (!cancelled) setTaxonomy(result); })
      .catch((caught: unknown) => { if (!cancelled) setTaxonomyError(caught instanceof Error ? caught.message : "Could not load categories."); })
      .finally(() => { if (!cancelled) setTaxonomyLoading(false); });
    return () => { cancelled = true; };
  }, [taxonomyClient, storeId]);

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = () => { editCount.current += 1; setDirty(true); setJustSaved(false); };

  const metafields = useProductMetafields({ api: metafieldsApi, storeId, productId, variantIds: persisted.variantIds, onChange: touch });
  const metafieldContext = useMemo(() => ({ storeId: storeId ?? "", currency, lookups }), [storeId, currency, lookups]);

  // Fields the merchant has edited show their problem as they type; untouched fields wait until Save.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const findBySku = useMemo<FindBySku | null>(() => token && storeId ? async (sku) => {
    const response = await fetch(`${API_URL}/api/stores/${encodeURIComponent(storeId)}/catalog/products?limit=10&query=${encodeURIComponent(sku)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error("lookup failed");
    return ((await response.json()) as { nodes: SkuOwner[] }).nodes;
  } : null, [token, storeId]);
  const skuTaken = useSkuCheck(hasVariantAxes(draft) ? "" : draft.sku, productId, findBySku);
  const shownErrors = useMemo(() => {
    const live = validateBuilderDraft(draft).fields;
    const shown: DraftErrors = { ...errors };
    for (const field of touched) if (field in live || field in shown) shown[field as keyof DraftErrors] = live[field as keyof DraftErrors];
    if (!shown.sku && skuTaken) shown.sku = skuTaken;
    return shown;
  }, [draft, errors, touched, skuTaken]);
  const change = useCallback(<K extends keyof ProductDraft>(field: K, value: ProductDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field as keyof DraftErrors] ? { ...current, [field]: undefined } : current));
    setTouched((current) => current.has(field as string) ? current : new Set(current).add(field as string));
    editCount.current += 1;
    setDirty(true);
    setJustSaved(false);
  }, []);

  async function changeOptions(options: ProductOption[]) {
    const pruned = pruneMediaAssignments(draft.media ?? [], options);
    if (pruned.removedMediaIds.length && !(await confirmation.ask({ title: "Remove photo assignments?", description: `${pruned.removedMediaIds.length} photo(s) will be removed from this product because their last choice tag is being deleted. They stay in your library.`, confirmLabel: "Remove assignments" }))) return;
    const result = withOptions(draft, options);
    setDraft(result.draft);
    setLimitError(result.error ?? "");
    setProblems([]);
    touch();
  }

  const categoryPaths = useMemo(() => buildCategoryPaths(taxonomy?.categories ?? []), [taxonomy]);
  const category = categoryPaths.find((path) => path.id === draft.categoryId);
  const categoryName = category?.names[category.names.length - 1];
  const templates = useMemo(() => taxonomy && draft.categoryId ? getCategoryTemplates(draft.categoryId, taxonomy) : [], [taxonomy, draft.categoryId]);
  const combinations = hasVariantAxes(draft);
  const canPublish = !draft.archived && (!productId || !draft.published);

  function focusField(id: string) {
    const target = form.current?.querySelector<HTMLElement>(`#${id}`);
    for (let parent = target?.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    target?.focus();
  }

  /**
   * Saves the product. `quiet` is a background save of a draft: it never shows field problems or jumps to a step,
   * leaves the product alone when it is not ready to save yet, and reports a failure as `autosaveError`.
   */
  async function save(published = draft.published, quiet = false): Promise<boolean> {
    if (saving || uploading) return false;
    const savingDraft = { ...draft, published, archived: published ? false : draft.archived };
    const fail = (message: string) => { if (quiet) setAutosaveError(message); else setSaveError(message); };
    const startEdits = editCount.current;
    if (!quiet) setSaveError("");
    const { fields, problems: found } = validateBuilderDraft(savingDraft);
    const firstField = (Object.keys(fields) as Array<keyof DraftErrors>)[0];
    if (quiet) { if (firstField || found.length > 0) return false; }
    else {
      setErrors(fields);
      setProblems(found);
      if (firstField) { if (!options.onInvalid?.(firstField)) focusField(FIELD_IDS[firstField]); return false; }
      if (found.length > 0) { if (!options.onInvalid?.(null)) form.current?.querySelector<HTMLElement>("[data-problems]")?.focus(); return false; }
    }
    if (!api || !storeId) { if (!quiet) fail("Sign in to your store before saving."); return false; }
    setSaving(true);
    try {
      const payload = draftToPayload(savingDraft, categoryName, persisted);
      const result = productId ? await api.updateProduct(storeId, productId, payload) : await api.createProduct(storeId, payload);
      const canonical = catalogProductToStorefrontProduct(result);
      repository.saveProduct(canonical);
      const saved = productToDraft(canonical).persisted;
      setPersisted({ ...saved, imageUrl: savingDraft.imageUrl, media: canonical.media ?? savingDraft.media });
      const savedVariants = inOptionOrder(canonical.variants, savingDraft.options);
      baseline.current = { draft: { ...savingDraft, media: canonical.media ?? savingDraft.media, ...(hasVariantAxes(savingDraft) ? { variants: savedVariants } : {}) }, persisted: { ...saved, imageUrl: savingDraft.imageUrl, media: canonical.media ?? savingDraft.media } };
      // Adopt the server's variant ids so the next save updates these rows instead of adding new ones.
      // Anything typed (or any photo added) while this save was running stays as the merchant left it; only the ids are adopted.
      const editedSince = editCount.current !== startEdits;
      const savedIds = new Map(savedVariants.map((variant) => [createVariantCombinationKey(variant.options ?? {}), variant.id]));
      setDraft((current) => ({
        ...current, published: savingDraft.published, archived: savingDraft.archived,
        media: editedSince ? current.media : canonical.media ?? current.media,
        ...(!hasVariantAxes(savingDraft) ? {} : { variants: editedSince ? current.variants.map((variant) => ({ ...variant, id: savedIds.get(createVariantCombinationKey(variant.options ?? {})) ?? variant.id })) : savedVariants }),
      }));
      // A new product gets its own address, so reloading the page edits it instead of creating another.
      if (!productId && typeof window !== "undefined" && adminPagePath(window.location.pathname).startsWith("/admin/products")) window.history.replaceState(null, "", adminHref(`/admin/products/${encodeURIComponent(result.id)}`));
      setProductId(result.id);
      // Custom data is stored apart from the product, so it is saved once the product and its combinations exist.
      const savedVariantIds: Record<string, string> = {};
      if (hasVariantAxes(savingDraft)) for (const entry of savingDraft.variants) {
        const match = canonical.variants.find((candidate) => createVariantCombinationKey(candidate.options ?? {}) === createVariantCombinationKey(entry.options ?? {}));
        if (match) savedVariantIds[entry.id] = match.id;
      }
      const custom = await metafields.saveAll({ productId: result.id, variantIds: savedVariantIds });
      if (custom.ok) {
        // Only what was on screen when this save began is saved; anything typed since stays unsaved.
        if (editCount.current === startEdits) setDirty(false);
        if (!quiet) setJustSaved(true);
        setSavedAt(Date.now());
        setAutosaveError("");
        return true;
      }
      fail(`Your product was saved, but its custom data was not: ${custom.message}`); setDirty(true); setJustSaved(false); return false;
    } catch (caught) { fail(caught instanceof Error ? caught.message : "Could not save this product."); return false; }
    finally { setSaving(false); }
  }

  /** Brings an archived product back as a draft, so it can be checked before it goes live again. */
  async function restore() {
    if (!api || !storeId || !productId) return;
    setSaving(true); setSaveError("");
    try { await api.updateProduct(storeId, productId, { status: "DRAFT" }); setDraft(current => ({ ...current, archived: false, published: false })); setDirty(false); setJustSaved(true); }
    catch (caught) { setSaveError(caught instanceof Error ? caught.message : "Could not restore this product. Try again."); }
    finally { setSaving(false); }
  }
  async function archive() {
    if (!api || !storeId || !productId || !(await confirmation.ask({ title: "Archive this product?", description: "It will be hidden from your store. You can make it active again later.", confirmLabel: "Archive product", destructive: true }))) return;
    setSaving(true);
    try { await api.updateProduct(storeId, productId, { status: "ARCHIVED" }); setDraft(current => ({ ...current, archived: true, published: false })); repository.archiveProduct(productId); setDirty(false); setJustSaved(true); }
    catch (caught) { setSaveError(caught instanceof Error ? caught.message : "Could not archive product."); }
    finally { setSaving(false); }
  }

  /** Saves a draft copy of this product (photos, choices, prices and stock) under a new name and address. */
  async function duplicate() {
    if (!api || !storeId || !productId) return;
    setSaving(true); setSaveError(""); setCopy(null);
    try {
      const title = `${draft.title.trim()} (copy)`;
      const suffix = Math.random().toString(36).slice(2, 6);
      const payload = draftToPayload({ ...draft, title, handle: `${(draft.handle || "product").slice(0, 60)}-copy-${suffix}`, handleManual: true, published: false, archived: false }, categoryName, { ...NOTHING_SAVED, media: [] });
      const created = await api.createProduct(storeId, payload);
      setCopy({ id: created.id, title });
    } catch (caught) { setSaveError(caught instanceof Error ? caught.message : "Could not duplicate this product."); }
    finally { setSaving(false); }
  }

  /** Puts back the last saved version and returns it, or null when the merchant decides to keep the changes. */
  async function discard(): Promise<ProductDraft | null> {
    if (!(await confirmation.ask({ title: "Discard unsaved changes?", description: "Your changes since the last save will be lost.", confirmLabel: "Discard changes", destructive: true }))) return null;
    metafields.reset();
    setDraft(baseline.current.draft);
    setPersisted(baseline.current.persisted);
    setErrors({});
    setProblems([]);
    setLimitError("");
    setSaveError("");
    setDirty(false);
    return baseline.current.draft;
  }

  function startAnother() {
    const empty = { ...emptyDraft, published: false, media: [], ...startWith };
    setDraft(empty);
    setPersisted(NOTHING_SAVED);
    baseline.current = { draft: empty, persisted: NOTHING_SAVED };
    metafields.clear();
    setProductId(null);
    setErrors({});
    setProblems([]);
    setLimitError("");
    setDirty(false);
    setJustSaved(false);
  }

  const upload = api && storeId ? async (file: File) => (await api.uploadMedia(storeId, file)).url : undefined;

  return { repository, confirmation, activeStore, api, taxonomyClient, storeId, currency, draft, setDraft, persisted, productId, errors, problems, setProblems, limitError, taxonomy, setTaxonomy, taxonomyLoading, taxonomyError, taggingEnabled, uploading, setUploading, saving, previewTrigger, previewOpen, setPreviewOpen, saveError, autosaveError, savedAt, justSaved, dirty, copy, form, touch, metafields, metafieldContext, shownErrors, change, changeOptions, categoryPaths, category, categoryName, templates, combinations, canPublish, save, restore, archive, duplicate, discard, startAnother, upload };
}

export type ProductBuilderState = ReturnType<typeof useProductBuilder>;
