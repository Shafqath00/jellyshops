import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ManualOrderService } from "../../src/commerce/manual-orders.js";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

const MIGRATIONS = [
  "20260915120000_add_stripe_connect_commerce.sql", "20260920100000_add_order_item_configuration_snapshot.sql",
  "20261020140329_store_settings_checkout.sql", "20261022000000_order_management.sql", "20261022010000_notifications_digital.sql",
  "20261118010000_order_email_after_payment.sql", "20261220010000_manual_payment_orders.sql",
];

describe("marking manual orders paid, cancelling them and letting holds expire (real schema)", () => {
  let database: IntegrationDatabase;
  let service: ManualOrderService;

  beforeEach(async () => {
    database = await createPGliteDatabase();
    // Some earlier migrations in the shared list need the notification tables before the order ones; load the order set once.
    for (const name of MIGRATIONS) await database.exec(await readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8"));
    await seedStore(database, "store-a", "store-a");
    await database.query(`INSERT INTO "StoreOrderManagementSettings" ("storeId", enabled) VALUES ('store-a', TRUE)`);
    await database.query(`INSERT INTO "Product" ("id", "storeId", "title", "slug", "updatedAt") VALUES ('p1', 'store-a', 'Bed', 'bed', CURRENT_TIMESTAMP)`);
    await database.query(`INSERT INTO "ProductVariant" ("id", "storeId", "productId", "title", "priceMinor", "options", "updatedAt") VALUES ('v1', 'store-a', 'p1', 'King', 1000, '{}', CURRENT_TIMESTAMP)`);
    service = new ManualOrderService({ transaction: (work) => database.transaction((tx) => work({ query: (sql, values) => tx.query(sql, values) })) });
  });
  afterEach(async () => { await database?.close(); });

  /** An order placed with a manual method: stock held (bank transfer) or already sold (the other two). */
  async function place(id: string, method: "bank_transfer" | "cash_on_delivery", options: { expiresIn?: string; ageDays?: number } = {}) {
    const bank = method === "bank_transfer";
    await database.query(`INSERT INTO "InventoryLevel" ("storeId", "variantId", "quantity", "reserved", "updatedAt") VALUES ('store-a', 'v1', $1, $2, CURRENT_TIMESTAMP) ON CONFLICT ("storeId", "variantId") DO UPDATE SET "quantity" = $1, "reserved" = $2`, [bank ? 5 : 3, bank ? 2 : 0]);
    await database.query(`INSERT INTO "Order" ("id","storeId","number","publicToken","status","customerSnapshot","subtotalMinor","shippingMinor","totalMinor","currency","paymentMethod","createdAt") VALUES ($1,'store-a',$1,$2,'AWAITING_PAYMENT','{"email":"sam@example.test"}',2000,0,2000,'GBP',$3, CURRENT_TIMESTAMP - make_interval(days => $4))`, [id, `tok-${id}`, method, options.ageDays ?? 0]);
    await database.query(`INSERT INTO "Payment" ("id","storeId","orderId","stripeAccountId","status","amountMinor","currency","method") VALUES ($1,'store-a',$2,NULL,'PENDING',2000,'GBP',$3)`, [`pay-${id}`, id, method]);
    await database.query(`INSERT INTO "CheckoutAttempt" ("id","orderId","storeId","cartKey","cartHash","stripeIdempotencyKey","expiresAt","status") VALUES ($1,$2,'store-a',$2,'h',$3, CURRENT_TIMESTAMP + $4::interval, $5)`, [`att-${id}`, id, `k-${id}`, options.expiresIn ?? "3 days", bank ? "READY" : "SUCCEEDED"]);
    await database.query(`INSERT INTO "InventoryReservation" ("attemptId","storeId","variantId","quantity","status","expiresAt") VALUES ($1,'store-a','v1',2,$2, CURRENT_TIMESTAMP + interval '3 days')`, [`att-${id}`, bank ? "HELD" : "SOLD"]);
  }
  const stock = async () => (await database.query(`SELECT "quantity", "reserved" FROM "InventoryLevel" WHERE "variantId" = 'v1'`)).rows[0];
  const status = async (id: string) => (await database.query(`SELECT o."status" AS "order", p."status" AS "payment" FROM "Order" o JOIN "Payment" p ON p."orderId" = o."id" WHERE o."id" = $1`, [id])).rows[0];
  const emails = async () => (await database.query(`SELECT "type" FROM "OrderNotification" ORDER BY "type"`)).rows.map((row) => (row as { type: string }).type);

  it("marking a bank transfer paid sells the held stock and sends one confirmation", async () => {
    await place("o1", "bank_transfer");
    await service.markPaid("store-a", "o1", null);
    expect(await status("o1")).toEqual({ order: "PAID", payment: "PAID" });
    expect(await stock()).toEqual({ quantity: 3, reserved: 0 });
    expect(await emails()).toEqual(["PLACED"]);
    await expect(service.markPaid("store-a", "o1", null)).rejects.toMatchObject({ code: "ALREADY_PAID" });
  });

  it("cancelling releases held stock, tells the shopper, and only works while awaiting payment", async () => {
    await place("o1", "bank_transfer");
    await service.cancel("store-a", "o1", null, "no payment");
    expect(await status("o1")).toEqual({ order: "CANCELLED", payment: "CANCELLED" });
    expect(await stock()).toEqual({ quantity: 5, reserved: 0 });
    expect(await emails()).toEqual(["CANCELLED"]);
    await expect(service.cancel("store-a", "o1", null)).rejects.toMatchObject({ code: "CANCELLATION_NOT_ALLOWED" });
  });

  it("cancelling a cash on delivery order puts the sold stock back", async () => {
    await place("o2", "cash_on_delivery");
    await service.cancel("store-a", "o2", null);
    expect(await stock()).toEqual({ quantity: 5, reserved: 0 });
  });

  it("a cash on delivery order can be marked paid after the shop has shipped it, with a payment email", async () => {
    await place("o2", "cash_on_delivery");
    await database.query(`UPDATE "Order" SET "status" = 'SHIPPED' WHERE "id" = 'o2'`);
    await service.markPaid("store-a", "o2", null);
    expect(await status("o2")).toEqual({ order: "SHIPPED", payment: "PAID" });
    expect(await emails()).toContain("PAYMENT_CONFIRMED");
    expect(await stock()).toEqual({ quantity: 3, reserved: 0 });
  });

  it("expires a bank transfer whose hold has ended and gives the stock back, once", async () => {
    await place("o1", "bank_transfer", { expiresIn: "-1 hour" });
    expect(await service.runExpiry()).toMatchObject({ expired: 1 });
    expect(await status("o1")).toEqual({ order: "CANCELLED", payment: "CANCELLED" });
    expect(await stock()).toEqual({ quantity: 5, reserved: 0 });
    expect(await service.runExpiry()).toMatchObject({ expired: 0 });
  });

  it("emails the shopper once, flagged as a hold that ended, when a bank transfer expires", async () => {
    await place("o1", "bank_transfer", { expiresIn: "-1 hour" });
    await service.runExpiry();
    const sent = await database.query<{ type: string; holdExpired: boolean | null }>(`SELECT "type", ("snapshot"->>'holdExpired')::boolean AS "holdExpired" FROM "OrderNotification" WHERE "orderId" = 'o1' AND "type" = 'CANCELLED'`);
    expect(sent.rows).toEqual([{ type: "CANCELLED", holdExpired: true }]);
  });

  it("sends one reminder in the last day of a hold, and none before", async () => {
    await place("o1", "bank_transfer", { expiresIn: "6 hours", ageDays: 3 });
    await service.runExpiry();
    await service.runExpiry();
    expect(await emails()).toEqual(["PAYMENT_REMINDER"]);
    const snapshot = (await database.query(`SELECT "snapshot" FROM "OrderNotification"`)).rows[0] as { snapshot: { manualPayment: { amountDueMinor: number } } };
    expect(snapshot.snapshot.manualPayment.amountDueMinor).toBe(2000);
  });

  it("sells the stock of a bank transfer the shop sent before the money arrived", async () => {
    await place("o1", "bank_transfer");
    await database.query(`UPDATE "Order" SET "status" = 'SHIPPED' WHERE "id" = 'o1'`);
    expect(await service.runExpiry()).toMatchObject({ settled: 1 });
    expect(await stock()).toEqual({ quantity: 3, reserved: 0 });
  });

  it("records a partial then a full refund of a paid order, and refuses more than was paid", async () => {
    await place("o9", "cash_on_delivery");
    await expect(service.refund("store-a", "o9", null, { amountMinor: 500 })).rejects.toMatchObject({ code: "ORDER_NOT_REFUNDABLE" });
    await service.markPaid("store-a", "o9", null);
    const part = await service.refund("store-a", "o9", null, { amountMinor: 500 });
    expect(part).toMatchObject({ remainingMinor: 1500, closed: false });
    expect(await status("o9")).toMatchObject({ payment: "PAID" });
    await expect(service.refund("store-a", "o9", null, { amountMinor: 1600 })).rejects.toMatchObject({ code: "REFUND_AMOUNT_INVALID" });
    const rest = await service.refund("store-a", "o9", null, { amountMinor: 1500 });
    expect(rest.closed).toBe(true);
    expect(await status("o9")).toEqual({ order: "REFUNDED", payment: "REFUNDED" });
    // Nothing had been prepared, so the two items are back on sale.
    expect((await stock()).quantity).toBe(5);
  });

  it("cancelling a paid order records the full refund and puts the items back", async () => {
    await place("o10", "bank_transfer");
    await service.markPaid("store-a", "o10", null);
    expect(await service.cancelNeedsRefund("store-a", "o10")).toBe(true);
    await service.cancel("store-a", "o10", null);
    expect(await status("o10")).toEqual({ order: "CANCELLED", payment: "REFUNDED" });
    expect((await stock()).quantity).toBe(5);
    await expect(service.cancel("store-a", "o10", null)).rejects.toMatchObject({ code: "CANCELLATION_NOT_ALLOWED" });
  });
});
