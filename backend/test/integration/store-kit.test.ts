import { readFile } from "node:fs/promises";
import { getDemoPack } from "@jelly/storefront-themes/demo-content";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogPostgresRepository } from "../../src/catalog/postgres-repository.js";
import { CatalogService, type CatalogAdmin } from "../../src/catalog/service.js";
import { ContentService } from "../../src/content/service.js";
import { SqlContentRepository } from "../../src/content/sql-repository.js";
import { ApiError } from "../../src/http/errors.js";
import { StoreKitInstaller, type StoreKitPorts } from "../../src/store-kit/installer.js";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

const THEME = "jelly-resthaven";
const pack = getDemoPack(THEME)!;

describe("store kit installer (sample content)", () => {
  let database: IntegrationDatabase;
  let catalog: CatalogAdmin;
  let ports: StoreKitPorts;
  let uploads: string[];
  let missing: Set<string>;

  beforeEach(async () => {
    database = await createPGliteDatabase();
    for (const name of ["20260915120000_add_stripe_connect_commerce.sql", "20261020140329_store_settings_checkout.sql", "20261020163817_jelly_signature_customer_services.sql", "20261101000000_collection_description_document.sql"]) {
      await database.exec(await readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8"));
    }
    await seedStore(database, "store-a", "store-a");
    await seedStore(database, "store-b", "store-b");
    const repository = new CatalogPostgresRepository(database);
    catalog = new CatalogService(repository, repository) as unknown as CatalogAdmin;
    uploads = [];
    missing = new Set();
    ports = {
      sql: database,
      catalog,
      content: new ContentService(new SqlContentRepository(database)),
      // Stands in for the media service.
      media: {
        upload: async (storeId, fileName) => {
          const id = `media-${storeId}-${fileName}`;
          uploads.push(fileName);
          await database.query(`INSERT INTO "Media" ("id","storeId","type","storageKey","url","mimeType","byteSize","originalName") VALUES ($1,$2,'image',$1,$3,'image/webp',1,$4)`, [id, storeId, `/api/public/media/${storeId}/${id}`, fileName]);
          return { id };
        },
      },
      photos: { read: async (_themeId, name) => (missing.has(name) ? null : Buffer.from(name)) },
    };
  });
  afterEach(async () => { await database.close(); });

  it("adds a look's own sample shop, reading its photos from the theme", async () => {
    const read: string[] = [];
    const installer = new StoreKitInstaller({ ...ports, photos: { read: async (themeId, name) => { read.push(themeId); return Buffer.from(name); } } });
    const shop = getDemoPack("jelly-origin:home")!;
    const result = await installer.install("store-a", "jelly-origin:home");
    expect(result).toMatchObject({ themeId: "jelly-origin:home", done: true, problems: [], added: { products: shop.products.length, collections: shop.collections.length } });
    expect([...new Set(read)]).toEqual(["jelly-origin"]);

    // The store's design is that look, so its samples are the ones offered; on another design they are not.
    const theme = (themeId: string) => database.query(`INSERT INTO "ThemeConfiguration" ("storeId","revision","themeId","themeVersion","settings","updatedAt") VALUES ('store-a',0,$1,'1.0.0','{}'::jsonb,CURRENT_TIMESTAMP) ON CONFLICT ("storeId") DO UPDATE SET "themeId" = EXCLUDED."themeId"`, [themeId]);
    await database.query(`INSERT INTO "StorefrontWorkspace" ("storeId","generation","starterPackId","updatedAt") VALUES ('store-a',1,'jelly-origin:home',CURRENT_TIMESTAMP)`);
    await theme("jelly-origin");
    expect(await installer.status("store-a")).toMatchObject({ currentThemeId: "jelly-origin:home", installedFrom: ["jelly-origin"] });
    await theme("jelly-diode");
    expect((await installer.status("store-a")).currentThemeId).toBe("jelly-diode");
  });

  it("finds the samples through the searches the design's menus link to", async () => {
    const shop = getDemoPack("jelly-origin")!;
    await new StoreKitInstaller(ports).install("store-a", "jelly-origin");
    const found = async (query: string) => (await catalog.listProducts("store-a", { query, limit: 50 } as never)).nodes.map((product) => product.handle).sort();
    const tagged = (word: string) => shop.products.filter((product) => product.tags.some((tag) => tag.toLowerCase() === word)).map((product) => product.handle).sort();
    const women = await found("women"), men = await found("men");
    expect(women).toEqual(tagged("women"));
    // "men" is part of the word "women", and must not bring in what is only for women.
    expect(men).toEqual(tagged("men"));
    expect(women).not.toEqual(men);
    expect(await found("no such thing")).toEqual([]);
  });

  it("fills a store with the pack, every row marked as a sample, and leaves other stores alone", async () => {
    const installer = new StoreKitInstaller(ports);
    const result = await installer.install("store-a", THEME);
    expect(result).toMatchObject({ themeId: THEME, done: true, problems: [] });
    expect(result.added).toEqual({
      products: pack.products.length, collections: pack.collections.length, pages: pack.pages.length,
      reviews: pack.reviews.length, photos: new Set([...pack.collections.map((c) => c.image), ...pack.products.flatMap((p) => p.images)]).size,
    });

    const status = await installer.status("store-a");
    expect(status.available).toBe(true);
    expect(status.samples).toEqual(result.added);
    expect(status.installedFrom).toEqual([THEME]);
    expect(status.packs.map((entry) => entry.themeId)).toContain(THEME);

    const products = await catalog.findProducts("store-a", { handles: pack.products.map((product) => product.handle) });
    expect(products).toHaveLength(pack.products.length);
    expect(products.every((product) => product.status === "ACTIVE" && product.media.length > 0)).toBe(true);
    const sized = products.find((product) => product.variants.length > 1)!;
    expect(sized.variants.every((variant) => variant.priceMinor > 0)).toBe(true);
    const pages = await database.query<{ status: string; sampleOf: string }>(`SELECT "status", "sampleOf" FROM "StorePage" WHERE "storeId" = 'store-a'`);
    expect(pages.rows.every((page) => page.status === "DRAFT" && page.sampleOf === THEME)).toBe(true);

    expect((await installer.status("store-b")).samples.products).toBe(0);
  });

  it("installs the Halo (skincare) pack the same way", async () => {
    const halo = getDemoPack("jelly-halo")!;
    const result = await new StoreKitInstaller(ports).install("store-a", "jelly-halo");
    expect(result).toMatchObject({ themeId: "jelly-halo", done: true, problems: [] });
    expect(result.added).toMatchObject({ products: halo.products.length, collections: halo.collections.length, pages: halo.pages.length, reviews: halo.reviews.length });
    const marked = await database.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "Product" WHERE "storeId" = 'store-a' AND "sampleOf" = 'jelly-halo'`);
    expect(marked.rows[0].n).toBe(halo.products.length);
  });

  it("installs the Jelly Minimal pack, a built-in design with no theme folder, from its placeholder pictures", async () => {
    const minimal = getDemoPack("jelly-signature")!;
    const result = await new StoreKitInstaller(ports).install("store-a", "jelly-signature");
    expect(result).toMatchObject({ themeId: "jelly-signature", done: true, problems: [] });
    expect(result.added).toMatchObject({ products: minimal.products.length, collections: minimal.collections.length, pages: minimal.pages.length, reviews: minimal.reviews.length });
  });

  it("installs the Jelly Avenue pack from its placeholder pictures", async () => {
    const avenue = getDemoPack("jelly-avenue")!;
    const result = await new StoreKitInstaller(ports).install("store-a", "jelly-avenue");
    expect(result).toMatchObject({ themeId: "jelly-avenue", done: true, problems: [] });
    expect(result.added).toMatchObject({ products: avenue.products.length, collections: avenue.collections.length, pages: avenue.pages.length, reviews: avenue.reviews.length });
  });

  it("installs the Jelly Forma (furniture) pack from the theme's own pictures", async () => {
    const forma = getDemoPack("jelly-forma")!;
    const result = await new StoreKitInstaller(ports).install("store-a", "jelly-forma");
    expect(result).toMatchObject({ themeId: "jelly-forma", done: true, problems: [] });
    expect(result.added).toMatchObject({ products: forma.products.length, collections: forma.collections.length, pages: forma.pages.length, reviews: forma.reviews.length });
  });

  it("installs the Jelly Diode (electronics) pack", async () => {
    const diode = getDemoPack("jelly-diode")!;
    const result = await new StoreKitInstaller(ports).install("store-a", "jelly-diode");
    expect(result).toMatchObject({ themeId: "jelly-diode", done: true, problems: [] });
    expect(result.added).toMatchObject({ products: diode.products.length, collections: diode.collections.length, pages: diode.pages.length, reviews: diode.reviews.length });
  });

  it("can run again without adding anything twice, and never marks the merchant's own content", async () => {
    await catalog.createProduct("store-a", { handle: pack.products[0].handle, title: "My own bed", variants: [{ title: "Default", priceMinor: 100, sku: pack.products[1].variants[0].sku }] } as never);
    const installer = new StoreKitInstaller(ports);
    const first = await installer.install("store-a", THEME);
    expect(first.added.products).toBe(pack.products.length - 1);
    const uploadsAfterFirst = uploads.length;

    const second = await installer.install("store-a", THEME);
    expect(second.added).toEqual({ products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 });
    expect(uploads).toHaveLength(uploadsAfterFirst);

    const own = await database.query<{ title: string; sampleOf: string | null }>(`SELECT "title", "sampleOf" FROM "Product" WHERE "storeId" = 'store-a' AND "slug" = $1`, [pack.products[0].handle]);
    expect(own.rows[0]).toEqual({ title: "My own bed", sampleOf: null });
    // The sample whose stock code the merchant already uses is still added, under a stock code of its own.
    const clash = (await catalog.findProducts("store-a", { handles: [pack.products[1].handle] }))[0];
    expect(clash.variants.map((variant) => variant.sku)).not.toContain(pack.products[1].variants[0].sku);
  });

  it("stops when its time runs out and carries on when called again", async () => {
    let clock = 0;
    const installer = new StoreKitInstaller({ ...ports, now: () => (clock += 1000) }, 5_500);
    const first = await installer.install("store-a", THEME);
    expect(first.done).toBe(false);
    let result = first;
    for (let attempt = 0; attempt < 50 && !result.done; attempt += 1) result = await installer.install("store-a", THEME);
    expect(result.done).toBe(true);
    expect((await installer.status("store-a")).samples.products).toBe(pack.products.length);
  });

  it("leaves out a missing photo and says so, and adds samples as drafts to a store that is already live", async () => {
    const photo = pack.products[0].images[0];
    missing.add(photo);
    await markLive(database, "store-a");
    const result = await new StoreKitInstaller(ports).install("store-a", THEME);
    expect(result.problems).toContain(`The photo "${photo}.webp" could not be found, so it was left out.`);
    const products = await catalog.findProducts("store-a", { handles: pack.products.map((product) => product.handle) });
    expect(new Set(products.map((product) => product.status))).toEqual(new Set(["DRAFT"]));
  });

  it("archives the sample products and hides their reviews", async () => {
    const installer = new StoreKitInstaller(ports);
    await installer.install("store-a", THEME);
    const archived = await installer.archiveSamples("store-a");
    expect(archived).toEqual({ products: pack.products.length, reviews: pack.reviews.length });
    const status = await installer.status("store-a");
    expect(status.samples.products).toBe(0);
    expect(status.samples.reviews).toBe(0);
    expect(status.samples.collections).toBe(pack.collections.length);
  });

  it("refuses a design with no sample content", async () => {
    await expect(new StoreKitInstaller(ports).install("store-a", "jelly-harbour")).rejects.toMatchObject({ status: 404, code: "STORE_KIT_NOT_FOUND" } satisfies Partial<ApiError>);
  });
});

/** Gives a store a publication row, filling whatever columns the table requires at this point in its history. */
async function markLive(database: IntegrationDatabase, storeId: string): Promise<void> {
  const { rows } = await database.query<{ column_name: string; data_type: string; udt_name: string }>(
    `SELECT column_name, data_type, udt_name FROM information_schema.columns
     WHERE table_name = 'StorefrontPublication' AND is_nullable = 'NO' AND column_default IS NULL`,
  );
  const value = (column: { column_name: string; data_type: string; udt_name: string }) => {
    if (column.column_name === "id") return "'pub-1'";
    if (column.column_name === "storeId") return `'${storeId}'`;
    if (column.data_type === "jsonb") return "'{}'::jsonb";
    if (column.data_type === "integer" || column.data_type === "bigint") return "1";
    if (column.data_type === "boolean") return "false";
    if (column.data_type.startsWith("timestamp")) return "NOW()";
    if (column.data_type === "ARRAY") return "'{}'";
    return "'x'";
  };
  await database.query(`INSERT INTO "StorefrontPublication" (${rows.map((row) => `"${row.column_name}"`).join(",")}) VALUES (${rows.map(value).join(",")})`);
}
