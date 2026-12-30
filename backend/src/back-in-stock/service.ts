import { randomUUID } from "node:crypto";
import { ApiError } from "../http/errors.js";
import type { NotificationTransport } from "../commerce/notifications.js";
import { emailPhoto, parts, shopEmail } from "../emails/layout.js";

export interface BackInStockSql { query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }> }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_REQUESTS = 5;
const WINDOW_MS = 10 * 60_000;

interface Restocked { id: string; email: string; storeName: string; storeSlug: string; productTitle: string; productSlug: string; variantTitle: string }
/** The shop's look and the product's photo and price. Extras: the email goes out without them. */
interface RestockedExtras { brandName?: string | null; replyTo?: string | null; accentColor?: string | null; logoUrl?: string | null; photo?: string | null; priceMinor?: number | null; currency?: string | null }

/**
 * Back-in-stock alerts. Shoppers ask (`request`) for a sold-out variant of an active product; one email is sent
 * when it can be bought again (`notifyAvailable`, run by the scheduled order worker), then the request ends.
 * Merchants see how many shoppers are waiting per variant (`waitingCounts`). Every query is scoped by store.
 */
export class BackInStockService {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly sql: BackInStockSql,
    private readonly transport?: NotificationTransport,
    private readonly publicBaseUrl = "",
    private readonly now: () => number = () => Date.now(),
    /** The public address of this API, for product photos. */
    private readonly apiBaseUrl = "",
  ) {}

  /** Records a request. The answer is the same whether or not the shopper already asked, so it reveals nothing. */
  async request(storeId: string, variantId: string, email: string, address: string): Promise<{ status: "waiting" }> {
    const cleaned = email.trim();
    if (cleaned.length > 254 || !EMAIL.test(cleaned)) throw new ApiError(400, "INVALID_EMAIL", "Check the email address.");
    const { rows } = await this.sql.query<{ productId: string; available: boolean }>(
      `SELECT v."productId", (v."sellable" IS DISTINCT FROM FALSE AND (NOT v."trackInventory" OR COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) > 0)) AS "available"
       FROM "ProductVariant" v JOIN "Product" p ON p."id" = v."productId" AND p."storeId" = v."storeId"
       LEFT JOIN "InventoryLevel" i ON i."storeId" = v."storeId" AND i."variantId" = v."id"
       WHERE v."storeId" = $1 AND v."id" = $2 AND v."archivedAt" IS NULL AND p."status" = 'ACTIVE'`,
      [storeId, variantId],
    );
    const variant = rows[0];
    if (!variant) throw new ApiError(404, "PRODUCT_NOT_FOUND", "This product can't be found.");
    if (variant.available) throw new ApiError(409, "IN_STOCK", "Good news: this is in stock now.");
    this.limit(`${storeId}:${address}`);
    await this.sql.query(
      `INSERT INTO "BackInStockRequest" ("id", "storeId", "productId", "variantId", "email") VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT ("storeId", "variantId", lower("email")) WHERE "status" = 'waiting' DO NOTHING`,
      [randomUUID(), storeId, variant.productId, variantId, cleaned],
    );
    return { status: "waiting" };
  }

  private limit(key: string): void {
    const now = this.now();
    const recent = (this.attempts.get(key) ?? []).filter((time) => now - time < WINDOW_MS);
    if (recent.length >= MAX_REQUESTS) throw new ApiError(429, "TOO_MANY_REQUESTS", "You've asked several times in a short time. Please try again later.");
    recent.push(now);
    this.attempts.set(key, recent);
  }

  /** Shoppers waiting per variant of the store's products, for the admin. */
  async waitingCounts(storeId: string): Promise<Array<{ productId: string; variantId: string; waiting: number }>> {
    const { rows } = await this.sql.query<{ productId: string; variantId: string; waiting: number | string }>(
      `SELECT "productId", "variantId", COUNT(*)::int AS "waiting" FROM "BackInStockRequest" WHERE "storeId" = $1 AND "status" = 'waiting' GROUP BY "productId", "variantId" ORDER BY "productId", "variantId"`,
      [storeId],
    );
    return rows.map((row) => ({ productId: row.productId, variantId: row.variantId, waiting: Number(row.waiting) }));
  }

  /**
   * Emails up to `limit` shoppers whose variant can be bought again, across stores. Each request is claimed before
   * sending, so two workers never email the same shopper; a failed send is marked and not retried.
   */
  async notifyAvailable(limit = 50): Promise<{ sent: number; failed: number; configured: boolean }> {
    if (!this.transport) return { sent: 0, failed: 0, configured: false };
    const { rows } = await this.sql.query<Restocked>(
      `UPDATE "BackInStockRequest" r SET "status" = 'notified', "notifiedAt" = NOW()
       FROM "ProductVariant" v, "Product" p, "Store" s
       WHERE r."id" IN (
         SELECT r2."id" FROM "BackInStockRequest" r2
         JOIN "ProductVariant" v2 ON v2."id" = r2."variantId" AND v2."storeId" = r2."storeId"
         JOIN "Product" p2 ON p2."id" = r2."productId" AND p2."storeId" = r2."storeId"
         LEFT JOIN "InventoryLevel" i ON i."storeId" = v2."storeId" AND i."variantId" = v2."id"
         WHERE r2."status" = 'waiting' AND p2."status" = 'ACTIVE' AND v2."archivedAt" IS NULL AND v2."sellable" IS DISTINCT FROM FALSE
           AND (NOT v2."trackInventory" OR COALESCE(i."quantity", 0) - COALESCE(i."reserved", 0) > 0)
         ORDER BY r2."createdAt" LIMIT $1 FOR UPDATE OF r2 SKIP LOCKED
       )
       AND v."id" = r."variantId" AND p."id" = r."productId" AND s."id" = r."storeId"
       RETURNING r."id", r."email", s."name" AS "storeName", s."slug" AS "storeSlug", p."title" AS "productTitle", p."slug" AS "productSlug", v."title" AS "variantTitle"`,
      [limit],
    );
    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await this.transport.send(this.message(row, await this.extras(row.id)));
        sent += 1;
      } catch {
        failed += 1;
        await this.sql.query(`UPDATE "BackInStockRequest" SET "status" = 'failed' WHERE "id" = $1`, [row.id]);
      }
    }
    return { sent, failed, configured: true };
  }

  private async extras(requestId: string): Promise<RestockedExtras> {
    try {
      const { rows } = await this.sql.query<RestockedExtras>(
        `SELECT b."brandName", b."replyTo", b."accentColor", b."logoUrl", v."priceMinor", s."currency",
           (SELECT m."url" FROM "ProductMedia" pm JOIN "Media" m ON m."storeId" = pm."storeId" AND m."id" = pm."mediaId"
            WHERE pm."storeId" = r."storeId" AND pm."productId" = r."productId" ORDER BY pm."position" LIMIT 1) AS "photo"
         FROM "BackInStockRequest" r JOIN "Store" s ON s."id" = r."storeId"
         JOIN "ProductVariant" v ON v."storeId" = r."storeId" AND v."id" = r."variantId"
         LEFT JOIN "StoreNotificationBranding" b ON b."storeId" = r."storeId" WHERE r."id" = $1`, [requestId]);
      return rows[0] ?? {};
    } catch { return {}; }
  }

  private message(row: Restocked, extras: RestockedExtras = {}) {
    const name = row.variantTitle && row.variantTitle !== "Default" && row.variantTitle !== "Standard" ? `${row.productTitle} (${row.variantTitle})` : row.productTitle;
    const url = `${this.publicBaseUrl.replace(/\/$/, "")}/${encodeURIComponent(row.storeSlug)}/products/${encodeURIComponent(row.productSlug)}`;
    const subject = `${name} is back at ${row.storeName}`;
    const text = `Good news: ${name} is back in stock at ${row.storeName}.\n\nBuy it here: ${url}\n\nYou asked us to tell you once. We won't email you about it again.`;
    const shop = extras.brandName?.trim() || row.storeName;
    const price = typeof extras.priceMinor === "number" && extras.currency ? new Intl.NumberFormat("en-GB", { style: "currency", currency: extras.currency }).format(extras.priceMinor / 100) : "";
    const photo = parts.image(emailPhoto(extras.photo, this.apiBaseUrl), row.productTitle);
    const html = shopEmail({
      subject, preheader: "You asked us to tell you.", shop: { name: shop, logoUrl: extras.logoUrl, colour: extras.accentColor },
      headline: `${name} is back.`, sentence: "You asked us to tell you when it's in stock. It may sell out again.",
      action: { label: "View the product", href: url },
      body: photo + (photo ? parts.gap(18) : "") + (price ? parts.facts([[name, price]]) : parts.title(name)),
      footer: [`Sent by ${shop}. We only send this email once.`],
    });
    return { id: `back-in-stock-${row.id}`, to: row.email, fromName: shop, ...(extras.replyTo ? { replyTo: extras.replyTo } : {}), subject, html, text };
  }
}
