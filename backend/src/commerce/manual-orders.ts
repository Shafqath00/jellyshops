import express from "express";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import { ApiError } from "../http/errors.js";
import { MANUAL_METHODS, readManualPayments, type ManualMethod } from "../payments/manual-methods.js";
import { appendOrderEvent } from "./order-management.js";
import type { CommerceDatabase, SqlExecutor } from "./repository.js";

/** One manual order as the actions below need to see it (order, payment and checkout attempt together). */
interface ManualOrder {
  id: string;
  storeId: string;
  status: string;
  number: string;
  paymentMethod: string;
  paymentStatus: string | null;
  attemptId: string | null;
}

const isManualMethod = (value: unknown): value is ManualMethod => typeof value === "string" && (MANUAL_METHODS as readonly string[]).includes(value);

async function lockManualOrder(tx: SqlExecutor, storeId: string, orderId: string): Promise<ManualOrder> {
  const result = await tx.query<ManualOrder>(
    `SELECT o."id", o."storeId", o."status", o."number", o."paymentMethod",
            (SELECT p."status" FROM "Payment" p WHERE p."storeId" = o."storeId" AND p."orderId" = o."id") AS "paymentStatus",
            (SELECT a."id" FROM "CheckoutAttempt" a WHERE a."storeId" = o."storeId" AND a."orderId" = o."id" ORDER BY a."createdAt" DESC LIMIT 1) AS "attemptId"
       FROM "Order" o WHERE o."storeId" = $1 AND o."id" = $2 FOR UPDATE`,
    [storeId, orderId],
  );
  const order = result.rows[0];
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (!isManualMethod(order.paymentMethod)) throw new ApiError(409, "ORDER_NOT_MANUAL", "This order was paid by card, so it can't be changed here.");
  return order;
}

/** Stock held for a bank transfer becomes sold once the money has arrived (or the shop sends the goods anyway). */
async function sellHeldStock(tx: SqlExecutor, attemptId: string | null): Promise<void> {
  if (!attemptId) return;
  await tx.query(
    `WITH sold AS (
       UPDATE "InventoryReservation" SET "status" = 'SOLD' WHERE "attemptId" = $1 AND "status" = 'HELD' RETURNING "storeId", "variantId", "quantity"
     ), totals AS (
       SELECT "storeId", "variantId", SUM("quantity")::integer AS "quantity" FROM sold GROUP BY "storeId", "variantId"
     )
     UPDATE "InventoryLevel" AS inventory SET "reserved" = inventory."reserved" - totals."quantity", "quantity" = inventory."quantity" - totals."quantity", "updatedAt" = CURRENT_TIMESTAMP
     FROM totals WHERE inventory."storeId" = totals."storeId" AND inventory."variantId" = totals."variantId"`,
    [attemptId],
  );
  await tx.query(`UPDATE "CheckoutAttempt" SET "status" = 'SUCCEEDED' WHERE "id" = $1 AND "status" IN ('READY', 'PAYMENT_INTENT_CREATING')`, [attemptId]);
}

/** Puts an order's stock back on sale: held stock is released, stock already sold is added back. */
async function putStockBack(tx: SqlExecutor, storeId: string, attemptId: string | null): Promise<void> {
  if (!attemptId) return;
  await tx.query(
    `WITH released AS (
       UPDATE "InventoryReservation" SET "status" = 'RELEASED' WHERE "attemptId" = $1 AND "status" = 'HELD' RETURNING "storeId", "variantId", "quantity"
     ), totals AS (
       SELECT "storeId", "variantId", SUM("quantity")::integer AS "quantity" FROM released GROUP BY "storeId", "variantId"
     )
     UPDATE "InventoryLevel" AS inventory SET "reserved" = GREATEST(inventory."reserved" - totals."quantity", 0), "updatedAt" = CURRENT_TIMESTAMP
     FROM totals WHERE inventory."storeId" = totals."storeId" AND inventory."variantId" = totals."variantId"`,
    [attemptId],
  );
  await tx.query(
    `UPDATE "InventoryLevel" AS inventory SET "quantity" = inventory."quantity" + sold."quantity", "updatedAt" = CURRENT_TIMESTAMP
       FROM (SELECT "variantId", SUM("quantity")::integer AS "quantity" FROM "InventoryReservation" WHERE "attemptId" = $1 AND "status" = 'SOLD' GROUP BY "variantId") AS sold
      WHERE inventory."storeId" = $2 AND inventory."variantId" = sold."variantId"`,
    [attemptId, storeId],
  );
  await tx.query(`UPDATE "CheckoutAttempt" SET "status" = 'CANCELLED' WHERE "id" = $1 AND "status" IN ('READY', 'PAYMENT_INTENT_CREATING')`, [attemptId]);
}

