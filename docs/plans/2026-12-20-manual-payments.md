# Manual payment methods (bank transfer, cash on delivery, pay in store)

Status: phase 1 built (settings, API, Settings card, launch check) 2026-12-20; phases 2-5 not started. Written 2026-12-20. Needs the owner's answers in section 7 before work starts.

## 1. Why

Today a shop cannot take a single order until Stripe verification is finished (ID, bank account, business details: days for some people). Shopify lets a new merchant switch on "manual payment methods" in minutes, so the first order does not wait for a payment provider. For Jellyshop's small merchants (market sellers, shops that already take cash or transfers) it is also the way they already work.

Goal: a merchant can open the shop and take orders with no Stripe account, and the money flow stays honest: the platform never pretends an unpaid order is paid.

## 2. What exists now (read from the code)

- Checkout creates the order as `PENDING_PAYMENT`, a `Payment` row tied to a Stripe connected account (`stripeAccountId NOT NULL`, foreign key to `StripeConnectedAccount`), a `CheckoutAttempt`, and holds stock in `InventoryReservation` rows.
- Only the Stripe webhook (`payment_intent.succeeded`, `stripe/webhooks/payment-intent-events.ts`) moves the order to `PAID`, turns the held stock into `SOLD`, and marks the payment `PAID`. A database trigger (`jelly_order_status_guard`) plus `commerce/order-status.ts` allow only `PENDING_PAYMENT -> PAID | CANCELLED`, so an unpaid order can never jump to shipped.
- The "Order confirmed" email is queued by a database function when the status changes `PENDING_PAYMENT -> PAID`. It is not sent at checkout.
- The sweeper (`commerce/sweeper.ts`) cancels unpaid orders when the checkout attempt expires and releases the held stock.
- Refunds (`commerce/refunds.ts`) and order edits assume a Stripe payment: they call Stripe with the payment intent.
- Launch: the "payments" check is `done` only when Stripe card payments are active; checkout shows a "payments are off" notice when they are not (`payments-ready`).

So every one of these assumes "no card, no order". Manual payments touch checkout, the order state machine, stock, emails, refunds and the launch checks. That is why it was left out of phase 4.

## 3. Design

### 3.1 The three methods

| Method | Shopper sees | Order starts as | Stock | Merchant action |
|---|---|---|---|---|
| Bank transfer | Bank details + a reference to quote | Awaiting payment | Held for N days (default 5), then released | "Mark as paid" when the money arrives; or cancel |
| Cash on delivery | "Pay when it arrives" (plus optional fee) | Confirmed, payment due | Sold at once | Ship; "Mark as paid" when collected |
| Pay in store | "Pay when you collect" | Confirmed, payment due | Sold at once | Hand over; "Mark as paid" |

Each method is a switch with a shopper-facing name, instructions (plain text, up to 500 characters) and, for cash on delivery, an optional flat fee and a maximum order value. Card is shown first when Stripe is connected.

### 3.2 Data (one migration, applied to staging only with the owner's approval)

- `StoreSettings.manualPayments` JSONB (default empty): per method `{ enabled, label, instructions, feeMinor?, maxOrderMinor?, holdDays? }`. Read with `to_jsonb(ss)` so code works before the migration (the pattern used for delivery rates and VAT).
- `Order.paymentMethod` TEXT NOT NULL DEFAULT `'card'` with a check (`card`, `bank_transfer`, `cash_on_delivery`, `pay_in_store`).
- `Payment`: make `stripeAccountId` nullable (the foreign key allows NULL), add `method` TEXT DEFAULT `'card'`, `paidAt`, `markedPaidBy` (user id). A manual payment has no payment intent or charge.
- New order status `AWAITING_PAYMENT` ("Awaiting payment"). Transitions: `AWAITING_PAYMENT -> PAID | CONFIRMED | PROCESSING | SHIPPED | CANCELLED`. Updated in `order-status.ts`, the database trigger and `order-status.test.ts` (which keeps the two in step).
- Payment state is separate from order state: for cash on delivery the order can be `SHIPPED` while `Payment.status` is still `PENDING`; "Mark as paid" changes only the payment (and moves `AWAITING_PAYMENT -> PAID` for bank transfer).
- New table `ManualPaymentEvent` is not needed: the existing order timeline records "marked as paid by <person>" (same place as email and shipment events).

### 3.3 Checkout

- The payment step lists the enabled methods. Choosing a manual one skips the Stripe form and calls a new `POST /api/public/stores/:id/checkout/manual` (same cart validation, discount, delivery and VAT code as the card route: one shared path, not a copy).
- The route creates the order, the `Payment` row (`method`, no Stripe account), `OrderDiscount` rows, and then either holds stock until the hold ends (bank transfer) or sells it immediately (cash on delivery, pay in store). It returns the public order token; the shopper lands on the normal thank-you page, which shows the instructions and the amount due instead of "Paid".
- Abuse limits: the existing per-address checkout limit applies; cash on delivery and pay in store get a per-email limit (3 open unpaid orders) and a store-set maximum order value, because they commit stock with no payment.
- "Payments are off" notice and the Go-live "payments" check become: card active, or at least one manual method enabled. The check still says which one is used.

### 3.4 Order page and emails

- Order list and page show "Awaiting payment" / "Payment due" badges (status words in `components/admin/status.ts`; no raw codes).
- Order page actions: Mark as paid (confirm dialog, records who and when), Send payment reminder (bank transfer, once a day at most), Cancel (releases stock).
- Emails (existing outbox and SMTP sender): "Order received" at checkout with the instructions and amount, "Payment received" when marked paid, "Order cancelled: payment not received" when the hold ends. The existing "Order confirmed" function stays for card orders only. Merchant new-order alert fires at checkout for manual orders (the money is not the trigger there).
- Invoices and packing slips print "Payment due" and the method until paid.

