import { randomUUID } from "node:crypto";
import type { CommerceDatabase, SqlExecutor } from "../commerce/repository.js";
import { ApiError } from "../http/errors.js";
import { emailPhoto, jellyshopEmail, parts } from "../emails/layout.js";

/**
 * New-order alerts for the shop owner (migration 20261130010000_owner_order_alerts.sql).
 *
 * A database trigger writes one "OwnerOrderAlert" row when an order is paid. From that row:
 * - the admin's bell lists recent paid orders and how many nobody has opened yet ({@link list}, {@link markSeen});
 * - {@link runEmails} (the scheduled tick) emails the owner once per order through the order email sender.
 *
 * Until the migration is applied, everything answers "not ready" and checkout is unaffected.
 */

export interface AlertMessage { id: string; to: string; subject: string; html: string; text: string }
export interface AlertMailer { send(message: AlertMessage): Promise<unknown> }

/** Most emails in one tick. */
const BATCH = 25;
/** An alert that has failed this many times is given up (the bell still shows it). */
export const MAX_EMAIL_ATTEMPTS = 5;
/** An alert older than this when it could first be sent is not emailed (for example, email was set up later). */
const MAX_EMAIL_AGE_HOURS = 24;
/** How long a claimed alert is held by the server sending it. */
const LEASE_MINUTES = 10;

export interface OwnerOrderAlert {
  orderId: string; number: string; totalMinor: number; currency: string; customerName: string | null;
  createdAt: string; seen: boolean;
  /** A bank transfer, cash on delivery or pay in store order that has not been paid yet. */
  awaitingPayment: boolean;
}
export interface OwnerAlertList { available: boolean; alerts: OwnerOrderAlert[]; unseen: number }
export interface OwnerAlertSettings {
  available: boolean;
  emailEnabled: boolean;
  /** The address the owner chose; null = their sign-in email. */
  emailTo: string | null;
  /** The shop owner's sign-in email, used when emailTo is empty. */
  ownerEmail: string | null;
}

interface ClaimedAlert { storeId: string; orderId: string; createdAt: Date | string; emailAttempts: number }
interface AlertOrder {
  number: string; totalMinor: number | string; currency: string; customerSnapshot: { name?: string; email?: string } | null;
  storeName: string; storeSlug: string; status?: string | null; paymentMethod?: string | null; emailEnabled: boolean | null; emailTo: string | null; ownerEmail: string | null;
}
interface AlertItem { titleSnapshot: string; quantity: number | string; unitPriceMinor: number | string; configurationSnapshot: unknown; imageSnapshot?: string | null }

const iso = (value: Date | string) => (value instanceof Date ? value : new Date(value)).toISOString();

export class OwnerOrderAlertService {
  private ready = false;

  constructor(
    private readonly database: CommerceDatabase,
    private readonly mailer: AlertMailer | undefined,
    private readonly options: { adminBaseUrl: string; apiBaseUrl?: string },
  ) {}

  /** True once the alert tables exist; looked up again until they do. */
  private async tablesReady(sql: SqlExecutor): Promise<boolean> {
    if (this.ready) return true;
    const { rows } = await sql.query<{ ready: boolean }>(`SELECT to_regclass('public."OwnerOrderAlert"') IS NOT NULL AND to_regclass('public."StoreOrderAlertSettings"') IS NOT NULL AS ready`);
    this.ready = Boolean(rows[0]?.ready);
    return this.ready;
  }

  /** The newest paid orders for the bell, and how many nobody has opened yet. */
  async list(storeId: string, limit = 10): Promise<OwnerAlertList> {
    return this.database.transaction(async (sql) => {
      if (!(await this.tablesReady(sql))) return { available: false, alerts: [], unseen: 0 };
      const { rows } = await sql.query<{ orderId: string; number: string; totalMinor: number | string; currency: string; customerName: string | null; createdAt: Date | string; seenAt: Date | string | null; status: string | null }>(
        `SELECT a."orderId", o.number, o."totalMinor", o.currency, NULLIF(o."customerSnapshot"->>'name', '') AS "customerName", a."createdAt", a."seenAt", o.status
         FROM "OwnerOrderAlert" a JOIN "Order" o ON o."storeId" = a."storeId" AND o.id = a."orderId"
         WHERE a."storeId" = $1 ORDER BY a."createdAt" DESC LIMIT $2`,
        [storeId, Math.max(1, Math.min(50, limit))],
      );
      const unseen = await sql.query<{ count: number }>(`SELECT count(*)::int AS count FROM "OwnerOrderAlert" WHERE "storeId" = $1 AND "seenAt" IS NULL`, [storeId]);
      return {
        available: true,
        unseen: Number(unseen.rows[0]?.count ?? 0),
        alerts: rows.map((row) => ({
          orderId: row.orderId, number: String(row.number), totalMinor: Number(row.totalMinor), currency: String(row.currency),
          customerName: row.customerName, createdAt: iso(row.createdAt), seen: row.seenAt !== null, awaitingPayment: row.status === "AWAITING_PAYMENT",
        })),
      };
    });
  }

