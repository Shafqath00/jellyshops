import { describe, expect, it } from "vitest";
import { invoiceHtml, invoicePdf } from "./order-management-invoice.js";
import { renderOrderNotification } from "./notifications.js";

const base = { brandName: "Harbour", number: "JS-000042", totalMinor: 2895, currency: "GBP", orderUrl: "https://example.test/order", items: [{ title: "Linen tee", quantity: 1, unitPriceMinor: 2500 }] };

describe("VAT on receipts", () => {
  it("shows the VAT inside the total and the VAT number in order emails, never adding to the total", () => {
    const email = renderOrderNotification("PLACED", { ...base, vat: { rate: 20, number: "GB123456789" } });
    expect(email.text).toContain("Order total: £28.95");
    expect(email.text).toContain("Includes £4.83 VAT (20%)");
    expect(email.text).toContain("VAT number: GB123456789");
    expect(email.html).toContain("Includes £4.83 VAT (20%)");
  });

  it("leaves VAT out for a shop that is not VAT registered", () => {
    const email = renderOrderNotification("PLACED", base);
    expect(email.text).not.toContain("VAT");
  });

  it("puts the VAT included and the VAT number on the invoice instead of an empty tax line", () => {
    const order = { number: "JS-000042", createdAt: "2026-11-30", currency: "GBP", subtotalMinor: 2500, shippingMinor: 395, taxMinor: 0, discountMinor: 0, totalMinor: 2895, customerSnapshot: { name: "Alex" }, vatSnapshot: { rate: 20, number: "GB123456789" } };
    const html = invoiceHtml({ order, items: [] });
    expect(html).toContain("VAT included (20%): GBP 4.83");
    expect(html).toContain("VAT number: GB123456789");
    expect(html).not.toContain("Tax:");
    const pdf = invoicePdf({ order, items: [] }).toString("latin1");
    expect(pdf).toContain("VAT included");
    expect(pdf).toContain("GBP 4.83");
    expect(pdf).toContain("VAT number: GB123456789");
    expect(invoiceHtml({ order: { ...order, vatSnapshot: null }, items: [] })).toContain("Tax: GBP 0.00");
  });
});
