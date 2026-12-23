import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogPostgresRepository } from "../../src/catalog/postgres-repository.js";
import { CatalogService, type CatalogAdmin } from "../../src/catalog/service.js";
import { ContentService } from "../../src/content/service.js";
import { SqlContentRepository } from "../../src/content/sql-repository.js";
import { LaunchService, type LaunchPorts } from "../../src/launch/service.js";
import { starterPageContent } from "../../src/storefront/starter/page-copy.js";
import { StoreKitInstaller } from "../../src/store-kit/installer.js";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

describe("launch checks and Go live", () => {
  let database: IntegrationDatabase;
  let catalog: CatalogAdmin;
  let content: ContentService;
  let installer: StoreKitInstaller;
  let calls: string[];
  let publishOk: boolean;
  let passwordOn: boolean;
  let announced: string[];
  let launch: LaunchService;

  beforeEach(async () => {
    database = await createPGliteDatabase();
    for (const name of ["20260915120000_add_stripe_connect_commerce.sql", "20261020140329_store_settings_checkout.sql", "20261020163817_jelly_signature_customer_services.sql", "20261101000000_collection_description_document.sql"]) {
      await database.exec(await readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8"));
    }
    await seedStore(database, "store-a", "store-a");
    await seedStore(database, "store-b", "store-b");
    await database.query(`INSERT INTO "StorefrontWorkspace" ("storeId", "generation", "updatedAt") VALUES ('store-a', 7, NOW())`);
    const repository = new CatalogPostgresRepository(database);
    catalog = new CatalogService(repository, repository) as unknown as CatalogAdmin;
    content = new ContentService(new SqlContentRepository(database));
    installer = new StoreKitInstaller({
      sql: database, catalog, content,
      media: { upload: async (storeId, fileName) => {
        const id = `media-${storeId}-${fileName}`;
        await database.query(`INSERT INTO "Media" ("id","storeId","type","storageKey","url","mimeType","byteSize","originalName") VALUES ($1,$2,'image',$1,$3,'image/webp',1,$4)`, [id, storeId, `/api/public/media/${storeId}/${id}`, fileName]);
        return { id };
      } },
      photos: { read: async (_themeId, name) => Buffer.from(name) },
    });
    calls = [];
    announced = [];
    publishOk = true;
    passwordOn = true;
    const ports: LaunchPorts = {
      sql: database,
      setup: async () => ({ payments: true, policies: true, business: true, shipping: true }),
      canTrade: async () => true,
      publishPage: (storeId, id) => { calls.push("page"); return content.publishPage(storeId, id); },
      publishDesign: async (_storeId, generation, key) => { calls.push(`design:${generation}:${key}`); return { ok: publishOk, diagnostics: publishOk ? [] : [{ message: "A section is broken." }] }; },
      switchOffPassword: async () => { calls.push("password"); passwordOn = false; },
      archiveSamples: (storeId) => installer.archiveSamples(storeId),
      announceLive: async (storeId) => { announced.push(storeId); throw new Error("SMTP down"); },
    };
    launch = new LaunchService(ports);
  });
  afterEach(async () => { await database.close(); });

  const ownProduct = () => catalog.createProduct("store-a", { handle: "my-bed", title: "My bed", status: "ACTIVE", variants: [{ title: "Default", priceMinor: 100, sku: "MINE-1" }] } as never);

  it("skips delivery for digital-only shops and restores it for physical products", async () => {
    await database.exec(`ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "fulfillmentType" TEXT NOT NULL DEFAULT 'PHYSICAL'`);
    const needsShipping = async () => (await launch.status("store-a")).checks.some(check => check.id === "shipping");
    expect(await needsShipping()).toBe(true);
    await ownProduct();
    await database.query(`UPDATE "Product" SET "fulfillmentType"='DIGITAL' WHERE "storeId"='store-a'`);
    expect(await needsShipping()).toBe(false);
    await database.query(`UPDATE "Product" SET "fulfillmentType"='PHYSICAL' WHERE "storeId"='store-a'`);
    expect(await needsShipping()).toBe(true);
  });

  it("lists sample products still for sale as the one blocking check", async () => {
    await installer.install("store-a", "jelly-resthaven");
    const status = await launch.status("store-a");
    expect(status.state).toBe("setting-up");
    expect(status.ready).toBe(false);
    const samples = status.checks.find((check) => check.id === "samples")!;
    expect(samples).toMatchObject({ done: false, blocking: true });
    expect(status.checks.filter((check) => check.blocking)).toHaveLength(1);
    expect(status.checks.find((check) => check.id === "products")!.done).toBe(false);
  });

  it("refuses Go live while samples are for sale unless they are kept", async () => {
    await installer.install("store-a", "jelly-resthaven");
    await ownProduct();
    await expect(launch.goLive("store-a", "user-1", {})).rejects.toMatchObject({ code: "LAUNCH_SAMPLES_ON_SALE" });
    expect(calls).toEqual([]);
    const kept = await launch.goLive("store-a", "user-1", { samples: "keep" });
    expect(kept.samplesArchived).toBe(0);
    const active = await database.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "Product" WHERE "storeId" = 'store-a' AND "status" = 'ACTIVE' AND "sampleOf" IS NOT NULL`);
    expect(active.rows[0].n).toBeGreaterThan(0);
  });

  it("goes live: publishes pages and the design, archives samples, switches the password off, records the launch", async () => {
    await installer.install("store-a", "jelly-resthaven");
    await ownProduct();
    const result = await launch.goLive("store-a", "user-1", { samples: "archive" });
    expect(result).toMatchObject({ state: "live", passwordSwitchedOff: true });
    expect(result.pagesPublished).toBeGreaterThan(0);
    expect(result.samplesArchived).toBeGreaterThan(0);
    expect(calls.at(-1)).toBe("password");
    expect(calls).toContain("design:7:go-live-7");
    expect(calls.indexOf("design:7:go-live-7")).toBeGreaterThan(calls.lastIndexOf("page"));
    expect(passwordOn).toBe(false);

    const pages = await database.query<{ status: string }>(`SELECT "status" FROM "StorePage" WHERE "storeId" = 'store-a'`);
    expect(pages.rows.every((page) => page.status === "PUBLISHED")).toBe(true);
    const samples = await database.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "Product" WHERE "storeId" = 'store-a' AND "sampleOf" IS NOT NULL AND "status" <> 'ARCHIVED'`);
    expect(samples.rows[0].n).toBe(0);
    const own = await database.query<{ status: string }>(`SELECT "status" FROM "Product" WHERE "storeId" = 'store-a' AND "title" = 'My bed'`);
    expect(own.rows[0].status).toBe("ACTIVE");

    const status = await launch.status("store-a");
    expect(status).toMatchObject({ state: "live", ready: true });
    expect(status.launchedAt).toBeTruthy();
    expect((await launch.status("store-b")).state).toBe("setting-up");
  });

  it("publishes starter pages the owner has written and leaves placeholder ones as drafts", async () => {
    const addPage = (handle: string, content: unknown) => database.query(
      `INSERT INTO "StorePage" ("id","storeId","title","handle","content","status","noindex","createdAt","updatedAt") VALUES ($1,'store-a',$2,$2,$3::jsonb,'DRAFT',TRUE,NOW(),NOW())`, [`page-${handle}`, handle, JSON.stringify(content)]);
    await addPage("terms", starterPageContent("terms"));
    await addPage("faq", { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "We post within a day." }] }] });
    await ownProduct();
    const result = await launch.goLive("store-a", "user-1", {});
    expect(result.pagesToWrite).toEqual(["terms"]);
    const pages = await database.query<{ handle: string; status: string }>(`SELECT "handle","status" FROM "StorePage" WHERE "storeId"='store-a' ORDER BY "handle"`);
    expect(Object.fromEntries(pages.rows.map((page) => [page.handle, page.status]))).toMatchObject({ terms: "DRAFT", faq: "PUBLISHED" });
  });

  it("leaves samples and the password alone when the design cannot be published, and can be repeated", async () => {
    await installer.install("store-a", "jelly-resthaven");
    publishOk = false;
    await expect(launch.goLive("store-a", "user-1", { samples: "archive" })).rejects.toMatchObject({ code: "LAUNCH_PUBLISH_FAILED" });
    expect(passwordOn).toBe(true);
    const samples = await database.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM "Product" WHERE "storeId" = 'store-a' AND "sampleOf" IS NOT NULL AND "status" = 'ACTIVE'`);
    expect(samples.rows[0].n).toBeGreaterThan(0);
    expect((await launch.status("store-a")).state).not.toBe("live");
    publishOk = true;
    await expect(launch.goLive("store-a", "user-1", { samples: "archive" })).resolves.toMatchObject({ state: "live" });
  });

  it("tells the owner once that the shop is open, and a failed email does not fail the launch", async () => {
    await ownProduct();
    await launch.goLive("store-a", "user-1", {});
    await launch.goLive("store-a", "user-1", {});
    expect(announced).toEqual(["store-a"]);
  });

  it("explains a shop with no design yet", async () => {
    await expect(launch.goLive("store-b", "user-1", {})).rejects.toMatchObject({ code: "LAUNCH_NO_DESIGN" });
  });
});

describe("offers in the starter text", () => {
  it("lists a design's untouched offers and clears once the owner rewrites them", async () => {
    const { StorefrontStarterInstallationService } = await import("../../src/storefront/starter/installation-service.js");
    const database = await createPGliteDatabase();
    try {
      await seedStore(database, "store-o", "store-o");
      const transactionDatabase = { async transaction(work: (executor: never) => Promise<unknown>) { return database.transaction((tx) => work({ query: (sql: string, values?: unknown[]) => tx.query(sql, values) } as never)); } };
      await new StorefrontStarterInstallationService(transactionDatabase as never, () => "install-o").install("store-o", "jelly-halo");
      const service = new LaunchService({ sql: database, setup: async () => ({ payments: true, policies: true, business: true, shipping: true }), canTrade: async () => true } as unknown as LaunchPorts);
      const offers = async () => (await service.status("store-o")).checks.find((check) => check.id === "offers")!;
      const before = await offers();
      expect(before.done).toBe(false);
      expect(before.why).toMatch(/free uk delivery/i);
      // Advice only: it never blocks, and it never makes an otherwise finished shop "not ready".
      expect(before.blocking).toBe(false);
      const others = (await service.status("store-o")).checks.filter((check) => check.id !== "offers" && check.id !== "products");
      expect(others.every((check) => check.done)).toBe(true);
      // Replace every text value (after a colon, or inside a list) with plain words of the owner's own.
      const rewrite = (column: string) => `regexp_replace(regexp_replace("${column}"::text, '(:\\s*)"[^"]{4,}"', '\\1"Our own wording"', 'g'), '([\\[,]\\s*)"[^"]{4,}"', '\\1"Our own wording"', 'g')::jsonb`;
      await database.query(`UPDATE "GlobalSection" SET "section" = ${rewrite("section")} WHERE "storeId" = 'store-o'`);
      await database.query(`UPDATE "StorefrontTemplate" SET "layout" = ${rewrite("layout")} WHERE "storeId" = 'store-o'`);
      expect((await offers()).done).toBe(true);
    } finally { await database.close(); }
  });
});

describe("starter information pages", () => {
  it("every design, folder themes included, starts with the seven draft information pages", async () => {
    const { StorefrontStarterInstallationService } = await import("../../src/storefront/starter/installation-service.js");
    const database = await createPGliteDatabase();
    try {
      await seedStore(database, "store-h", "store-h");
      const transactionDatabase = { async transaction(work: (executor: never) => Promise<unknown>) { return database.transaction((tx) => work({ query: (sql: string, values?: unknown[]) => tx.query(sql, values) } as never)); } };
      await new StorefrontStarterInstallationService(transactionDatabase as never, () => "install-h").install("store-h", "jelly-halo");
      const pages = await database.query<{ handle: string; status: string }>(`SELECT "handle", "status" FROM "StorePage" WHERE "storeId" = 'store-h' ORDER BY "handle"`);
      expect(pages.rows.map((page) => page.handle)).toEqual(["about", "contact", "faq", "privacy", "returns", "shipping", "terms"]);
      expect(pages.rows.every((page) => page.status === "DRAFT")).toBe(true);
    } finally { await database.close(); }
  });
});
