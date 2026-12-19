import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ContentService } from "../../src/content/service.js";
import { SqlContentRepository } from "../../src/content/sql-repository.js";
import { automaticPageContent } from "../../src/launch/automatic-pages.js";
import { LaunchService } from "../../src/launch/service.js";
import { starterPageContent } from "../../src/storefront/starter/page-copy.js";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

describe("automatic privacy policy and contact page at Go live", () => {
  let database: IntegrationDatabase;
  let launch: LaunchService;

  beforeEach(async () => {
    database = await createPGliteDatabase();
    for (const name of ["20260915120000_add_stripe_connect_commerce.sql", "20261020140329_store_settings_checkout.sql", "20261020163817_jelly_signature_customer_services.sql"]) {
      await database.exec(await readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8"));
    }
    await seedStore(database, "store-a", "store-a");
    await database.query(`INSERT INTO "StorefrontWorkspace" ("storeId", "generation", "updatedAt") VALUES ('store-a', 3, NOW())`);
    const content = new ContentService(new SqlContentRepository(database));
    launch = new LaunchService({
      sql: database,
      setup: async () => ({ payments: true, policies: true, business: true, shipping: true }),
      canTrade: async () => true,
      publishPage: (storeId, id) => content.publishPage(storeId, id),
      publishDesign: async () => ({ ok: true }),
      switchOffPassword: async () => {},
      archiveSamples: async () => ({ products: 0, reviews: 0 }),
    });
    for (const handle of ["privacy", "contact", "terms"]) {
      await database.query(
        `INSERT INTO "StorePage" ("id","storeId","title","handle","content","status","noindex","createdAt","updatedAt") VALUES ($1,'store-a',$2,$2,$3::jsonb,'DRAFT',TRUE,NOW(),NOW())`,
        [`page-${handle}`, handle, JSON.stringify(starterPageContent(handle))]);
    }
  });
  afterEach(async () => { await database.close(); });

  const pages = async () => Object.fromEntries((await database.query<{ handle: string; status: string; content: { content: Array<{ content?: Array<{ text?: string }> }> } }>(
    `SELECT "handle", "status", "content" FROM "StorePage" WHERE "storeId" = 'store-a'`)).rows.map((row) => [row.handle, row]));
  const words = (page: { content: unknown }) => JSON.stringify(page.content);

  it("writes and publishes both from the shop's own details; other placeholder pages stay drafts", async () => {
    await database.query(`INSERT INTO "StoreSettings" ("storeId", "contactEmail") VALUES ('store-a', 'hello@shop.test') ON CONFLICT ("storeId") DO UPDATE SET "contactEmail" = EXCLUDED."contactEmail"`);
    const result = await launch.goLive("store-a", "user-1", {});
    expect(result.pagesToWrite).toEqual(["terms"]);
    const saved = await pages();
    expect(saved.privacy.status).toBe("PUBLISHED");
    expect(saved.contact.status).toBe("PUBLISHED");
    expect(saved.terms.status).toBe("DRAFT");
    expect(words(saved.privacy)).toContain("hello@shop.test");
    expect(words(saved.contact)).toContain("hello@shop.test");
    expect(words(saved.privacy)).not.toContain("Describe the personal information");
  });

  it("publishes the privacy policy but keeps the contact page a draft without a contact email", async () => {
    const result = await launch.goLive("store-a", "user-1", {});
    expect(result.pagesToWrite.sort()).toEqual(["contact", "terms"]);
    const saved = await pages();
    expect(saved.privacy.status).toBe("PUBLISHED");
    expect(words(saved.privacy)).toContain("contact us through this website");
    expect(saved.contact.status).toBe("DRAFT");
  });

  it("never replaces a page the owner has written", async () => {
    const own = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Our own privacy words." }] }] };
    await database.query(`UPDATE "StorePage" SET "content" = $1::jsonb WHERE "id" = 'page-privacy'`, [JSON.stringify(own)]);
    await launch.goLive("store-a", "user-1", {});
    expect((await pages()).privacy.content).toEqual(own);
  });
});

describe("automatic page wording", () => {
  const facts = { name: "Oak & Co", country: "GB", contactEmail: "hi@oak.test", address: ["1 High Street", "Leeds", "LS1 1AA"] };
  it("names the UK law and the ICO for UK shops, and neither elsewhere", () => {
    expect(JSON.stringify(automaticPageContent("privacy", facts))).toMatch(/UK GDPR[\s\S]*ico\.org\.uk/);
    expect(JSON.stringify(automaticPageContent("privacy", { ...facts, country: "US" }))).not.toMatch(/UK GDPR|ico\.org\.uk/);
  });
  it("puts the address on the contact page, one line each", () => {
    const page = JSON.stringify(automaticPageContent("contact", facts));
    expect(page).toContain("1 High Street");
    expect(page).toContain("hardBreak");
    expect(automaticPageContent("about", facts)).toBeNull();
  });
});
