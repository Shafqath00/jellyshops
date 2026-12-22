import { demoPackPhotos, getDemoPack, listDemoPackThemeIds, type DemoPack, type DemoPackProduct } from "@jelly/storefront-themes/demo-content";
import { presetOfPack, splitPackId } from "@jelly/storefront-themes";
import type { CatalogAdmin } from "../catalog/service.js";
import type { CreateProductInput } from "../catalog/types.js";
import type { SqlExecutor } from "../commerce/repository.js";
import type { ContentService } from "../content/service.js";
import { ApiError } from "../http/errors.js";
import type { PhotoSource } from "./photo-source.js";

/**
 * Fills a store with a template's sample content (docs/plans/2026-12-16-simple-launch-architecture.md, phase 1):
 * photos, collections, products, information pages and reviews from the theme's demo pack. Every row it creates
 * is marked with "sampleOf" = the theme id, so the admin can label it and the merchant can replace or remove it.
 *
 * Safe to run again: anything that already exists (same handle, same photo file name) is left alone, including the
 * merchant's own content, which is never overwritten or marked. A run stops after a time budget and says whether it
 * finished; calling again carries on (photo uploads are slow, and a request must not outlive the server's timeout).
 */

export interface StoreKitPorts {
  sql: SqlExecutor;
  catalog: Pick<CatalogAdmin, "createProduct" | "createCollection" | "updateProduct">;
  content: Pick<ContentService, "createPage">;
  media: { upload(storeId: string, fileName: string, contents: Buffer): Promise<{ id: string }> };
  photos: PhotoSource;
  now?: () => number;
}

export interface SampleCounts { products: number; collections: number; pages: number; reviews: number; photos: number }

export interface StoreKitStatus {
  /** False until the sample-content migration is in this database; nothing can be installed then. */
  available: boolean;
  /** Templates that ship sample content, with how much. */
  packs: Array<{ themeId: string; products: number; collections: number; pages: number; photos: number }>;
  /** The store's current design, when it has one: a theme id, or `<theme id>:<preset>` when one of its presets was installed. */
  currentThemeId: string | null;
  /** Sample rows still in the store (archived products are not counted). */
  samples: SampleCounts;
  /** Which templates the store's samples came from. */
  installedFrom: string[];
}

export interface InstallResult {
  themeId: string;
  /** False when the time budget ran out; call again to carry on. */
  done: boolean;
  added: SampleCounts;
  /** Things left out, in plain words (a missing photo, a full plan). The rest was installed. */
  problems: string[];
}

