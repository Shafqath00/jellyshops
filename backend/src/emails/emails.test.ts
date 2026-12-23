import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { reminderMessage as billing, type BillingCandidate, type ReminderKind } from "../billing/billing-jobs.js";
import { senderFor } from "../commerce/notification-transport.js";
import { renderOrderNotification, type NotificationContent } from "../commerce/notifications.js";
import { reminderMessage as discount } from "../discounts/end-reminders.js";
import { announceLive, liveEmail } from "../launch/live-email.js";
import { ownerAlertMessage } from "../order-alerts/owner-alerts.js";
import { AUTH_EMAILS, authEmailFile } from "./auth-emails.js";
import { emailPhoto, PICTURES, shopPoster } from "./layout.js";

const shop: BillingCandidate = { storeId: "s", storeName: "Tom & <Co>", storeSlug: "tom", ownerEmail: "o@example.test", status: "trialing", trialEndsAt: new Date("2026-12-28T12:00:00Z"), graceEndsAt: null };
const later = new Date("2027-01-04T12:00:00Z");
const reminders: ReminderKind[] = [{ kind: "trial-day", day: 10 }, { kind: "trial-ended" }, { kind: "payment-failed", graceEndsAt: later }, { kind: "shop-closed", graceEndsAt: later }, { kind: "retention-warning", closedSince: new Date("2026-12-24T12:00:00Z"), deleteFrom: later }];
const words = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };

const order: NotificationContent = { brandName: "Fern Studio", customerName: "Emma", number: "JS-1", totalMinor: 9600, currency: "GBP", orderUrl: "https://shop.example/order/x", accentColor: "#23493C", items: [{ title: "Vase", quantity: 1, unitPriceMinor: 9600, photo: "https://img.example/vase.jpg" }] };

