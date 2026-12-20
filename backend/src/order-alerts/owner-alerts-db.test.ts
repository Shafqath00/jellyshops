import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "../../test/integration/pglite.js";
import type { CommerceDatabase } from "../commerce/repository.js";
import { MAX_EMAIL_ATTEMPTS, OwnerOrderAlertService, ownerAlertMessage, type AlertMessage } from "./owner-alerts.js";

const migration = (name: string) => readFile(new URL(`../../sql/migrations/${name}`, import.meta.url), "utf8");

class Mailer { messages: AlertMessage[] = []; fail = false; async send(message: AlertMessage) { if (this.fail) throw new Error("SMTP down"); this.messages.push(message); return {}; } }

describe("new-order alerts for the shop owner", () => {
  let db: IntegrationDatabase;
  let database: CommerceDatabase;
  let mailer: Mailer;
  let service: OwnerOrderAlertService;
  const now = () => new Date();

  const order = async (id: string, status = "PENDING_PAYMENT") => db.exec(
    `INSERT INTO "Order"("id","storeId","number","publicToken","status","customerSnapshot","subtotalMinor","shippingMinor","totalMinor","currency")
     VALUES('${id}','s','JS-${id}','t-${id}','${status}','{"name":"Sam Buyer","email":"sam@example.test"}',2500,0,2500,'GBP');
     INSERT INTO "OrderItem"("storeId","orderId","variantId","titleSnapshot","unitPriceMinor","quantity","configurationSnapshot") VALUES('s','${id}','v','Linen tee',1250,2,'[{"optionName":"Size","valueLabel":"M"}]')`,
  );
  const pay = (id: string) => db.exec(`UPDATE "Order" SET "status"='PAID' WHERE "id"='${id}'`);
  const alerts = async () => (await db.query<{ orderId: string; emailStatus: string; emailTo: string | null }>(`SELECT "orderId","emailStatus","emailTo" FROM "OwnerOrderAlert" ORDER BY "orderId"`)).rows;

  beforeEach(async () => {
    db = await createPGliteDatabase();
    await db.exec(await migration("20260915120000_add_stripe_connect_commerce.sql"));
    await db.exec(await migration("20260920100000_add_order_item_configuration_snapshot.sql"));
    await db.exec(await migration("20261130010000_owner_order_alerts.sql"));
    await seedStore(db, "s", "shop");
    await db.exec(`INSERT INTO "Product"("id","storeId","title","description","status","slug","updatedAt") VALUES('p','s','Tee','','ACTIVE','tee',CURRENT_TIMESTAMP); INSERT INTO "ProductVariant"("id","storeId","productId","title","priceMinor","updatedAt","options") VALUES('v','s','p','Tee',1250,CURRENT_TIMESTAMP,'{}')`);
    await db.query(`INSERT INTO "User" ("name","email","firebaseUid","updatedAt") VALUES ('Owner','owner@example.test','00000000-0000-4000-8000-000000000001',NOW())`);
    await db.query(`INSERT INTO "StoreMembership" ("storeId","userId","role") SELECT 's', id, 'OWNER' FROM "User" WHERE email='owner@example.test'`);
    database = { transaction: (work) => db.transaction((tx) => work({ query: async (text, values) => tx.query(text, values) as never })) };
    mailer = new Mailer();
    service = new OwnerOrderAlertService(database, mailer, { adminBaseUrl: "https://jellyshop.example" });
  });
  afterEach(async () => { await db.close(); });

  it("adds one alert when an order is paid, never for unpaid orders, and only once", async () => {
    await order("1");
    expect(await alerts()).toEqual([]);
    await pay("1");
    await db.exec(`UPDATE "Order" SET "status"='PROCESSING' WHERE "id"='1'`);
    await order("2", "PAID");
    await order("3");
    await db.exec(`UPDATE "Order" SET "status"='CANCELLED' WHERE "id"='3'`);
    expect((await alerts()).map((row) => row.orderId)).toEqual(["1", "2"]);
  });

  it("alerts at once for an order placed to be paid outside the card form, and not again when it is marked paid", async () => {
    // The order triggers that email shoppers come first, as they do on a real database.
    for (const name of ["20261020140329_store_settings_checkout.sql", "20261022000000_order_management.sql", "20261022010000_notifications_digital.sql", "20261118010000_order_email_after_payment.sql", "20261220000000_manual_payments.sql", "20261220010000_manual_payment_orders.sql", "20261220020000_owner_alert_manual_orders.sql"]) await db.exec(await migration(name));
    await order("1", "AWAITING_PAYMENT");
    await db.exec(`UPDATE "Order" SET "paymentMethod"='bank_transfer' WHERE "id"='1'`);
    expect((await alerts()).map((row) => row.orderId)).toEqual(["1"]);
    expect(await service.list("s")).toMatchObject({ unseen: 1, alerts: [{ orderId: "1", awaitingPayment: true }] });
    await service.runEmails(now());
    expect(mailer.messages[0]?.subject).toContain("awaiting payment");
    expect(mailer.messages[0]?.text).toContain("Nothing has been paid yet");
    expect(mailer.messages[0]?.text).toContain("bank transfer");
    await pay("1");
    expect(await alerts()).toHaveLength(1);
    expect(await service.list("s")).toMatchObject({ alerts: [{ orderId: "1", awaitingPayment: false }] });
  });

  it("lists alerts for the bell and marks them read", async () => {
    await order("1"); await pay("1");
    const list = await service.list("s");
    expect(list).toMatchObject({ available: true, unseen: 1, alerts: [{ orderId: "1", number: "JS-1", totalMinor: 2500, currency: "GBP", customerName: "Sam Buyer", seen: false }] });
    expect(await service.markSeen("s")).toEqual({ seen: 1 });
    expect(await service.list("s")).toMatchObject({ unseen: 0, alerts: [{ seen: true }] });
    expect(await service.list("other")).toMatchObject({ unseen: 0, alerts: [] });
  });

  it("emails the owner once, with the order and a link to it", async () => {
    await order("1"); await pay("1");
    expect(await service.runEmails(now())).toMatchObject({ ready: true, sent: 1 });
    expect(await service.runEmails(now())).toMatchObject({ sent: 0 });
    expect(mailer.messages).toHaveLength(1);
    const [message] = mailer.messages;
    expect(message).toMatchObject({ to: "owner@example.test", subject: "New order JS-1: £25.00" });
    expect(message.text).toContain("Linen tee × 2 — £25.00");
    expect(message.text).toContain("Size: M");
    expect(message.text).toContain("From Sam Buyer (sam@example.test)");
    expect(message.text).toContain("https://jellyshop.example/admin/s/shop/orders/1");
    expect(await alerts()).toEqual([{ orderId: "1", emailStatus: "SENT", emailTo: "owner@example.test" }]);
  });

  it("follows the owner's choice of address, or skips the email when switched off", async () => {
    expect(await service.settings("s")).toEqual({ available: true, emailEnabled: true, emailTo: null, ownerEmail: "owner@example.test" });
    await service.saveSettings("s", { emailEnabled: true, emailTo: "orders@example.test" });
    await order("1"); await pay("1");
    await service.runEmails(now());
    expect(mailer.messages.map((m) => m.to)).toEqual(["orders@example.test"]);
    await service.saveSettings("s", { emailEnabled: false, emailTo: null });
    await order("2"); await pay("2");
    expect(await service.runEmails(now())).toMatchObject({ sent: 0, skipped: 1 });
    expect((await alerts())[1]).toMatchObject({ orderId: "2", emailStatus: "SKIPPED" });
    // The bell still shows it.
    expect((await service.list("s")).unseen).toBe(2);
  });

  it("tries a failed send again later and gives up after several tries", async () => {
    await order("1"); await pay("1");
    mailer.fail = true;
    expect(await service.runEmails(now())).toMatchObject({ failed: 1 });
    expect((await alerts())[0].emailStatus).toBe("PENDING");
    // Not due again straight away.
    expect(await service.runEmails(now())).toMatchObject({ sent: 0, failed: 0 });
    for (let attempt = 2; attempt <= MAX_EMAIL_ATTEMPTS; attempt += 1) {
      await db.exec(`UPDATE "OwnerOrderAlert" SET "emailAvailableAt" = NOW() - interval '1 minute'`);
      await service.runEmails(now());
    }
    expect((await alerts())[0].emailStatus).toBe("FAILED");
    mailer.fail = false;
    await db.exec(`UPDATE "OwnerOrderAlert" SET "emailAvailableAt" = NOW() - interval '1 minute'`);
    expect(await service.runEmails(now())).toMatchObject({ sent: 0 });
  });

  it("doesn't email alerts older than a day (email set up later)", async () => {
    await order("1"); await pay("1");
    await db.exec(`UPDATE "OwnerOrderAlert" SET "createdAt" = NOW() - interval '2 days'`);
    expect(await service.runEmails(now())).toMatchObject({ skipped: 1, sent: 0 });
  });

  it("leaves alerts waiting when there is no email sender", async () => {
    await order("1"); await pay("1");
    const noSender = new OwnerOrderAlertService(database, undefined, { adminBaseUrl: "" });
    expect(await noSender.runEmails(now())).toEqual({ ready: true, configured: false, sent: 0, skipped: 0, failed: 0 });
    expect((await alerts())[0].emailStatus).toBe("PENDING");
  });
});