  /** Marks every alert in the shop as opened (the bell was looked at). */
  async markSeen(storeId: string): Promise<{ seen: number }> {
    return this.database.transaction(async (sql) => {
      if (!(await this.tablesReady(sql))) return { seen: 0 };
      const { rows } = await sql.query(`UPDATE "OwnerOrderAlert" SET "seenAt" = CURRENT_TIMESTAMP WHERE "storeId" = $1 AND "seenAt" IS NULL RETURNING "orderId"`, [storeId]);
      return { seen: rows.length };
    });
  }

  async settings(storeId: string): Promise<OwnerAlertSettings> {
    return this.database.transaction(async (sql) => {
      const ownerEmail = await ownerEmailFor(sql, storeId);
      if (!(await this.tablesReady(sql))) return { available: false, emailEnabled: true, emailTo: null, ownerEmail };
      const { rows } = await sql.query<{ emailEnabled: boolean; emailTo: string | null }>(`SELECT "emailEnabled", "emailTo" FROM "StoreOrderAlertSettings" WHERE "storeId" = $1`, [storeId]);
      return { available: true, emailEnabled: rows[0]?.emailEnabled ?? true, emailTo: rows[0]?.emailTo ?? null, ownerEmail };
    });
  }

  async saveSettings(storeId: string, input: { emailEnabled: boolean; emailTo: string | null }): Promise<OwnerAlertSettings> {
    await this.database.transaction(async (sql) => {
      if (!(await this.tablesReady(sql))) throw new ApiError(503, "ORDER_ALERTS_NOT_READY", "New-order alerts aren't ready yet. Try again later.");
      await sql.query(
        `INSERT INTO "StoreOrderAlertSettings" ("storeId", "emailEnabled", "emailTo", "updatedAt") VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT ("storeId") DO UPDATE SET "emailEnabled" = EXCLUDED."emailEnabled", "emailTo" = EXCLUDED."emailTo", "updatedAt" = CURRENT_TIMESTAMP`,
        [storeId, input.emailEnabled, input.emailTo?.trim() || null],
      );
    });
    return this.settings(storeId);
  }

  /**
   * Emails the owner about newly paid orders. Each alert is claimed first, so two servers never send the same one;
   * a failed send is tried again later (up to {@link MAX_EMAIL_ATTEMPTS} times). Without an email sender nothing
   * is claimed.
   */
  async runEmails(now = new Date()): Promise<{ ready: boolean; configured: boolean; sent: number; skipped: number; failed: number }> {
    const result = { ready: false, configured: Boolean(this.mailer), sent: 0, skipped: 0, failed: 0 };
    const claimed = await this.database.transaction(async (sql) => {
      if (!(await this.tablesReady(sql))) return null;
      if (!this.mailer) return [];
      const { rows } = await sql.query<ClaimedAlert>(
        `WITH due AS (
           SELECT "storeId", "orderId" FROM "OwnerOrderAlert"
           WHERE "emailStatus" IN ('PENDING', 'SENDING') AND "emailAvailableAt" <= $1
           ORDER BY "createdAt" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED
         )
         UPDATE "OwnerOrderAlert" a SET "emailStatus" = 'SENDING', "emailAttempts" = a."emailAttempts" + 1,
           "emailAvailableAt" = $1::timestamptz + make_interval(mins => ${LEASE_MINUTES})
         FROM due WHERE a."storeId" = due."storeId" AND a."orderId" = due."orderId"
         RETURNING a."storeId", a."orderId", a."createdAt", a."emailAttempts"`,
        [now],
      );
      return rows;
    });
    if (claimed === null) return result;
    result.ready = true;
    for (const alert of claimed) {
      const outcome = await this.emailOne(alert, now);
      result[outcome] += 1;
    }
    return result;
  }

