import { describe, expect, it } from "vitest";
import { holdExpiredTemplate, renderOrderNotification } from "./notifications.js";

const content = { brandName: "Sleep Co", number: "JS-1", totalMinor: 12950, currency: "GBP", orderUrl: "https://shop.test/o/1" };

describe("emails for orders paid outside the card form", () => {
  it("says why a bank transfer order was cancelled when its hold ended", () => {
    const mail = renderOrderNotification("CANCELLED", content, holdExpiredTemplate);
    expect(mail.subject).toContain("Your order was cancelled");
    expect(mail.text).toContain("didn’t receive your payment");
  });

  it("tells the shopper how and how much to pay, in the shop's words, and escapes them", () => {
    const mail = renderOrderNotification("ORDER_RECEIVED", { ...content, manualPayment: { label: "Bank transfer", instructions: "Sort code 12-34-56 <b>", amountDueMinor: 12950, holdUntil: "5 January 2027" } });
    expect(mail.subject).toContain("We've received your order");
    expect(mail.text).toContain("Amount to pay: £129.50");
    expect(mail.text).toContain("Sort code 12-34-56 <b>");
    expect(mail.text).toContain("We'll hold your order until 5 January 2027.");
    expect(mail.html).toContain("Sort code 12-34-56 &lt;b&gt;");
    expect(mail.html).not.toContain("<b>");
  });

  it("has a reminder that says the order will be cancelled if unpaid", () => {
    expect(renderOrderNotification("PAYMENT_REMINDER", content).text).toContain("will be cancelled");
  });
});
