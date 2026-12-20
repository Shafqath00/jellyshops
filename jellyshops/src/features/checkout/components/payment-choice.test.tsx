import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { confirmationState, paymentStatus } from "../order-confirmation-model";
import { HowToPay } from "./order-thank-you";
import { PaymentChoice } from "./payment-choice";

const methods = [
  { method: "bank_transfer" as const, label: "Bank transfer", instructions: "Pay to sort code 12-34-56", feeMinor: 0, maxOrderMinor: null },
  { method: "cash_on_delivery" as const, label: "Cash on delivery", instructions: "", feeMinor: 250, maxOrderMinor: null },
];
const base = { methods, cardAvailable: true, currency: "GBP" as const, pending: false, problem: null, onCard: vi.fn(), onPlace: vi.fn() };

describe("payment choice", () => {
  it("opens the card form when card is chosen", async () => {
    const onCard = vi.fn();
    render(<PaymentChoice {...base} onCard={onCard} />);
    await userEvent.click(screen.getByRole("button", { name: "Continue to card payment" }));
    expect(onCard).toHaveBeenCalled();
  });

  it("shows the shop's instructions and places a manual order", async () => {
    const onPlace = vi.fn();
    render(<PaymentChoice {...base} onPlace={onPlace} />);
    await userEvent.click(screen.getByLabelText(/Bank transfer/));
    expect(screen.getByText("Pay to sort code 12-34-56")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /pay by bank transfer/ }));
    expect(onPlace).toHaveBeenCalledWith("bank_transfer");
  });

  it("offers only the manual ways when cards are not set up, and names the handling fee", async () => {
    render(<PaymentChoice {...base} cardAvailable={false} />);
    expect(screen.queryByLabelText(/^Card/)).toBeNull();
    expect(screen.getByRole("button", { name: /pay by bank transfer/ })).toBeInTheDocument();
    expect(screen.getByText(/£2\.50 handling fee/)).toBeInTheDocument();
  });

  it("has no accessibility problems", async () => {
    const { container } = render(<PaymentChoice {...base} />);
    const result = await axe.run(container, { runOnly: ["wcag2a", "wcag2aa", "best-practice"], rules: { "color-contrast": { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

describe("an order waiting for its payment", () => {
  it("reads as placed, not paid", () => {
    const result = { order: { status: "AWAITING_PAYMENT" }, items: [], payment: { status: "PENDING" } };
    expect(confirmationState(result, false)).toBe("placed");
    expect(paymentStatus("placed").label).toBe("Awaiting payment");
  });

  it("tells the shopper what to pay and how", () => {
    render(<HowToPay payment={{ method: "bank_transfer", label: "Bank transfer", instructions: "Pay to 12-34-56", awaiting: true, amountDueMinor: 12950, currency: "GBP" }} />);
    expect(screen.getByRole("heading", { name: "How to pay by bank transfer" })).toBeInTheDocument();
    expect(screen.getByText("Amount to pay: £129.50")).toBeInTheDocument();
    expect(screen.getByText("Pay to 12-34-56")).toBeInTheDocument();
  });
});