  private async emailOne(alert: ClaimedAlert, now: Date): Promise<"sent" | "skipped" | "failed"> {
    const finish = (status: "SENT" | "SKIPPED" | "FAILED", values: { to?: string | null; error?: string | null }) =>
      this.database.transaction((sql) => sql.query(
        `UPDATE "OwnerOrderAlert" SET "emailStatus" = $3, "emailTo" = COALESCE($4, "emailTo"), "lastError" = $5,
           "emailSentAt" = CASE WHEN $3 = 'SENT' THEN $6::timestamptz ELSE "emailSentAt" END
         WHERE "storeId" = $1 AND "orderId" = $2`,
        [alert.storeId, alert.orderId, status, values.to ?? null, values.error ?? null, now],
      ));
    if (Number(alert.emailAttempts) > MAX_EMAIL_ATTEMPTS) {
      await finish("FAILED", { error: "Gave up after several tries." });
      return "failed";
    }
    if (now.getTime() - new Date(alert.createdAt).getTime() > MAX_EMAIL_AGE_HOURS * 3_600_000) {
      await finish("SKIPPED", { error: "Too old to email by the time it could be sent." });
      return "skipped";
    }
    const loaded = await this.database.transaction(async (sql) => {
      const order = (await sql.query<AlertOrder>(
        `SELECT o.number, o."totalMinor", o.currency, o."customerSnapshot", to_jsonb(o)->>'status' AS status, to_jsonb(o)->>'paymentMethod' AS "paymentMethod", s.name AS "storeName", s.slug AS "storeSlug",
                st."emailEnabled", st."emailTo", owner.email AS "ownerEmail"
         FROM "Order" o JOIN "Store" s ON s.id = o."storeId"
         LEFT JOIN "StoreOrderAlertSettings" st ON st."storeId" = o."storeId"
         LEFT JOIN LATERAL (${OWNER_EMAIL_SQL}) owner ON true
         WHERE o."storeId" = $1 AND o.id = $2`,
        [alert.storeId, alert.orderId],
      )).rows[0];
      const items = order ? (await sql.query<AlertItem>(
        `SELECT "titleSnapshot", quantity, "unitPriceMinor", "configurationSnapshot", "imageSnapshot" FROM "OrderItem" WHERE "storeId" = $1 AND "orderId" = $2 ORDER BY "titleSnapshot"`,
        [alert.storeId, alert.orderId],
      )).rows : [];
      return order ? { order, items } : null;
    });
    if (!loaded) { await finish("SKIPPED", { error: "The order no longer exists." }); return "skipped"; }
    if (loaded.order.emailEnabled === false) { await finish("SKIPPED", { error: "New-order emails are switched off." }); return "skipped"; }
    const to = loaded.order.emailTo || loaded.order.ownerEmail;
    if (!to) { await finish("SKIPPED", { error: "The shop has no owner email." }); return "skipped"; }
    try {
      await this.mailer!.send(ownerAlertMessage({ ...loaded.order, orderId: alert.orderId, items: loaded.items }, to, this.options.adminBaseUrl, this.options.apiBaseUrl));
      await finish("SENT", { to });
      return "sent";
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "Sending failed.";
      if (Number(alert.emailAttempts) >= MAX_EMAIL_ATTEMPTS) { await finish("FAILED", { to, error: message }); return "failed"; }
      // Try again later: one minute, then 2, 4, 8.
      await this.database.transaction((sql) => sql.query(
        `UPDATE "OwnerOrderAlert" SET "emailStatus" = 'PENDING', "lastError" = $3, "emailAvailableAt" = $4::timestamptz + make_interval(mins => $5)
         WHERE "storeId" = $1 AND "orderId" = $2`,
        [alert.storeId, alert.orderId, message, now, 2 ** (Number(alert.emailAttempts) - 1)],
      ));
      return "failed";
    }
  }
}

/** The shop owner's sign-in email (the first owner when there are several). */
const OWNER_EMAIL_SQL = `SELECT u.email FROM "StoreMembership" m JOIN "User" u ON u.id = m."userId"
  WHERE m."storeId" = $1 AND m.role = 'OWNER' ORDER BY m."createdAt" LIMIT 1`;

async function ownerEmailFor(sql: SqlExecutor, storeId: string): Promise<string | null> {
  const { rows } = await sql.query<{ email: string }>(OWNER_EMAIL_SQL, [storeId]);
  return rows[0]?.email ?? null;
}

/** An order line's choices as "Size: M". */
function lineChoices(snapshot: unknown): string[] {
  if (!Array.isArray(snapshot)) return [];
  return snapshot.flatMap((entry) => {
    const item = entry as { optionName?: unknown; valueLabel?: unknown } | null;
    return item && typeof item.optionName === "string" && typeof item.valueLabel === "string" ? [`${item.optionName}: ${item.valueLabel}`] : [];
  }).slice(0, 6);
}