/**
 * What a shop does with an order that is paid outside the card form: mark it paid when the money arrives, or cancel it.
 * Orders are only changed from their "awaiting payment" state (or marked paid once the shop has carried on with them).
 */
export class ManualOrderService {
  constructor(private readonly database: Pick<CommerceDatabase, "transaction">) {}

  async markPaid(storeId: string, orderId: string, actorId: string | null) {
    return this.database.transaction(async (tx) => {
      const order = await lockManualOrder(tx, storeId, orderId);
      if (order.paymentStatus === "PAID") throw new ApiError(409, "ALREADY_PAID", "This order is already marked as paid.");
      if (order.status === "CANCELLED" || order.status === "REFUNDED") throw new ApiError(409, "ORDER_CLOSED", "A cancelled order can't be marked as paid.");
      await sellHeldStock(tx, order.attemptId);
      // The order moves first so the confirmation email (not a second "payment confirmed") goes out.
      if (order.status === "AWAITING_PAYMENT") await tx.query(`UPDATE "Order" SET "status" = 'PAID', "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
      else await tx.query(`UPDATE "Order" SET "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
      await tx.query(`UPDATE "Payment" SET "status" = 'PAID', "paidAt" = CURRENT_TIMESTAMP, "markedPaidBy" = $3 WHERE "storeId" = $1 AND "orderId" = $2 AND "status" <> 'PAID'`, [storeId, orderId, actorId]);
      await appendOrderEvent(tx, storeId, orderId, "MARKED_PAID", { method: order.paymentMethod }, actorId);
      return { status: order.status === "AWAITING_PAYMENT" ? "PAID" : order.status, paymentStatus: "PAID" };
    });
  }

  async cancel(storeId: string, orderId: string, actorId: string | null, reason?: string) {
    return this.database.transaction(async (tx) => {
      const order = await lockManualOrder(tx, storeId, orderId);
      if (order.status !== "AWAITING_PAYMENT") throw new ApiError(409, "CANCELLATION_NOT_ALLOWED", "Only an order that is still awaiting payment can be cancelled here.");
      await tx.query(`UPDATE "Order" SET "status" = 'CANCELLED', "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
      await tx.query(`UPDATE "Payment" SET "status" = 'CANCELLED' WHERE "storeId" = $1 AND "orderId" = $2 AND "status" = 'PENDING'`, [storeId, orderId]);
      await putStockBack(tx, storeId, order.attemptId);
      await appendOrderEvent(tx, storeId, orderId, "CANCELLED_BY_SHOP", { method: order.paymentMethod, ...(reason ? { reason } : {}) }, actorId);
      return { status: "CANCELLED" };
    });
  }

  /**
   * The scheduled part: cancels bank transfers whose hold has ended and gives their stock back, sells the held stock
   * of ones the shop sent anyway, and queues one reminder a day before a hold ends. Safe to run often and in parallel.
   */
  async runExpiry(limit = 25): Promise<{ expired: number; reminded: number; settled: number }> {
    const expired = await this.database.transaction(async (tx) => {
      const due = await tx.query<{ id: string; storeId: string }>(
        `SELECT o."id", o."storeId" FROM "Order" o JOIN "CheckoutAttempt" a ON a."storeId" = o."storeId" AND a."orderId" = o."id"
          WHERE o."status" = 'AWAITING_PAYMENT' AND o."paymentMethod" = 'bank_transfer' AND a."status" = 'READY' AND a."expiresAt" <= CURRENT_TIMESTAMP
          ORDER BY a."expiresAt" LIMIT $1 FOR UPDATE OF o SKIP LOCKED`,
        [limit],
      );
      for (const row of due.rows) {
        const order = await lockManualOrder(tx, row.storeId, row.id);
        await tx.query(`UPDATE "Order" SET "status" = 'CANCELLED', "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [row.storeId, row.id]);
        await tx.query(`UPDATE "Payment" SET "status" = 'CANCELLED' WHERE "storeId" = $1 AND "orderId" = $2 AND "status" = 'PENDING'`, [row.storeId, row.id]);
        await putStockBack(tx, row.storeId, order.attemptId);
        await appendOrderEvent(tx, row.storeId, row.id, "PAYMENT_HOLD_EXPIRED", {});
      }
      return due.rows.length;
    });
    // Orders the shop carried on with before the money arrived: the goods are going, so the stock is sold.
    const settled = await this.database.transaction(async (tx) => {
      const rows = await tx.query<{ attemptId: string }>(
        `SELECT a."id" AS "attemptId" FROM "Order" o JOIN "CheckoutAttempt" a ON a."storeId" = o."storeId" AND a."orderId" = o."id"
          WHERE o."paymentMethod" = 'bank_transfer' AND o."status" IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'PAID') AND a."status" = 'READY' LIMIT $1`,
        [limit],
      );
      for (const row of rows.rows) await sellHeldStock(tx, row.attemptId);
      return rows.rows.length;
    });
    const reminded = await this.database.transaction(async (tx) => {
      const rows = await tx.query<{ id: string; storeId: string; totalMinor: number; expiresAt: Date; doc: unknown }>(
        `SELECT o."id", o."storeId", o."totalMinor", a."expiresAt", to_jsonb(ss)->'manualPayments' AS "doc"
           FROM "Order" o JOIN "CheckoutAttempt" a ON a."storeId" = o."storeId" AND a."orderId" = o."id" LEFT JOIN "StoreSettings" ss ON ss."storeId" = o."storeId"
          WHERE o."status" = 'AWAITING_PAYMENT' AND o."paymentMethod" = 'bank_transfer' AND a."status" = 'READY'
            AND a."expiresAt" > CURRENT_TIMESTAMP AND a."expiresAt" <= CURRENT_TIMESTAMP + interval '1 day' AND o."createdAt" <= CURRENT_TIMESTAMP - interval '1 day' LIMIT $1`,
        [limit],
      );
      for (const row of rows.rows) {
        const method = readManualPayments(row.doc).bank_transfer;
        const holdUntil = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(row.expiresAt));
        await tx.query("SELECT jelly_queue_notification($1, $2, 'PAYMENT_REMINDER', $3, $4::jsonb)", [row.storeId, row.id, `reminder:${row.id}`, JSON.stringify({ manualPayment: { label: method.label, instructions: method.instructions, amountDueMinor: Number(row.totalMinor), holdUntil } })]);
      }
      return rows.rows.length;
    });
    return { expired, reminded, settled };
  }
}

/** Merchant actions for manual orders: `POST /api/stores/:storeId/orders/:orderId/manual/(mark-paid|cancel)`. */
export function createManualOrderRouter(service: ManualOrderService, auth: AuthProvider): express.Router {
  const router = express.Router({ mergeParams: true });
  const merchant = requireMerchant(auth);
  const params = (request: express.Request) => [request.storeContext!.storeId, String(request.params.orderId)] as const;
  router.post("/:orderId/manual/mark-paid", merchant, requireStorePermission("orders:manage"), async (request, response, next) => {
    try { response.json(await service.markPaid(...params(request), request.merchant?.userId ?? null)); } catch (error) { next(error); }
  });
  router.post("/:orderId/manual/cancel", merchant, requireStorePermission("orders:manage"), async (request, response, next) => {
    try {
      const reason = typeof request.body?.reason === "string" ? request.body.reason.slice(0, 500) : undefined;
      response.json(await service.cancel(...params(request), request.merchant?.userId ?? null, reason));
    } catch (error) { next(error); }
  });
  return router;
}
