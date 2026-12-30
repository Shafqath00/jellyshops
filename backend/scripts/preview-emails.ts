/** Writes every email as an HTML file with sample details; sends nothing. From backend/: npx tsx scripts/preview-emails.ts <folder> */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BackInStockService } from "../src/back-in-stock/service.js";
import { reminderMessage as billing, type BillingCandidate } from "../src/billing/billing-jobs.js";
import { holdExpiredTemplate, notificationTypes, renderOrderNotification, type NotificationContent } from "../src/commerce/notifications.js";
import { reminderMessage as discount } from "../src/discounts/end-reminders.js";
import { AUTH_EMAILS } from "../src/emails/auth-emails.js";
import { liveEmail } from "../src/launch/live-email.js";
import { ownerAlertMessage } from "../src/order-alerts/owner-alerts.js";

const folder = process.argv[2];
if (!folder) throw new Error("Give the folder to write to.");
const site = "https://jellyshop.io", photo = `${site}/themes/jelly-forma/vase-v2.webp`;
const shop: BillingCandidate = { storeId: "s", storeName: "Fern Studio", storeSlug: "fern-studio", ownerEmail: "owner@example.test", status: "trialing", trialEndsAt: new Date("2026-12-28T12:00:00Z"), graceEndsAt: null };
const grace = new Date("2026-12-31T12:00:00Z"), billingUrl = `${site}/admin/s/fern-studio/settings/billing`;
const lines = [{ titleSnapshot: "Stoneware vase", quantity: 1, unitPriceMinor: 4200, configurationSnapshot: [{ optionName: "Colour", valueLabel: "Oat" }], imageSnapshot: photo }, { titleSnapshot: "Walnut table lamp", quantity: 2, unitPriceMinor: 2700, configurationSnapshot: [] }];
const sale = { orderId: "o", number: "JS-000128", totalMinor: 9600, currency: "GBP", customerSnapshot: { name: "Emma Carter", email: "emma@example.test" }, storeName: "Fern Studio", storeSlug: "fern-studio", items: lines };
const order: NotificationContent = {
  brandName: "Fern Studio", customerName: "Emma", number: "JS-000128", totalMinor: 9600, currency: "GBP", orderUrl: `${site}/fern-studio/order/sample`, accentColor: "#23493C", contactEmail: "hello@example.test",
  breakdown: { subtotalMinor: 9600, discountMinor: 0, shippingMinor: 0 }, vat: { rate: 20, number: "GB123456789" },
  items: [{ title: "Stoneware vase", quantity: 1, unitPriceMinor: 4200, details: ["Colour: Oat"], photo }, { title: "Walnut table lamp", quantity: 2, unitPriceMinor: 2700 }],
};
const tracking = [{ carrier: "Royal Mail", number: "AB123456789GB", url: "https://www.royalmail.com/track-your-item" }];
const extras = (type: string): Partial<NotificationContent> =>
  /SHIP|DELIVER/.test(type) ? { tracking }
    : /RECEIVED|REMINDER/.test(type) ? { manualPayment: { label: "Bank transfer", instructions: "Fern Studio\nSort code 00-00-00, account 00000000", amountDueMinor: 9600, holdUntil: "31 December 2026" } }
      : type === "REFUND_PROCESSED" ? { refundAmountMinor: 4200 }
        : type === "DIGITAL_READY" ? { downloads: [{ filename: "Guide.pdf", url: `${site}/a` }, { filename: "Pattern.pdf", url: `${site}/b` }], breakdown: undefined, items: [{ title: "Pattern pack", quantity: 1, unitPriceMinor: 9600, digital: true }] } : {};
const stock = new BackInStockService({ query: async () => ({ rows: [] }) }, undefined, site) as unknown as { message(row: object, extras: object): { html: string } };

const emails: Record<string, string> = {
  ...Object.fromEntries(Object.entries(AUTH_EMAILS).map(([name, email]) => [`account-${name}`, email.html()])),
  "owner-live": liveEmail(shop, site).html,
  "owner-new-order": ownerAlertMessage(sale, "owner@example.test", site).html,
  "owner-order-waiting": ownerAlertMessage({ ...sale, status: "AWAITING_PAYMENT", paymentMethod: "bank_transfer" }, "owner@example.test", site).html,
  "owner-discount": discount({ id: "7", storeId: "s", title: "Winter sale", code: "WINTER20", endsAt: "2026-12-27T23:59:00Z", uses: 38, usageLimit: 100, storeName: "Fern Studio", storeSlug: "fern-studio", ownerEmail: "owner@example.test", timezone: "Europe/London" }, site).html,
  "owner-trial": billing({ kind: "trial-day", day: 10 }, shop, billingUrl).html,
  "owner-trial-ended": billing({ kind: "trial-ended" }, shop, billingUrl).html,
  "owner-payment-failed": billing({ kind: "payment-failed", graceEndsAt: grace }, shop, billingUrl).html,
  "owner-shop-closed": billing({ kind: "shop-closed", graceEndsAt: grace }, shop, billingUrl).html,
  "owner-deletion": billing({ kind: "retention-warning", closedSince: new Date("2026-12-24T12:00:00Z"), deleteFrom: new Date("2027-03-24T12:00:00Z") }, shop, billingUrl).html,
  ...Object.fromEntries(notificationTypes.map((type) => [`shopper-${type.toLowerCase().replaceAll("_", "-")}`, renderOrderNotification(type, { ...order, ...extras(type) }).html])),
  "shopper-hold-expired": renderOrderNotification("CANCELLED", order, holdExpiredTemplate).html,
  "shopper-light-colour": renderOrderNotification("PLACED", { ...order, accentColor: "#ffffff", brandName: "The Remarkably Long Name Homeware and Garden Company of Leeds" }).html,
  "shopper-back-in-stock": stock.message({ id: "1", email: "emma@example.test", storeName: "Fern Studio", storeSlug: "fern-studio", productTitle: "Stoneware vase", productSlug: "stoneware-vase", variantTitle: "Oat" }, { accentColor: "#23493C", photo, priceMinor: 4200, currency: "GBP" }).html,
};
mkdirSync(folder, { recursive: true });
for (const [name, html] of Object.entries(emails)) writeFileSync(join(folder, `${name}.html`), html);
console.log(`${Object.keys(emails).length} emails written to ${folder}`);
