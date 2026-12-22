/**
 * Sample content packs (docs/plans/2026-12-16-simple-launch-architecture.md, phase 1).
 *
 * A complete theme may ship `themes/<id>/demo-content.json`: the products, collections, information pages
 * and reviews a new store can start with, so the merchant sees their design full of believable content and
 * replaces it piece by piece. Photos are file names (without `.webp`) in the theme's `assets/` folder, which
 * `scripts/generate-theme-assets.mjs` also copies to the site at `/themes/<id>/<name>.webp`.
 *
 * A theme's presets have packs of their own, by pack id (`jelly-origin:home`, see theme-presets.ts).
 *
 * Imported from `@jelly/storefront-themes/demo-content` only (installing and tests): shoppers never download it.
 */
import { discoveredDemoPacks } from "./themes/demo-packs.generated.js";

export interface DemoPackVariant { sku: string; options: Record<string, string>; priceMinor: number; stock: number }
export interface DemoPackProduct {
  handle: string;
  title: string;
  type: string;
  vendor: string;
  collections: string[];
  description: string;
  images: string[];
  options?: Array<{ name: string; values: string[] }>;
  variants: DemoPackVariant[];
  tags: string[];
  specifications: Record<string, string>;
  /** Compare-at price of the cheapest variant; other variants are scaled from it. */
  compareAtPriceMinor?: number;
}
export interface DemoPackCollection { handle: string; title: string; image: string; description: string }
export interface DemoPackReview { product: string; rating: number; title: string; body: string; author: string }
export interface DemoPackPage { handle: string; title: string; body: string[] }
export interface DemoPack {
  currency: string;
  collections: DemoPackCollection[];
  products: DemoPackProduct[];
  reviews: DemoPackReview[];
  pages: DemoPackPage[];
  /** Reference copy only; the theme's starter brings its own menus. */
  menus?: Record<string, unknown[]>;
}

/** Theme ids that ship a sample content pack. */
export function listDemoPackThemeIds(): string[] {
  return Object.keys(discoveredDemoPacks).sort();
}

/** A theme's sample content pack, or null when it has none. A fresh copy every call. */
export function getDemoPack(themeId: string): DemoPack | null {
  const pack = discoveredDemoPacks[themeId];
  return pack ? structuredClone(pack) as DemoPack : null;
}

/** Every photo name the pack uses, once each, in the order first used. */
export function demoPackPhotos(pack: DemoPack): string[] {
  return [...new Set([...pack.collections.map((collection) => collection.image), ...pack.products.flatMap((product) => product.images)])];
}

const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Problems with a pack, in plain words; empty when it can be installed. `photoExists` (optional) checks that
 * each photo is really in the theme's assets.
 */
export function demoPackProblems(pack: DemoPack, photoExists?: (name: string) => boolean): string[] {
  const problems: string[] = [];
  if (!/^[A-Z]{3}$/.test(pack.currency)) problems.push(`Currency "${pack.currency}" is not a three-letter code.`);
  const collections = new Set<string>();
  for (const collection of pack.collections) {
    if (!HANDLE.test(collection.handle)) problems.push(`Collection handle "${collection.handle}" is not lowercase words joined by hyphens.`);
    if (collections.has(collection.handle)) problems.push(`Collection "${collection.handle}" is listed twice.`);
    collections.add(collection.handle);
    if (!collection.title.trim()) problems.push(`Collection "${collection.handle}" has no title.`);
  }
  const handles = new Set<string>();
  const skus = new Set<string>();
  for (const product of pack.products) {
    const name = product.handle;
    if (!HANDLE.test(name)) problems.push(`Product handle "${name}" is not lowercase words joined by hyphens.`);
    if (handles.has(name)) problems.push(`Product "${name}" is listed twice.`);
    handles.add(name);
    if (!product.title.trim()) problems.push(`Product "${name}" has no title.`);
    if (!product.images.length) problems.push(`Product "${name}" has no photo.`);
    if (product.images.length > 10) problems.push(`Product "${name}" has more than 10 photos.`);
    if (!product.variants.length) problems.push(`Product "${name}" has no price.`);
    for (const handle of product.collections) if (!collections.has(handle)) problems.push(`Product "${name}" is in "${handle}", which is not one of the pack's collections.`);
    for (const variant of product.variants) {
      if (!Number.isInteger(variant.priceMinor) || variant.priceMinor <= 0) problems.push(`Product "${name}" has a price that is not a positive whole number of pence.`);
      if (!Number.isInteger(variant.stock) || variant.stock < 0) problems.push(`Product "${name}" has a stock count that is not a whole number.`);
      if (skus.has(variant.sku)) problems.push(`Stock code "${variant.sku}" is used twice.`);
      skus.add(variant.sku);
    }
    for (const option of product.options ?? []) {
      const used = product.variants.map((variant) => variant.options[option.name]).filter(Boolean).sort();
      if (JSON.stringify(used) !== JSON.stringify([...option.values].sort())) problems.push(`Product "${name}": the "${option.name}" choices do not match its variants.`);
    }
    if (!product.options?.length && product.variants.length > 1) problems.push(`Product "${name}" has several variants but no options.`);
    if (product.compareAtPriceMinor !== undefined && product.compareAtPriceMinor <= Math.min(...product.variants.map((variant) => variant.priceMinor))) {
      problems.push(`Product "${name}" has a "was" price that is not higher than its price.`);
    }
  }
  for (const review of pack.reviews) {
    if (!handles.has(review.product)) problems.push(`A review is for "${review.product}", which is not in the pack.`);
    if (!Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) problems.push(`A review of "${review.product}" has a rating outside 1 to 5.`);
  }
  const pages = new Set<string>();
  for (const page of pack.pages) {
    if (!HANDLE.test(page.handle)) problems.push(`Page handle "${page.handle}" is not lowercase words joined by hyphens.`);
    if (pages.has(page.handle)) problems.push(`Page "${page.handle}" is listed twice.`);
    pages.add(page.handle);
    if (!page.body.length) problems.push(`Page "${page.handle}" has no text.`);
  }
  if (photoExists) for (const photo of demoPackPhotos(pack)) if (!photoExists(photo)) problems.push(`Photo "${photo}.webp" is missing from the theme's assets.`);
  return problems;
}
