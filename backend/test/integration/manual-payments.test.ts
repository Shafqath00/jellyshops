import { describe, expect, it } from "vitest";
import type { CommerceDatabase, SqlExecutor } from "../../src/commerce/repository.js";
import { defaultManualPayments, ManualPaymentsService, validateManualPayments } from "../../src/payments/manual-methods.js";
import { createPGliteDatabase, seedStore } from "./pglite.js";

type Database = Awaited<ReturnType<typeof createPGliteDatabase>>;

function transactionDatabase(database: Database): CommerceDatabase {
  return { async transaction(work) { return database.transaction((tx) => work({ query: (sql, values) => tx.query(sql, values) } as SqlExecutor)); } };
}

describe("manual payment methods", () => {
  it("refuses bank transfer with no bank details and bad numbers, in plain words", () => {
    const settings = defaultManualPayments();
    settings.bank_transfer.enabled = true;
    expect(validateManualPayments(settings)).toMatchObject({ ok: false, path: "bank_transfer.instructions" });
    settings.bank_transfer.instructions = "Sort code 00-00-00, account 12345678";
    settings.bank_transfer.holdDays = 45;
    expect(validateManualPayments(settings)).toMatchObject({ ok: false, message: "Hold the stock for 30 days at most." });
    settings.bank_transfer.holdDays = 7;
    settings.cash_on_delivery.feeMinor = -1;
    expect(validateManualPayments(settings).ok).toBe(false);
    expect(validateManualPayments({ ...settings, extra: true }).ok).toBe(false);
  });

  it("saves, reads back, and tells shoppers only about the methods that are switched on", async () => {
    const database = await createPGliteDatabase();
    try {
      await seedStore(database, "store-a", "shop-a");
      await database.query(`INSERT INTO "StoreSettings" ("storeId") VALUES ('store-a')`);
      const service = new ManualPaymentsService(transactionDatabase(database));

      const before = await service.get("store-a");
      expect(before.available).toBe(true);
      expect(await service.anyEnabled("store-a")).toBe(false);
      expect(await service.forShoppers("store-a")).toEqual([]);

      const settings = defaultManualPayments();
      settings.bank_transfer = { enabled: true, label: "Pay by bank transfer", instructions: "Sort code 00-00-00, account 12345678", holdDays: 7 };
      settings.cash_on_delivery = { enabled: true, label: "Cash on delivery", instructions: "Have the exact amount ready.", feeMinor: 250, maxOrderMinor: 20000 };
      await service.save("store-a", settings);

      expect(await service.anyEnabled("store-a")).toBe(true);
      const shoppers = await service.forShoppers("store-a");
      expect(shoppers.map((entry) => entry.method)).toEqual(["bank_transfer", "cash_on_delivery"]);
      expect(shoppers[1]).toMatchObject({ feeMinor: 250, maxOrderMinor: 20000 });
      expect((await service.get("store-a")).methods.bank_transfer.holdDays).toBe(7);

      // Another shop is untouched.
      await seedStore(database, "store-b", "shop-b");
      await database.query(`INSERT INTO "StoreSettings" ("storeId") VALUES ('store-b')`);
      expect(await service.anyEnabled("store-b")).toBe(false);

      await expect(service.save("store-a", { nonsense: true })).rejects.toMatchObject({ code: "MANUAL_PAYMENTS_INVALID" });
      await expect(service.save("store-missing", settings)).rejects.toMatchObject({ code: "STORE_NOT_FOUND" });
    } finally { await database.close(); }
  });
});