### 3.5 Hold expiry

The sweeper cancels a bank-transfer order when its hold ends: order `CANCELLED`, payment `CANCELLED`, stock released, email sent. A reminder goes out one day before. The merchant can extend the hold by marking the order paid later only if it is not yet cancelled; a cancelled order is never revived (they create a new one), which keeps stock honest.

### 3.6 Refunds and order edits

- Refunding a manual order that was paid: no Stripe call. The merchant records "Refunded outside Jellyshop" (amount, note); a `Refund` row with `method = manual` is stored so totals and the order timeline stay right.
- Order edits that change the total on a manual order change the amount due (unpaid) or show a difference to settle by hand (paid). No card is charged or refunded automatically. Stripe-only buttons are hidden for manual orders.

### 3.7 Admin screens

Settings > Payments gets a "Manual payment methods" card under the Stripe card (the other developer is moving Payments into Settings, so this lands after their move or inside their new page, not as a second copy). Each method: switch, name, instructions, extras, with a preview of what the shopper sees. Home setup guide and the launch check say "Take payments" and are satisfied by either route.

## 4. Phases

| Phase | Work | Size |
|---|---|---|
| 1 | Migration, settings read/write API, Settings card, launch check and "payments off" notice accept manual methods | S |
| 2 | Manual checkout route (shared with card path), `AWAITING_PAYMENT` state in code and trigger, stock hold/sell, thank-you page wording, abuse limits | M |
| 3 | Order page actions (mark paid, remind, cancel), the three emails, merchant alert, sweeper expiry and reminder, invoices | M |
| 4 | Manual refunds and edit rules, hide Stripe-only buttons, reports/CSV columns (payment method, payment state) | S |
| 5 | QA: integration tests on PGlite (each method end to end, expiry, double "mark paid", stock), browser check on a staging test shop with no Stripe, accessibility, phone checkout | S |

Each phase is committed and reported before the next; the migration is applied to staging only after the owner agrees, then checked (RLS unchanged, columns, trigger).

## 5. Risks

- **Order-state trigger**: a wrong transition rule can let an unpaid order ship or block card orders. Mitigation: extend `order-status.test.ts` so the TypeScript list and the trigger are compared, plus tests for every card transition staying as it is.
- **Stock held by orders that never pay**: bank transfer holds cap at N days with automatic release; cash orders are capped by value and per-email count.
- **Reports and tax**: VAT snapshot logic is unchanged (prices include VAT); an unpaid order still carries it, so reports must separate "ordered" from "paid". The admin sales chart counts paid orders only today, so manual orders appear only once marked paid; this is stated on the page.
- **Fraud/fake orders**: nothing is charged, so spam orders are easy. The honeypot, rate limits and per-email caps help; the merchant sees unpaid orders flagged clearly and can switch methods off at any time.
- **Billing and platform**: no change to plans or limits; manual orders count like any order.

## 6. Out of scope

PayPal, Klarna, Razorpay and other providers (a later "provider list" pattern), partial deposits, instalments, automatic bank reconciliation, gift cards, a separate "Pay later" invoice flow for businesses.

## 7. Decisions needed from the owner

1. Which methods first: all three, or bank transfer plus pay in store only (cash on delivery adds the fee, value cap and courier-collection questions)?
2. Default hold for bank transfer: 5 days (recommended), shorter, or merchant-set only?
3. Should a manual-only shop be allowed to Go live without Stripe (recommended: yes, the "payments" check passes with any method)?
4. New order status name: "Awaiting payment" (recommended) or reuse "Pending payment" wording shown today?
5. Is cash on delivery wanted in India from the start (the first market with strong demand)? If yes, add a verification step (phone confirmation) to phase 2.
6. Manual refunds: record only (recommended), or also block recording more than the amount paid?

## 8. Files likely touched

Backend: `commerce/order-status.ts` (+ test, trigger migration), `commerce/service.ts` and a new `commerce/manual-checkout.ts`, `commerce/routes.ts`, `commerce/refunds.ts`, `commerce/sweeper.ts`, `commerce/notifications.ts` / queue function, `tenants/settings.ts`, `launch/checks.ts`, `storefront/access` (none). Frontend: `features/checkout/components/payment-step.tsx`, `use-payments-ready.ts`, `order-thank-you.tsx`, `features/commerce/components/merchant-payments-panel.tsx` (or the new Settings > Payments page), the order page actions and badges, `components/admin/status.ts`.

## 9. Decisions taken (2026-12-20)

1. **All three methods** ship together (owner's answer).
2. Taken with the recommendations while the owner has not said otherwise: bank-transfer hold 5 days (merchant can change 1-30); a manual-only shop may go live without Stripe; status wording "Awaiting payment"; manual refunds are record-only. Still open: cash on delivery in India needing phone confirmation (question 5).

## 10. Phase 1 status

Built: migration `20261220000000_manual_payments.sql` (`StoreSettings.manualPayments` JSONB, **not applied to staging**), `backend/src/payments/manual-methods.ts` (rules, service, `GET/PUT /api/stores/:id/manual-payments`, public `GET /api/public/stores/:id/payment-methods`), admin summary/launch "payments" flag true when any manual method is on, Settings card "Other ways to pay" on the Payments page (`features/manual-payments/`). **Do not deploy phase 1 without phase 2**: until checkout can take a manual order, a shop with only manual methods would pass the launch check but shoppers could not pay. The card also still needs adding to the other developer's new Settings > Payments page when it lands.
