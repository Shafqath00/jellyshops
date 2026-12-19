import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { SqlExecutor } from "../../src/commerce/repository.js";
import { createOwnedStore } from "../../src/tenants/postgres-repository.js";
import { starterSettings } from "../../src/tenants/starter-settings.js";
import { createPGliteDatabase } from "./pglite.js";

const migration = (name: string) => readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8");
const BASE = ["20260918000000_add_store_owner.sql", "20260915120000_add_stripe_connect_commerce.sql", "20261020140329_store_settings_checkout.sql", "20261020163817_jelly_signature_customer_services.sql", "20261114000000_merchant_onboarding.sql"];
const OWNER = "00000000-0000-4000-8000-00000000000a";

async function setup(extra: string[] = []) {
  const database = await createPGliteDatabase();
  for (const name of [...BASE, ...extra]) await database.exec(await migration(name));
  await database.query(`INSERT INTO "User" ("name", "email", "firebaseUid", "updatedAt") VALUES ('Owner', 'owner@example.test', $1, NOW())`, [OWNER]);
  const create = (slug: string, country: string, currency: string) =>
    database.transaction((tx) => createOwnedStore({ query: (text, values) => tx.query(text, values) } as SqlExecutor, OWNER, { name: slug, slug, currency, country }));
  const settings = async (storeId: string) => (await database.query<Record<string, unknown>>(`SELECT * FROM "StoreSettings" WHERE "storeId" = $1`, [storeId])).rows[0]!;
  return { create, settings };
}

describe("a new shop's starting delivery charge", () => {
  it("gives a UK shop £3.95 home delivery, free over £50, on London time", async () => {
    const { create, settings } = await setup(["20261129010000_delivery_rates.sql"]);
    const row = await settings((await create("uk-shop", "GB", "GBP")).id);
    expect(row).toMatchObject({ shippingMinor: 395, freeShippingOverMinor: 5000, timezone: "Europe/London" });
    expect(String(row.shippingCopy)).toMatch(/3 to 5 working days/);
  });

  it("keeps UTC where a country has many time zones", async () => {
    const { create, settings } = await setup(["20261129010000_delivery_rates.sql"]);
    expect(await settings((await create("us-shop", "US", "USD")).id)).toMatchObject({ shippingMinor: 599, freeShippingOverMinor: 7500, timezone: "UTC" });
  });

  it("still creates the shop before the free-delivery column exists", async () => {
    const { create, settings } = await setup();
    const row = await settings((await create("old-db-shop", "IN", "INR")).id);
    expect(row).toMatchObject({ shippingMinor: 4900, timezone: "Asia/Kolkata" });
    expect(row).not.toHaveProperty("freeShippingOverMinor");
  });

  it("has defaults for every market a shop can be created in", () => {
    for (const country of ["GB", "US", "IN"]) expect(starterSettings(country)).not.toBeNull();
    expect(starterSettings("FR")).toBeNull();
  });
});
