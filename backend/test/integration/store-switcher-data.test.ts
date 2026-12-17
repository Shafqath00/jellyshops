import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { SqlExecutor } from "../../src/commerce/repository.js";
import { createOwnedStore } from "../../src/tenants/postgres-repository.js";
import { newStoreTerms, storeBillingBadges } from "../../src/billing/store-badges.js";
import { BILLING_CONFIG } from "../../src/billing/limits-config.js";
import { createPGliteDatabase } from "./pglite.js";

const migration = (name: string) => readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8");

async function setup() {
  const database = await createPGliteDatabase();
  for (const name of ["20260918000000_add_store_owner.sql", "20260915120000_add_stripe_connect_commerce.sql", "20261020140329_store_settings_checkout.sql", "20261020163817_jelly_signature_customer_services.sql", "20261114000000_merchant_onboarding.sql"]) {
    await database.exec(await migration(name));
  }
  const sql = { query: (text: string, values?: unknown[]) => database.query(text, values) };
  await database.query(`INSERT INTO "User" ("name", "email", "firebaseUid", "updatedAt") VALUES ('Owner', 'sam@example.com', $1, NOW())`, [OWNER]);
  const createStore = (slug: string) =>
    database.transaction((tx) => createOwnedStore({ query: (text, values) => tx.query(text, values) } as SqlExecutor, OWNER, { name: slug, slug, currency: "GBP", country: "GB" }));
  return { database, sql, createStore };
}

const OWNER = "00000000-0000-4000-8000-0000000000aa";

describe("store switcher data", () => {
  it("reports each store's plan status and what a new store would cost", async () => {
    const { sql, createStore } = await setup();
    expect(await newStoreTerms(sql, OWNER)).toMatchObject({ trialAvailable: true, storeCount: 0, trialDays: BILLING_CONFIG.trialDays, prices: { monthMinor: 1500 } });

    const first = await createStore("first-store");
    const second = await createStore("second-store");
    const badges = await storeBillingBadges(sql, [first.id, second.id]);
    expect(badges.get(first.id)).toMatchObject({ status: "trialing" });
    expect(badges.get(first.id)?.trialEndsAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(badges.get(second.id)).toMatchObject({ status: "expired", trialEndsAt: null });
    expect(await newStoreTerms(sql, OWNER)).toMatchObject({ trialAvailable: false, storeCount: 2 });
  });

  it("refuses a fourth new store in a day, and more stores than one account may own", async () => {
    const { database, createStore } = await setup();
    for (const slug of ["store-one", "store-two", "store-three"]) await createStore(slug);
    await expect(createStore("store-four")).rejects.toMatchObject({ status: 429, code: "STORE_CREATE_RATE_LIMIT" });

    // Stores made earlier do not count towards the daily limit, but do count towards the total.
    await database.query(`UPDATE "Store" SET "createdAt" = NOW() - INTERVAL '3 days'`);
    for (let index = 4; index <= BILLING_CONFIG.storeLimits.perOwner; index += 1) {
      await createStore(`store-n${index}`);
      await database.query(`UPDATE "Store" SET "createdAt" = NOW() - INTERVAL '3 days'`);
    }
    await expect(createStore("store-too-many")).rejects.toMatchObject({ status: 409, code: "STORE_LIMIT" });
  });

  it("gives a new store the owner's email as its contact email", async () => {
    const { database, createStore } = await setup();
    const store = await createStore("contact-store");
    expect((await database.query(`SELECT "contactEmail" FROM "StoreSettings" WHERE "storeId"=$1`, [store.id])).rows[0]).toEqual({ contactEmail: "sam@example.com" });
  });

  it("answers with no badges before the billing table exists", async () => {
    const database = await createPGliteDatabase();
    const sql = { query: (text: string, values?: unknown[]) => database.query(text, values) };
    await database.query(`DROP TABLE IF EXISTS "StoreBilling" CASCADE`);
    expect((await storeBillingBadges(sql, ["store-x"])).size).toBe(0);
  });
});
