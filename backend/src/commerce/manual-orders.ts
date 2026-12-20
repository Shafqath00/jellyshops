import express from "express";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import { hasStorePermission } from "../auth/permissions.js";
import type { AuthProvider } from "../auth/types.js";
import { ApiError } from "../http/errors.js";
import { MANUAL_METHODS, readManualPayments, type ManualMethod } from "../payments/manual-methods.js";
import { randomUUID } from "node:crypto";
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

/** Money the shop has handed back, as recorded so far (nothing is sent anywhere: the shop pays it back itself). */
async function refundedMinor(tx: SqlExecutor, storeId: string, orderId: string): Promise<number> {
  const result = await tx.query<{ amount: number }>(`SELECT COALESCE(SUM("amountMinor"), 0)::int AS amount FROM "OrderTransaction" WHERE "storeId" = $1 AND "orderId" = $2 AND "kind" = 'REFUND' AND "status" = 'SUCCEEDED'`, [storeId, orderId]);
  return Number(result.rows[0]?.amount ?? 0);
}

/**
 * Records a refund the shop has paid back itself. A refund of everything closes the order (or leaves a cancelled one
 * cancelled) and, if nothing has gone out yet and `restock` is true, puts the items back on sale.
 */
async function recordRefund(tx: SqlExecutor, storeId: string, orderId: string, actorId: string | null, amountMinor: number, options: { reason?: string; restock: boolean; cancelling?: boolean }) {
  const payment = (await tx.query<{ id: string; amountMinor: number; status: string }>(`SELECT "id", "amountMinor", "status" FROM "Payment" WHERE "storeId" = $1 AND "orderId" = $2 FOR UPDATE`, [storeId, orderId])).rows[0];
  if (!payment || payment.status !== "PAID") throw new ApiError(409, "ORDER_NOT_REFUNDABLE", "There's no payment to refund yet. Mark the order as paid first.");
  const remaining = payment.amountMinor - await refundedMinor(tx, storeId, orderId);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new ApiError(422, "REFUND_AMOUNT_INVALID", "Enter an amount to refund.");
  if (amountMinor > remaining) throw new ApiError(422, "REFUND_AMOUNT_INVALID", "That is more than has been paid and not yet refunded.");
  const transactionId = `transaction-${randomUUID()}`;
  await tx.query(`INSERT INTO "OrderTransaction" ("id", "storeId", "orderId", "kind", "amountMinor", "status") VALUES ($1, $2, $3, 'REFUND', $4, 'SUCCEEDED')`, [transactionId, storeId, orderId, amountMinor]);
  await appendOrderEvent(tx, storeId, orderId, "REFUND_PROCESSED", { transactionId, amountMinor, manual: true, ...(options.reason ? { reason: options.reason } : {}) }, actorId);
  const everything = remaining - amountMinor === 0;
  if (everything) {
    await tx.query(`UPDATE "Payment" SET "status" = 'REFUNDED' WHERE "id" = $1`, [payment.id]);
    if (!options.cancelling) await tx.query(`UPDATE "Order" SET "status" = CASE WHEN "status" IN ('PAID','CONFIRMED','PROCESSING','SHIPPED','DELIVERED') THEN 'REFUNDED' ELSE "status" END, "lifecycle" = CASE WHEN "lifecycle" = 'CANCELLED' THEN "lifecycle" ELSE 'CLOSED' END WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
    const started = (await tx.query<{ started: unknown }>(`SELECT "fulfilmentStartedAt" AS started FROM "Order" WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId])).rows[0]?.started;
    if (options.restock && !started) {
      const attempt = (await tx.query<{ id: string }>(`SELECT "id" FROM "CheckoutAttempt" WHERE "storeId" = $1 AND "orderId" = $2`, [storeId, orderId])).rows[0];
      await putStockBack(tx, storeId, attempt?.id ?? null);
      await appendOrderEvent(tx, storeId, orderId, "CANCELLED_STOCK_RESTORED", {}, actorId);
    }
  }
  return { transactionId, refundedMinor: amountMinor, remainingMinor: remaining - amountMinor, closed: everything };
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

  /** True when cancelling this order means giving money back, which needs refund permission. */
  async cancelNeedsRefund(storeId: string, orderId: string): Promise<boolean> {
    return this.database.transaction(async (tx) => (await lockManualOrder(tx, storeId, orderId)).paymentStatus === "PAID");
  }

  /**
   * Cancels an order that has not gone out yet. One still waiting for payment just goes quiet; one already paid has its
   * payment recorded as refunded in full (the shop pays the money back itself).
   */
  async cancel(storeId: string, orderId: string, actorId: string | null, reason?: string) {
    return this.database.transaction(async (tx) => {
      const order = await lockManualOrder(tx, storeId, orderId);
      const paid = order.paymentStatus === "PAID";
      const allowed = paid ? ["PAID", "CONFIRMED"] : ["AWAITING_PAYMENT", "CONFIRMED"];
      if (!allowed.includes(order.status)) throw new ApiError(409, "CANCELLATION_NOT_ALLOWED", paid ? "Only an order that hasn't started being prepared can be cancelled. Record a refund instead." : "Only an order that hasn't gone out yet can be cancelled here.");
      await tx.query(`UPDATE "Order" SET "status" = 'CANCELLED', "lifecycle" = 'CANCELLED', "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
      if (paid) {
        const remaining = (await tx.query<{ amountMinor: number }>(`SELECT "amountMinor" FROM "Payment" WHERE "storeId" = $1 AND "orderId" = $2`, [storeId, orderId])).rows[0]!.amountMinor - await refundedMinor(tx, storeId, orderId);
        if (remaining > 0) await recordRefund(tx, storeId, orderId, actorId, remaining, { reason, restock: true, cancelling: true });
        else await tx.query(`UPDATE "Payment" SET "status" = 'REFUNDED' WHERE "storeId" = $1 AND "orderId" = $2`, [storeId, orderId]);
      } else {
        await tx.query(`UPDATE "Payment" SET "status" = 'CANCELLED' WHERE "storeId" = $1 AND "orderId" = $2 AND "status" = 'PENDING'`, [storeId, orderId]);
        await putStockBack(tx, storeId, order.attemptId);
      }
      await appendOrderEvent(tx, storeId, orderId, "CANCELLED_BY_SHOP", { method: order.paymentMethod, ...(reason ? { reason } : {}) }, actorId);
      return { status: "CANCELLED" };
    });
  }

  /** Records money the shop has paid back for a paid manual order (nothing is sent to a payment provider). */
  async refund(storeId: string, orderId: string, actorId: string | null, input: { amountMinor: number; reason?: string; restock?: boolean }) {
    return this.database.transaction(async (tx) => {
      const order = await lockManualOrder(tx, storeId, orderId);
      if (order.status === "CANCELLED" && order.paymentStatus === "REFUNDED") throw new ApiError(409, "ORDER_NOT_REFUNDABLE", "This order has already been refunded in full.");
      const result = await recordRefund(tx, storeId, orderId, actorId, input.amountMinor, { reason: input.reason, restock: input.restock !== false });
      await tx.query(`UPDATE "Order" SET "revision" = "revision" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "id" = $2`, [storeId, orderId]);
      return result;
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
        // Queued before the status change so the cancel trigger's own email (same key) is skipped: this one says why.
        await tx.query("SELECT jelly_queue_notification($1, $2, 'CANCELLED', $3, $4::jsonb)", [row.storeId, row.id, `cancelled:${row.id}`, JSON.stringify({ holdExpired: true })]);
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
  router.post("/:orderId/manual/refund", merchant, requireStorePermission("orders:refund"), async (request, response, next) => {
    try {
      const body = request.body ?? {};
      const reason = typeof body.reason === "string" ? body.reason.slice(0, 500) : undefined;
      response.json(await service.refund(...params(request), request.merchant?.userId ?? null, { amountMinor: Number(body.amountMinor), reason, restock: body.restock !== false }));
    } catch (error) { next(error); }
  });
  router.post("/:orderId/manual/cancel", merchant, requireStorePermission("orders:manage"), async (request, response, next) => {
    try {
      const reason = typeof request.body?.reason === "string" ? request.body.reason.slice(0, 500) : undefined;
      // Cancelling a paid order gives money back, so it needs the same permission as a refund.
      if (await service.cancelNeedsRefund(...params(request)) && !hasStorePermission(request.merchant!, request.storeContext!.storeId, "orders:refund")) throw new ApiError(403, "STORE_FORBIDDEN", "Cancelling a paid order requires refund permission.");
      response.json(await service.cancel(...params(request), request.merchant?.userId ?? null, reason));
    } catch (error) { next(error); }
  });
  return router;
}
