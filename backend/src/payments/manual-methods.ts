import { Router } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import type { CommerceDatabase, SqlExecutor } from "../commerce/repository.js";
import { ApiError } from "../http/errors.js";

export const MANUAL_METHODS = ["bank_transfer", "cash_on_delivery", "pay_in_store"] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];

export interface ManualMethodSetting {
  enabled: boolean;
  /** What shoppers see on the payment step. */
  label: string;
  /** Plain text shown at checkout and in the order email (bank details, where to pay...). */
  instructions: string;
  /** Bank transfer only: days the stock is held waiting for the money. */
  holdDays?: number;
  /** Cash on delivery only: extra charge, in minor units. */
  feeMinor?: number;
  /** Cash on delivery only: orders above this are not offered the method (null = no limit). */
  maxOrderMinor?: number | null;
}
export type ManualPayments = Record<ManualMethod, ManualMethodSetting>;

export const DEFAULT_HOLD_DAYS = 5;
export const METHOD_NAMES: Record<ManualMethod, string> = {
  bank_transfer: "Bank transfer",
  cash_on_delivery: "Cash on delivery",
  pay_in_store: "Pay in store",
};

export function defaultManualPayments(): ManualPayments {
  return {
    bank_transfer: { enabled: false, label: METHOD_NAMES.bank_transfer, instructions: "", holdDays: DEFAULT_HOLD_DAYS },
    cash_on_delivery: { enabled: false, label: METHOD_NAMES.cash_on_delivery, instructions: "Pay the courier in cash when your order arrives.", feeMinor: 0, maxOrderMinor: null },
    pay_in_store: { enabled: false, label: METHOD_NAMES.pay_in_store, instructions: "Pay when you collect your order from us." },
  };
}

const money = z.number().int().min(0).max(2147483647);
const methodSchema = z.object({
  enabled: z.boolean(),
  label: z.string().trim().min(1, "Give the method a name shoppers will recognise.").max(60, "Keep the name under 60 characters."),
  instructions: z.string().trim().max(500, "Keep the instructions under 500 characters."),
  holdDays: z.number().int().min(1, "Hold the stock for at least 1 day.").max(30, "Hold the stock for 30 days at most.").optional(),
  feeMinor: money.optional(),
  maxOrderMinor: money.nullable().optional(),
}).strict();
const documentSchema = z.object({ bank_transfer: methodSchema, cash_on_delivery: methodSchema, pay_in_store: methodSchema }).strict();

export type ManualPaymentsCheck = { ok: true; value: ManualPayments } | { ok: false; message: string; path: string };

/** Checks what the owner sent and returns the clean document, or the first problem in plain words. */
export function validateManualPayments(input: unknown): ManualPaymentsCheck {
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: issue?.message ?? "Those settings could not be saved.", path: (issue?.path ?? []).join(".") };
  }
  const { bank_transfer: bank, cash_on_delivery: cash, pay_in_store: store } = parsed.data;
  if (bank.enabled && !bank.instructions) {
    return { ok: false, path: "bank_transfer.instructions", message: "Add your bank details so shoppers know where to send the money." };
  }
  return {
    ok: true,
    value: {
      bank_transfer: { enabled: bank.enabled, label: bank.label, instructions: bank.instructions, holdDays: bank.holdDays ?? DEFAULT_HOLD_DAYS },
      cash_on_delivery: { enabled: cash.enabled, label: cash.label, instructions: cash.instructions, feeMinor: cash.feeMinor ?? 0, maxOrderMinor: cash.maxOrderMinor ?? null },
      pay_in_store: { enabled: store.enabled, label: store.label, instructions: store.instructions },
    },
  };
}

/** Reads a saved document leniently: anything missing or odd falls back to the defaults. */
export function readManualPayments(raw: unknown): ManualPayments {
  const base = defaultManualPayments();
  if (!raw || typeof raw !== "object") return base;
  for (const method of MANUAL_METHODS) {
    const saved = (raw as Record<string, unknown>)[method];
    if (!saved || typeof saved !== "object") continue;
    const checked = methodSchema.safeParse({ ...base[method], ...(saved as object) });
    if (checked.success) base[method] = { ...base[method], ...checked.data };
  }
  return base;
}