const SAMPLE_TABLES = ["Product", "Collection", "StorePage", "ProductReview", "Media"] as const;
const slugOf = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const doc = (paragraphs: string[]) => ({ type: "doc", content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

export class StoreKitInstaller {
  private columnsReady: boolean | undefined;

  constructor(private readonly ports: StoreKitPorts, private readonly budgetMs = 25_000) {}

  /** True once every table has its "sampleOf" column (looked up again until it is). */
  async available(): Promise<boolean> {
    if (this.columnsReady) return true;
    const { rows } = await this.ports.sql.query<{ count: string | number }>(
      `SELECT count(*) AS "count" FROM information_schema.columns WHERE column_name = 'sampleOf' AND table_name = ANY($1::text[])`,
      [[...SAMPLE_TABLES]],
    );
    this.columnsReady = Number(rows[0]?.count ?? 0) >= SAMPLE_TABLES.length;
    return this.columnsReady;
  }

  async status(storeId: string): Promise<StoreKitStatus> {
    const packs = listDemoPackThemeIds().map((themeId) => {
      const pack = getDemoPack(themeId)!;
      return { themeId, products: pack.products.length, collections: pack.collections.length, pages: pack.pages.length, photos: demoPackPhotos(pack).length };
    });
    const theme = await this.ports.sql.query<{ themeId: string; packId: string | null }>(
      `SELECT t."themeId", w."starterPackId" AS "packId" FROM "ThemeConfiguration" t LEFT JOIN "StorefrontWorkspace" w ON w."storeId" = t."storeId" WHERE t."storeId" = $1`, [storeId],
    ).catch(() => ({ rows: [] as Array<{ themeId: string; packId: string | null }> }));
    const current = theme.rows[0];
    // A store that later moved to another theme keeps the old pack id, so the preset counts only for its own theme.
    const preset = current?.packId && splitPackId(current.packId).themeId === current.themeId && presetOfPack(current.packId);
    const currentThemeId = current ? preset ? current.packId : current.themeId : null;
    const empty: SampleCounts = { products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 };
    if (!(await this.available())) return { available: false, packs, currentThemeId, samples: empty, installedFrom: [] };
    const { rows } = await this.ports.sql.query<{ kind: keyof SampleCounts; count: string | number; themes: string[] | null }>(
      `SELECT 'products' AS "kind", count(*) AS "count", array_agg(DISTINCT "sampleOf") AS "themes" FROM "Product" WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL AND "status" <> 'ARCHIVED'
       UNION ALL SELECT 'collections', count(*), array_agg(DISTINCT "sampleOf") FROM "Collection" WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL
       UNION ALL SELECT 'pages', count(*), array_agg(DISTINCT "sampleOf") FROM "StorePage" WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL
       UNION ALL SELECT 'reviews', count(*), array_agg(DISTINCT "sampleOf") FROM "ProductReview" WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL AND "status" = 'published'
       UNION ALL SELECT 'photos', count(*), array_agg(DISTINCT "sampleOf") FROM "Media" WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL`,
      [storeId],
    );
    const samples = { ...empty };
    const installedFrom = new Set<string>();
    for (const row of rows) {
      samples[row.kind] = Number(row.count);
      for (const theme of row.themes ?? []) if (theme) installedFrom.add(theme);
    }
    return { available: true, packs, currentThemeId, samples, installedFrom: [...installedFrom].sort() };
  }

  /** `themeId` may name one of a theme's presets (`jelly-origin:home`), which has a sample shop of its own. */
  async install(storeId: string, themeId: string): Promise<InstallResult> {
    // Photos are kept by theme, and rows are marked with the theme whichever of its presets they came from.
    const theme = splitPackId(themeId).themeId;
    const pack = getDemoPack(themeId);
    if (!pack) throw new ApiError(404, "STORE_KIT_NOT_FOUND", "This design has no sample content yet.");
    if (!(await this.available())) throw new ApiError(503, "STORE_KIT_UNAVAILABLE", "Sample content can't be added yet. Please try again later.");
    const now = this.ports.now ?? Date.now;
    const stopAt = now() + this.budgetMs;
    const outOfTime = () => now() >= stopAt;
    const added: SampleCounts = { products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 };
    const problems: string[] = [];
    const result = (done: boolean): InstallResult => ({ themeId, done, added, problems });

    // A store that is already selling gets the sample products as drafts, so shoppers never see them.
    const live = (await this.ports.sql.query(`SELECT 1 FROM "StorefrontPublication" WHERE "storeId" = $1 LIMIT 1`, [storeId])).rows.length > 0;

    // 1. Photos, matched by file name so a second run does not upload them again.
    const mediaIds = await this.idsBy(`SELECT "originalName" AS "key", "id" FROM "Media" WHERE "storeId" = $1`, storeId);
    for (const name of demoPackPhotos(pack)) {
      const file = `${name}.webp`;
      if (mediaIds.has(file)) continue;
      if (outOfTime()) return result(false);
      const bytes = await this.ports.photos.read(theme, name);
      if (!bytes) { problems.push(`The photo "${file}" could not be found, so it was left out.`); continue; }
      try {
        const media = await this.ports.media.upload(storeId, file, bytes);
        await this.mark("Media", storeId, media.id, theme);
        mediaIds.set(file, media.id);
        added.photos += 1;
      } catch (error) {
        if (isPlanLimit(error)) { problems.push(planMessage(error)); break; }
        throw error;
      }
    }

    // 2. Collections.
    const collectionIds = await this.idsBy(`SELECT "slug" AS "key", "id" FROM "Collection" WHERE "storeId" = $1`, storeId);
    for (const collection of pack.collections) {
      if (collectionIds.has(collection.handle)) continue;
      if (outOfTime()) return result(false);
      const created = await this.ports.catalog.createCollection(storeId, { handle: collection.handle, title: collection.title, description: collection.description });
      await this.mark("Collection", storeId, created.id, theme);
      collectionIds.set(collection.handle, created.id);
      added.collections += 1;
    }

    // 3. Products.
    const productIds = await this.idsBy(`SELECT "slug" AS "key", "id" FROM "Product" WHERE "storeId" = $1`, storeId);
    const takenSkus = new Set((await this.ports.sql.query<{ sku: string }>(`SELECT "sku" FROM "ProductVariant" WHERE "storeId" = $1 AND "sku" IS NOT NULL`, [storeId])).rows.map((row) => row.sku));
    for (const product of pack.products) {
      if (productIds.has(product.handle)) continue;
      if (outOfTime()) return result(false);
      const missingPhotos = product.images.filter((name) => !mediaIds.has(`${name}.webp`));
      if (missingPhotos.length === product.images.length) { problems.push(`"${product.title}" was left out because its photos are missing.`); continue; }
      try {
        const created = await this.ports.catalog.createProduct(storeId, productInput(product, pack, mediaIds, collectionIds, takenSkus, live ? "DRAFT" : "ACTIVE"));
        await this.mark("Product", storeId, created.id, theme);
        productIds.set(product.handle, created.id);
        added.products += 1;
      } catch (error) {
        if (isPlanLimit(error)) { problems.push(planMessage(error)); break; }
        throw error;
      }
    }

    // 4. Information pages, as drafts: the merchant reads and edits them before they go live.
    const pageIds = await this.idsBy(`SELECT "handle" AS "key", "id" FROM "StorePage" WHERE "storeId" = $1`, storeId);
    for (const page of pack.pages) {
      if (pageIds.has(page.handle)) continue;
      if (outOfTime()) return result(false);
      try {
        const created = await this.ports.content.createPage(storeId, { title: page.title, handle: page.handle, content: doc(page.body) as never });
        await this.mark("StorePage", storeId, created.id, theme);
        pageIds.set(page.handle, created.id);
        added.pages += 1;
      } catch (error) {
        if (isPlanLimit(error)) { problems.push(planMessage(error)); break; }
        throw error;
      }
    }

    // 5. Reviews of the sample products (published, so star ratings show; written straight in, as the public form
    //    always files new reviews as waiting). Only for products this pack created, never the merchant's own.
    const sampleProducts = await this.idsBy(`SELECT "slug" AS "key", "id" FROM "Product" WHERE "storeId" = $1 AND "sampleOf" = $2`, storeId, theme);
    for (const [index, review] of pack.reviews.entries()) {
      const productId = sampleProducts.get(review.product);
      if (!productId) continue;
      const inserted = await this.ports.sql.query(
        `INSERT INTO "ProductReview" ("id","storeId","productId","rating","title","body","authorName","status","verifiedPurchase","createdAt","publishedAt","sampleOf")
         VALUES ($1,$2,$3,$4,$5,$6,$7,'published',FALSE, NOW() - ($8 || ' days')::interval, NOW() - ($8 || ' days')::interval, $9)
         ON CONFLICT ("id") DO NOTHING RETURNING "id"`,
        [`review-sample-${themeId}-${storeId}-${index}`, storeId, productId, review.rating, review.title, review.body, review.author, String(3 + index * 4), theme],
      );
      added.reviews += inserted.rows.length;
    }

    return result(true);
  }

  /**
   * Takes the sample products off sale (archived, so they can be restored) and hides the sample reviews.
   * Sample collections, pages and photos stay: the merchant has often reused or edited them.
   */
  async archiveSamples(storeId: string): Promise<{ products: number; reviews: number }> {
    if (!(await this.available())) throw new ApiError(503, "STORE_KIT_UNAVAILABLE", "Sample content can't be changed yet. Please try again later.");
    // One statement for every sample product (archiving is only a status change), so Go live stays quick on a big pack.
    const archived = await this.ports.sql.query<{ id: string }>(`UPDATE "Product" SET "status" = 'ARCHIVED', "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL AND "status" <> 'ARCHIVED' RETURNING "id"`, [storeId]);
    const reviews = await this.ports.sql.query(`UPDATE "ProductReview" SET "status" = 'hidden' WHERE "storeId" = $1 AND "sampleOf" IS NOT NULL AND "status" = 'published' RETURNING "id"`, [storeId]);
    return { products: archived.rows.length, reviews: reviews.rows.length };
  }

  private async idsBy(text: string, ...values: unknown[]): Promise<Map<string, string>> {
    const { rows } = await this.ports.sql.query<{ key: string; id: string }>(text, values);
    return new Map(rows.map((row) => [String(row.key), String(row.id)]));
  }

  private async mark(table: typeof SAMPLE_TABLES[number], storeId: string, id: string, themeId: string): Promise<void> {
    await this.ports.sql.query(`UPDATE "${table}" SET "sampleOf" = $3 WHERE "storeId" = $1 AND "id" = $2`, [storeId, id, themeId]);
  }
}

function productInput(
  product: DemoPackProduct, _pack: DemoPack, mediaIds: Map<string, string>, collectionIds: Map<string, string>, takenSkus: Set<string>, status: "ACTIVE" | "DRAFT",
): CreateProductInput {
  const options = (product.options ?? []).map((definition, position) => ({
    id: slugOf(definition.name), name: definition.name, type: "variant", required: true, position,
    values: definition.values.map((value, index) => ({ id: `${slugOf(definition.name)}-${slugOf(value)}`, label: value, position: index, priceAdjustmentMinor: 0 })),
  }));
  const cheapest = Math.min(...product.variants.map((variant) => variant.priceMinor));
  const media = product.images.flatMap((name, index) => {
    const mediaId = mediaIds.get(`${name}.webp`);
    return mediaId ? [{ mediaId, altText: index === 0 ? product.title : `${product.title}, view ${index + 1}` }] : [];
  });
  return {
    handle: product.handle,
    title: product.title,
    description: product.description,
    status,
    vendor: product.vendor || null,
    productType: product.type || null,
    tags: product.tags,
    specifications: product.specifications,
    media,
    collectionIds: product.collections.map((handle) => collectionIds.get(handle)).filter((id): id is string => Boolean(id)),
    options,
    ...(options.length ? { inventoryOptionIds: options.map((option) => option.id) } : {}),
    variants: product.variants.map((variant) => {
      const entries = Object.entries(variant.options);
      return {
        title: entries.map(([, value]) => value).join(" / ") || "Default",
        // A stock code the merchant already uses stays theirs; the catalogue gives the sample one of its own.
        sku: takenSkus.has(variant.sku) ? null : variant.sku,
        priceMinor: variant.priceMinor,
        ...(product.compareAtPriceMinor ? { compareAtPriceMinor: Math.round(variant.priceMinor * product.compareAtPriceMinor / cheapest / 100) * 100 } : {}),
        options: Object.fromEntries(entries.map(([name, value]) => [slugOf(name), `${slugOf(name)}-${slugOf(value)}`])),
        trackInventory: true,
        quantity: variant.stock,
      };
    }),
  } as CreateProductInput;
}

function isPlanLimit(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "PLAN_LIMIT";
}

function planMessage(error: ApiError): string {
  return `${error.message} The rest of the samples were left out.`;
}
