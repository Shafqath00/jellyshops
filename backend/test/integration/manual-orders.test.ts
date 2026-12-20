import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

const MIGRATIONS = [
  "20260915120000_add_stripe_connect_commerce.sql", "20260920100000_add_order_item_configuration_snapshot.sql",
  "20261020140329_store_settings_checkout.sql", "20261022000000_order_management.sql", "20261022010000_notifications_digital.sql", "20261118010000_order_email_after_payment.sql",
  "20261220010000_manual_payment_orders.sql",
];

describe("orders paid outside the card form (real schema)", () => {
  let database: IntegrationDatabase;
  beforeEach(async () => {
    database = await createPGliteDatabase();
    for (const name of MIGRATIONS) await database.exec(await readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8"));
    await seedStore(database, "store-a", "store-a");
    await database.query(`INSERT INTO "Order" ("id","storeId","number","publicToken","status","customerSnapshot","subtotalMinor","shippingMinor","totalMinor","currency","paymentMethod") VALUES ('o1','store-a','JS-1','tok','AWAITING_PAYMENT','{}',1000,0,1000,'USD','cash_on_delivery')`);
  });
  afterEach(async () => { await database?.close(); });

  it("lets a manual payment exist without a Stripe account, but not a card payment", async () => {
    await database.query(`INSERT INTO "Payment" ("id","storeId","orderId","stripeAccountId","status","amountMinor","currency","method") VALUES ('p1','store-a','o1',NULL,'PENDING',1000,'USD','cash_on_delivery')`);
    await expect(database.query(`INSERT INTO "Payment" ("id","storeId","orderId","stripeAccountId","status","amountMinor","currency") VALUES ('p2','store-a','o1',NULL,'PENDING',1000,'USD')`)).rejects.toThrow();
  });

  it("follows the status rules: ship, pay or cancel an awaiting order, never refund it", async () => {
    await expect(database.query(`UPDATE "Order" SET "status"='REFUNDED' WHERE "id"='o1'`)).rejects.toThrow(/ORDER_TRANSITION_INVALID/);
    await database.query(`UPDATE "Order" SET "status"='PAID' WHERE "id"='o1'`);
    await database.query(`UPDATE "Order" SET "status"='SHIPPED' WHERE "id"='o1'`);
  });

  it("refuses an unknown payment method", async () => {
    await expect(database.query(`UPDATE "Order" SET "paymentMethod"='cheque' WHERE "id"='o1'`)).rejects.toThrow();
  });
});