describe("emails to shop owners", () => {
  const ownerEmails = [
    ...reminders.map((reminder) => billing(reminder, shop, "https://jellyshop.io/admin/s/tom/settings/billing").html),
    discount({ id: "d", storeId: "s", title: "Sale <b>", code: "SALE", endsAt: later, uses: 1, usageLimit: null, storeName: "Tom & <Co>", storeSlug: "tom", ownerEmail: "o@example.test", timezone: null }, "https://jellyshop.io").html,
    ownerAlertMessage({ orderId: "o", number: "JS-1", totalMinor: 1000, currency: "GBP", customerSnapshot: { name: "<b>Sam" }, storeName: "Tom & <Co>", storeSlug: "tom", items: [] }, "o@example.test", "https://jellyshop.io").html,
    liveEmail({ storeId: "s", storeName: "Tom & <Co>", storeSlug: "tom", ownerEmail: null }, "https://jellyshop.io").html,
  ];

  it("all carry the Jellyshop logo, a mascot picture, one button and the shop's name, safely escaped", () => {
    for (const html of ownerEmails) {
      expect(html).toContain('src="https://jellyshop.io/images/email/logo.png"');
      expect(html).toMatch(/images\/email\/(key|open|order|sale|clock|closed|card)\.png/);
      expect(html.match(/class="btn"/g)).toHaveLength(1);
      expect(html).toContain("Tom &amp; &lt;Co&gt;");
      expect(html).not.toMatch(/<Co>|<b>/);
      // Gmail cuts off anything over 102 KB.
      expect(Buffer.byteLength(html)).toBeLessThan(60_000);
    }
  });

  it("uses pictures that exist on the website", () => {
    for (const name of ["logo", ...Object.keys(PICTURES)]) {
      const file = new URL(`../../../jellyshops/public/images/email/${name}.png`, import.meta.url);
      expect(existsSync(file), name).toBe(true);
      expect(statSync(file).size).toBeLessThan(120_000);
    }
  });

  it("sends the shop-is-open email to the owner, and nothing without a sender", async () => {
    const send = vi.fn(async (_message: { to: string; subject: string; text: string }) => undefined);
    const sql = { query: async () => ({ rows: [{ storeId: "s", storeName: "Tom", storeSlug: "tom", ownerEmail: "o@example.test" }] as never[] }) };
    await announceLive(sql, { send }, "https://jellyshop.io/", "s");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ to: "o@example.test", subject: "Tom is open" });
    expect(send.mock.calls[0]![0].text).toContain("https://jellyshop.io/tom");
    await announceLive(sql, undefined, "https://jellyshop.io/", "s");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("emails to shoppers", () => {
  it("show the shop first: its name, colour and photos, with Jellyshop only in the footer", () => {
    const { html } = renderOrderNotification("PLACED", order);
    expect(html).toContain('bgcolor="#23493C"');
    expect(html).toContain('src="https://img.example/vase.jpg"');
    expect(html).not.toContain("images/email/");
    expect(words(html).match(/Jellyshop/g)).toHaveLength(1);
    expect(words(html)).toContain("Confirmed Packed On its way Delivered");
  });

  it("leaves the delivery steps out when nothing is posted", () => {
    expect(words(renderOrderNotification("PLACED", { ...order, items: [{ ...order.items![0]!, digital: true }] }).html)).not.toContain("On its way");
    expect(words(renderOrderNotification("PLACED", { ...order, posted: false }).html)).not.toContain("On its way");
    expect(words(renderOrderNotification("CANCELLED", order).html)).not.toContain("On its way");
  });

  it("shows what the total is made of only when it adds up", () => {
    const breakdown = { subtotalMinor: 10000, discountMinor: 1000, shippingMinor: 600 };
    expect(words(renderOrderNotification("PLACED", { ...order, breakdown }).html)).toContain("Items £100.00 Discount −£10.00 Delivery £6.00 Order total £96.00");
    expect(words(renderOrderNotification("PLACED", { ...order, breakdown: { ...breakdown, shippingMinor: 0 } }).html)).not.toContain("Discount");
  });

  it("links every parcel when there are several, and the order page is the button", () => {
    const tracking = [{ carrier: "DPD", number: "1", url: "https://dpd.example/1" }, { carrier: "DHL", number: "2", url: "https://dhl.example/2" }];
    const { html } = renderOrderNotification("SHIPPED", { ...order, tracking });
    expect(html).toContain("https://dpd.example/1");
    expect(html).toContain("https://dhl.example/2");
    expect(html).toMatch(/class="btn".*href="https:\/\/shop\.example\/order\/x"/);
  });

  it("stays readable in any shop colour", () => {
    for (const colour of ["#ffffff", "#000000", "#ffff00", "#7f7f7f", "#2348E0", "#ff6600", "#c9ff18", "nonsense"]) {
      const poster = shopPoster(colour);
      expect(contrast(poster.ground, poster.text), colour).toBeGreaterThanOrEqual(4.5);
      expect(contrast(poster.button, poster.buttonText), colour).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("names the shop as the sender, from our own address", () => {
    expect(senderFor("Jellyshop <orders@mail.example>", 'Fern "Studio"\r\n')).toEqual({ name: "Fern Studio", address: "orders@mail.example" });
    expect(senderFor("orders@mail.example", "Fern")).toEqual({ name: "Fern", address: "orders@mail.example" });
    expect(senderFor("Jellyshop <orders@mail.example>")).toBe("Jellyshop <orders@mail.example>");
  });

  it("turns saved photo paths into full addresses and refuses anything else", () => {
    expect(emailPhoto("/api/public/media/s/m", "https://api.example/")).toBe("https://api.example/api/public/media/s/m?w=320");
    expect(emailPhoto("https://img.example/a.jpg", "")).toBe("https://img.example/a.jpg");
    expect(emailPhoto("/api/public/media/s/m", "")).toBeUndefined();
    expect(emailPhoto("javascript:alert(1)", "https://api.example")).toBeUndefined();
  });
});

describe("the emails pasted into Supabase", () => {
  it("are up to date (run: npx tsx scripts/build-auth-emails.ts)", () => {
    const folder = new URL("../../supabase/email-templates/", import.meta.url);
    expect(readdirSync(folder).sort()).toEqual(Object.keys(AUTH_EMAILS).map((name) => `${name}.html`).sort());
    for (const [name, email] of Object.entries(AUTH_EMAILS)) {
      const file = readFileSync(new URL(`${name}.html`, folder), "utf8").replaceAll("\r\n", "\n");
      expect(file).toBe(authEmailFile(email));
      expect(file).toContain('href="{{ .ConfirmationURL }}"');
    }
  });
});