const METHOD_WORDS: Record<string, string> = { bank_transfer: "bank transfer", cash_on_delivery: "cash on delivery", pay_in_store: "paying in store" };

export function ownerAlertMessage(
  order: Omit<AlertOrder, "emailEnabled" | "emailTo" | "ownerEmail"> & { orderId: string; items: AlertItem[] },
  to: string,
  adminBaseUrl: string,
  /** The public address of this API, for product photos. */
  apiBaseUrl = "",
): AlertMessage {
  const money = (minor: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: order.currency || "GBP" }).format(minor / 100);
  const total = money(Number(order.totalMinor));
  const customer = order.customerSnapshot ?? {};
  const who = [customer.name?.trim(), customer.email?.trim() ? `(${customer.email.trim()})` : ""].filter(Boolean).join(" ");
  const base = adminBaseUrl.replace(/\/$/, "");
  const link = base ? `${base}/admin/s/${encodeURIComponent(order.storeSlug)}/orders/${encodeURIComponent(order.orderId)}` : "";
  const number = String(order.number).replace(/[\r\n]/g, "");
  const items = order.items.map((item) => ({
    line: `${item.titleSnapshot} × ${Number(item.quantity)} — ${money(Number(item.unitPriceMinor) * Number(item.quantity))}`,
    choices: lineChoices(item.configurationSnapshot),
  }));
  const waiting = order.status === "AWAITING_PAYMENT";
  const how = METHOD_WORDS[String(order.paymentMethod)] ?? "another way";
  const subject = waiting ? `New order ${number}: ${total} (awaiting payment)` : `New order ${number}: ${total}`;
  const waitingNote = !waiting ? "" : order.paymentMethod === "bank_transfer"
    ? `The shopper chose to pay by ${how}. Nothing has been paid yet: mark the order paid once the money arrives. If it doesn't arrive in time, the order is cancelled and the stock is put back.`
    : `The shopper chose to pay by ${how}, so nothing has been paid yet. Mark the order paid when you're paid.`;
  const text = [
    `You have a new ${waiting ? "order waiting for payment" : "paid order"} in ${order.storeName}.`,
    waitingNote,
    `Order ${number} · ${total}${who ? `\nFrom ${who}` : ""}`,
    items.map((item) => [item.line, ...item.choices.map((choice) => `  ${choice}`)].join("\n")).join("\n"),
    link ? `Open the order to get it ready:\n${link}` : "Open Orders in your Jellyshop admin to get it ready.",
    `You get this email because new-order emails are on for ${order.storeName}. To change who gets them, or switch them off, go to Settings > Notifications.`,
  ].filter(Boolean).join("\n\n");
  const count = order.items.reduce((sum, item) => sum + Number(item.quantity), 0);
  const bought = `${count} ${count === 1 ? "item" : "items"}`;
  const name = customer.name?.trim() || "A shopper";
  const html = jellyshopEmail({
    subject, shop: order.storeName, picture: "order", poster: waiting ? "lilac" : "grape",
    preheader: waiting ? `${name} chose to pay by ${how}.` : `${name} just bought ${bought} from ${order.storeName}.`,
    headline: waiting ? `New order, waiting for ${total}.` : `You made a ${total} sale.`,
    sentence: waiting ? `${name} chose to pay by ${how}. Nothing has been paid yet.` : `${name} bought ${bought} from ${order.storeName}, and it's paid.`,
    action: { label: "Open the order", href: link },
    body: (!waiting ? "" : parts.note(order.paymentMethod === "bank_transfer"
      ? "Mark the order paid once the money arrives. If it doesn't arrive in time, the order is cancelled and the stock goes back on sale."
      : "Mark the order paid when you're paid.") + parts.gap(26))
      + parts.title(`Order ${number}`)
      + (who ? parts.small(`From ${who}`) + parts.gap(8) : "")
      + parts.order(order.items.map((item) => ({
        name: Number(item.quantity) > 1 ? `${item.titleSnapshot} × ${Number(item.quantity)}` : item.titleSnapshot,
        details: lineChoices(item.configurationSnapshot), price: money(Number(item.unitPriceMinor) * Number(item.quantity)),
        photo: emailPhoto(item.imageSnapshot, apiBaseUrl),
      })), [[waiting ? "To pay" : "Total", total, true]])
      + (link ? "" : parts.gap(18) + parts.text("Open Orders in your Jellyshop admin to get it ready.")),
    footer: [`You get this email because new-order emails are on for ${order.storeName}. Change this in Settings, Notifications.`],
  });
  return { id: `owner-order-${order.orderId}-${randomUUID()}`, to, subject, html, text };
}
