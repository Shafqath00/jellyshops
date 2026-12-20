"use client";

import { useState } from "react";
import { formatMoney, type Currency } from "@/lib/domain";
import type { ManualMethod } from "@/features/manual-payments/api";
import type { ShopperMethod } from "@/features/manual-payments/shopper-methods";
import type { CheckoutProblem } from "../checkout-errors";

interface PaymentChoiceProps {
  methods: ShopperMethod[];
  /** False when the shop can't take cards yet: only the manual ways are offered. */
  cardAvailable: boolean;
  currency: Currency;
  pending: boolean;
  problem: CheckoutProblem | null;
  /** Opens the card form. */
  onCard: () => void;
  /** Places the order to be paid in the shop's own way. */
  onPlace: (method: ManualMethod) => void;
}

const PLACE_LABEL: Record<ManualMethod, string> = { bank_transfer: "Place order and pay by bank transfer", cash_on_delivery: "Place order, pay on delivery", pay_in_store: "Place order, pay in store" };

/** The payment card when the shop offers more than a card: pick a way to pay, then continue. */
export function PaymentChoice({ methods, cardAvailable, currency, pending, problem, onCard, onPlace }: PaymentChoiceProps) {
  const [choice, setChoice] = useState<"card" | ManualMethod>(cardAvailable ? "card" : methods[0]!.method);
  const chosen = methods.find((entry) => entry.method === choice);
  return (
    <div className="jelly-checkout__choice">
      <fieldset className="jelly-checkout__choice-list">
        <legend className="jelly-checkout__sr">How would you like to pay?</legend>
        {cardAvailable && (
          <label className="jelly-checkout__choice-item">
            <input type="radio" name="payment-method" checked={choice === "card"} onChange={() => setChoice("card")} />
            <span><b>Card</b><small>Pay now with a card, Apple Pay or Google Pay.</small></span>
          </label>
        )}
        {methods.map((entry) => (
          <label key={entry.method} className="jelly-checkout__choice-item">
            <input type="radio" name="payment-method" checked={choice === entry.method} onChange={() => setChoice(entry.method)} />
            <span><b>{entry.label}</b>{entry.feeMinor > 0 && <small>A {formatMoney(entry.feeMinor, currency)} handling fee is added.</small>}</span>
          </label>
        ))}
      </fieldset>
      {chosen && chosen.instructions && <p className="jelly-checkout__note" style={{ whiteSpace: "pre-line" }}>{chosen.instructions}</p>}
      {chosen && chosen.method === "bank_transfer" && <p className="jelly-checkout__note">Your order is held for you. Send the payment using your order number as the reference.</p>}
      {problem && <div className="jelly-checkout__alert" role="alert"><p>{problem.message}</p></div>}
      <button
        type="button" className="jelly-checkout__primary" disabled={pending}
        onClick={() => (choice === "card" ? onCard() : onPlace(choice))}
      >
        {pending ? <span className="jelly-checkout__spinner" aria-hidden="true" /> : null}
        {choice === "card" ? "Continue to card payment" : PLACE_LABEL[choice]}
      </button>
    </div>
  );
}