describe("before the alert tables exist", () => {
  it("answers not ready and sends nothing", async () => {
    const db = await createPGliteDatabase();
    const database: CommerceDatabase = { transaction: (work) => db.transaction((tx) => work({ query: async (text, values) => tx.query(text, values) as never })) };
    const service = new OwnerOrderAlertService(database, { send: async () => { throw new Error("never"); } }, { adminBaseUrl: "" });
    expect(await service.list("s")).toEqual({ available: false, alerts: [], unseen: 0 });
    expect(await service.runEmails()).toMatchObject({ ready: false, sent: 0 });
    await expect(service.saveSettings("s", { emailEnabled: false, emailTo: null })).rejects.toMatchObject({ status: 503 });
    await db.close();
  });
});

describe("the owner email", () => {
  it("escapes shop and customer text and leaves out the link without an admin address", () => {
    const message = ownerAlertMessage({ orderId: "o1", number: "JS-1", totalMinor: 1000, currency: "GBP", customerSnapshot: { name: "<b>Sam</b>" }, storeName: "Tom & Co", storeSlug: "tom", items: [] }, "owner@example.test", "");
    expect(message.html).toContain("Tom &amp; Co");
    expect(message.html).toContain("&lt;b&gt;Sam&lt;/b&gt;");
    expect(message.html).not.toContain("href");
    expect(message.text).toContain("Open Orders in your Jellyshop admin");
  });
});