export const enabledManualMethods = (settings: ManualPayments): ManualMethod[] => MANUAL_METHODS.filter((method) => settings[method].enabled);

/** What a shopper is shown for each method that is switched on. */
export interface ShopperMethod { method: ManualMethod; label: string; instructions: string; feeMinor: number; maxOrderMinor: number | null }
export function shopperMethods(settings: ManualPayments): ShopperMethod[] {
  return enabledManualMethods(settings).map((method) => ({
    method,
    label: settings[method].label,
    instructions: settings[method].instructions,
    feeMinor: method === "cash_on_delivery" ? settings[method].feeMinor ?? 0 : 0,
    maxOrderMinor: method === "cash_on_delivery" ? settings[method].maxOrderMinor ?? null : null,
  }));
}

let columnReady = false;
async function hasColumn(sql: SqlExecutor): Promise<boolean> {
  if (columnReady) return true;
  const found = await sql.query<{ ready: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'StoreSettings' AND column_name = 'manualPayments') AS ready`,
  );
  columnReady = Boolean(found.rows[0]?.ready);
  return columnReady;
}

/** The manual payment settings. Until the migration is applied, reading gives "all off" and saving is refused. */
export class ManualPaymentsService {
  constructor(private readonly db: CommerceDatabase) {}

  async get(storeId: string): Promise<{ methods: ManualPayments; available: boolean }> {
    return this.db.transaction(async (sql) => {
      if (!await hasColumn(sql)) return { methods: defaultManualPayments(), available: false };
      const row = await sql.query<{ doc: unknown }>(`SELECT ss."manualPayments" AS doc FROM "StoreSettings" ss WHERE ss."storeId" = $1`, [storeId]);
      return { methods: readManualPayments(row.rows[0]?.doc), available: true };
    });
  }

  async save(storeId: string, input: unknown): Promise<ManualPayments> {
    const checked = validateManualPayments(input);
    if (!checked.ok) throw new ApiError(400, "MANUAL_PAYMENTS_INVALID", checked.message);
    return this.db.transaction(async (sql) => {
      if (!await hasColumn(sql)) throw new ApiError(409, "MANUAL_PAYMENTS_UNAVAILABLE", "Manual payment methods are not available yet.");
      const done = await sql.query<{ storeId: string }>(
        `UPDATE "StoreSettings" SET "manualPayments" = $2::jsonb WHERE "storeId" = $1 RETURNING "storeId"`,
        [storeId, JSON.stringify(checked.value)],
      );
      if (!done.rows.length) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
      return checked.value;
    });
  }

  /** True when at least one manual method is switched on (counts as "can take payments" for the launch checks). */
  async anyEnabled(storeId: string): Promise<boolean> {
    return enabledManualMethods((await this.get(storeId)).methods).length > 0;
  }

  async forShoppers(storeId: string): Promise<ShopperMethod[]> {
    return shopperMethods((await this.get(storeId)).methods);
  }
}

/** Merchant `GET/PUT /manual-payments`. */
export function createManualPaymentsRouter(service: ManualPaymentsService, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });
  router.get("/", requireMerchant(authProvider), requireStorePermission("payments:view"), async (request, response) => {
    response.json(await service.get(request.storeContext!.storeId));
  });
  router.put("/", requireMerchant(authProvider), requireStorePermission("payments:manage"), async (request, response) => {
    response.json({ methods: await service.save(request.storeContext!.storeId, request.body), available: true });
  });
  return router;
}

/** Public `GET /payment-methods`: the manual methods a shopper may choose. */
export function createPublicPaymentMethodsRouter(service: ManualPaymentsService): Router {
  const router = Router({ mergeParams: true });
  router.get("/", async (request, response) => {
    const methods = await service.forShoppers(String((request.params as Record<string, string>).storeId));
    response.set("Cache-Control", "public, max-age=30").json({ methods });
  });
  return router;
}
