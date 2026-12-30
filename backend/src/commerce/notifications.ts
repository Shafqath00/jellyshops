import { createHash, createHmac, randomUUID } from "node:crypto";
import type { CommerceDatabase, SqlExecutor } from "./repository.js";
import { ApiError } from "../http/errors.js";
import { emailPhoto, parts, safeWebUrl, shopEmail, shopPoster, type TotalRow } from "../emails/layout.js";
import { includedVat, readVatSnapshot, vatRateLabel, type VatDetails } from "@jelly/storefront-schema";

export const notificationTypes = ["PLACED", "PAYMENT_CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "SHIPMENT_DELAYED", "DELIVERY_FAILED", "CANCELLED", "REFUND_PROCESSED", "DIGITAL_READY", "ORDER_RECEIVED", "PAYMENT_REMINDER"] as const;
/** Notifications that name a shipment, so they carry its carrier and tracking details. */
const shipmentNotificationTypes: ReadonlySet<string> = new Set(["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "SHIPMENT_DELAYED", "DELIVERY_FAILED"]);
export type NotificationType = typeof notificationTypes[number];
const titles: Record<NotificationType, string> = { ORDER_RECEIVED: "We've received your order", PAYMENT_REMINDER: "Your order is waiting for payment", PLACED: "Order confirmed", PAYMENT_CONFIRMED: "Payment confirmed", PROCESSING: "Your order is being prepared", PACKED: "Your order is packed", SHIPPED: "Your order has shipped", OUT_FOR_DELIVERY: "Your order is out for delivery", DELIVERED: "Your order was delivered", SHIPMENT_DELAYED: "Your shipment is delayed", DELIVERY_FAILED: "A delivery attempt failed", CANCELLED: "Order cancelled", REFUND_PROCESSED: "Refund processed", DIGITAL_READY: "Your downloads are ready" };
export function digitalToken(id: string, secret: string): string {
  if (secret.length < 32) throw new Error("DIGITAL_TOKEN_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update(id).digest("base64url");
}
export const hashDigitalToken = (token: string) => createHash("sha256").update(token).digest("hex");
export function notificationRetry(attempts: number, uncertain: boolean) {
  return { status: uncertain ? "UNCERTAIN" : attempts >= 8 ? "FAILED" : "QUEUED", delaySeconds: uncertain || attempts >= 8 ? 0 : Math.min(3600, 30 * 2 ** attempts) };
}
export interface NotificationContent { brandName: string; customerName?: string; number: string; totalMinor: number; currency: string; orderUrl: string; accentColor?: string; logoUrl?: string | null; contactEmail?: string; refundAmountMinor?: number; manualPayment?: { label: string; instructions: string; amountDueMinor: number; holdUntil?: string }; items?: { title: string; quantity: number; unitPriceMinor: number; /** The line's choices and personalisation, "Engraving: SAM". */ details?: string[]; photo?: string; digital?: boolean }[]; /** What the total is made of; shown only when it adds up. */ breakdown?: { subtotalMinor: number; discountMinor: number; shippingMinor: number }; /** False for orders collected in the shop, which are never posted. */ posted?: boolean; downloads?: { filename: string; url: string }[]; tracking?: { carrier?: string; number?: string; url?: string }[]; /** The VAT the order was sold under (prices include VAT). */ vat?: VatDetails | null }
export interface NotificationTemplate { subject: string; heading: string; message: string; closing: string }
const defaultMessages: Record<NotificationType, string> = {
  ORDER_RECEIVED: "Thank you. Your order is placed but not paid yet. How to pay is below.",
  PAYMENT_REMINDER: "Your order is still waiting for payment. If it isn't paid in time, it will be cancelled and the items put back on sale.",
  PLACED: "Your payment went through and your order is confirmed. You'll find your order details below.",
  PAYMENT_CONFIRMED: "Your payment is confirmed. Thank you for shopping with us.",
  PROCESSING: "We're preparing your order and will keep you updated as it moves along.",
  PACKED: "Your order has been packed and is being prepared for shipment.",
  SHIPPED: "Your order is on its way. You can find any available tracking details below.",
  OUT_FOR_DELIVERY: "Your shipment is out for delivery. Check your tracking details for the latest updates.",
  DELIVERED: "Your shipment has been marked as delivered. We hope you enjoy your order.",
  SHIPMENT_DELAYED: "Your shipment is delayed. Please check the tracking details for the latest information.",
  DELIVERY_FAILED: "A delivery attempt was unsuccessful. Please check the tracking details for next steps.",
  CANCELLED: "Your order has been cancelled. Please contact the store if you have any questions.",
  REFUND_PROCESSED: "Your refund has been processed. The amount is shown in your order details below.",
  DIGITAL_READY: "Your digital items are ready. Use the download links below to access them.",
};
/** The manual payment details a notification snapshot carries (checkout and the reminder job add them), or nothing. */
function manualPaymentOf(value: unknown): NotificationContent["manualPayment"] {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.label !== "string" || typeof v.amountDueMinor !== "number") return undefined;
  return { label: v.label, instructions: typeof v.instructions === "string" ? v.instructions : "", amountDueMinor: v.amountDueMinor, ...(typeof v.holdUntil === "string" ? { holdUntil: v.holdUntil } : {}) };
}
/** The email for a bank transfer order cancelled because the money did not arrive before the hold ended. */
export const holdExpiredTemplate: NotificationTemplate = { subject: "Your order was cancelled", heading: "We’ve cancelled your order", message: "We didn’t receive your payment before the hold on your order ended, so we cancelled it and put the items back on sale. If you already paid, please reply to this email and we’ll sort it out. You’re welcome to order again any time.", closing: "Thank you for shopping with us." };
/** The big words on the poster, where they say it better than the subject line does. */
const headings: Partial<Record<NotificationType, string>> = { PLACED: "Thank you for your order", ORDER_RECEIVED: "Thank you for your order", SHIPPED: "It's on its way", OUT_FOR_DELIVERY: "It's out for delivery", DELIVERED: "It's been delivered", DIGITAL_READY: "Your downloads are ready" };
/** How far along each email is, out of the four steps below. */
const STEPS = ["Confirmed", "Packed", "On its way", "Delivered"] as const;
const stepsDone: Partial<Record<NotificationType, number>> = { PLACED: 1, PROCESSING: 1, PACKED: 2, SHIPPED: 3, OUT_FOR_DELIVERY: 3, SHIPMENT_DELAYED: 3, DELIVERY_FAILED: 3, DELIVERED: 4 };
/** A longer message goes under the poster, where it is easier to read. */
const POSTER_MESSAGE_LENGTH = 240;
export function defaultNotificationTemplate(type: NotificationType): NotificationTemplate {
  return {
    subject: titles[type],
    heading: headings[type] ?? titles[type],
    message: defaultMessages[type],
    closing: "Thank you for shopping with us.",
  };
}
export function renderOrderNotification(type: NotificationType, data: NotificationContent, template: NotificationTemplate = defaultNotificationTemplate(type)) {
  const money = (minor: number) => new Intl.NumberFormat("en", { style: "currency", currency: data.currency }).format(minor / 100);
  const total = money(data.totalMinor);
  // Prices include VAT, so the VAT is a part of the total, never added to it.
  const vatLine = data.vat ? `Includes ${money(includedVat(data.totalMinor, data.vat.rate))} VAT (${vatRateLabel(data.vat.rate)})` : "";
  const vatNumberLine = data.vat?.number ? `VAT number: ${data.vat.number}` : "";
  const orderUrl = safeWebUrl(data.orderUrl);
  const plainItems = (data.items ?? []).map(item => `${item.title} × ${item.quantity} — ${money(item.unitPriceMinor * item.quantity)}${(item.details ?? []).map((detail) => `\n  ${detail}`).join("")}`).join("\n");
  const plainPay = data.manualPayment ? [`How to pay: ${data.manualPayment.label}`, `Amount to pay: ${money(data.manualPayment.amountDueMinor)}`, data.manualPayment.instructions, data.manualPayment.holdUntil ? `We'll hold your order until ${data.manualPayment.holdUntil}.` : ""].filter(Boolean).join("\n") : "";
  const plainTracking = (data.tracking ?? []).map(t => [t.carrier, t.number, safeWebUrl(t.url)].filter(Boolean).join(" · ")).join("\n");
  const plainDownloads = (data.downloads ?? []).map(d => `${d.filename}${safeWebUrl(d.url) ? `: ${d.url}` : ""}`).join("\n");
  const contact = data.contactEmail && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(data.contactEmail) ? data.contactEmail : undefined;
  const subject = `${template.subject.replace(/[\r\n]/g, " ")} — ${data.number.replace(/[\r\n]/g, "")}`;
  const items = data.items ?? [];
  const tracking = data.tracking ?? [];
  const downloads = data.downloads ?? [];
  // One parcel to track, or one file to download, is what the reader came for; otherwise the order page is.
  const parcel = tracking.length === 1 && type !== "DELIVERED" ? safeWebUrl(tracking[0]!.url) : undefined;
  const file = type === "DIGITAL_READY" && downloads.length === 1 ? safeWebUrl(downloads[0]!.url) : undefined;
  const action = parcel ? { label: "Track your parcel", href: parcel } : file ? { label: "Download your file", href: file } : { label: "View your order", href: orderUrl };
  const long = template.message.length > POSTER_MESSAGE_LENGTH;
  const hello = data.customerName?.trim() ? `Hello ${data.customerName.trim()},` : "Hello,";
  const done = data.posted === false || (items.length > 0 && items.every((item) => item.digital)) ? undefined : stepsDone[type];
  const breakdown = data.breakdown;
  const totals: TotalRow[] = [];
  if (breakdown && breakdown.subtotalMinor - breakdown.discountMinor + breakdown.shippingMinor === data.totalMinor) {
    totals.push(["Items", money(breakdown.subtotalMinor)]);
    if (breakdown.discountMinor) totals.push(["Discount", `−${money(breakdown.discountMinor)}`]);
    if (!items.every((item) => item.digital) && data.posted !== false) totals.push(["Delivery", breakdown.shippingMinor ? money(breakdown.shippingMinor) : "Free"]);
  }
  totals.push(["Order total", total, true]);
  if (data.refundAmountMinor !== undefined) totals.push(["Refund amount", money(data.refundAmountMinor), true]);
  const body = [
    long ? parts.text(template.message) : "",
    done ? parts.progress(STEPS, done, shopPoster(data.accentColor)) : "",
    data.manualPayment ? parts.note([`Amount to pay: ${money(data.manualPayment.amountDueMinor)}`, data.manualPayment.instructions, data.manualPayment.holdUntil ? `We'll hold your order until ${data.manualPayment.holdUntil}.` : ""].filter(Boolean).join("\n"), `How to pay: ${data.manualPayment.label}`) : "",
    tracking.length ? tracking.map((t) => {
      const facts = [["Courier", t.carrier], ["Tracking number", t.number]].filter((row): row is [string, string] => Boolean(row[1]));
      const url = safeWebUrl(t.url);
      return (facts.length ? parts.facts(facts) : "") + (url && !parcel ? parts.link("Track this parcel", url) : "");
    }).join(parts.gap(8)) : "",
    downloads.length && !file ? parts.title("Your files") + downloads.map((d) => parts.link(`Download ${d.filename}`, d.url)).join("") : "",
    parts.title(`Order ${data.number}`) + parts.order(items.map((item) => ({
      name: item.quantity > 1 ? `${item.title} × ${item.quantity}` : item.title, details: item.details ?? [], price: money(item.unitPriceMinor * item.quantity), photo: item.photo,
    })), totals) + (vatLine ? parts.small([vatLine, vatNumberLine].filter(Boolean).join("\n")) : ""),
    action.href !== orderUrl && orderUrl ? parts.link("View your order", orderUrl) : "",
    template.closing.trim() ? parts.text(template.closing) : "",
  ].filter(Boolean).join(parts.gap(26));
  const html = shopEmail({
    subject, preheader: template.message.replace(/\s+/g, " ").slice(0, 140), shop: { name: data.brandName, logoUrl: data.logoUrl, colour: data.accentColor },
    headline: template.heading, sentence: long ? hello : `${hello}\n${template.message}`, action, body,
    footer: [contact ? `Sent by ${data.brandName}. Questions about your order? Email ${contact}.` : `Sent by ${data.brandName}. Questions about your order? Reply to this email.`],
  });
  const text = [data.brandName, template.heading, `Hello ${data.customerName || "there"},`, template.message, `Order ${data.number}`, plainItems, `Order total: ${total}`, vatLine, vatNumberLine, data.refundAmountMinor === undefined ? "" : `Refund amount ${money(data.refundAmountMinor)}`, plainPay, plainTracking, plainDownloads, orderUrl ? `View your order: ${orderUrl}` : "", template.closing, contact ? `Contact the store: ${contact}` : "Reply to this email to contact the store."].filter(Boolean).join("\n\n");
  return { subject, text, html };
}

export interface NotificationMessage { id: string; to: string; /** Shown as the sender's name (the shop, in emails to its shoppers). */ fromName?: string; replyTo?: string; subject: string; html: string; text: string }
export interface NotificationTransport { send(message: NotificationMessage): Promise<{ messageId: string }> }
export class UncertainDeliveryError extends Error {}
export class CaptureNotificationTransport implements NotificationTransport {
  readonly messages: NotificationMessage[] = [];
  async send(message: NotificationMessage) { this.messages.push(message); return { messageId: `capture:${message.id}` }; }
}
async function recordNotificationEvent(sql: SqlExecutor, storeId: string, orderId: string, type: string, details: object) {
  await sql.query(`INSERT INTO "OrderEvent"("id","storeId","orderId","type","details") VALUES($1,$2,$3,$4,$5::jsonb)`, [randomUUID(), storeId, orderId, type, JSON.stringify(details)]);
}
export function createNotificationService(database: CommerceDatabase, transport: NotificationTransport, options: { publicBaseUrl: string; apiBaseUrl?: string; tokenSecret: string }) {
  digitalToken("validation", options.tokenSecret);
  const baseUrl = options.publicBaseUrl.replace(/\/$/, "");
  const apiBaseUrl = (options.apiBaseUrl ?? options.publicBaseUrl).replace(/\/$/, "");
  return {
    async queueStatus() {
      return database.transaction(async (sql) => {
        const result = await sql.query<{ status: string; count: number }>(`SELECT "status", count(*)::int AS count FROM "OrderNotification" GROUP BY "status"`);
        return { counts: Object.fromEntries(result.rows.map(row => [row.status, row.count])) };
      });
    },
    /** The shop's own currency, for email previews (GBP when the store row has none). */
    async storeCurrency(storeId: string): Promise<string> { return database.transaction(async (sql) => String((await sql.query<{ currency: string | null }>(`SELECT "currency" FROM "Store" WHERE "id"=$1`, [storeId])).rows[0]?.currency || "GBP").toUpperCase()); },
    /** The shop's name, shown in emails when the owner has not set another one. */
    async storeName(storeId: string): Promise<string> { return database.transaction(async (sql) => String((await sql.query(`SELECT "name" FROM "Store" WHERE "id"=$1`, [storeId])).rows[0]?.name ?? "Your shop")); },
    async branding(storeId: string) { return database.transaction(async (sql) => (await sql.query(`SELECT * FROM "StoreNotificationBranding" WHERE "storeId"=$1`, [storeId])).rows[0] ?? { storeId }); },
    /** The shop's own currency, so previews show prices the way shoppers will see them. */
    async currency(storeId: string): Promise<string> { return database.transaction(async (sql) => String((await sql.query(`SELECT "currency" FROM "Store" WHERE "id"=$1`, [storeId])).rows[0]?.currency ?? "GBP")); },
    async template(storeId: string, type: NotificationType): Promise<NotificationTemplate> {
      const row = await database.transaction(async sql => (await sql.query(`SELECT to_jsonb(b)->'templates' AS "templates" FROM "StoreNotificationBranding" b WHERE "storeId"=$1`, [storeId])).rows[0]);
      return (row?.templates as Record<string, NotificationTemplate> | undefined)?.[type] ?? defaultNotificationTemplate(type);
    },
    async saveTemplate(storeId: string, type: NotificationType, template: NotificationTemplate) {
      await database.transaction(async sql => { await sql.query(`INSERT INTO "StoreNotificationBranding" ("storeId", "templates") VALUES ($1, jsonb_build_object($2::text, $3::jsonb)) ON CONFLICT ("storeId") DO UPDATE SET "templates" = jsonb_set("StoreNotificationBranding"."templates", ARRAY[$2::text], $3::jsonb, true)`, [storeId, type, JSON.stringify(template)]); });
      return template;
    },
    async saveBranding(storeId: string, input: { brandName?: string; replyTo?: string; accentColor: string; logoUrl?: string }) {
      return database.transaction(async (sql) => (await sql.query(`INSERT INTO "StoreNotificationBranding"("storeId","brandName","replyTo","accentColor","logoUrl") VALUES($1,$2,$3,$4,$5) ON CONFLICT("storeId") DO UPDATE SET "brandName"=EXCLUDED."brandName","replyTo"=EXCLUDED."replyTo","accentColor"=EXCLUDED."accentColor","logoUrl"=EXCLUDED."logoUrl" RETURNING *`, [storeId, input.brandName ?? null, input.replyTo ?? null, input.accentColor, input.logoUrl ?? null])).rows[0]);
    },
    async list(storeId: string, orderId?: string) { return database.transaction(async (sql) => (await sql.query(`SELECT * FROM "OrderNotification" WHERE "storeId"=$1 AND ($2::text IS NULL OR "orderId"=$2) ORDER BY "createdAt" DESC LIMIT 200`, [storeId, orderId ?? null])).rows); },
    async resend(storeId: string, orderId: string, type: NotificationType) {
      return database.transaction(async (sql) => {
        const source = (await sql.query(`SELECT * FROM "OrderNotification" WHERE "storeId"=$1 AND "orderId"=$2 AND "type"=$3 ORDER BY "createdAt" DESC LIMIT 1 FOR UPDATE`, [storeId, orderId, type])).rows[0];
        if (!source) throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "No matching order notification exists");
        const id = randomUUID();
        await sql.query(`INSERT INTO "OrderNotification"("id","storeId","orderId","type","dedupeKey","snapshot") VALUES($1,$2,$3,$4,$1,$5::jsonb)`, [id, storeId, orderId, type, JSON.stringify(source.snapshot ?? {})]);
        await recordNotificationEvent(sql, storeId, orderId, "NOTIFICATION_RESENT", { notificationId: id, sourceId: source.id, type });
        return { id, status: "QUEUED" };
      });
    },
    async runWorker(limit = 25) {
      const started = Date.now(); let processed = 0;
      for (let index = 0; index < limit && Date.now() - started < 180000; index++) {
      // A crashed SMTP attempt may already have been accepted. Never replay it automatically.
      const jobs = await database.transaction(async (sql) => {
        const expired = (await sql.query(`UPDATE "OrderNotification" SET "status"='UNCERTAIN',"lastError"='Worker lease expired; delivery outcome unknown',"updatedAt"=CURRENT_TIMESTAMP WHERE "status"='SENDING' AND "leaseUntil"<CURRENT_TIMESTAMP RETURNING *`)).rows;
        for (const row of expired) await recordNotificationEvent(sql, String(row.storeId), String(row.orderId), "NOTIFICATION_FAILED", { notificationId: row.id, uncertain: true });
        return (await sql.query(`WITH jobs AS (SELECT "id" FROM "OrderNotification" WHERE "status"='QUEUED' AND "availableAt"<=CURRENT_TIMESTAMP ORDER BY "availableAt" LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE "OrderNotification" n SET "status"='SENDING',"attempts"="attempts"+1,"leaseUntil"=CURRENT_TIMESTAMP+interval '5 minutes',"updatedAt"=CURRENT_TIMESTAMP FROM jobs WHERE n."id"=jobs."id" RETURNING n.*`)).rows;
      });
      const job = jobs[0]; if (!job) break;
      processed++;
        let providerAccepted = false;
        try {
          const content = await database.transaction(async (sql) => {
            const live = (await sql.query(`SELECT o.*,s."name" AS "storeName",s."slug",b."brandName",b."replyTo",b."accentColor",b."logoUrl",to_jsonb(b)->'templates' AS "emailTemplates" FROM "Order" o JOIN "Store" s ON s."id"=o."storeId" LEFT JOIN "StoreNotificationBranding" b ON b."storeId"=s."id" WHERE o."storeId"=$1 AND o."id"=$2`, [job.storeId, job.orderId])).rows[0]!;
            const order = { ...live, ...(job.snapshot as Record<string, unknown> ?? {}) };
            const grants = job.type === "DIGITAL_READY" ? (await sql.query(`SELECT e.*,a."filename" FROM "DigitalEntitlement" e JOIN "DigitalAsset" a ON a."id"=e."assetId" AND a."storeId"=e."storeId" WHERE e."storeId"=$1 AND e."orderId"=$2 AND e."revokedAt" IS NULL AND (e."expiresAt" IS NULL OR e."expiresAt">CURRENT_TIMESTAMP)`, [job.storeId, job.orderId])).rows : [];
            const downloads = [];
            for (const grant of grants) {
              const token = digitalToken(String(grant.id), options.tokenSecret);
              await sql.query(`UPDATE "DigitalEntitlement" SET "tokenHash"=$2 WHERE "id"=$1`, [grant.id, hashDigitalToken(token)]);
              downloads.push({ filename: String(grant.filename), url: `${apiBaseUrl}/api/public/stores/${encodeURIComponent(String(job.storeId))}/digital/${grant.id}?token=${token}` });
            }
            const tracking = shipmentNotificationTypes.has(String(job.type)) ? (await sql.query(`SELECT carrier,"trackingNumber" AS number,"trackingUrl" AS url FROM "OrderFulfilment" WHERE "storeId"=$1 AND "orderId"=$2 ORDER BY "createdAt"`, [job.storeId, job.orderId])).rows.map((r) => ({ carrier: String(r.carrier ?? ""), number: String(r.number ?? ""), url: typeof r.url === "string" && /^https?:\/\//.test(r.url) ? r.url : undefined })) : [];
            const itemRows = Array.isArray(order.items) ? order.items as Record<string, unknown>[] : (await sql.query(`SELECT * FROM "OrderItem" WHERE "storeId"=$1 AND "orderId"=$2 ORDER BY "variantId"`, [job.storeId, job.orderId])).rows;
            const items = itemRows.map((r) => ({ title: String(r.titleSnapshot), quantity: Number(r.quantity), unitPriceMinor: Number(r.unitPriceMinor), details: lineDetails(r.configurationSnapshot), photo: emailPhoto(r.imageSnapshot, apiBaseUrl), digital: r.fulfillmentType === "DIGITAL" }));
            return { order, downloads, tracking, items };
          });
          const customer = content.order.customerSnapshot as { name?: string; email?: string };
          if (!customer.email) throw new Error("Order has no customer email");
          const templates = content.order.emailTemplates as Record<string, NotificationTemplate> | null;
          const rendered = renderOrderNotification(job.type as NotificationType, { brandName: String(content.order.brandName ?? content.order.storeName), customerName: customer.name, number: String(content.order.number), currency: String(content.order.currency), totalMinor: Number(content.order.totalMinor), orderUrl: `${baseUrl}/${content.order.slug}/order/${content.order.publicToken}`, accentColor: String(content.order.accentColor ?? ""), logoUrl: content.order.logoUrl as string | null, downloads: content.downloads, tracking: content.tracking, items: content.items, refundAmountMinor: typeof content.order.refundAmountMinor === "number" ? content.order.refundAmountMinor : undefined, manualPayment: manualPaymentOf(content.order.manualPayment), contactEmail: typeof content.order.replyTo === "string" ? content.order.replyTo : undefined, vat: readVatSnapshot(content.order.vatSnapshot), posted: content.order.paymentMethod !== "pay_in_store", breakdown: { subtotalMinor: Number(content.order.subtotalMinor), discountMinor: Number(content.order.discountMinor ?? 0), shippingMinor: Number(content.order.shippingMinor ?? 0) } }, templates?.[String(job.type)] ?? (job.type === "CANCELLED" && content.order.holdExpired === true ? holdExpiredTemplate : undefined));
          const lease = await database.transaction(async (sql) => (await sql.query(`UPDATE "OrderNotification" SET "leaseUntil"=CURRENT_TIMESTAMP+interval '5 minutes' WHERE "id"=$1 AND "status"='SENDING' AND "leaseUntil">CURRENT_TIMESTAMP RETURNING "id"`, [job.id])).rows.length > 0);
          if (!lease) continue;
          const receipt = await transport.send({ id: String(job.id), to: customer.email, fromName: String(content.order.brandName ?? content.order.storeName), replyTo: content.order.replyTo as string | undefined, ...rendered });
          providerAccepted = true;
          await database.transaction(async (sql) => {
            await sql.query(`UPDATE "OrderNotification" SET "status"='ACCEPTED',"providerMessageId"=$2,"leaseUntil"=NULL,"lastError"=NULL,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=$1 AND "status"='SENDING'`, [job.id, receipt.messageId]);
            await recordNotificationEvent(sql, String(job.storeId), String(job.orderId), "NOTIFICATION_ACCEPTED", { notificationId: job.id, type: job.type });
          });
        } catch (error) {
          const retry = notificationRetry(Number(job.attempts), providerAccepted || error instanceof UncertainDeliveryError);
          await database.transaction(async (sql) => {
            await sql.query(`UPDATE "OrderNotification" SET "status"=$2,"leaseUntil"=NULL,"lastError"=$3,"availableAt"=CURRENT_TIMESTAMP+($4*interval '1 second'),"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=$1 AND "status"='SENDING'`, [job.id, retry.status, error instanceof Error ? error.message.slice(0, 500) : "Delivery failed", retry.delaySeconds]);
            await recordNotificationEvent(sql, String(job.storeId), String(job.orderId), "NOTIFICATION_FAILED", { notificationId: job.id, type: job.type, status: retry.status, attempts: job.attempts });
          });
        }
      }
      return { processed };
    },
  };
}
export type NotificationService = ReturnType<typeof createNotificationService>;




/** An order line's choices and personalisation as "Name: value", for emails. */
export function lineDetails(snapshot: unknown): string[] {
  if (!Array.isArray(snapshot)) return [];
  return snapshot.flatMap((entry) => {
    const item = entry as { optionName?: unknown; valueLabel?: unknown } | null;
    return item && typeof item.optionName === "string" && typeof item.valueLabel === "string" ? [`${item.optionName}: ${item.valueLabel}`] : [];
  }).slice(0, 12);
}
