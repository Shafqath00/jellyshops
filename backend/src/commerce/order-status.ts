/**
 * The one list of order status changes the platform allows.
 *
 * Checkout creates orders as PENDING_PAYMENT. Only the Stripe webhook
 * (payment_intent.succeeded) moves them to PAID; an unpaid order can only be
 * paid or cancelled, so it can never jump straight to shipped. The database
 * enforces the same list with the trigger in
 * `sql/migrations/20261220010000_manual_payment_orders.sql`
 * (`order-status.test.ts` keeps the two in step).
 */
export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "AWAITING_PAYMENT",
  "PENDING",
  "PAID",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  // Placed with a manual payment (bank transfer, cash on delivery, pay in store): the shop carries on once it is happy, or marks it paid.
  AWAITING_PAYMENT: ["PAID", "CONFIRMED", "PROCESSING", "SHIPPED", "CANCELLED"],
  // Older orders were created as PENDING; they follow the same rule.
  PENDING: ["PAID", "CANCELLED"],
  PAID: ["CONFIRMED", "PROCESSING", "SHIPPED", "CANCELLED", "REFUNDED"],
  CONFIRMED: ["PROCESSING", "SHIPPED", "CANCELLED", "REFUNDED"],
  PROCESSING: ["SHIPPED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

/** True when an order may move from `from` to `to`. Staying on the same status is always allowed. */
export function canTransitionOrder(from: string, to: string): boolean {
  if (from === to) return true;
  if (!isOrderStatus(from) || !isOrderStatus(to)) return false;
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * Cash on delivery and pay in store are paid when the goods change hands, so the shop may prepare and send them while
 * the payment is still pending. A bank transfer must be marked paid first.
 */
export function mayFulfilBeforePayment(paymentMethod: unknown): boolean {
  return paymentMethod === "cash_on_delivery" || paymentMethod === "pay_in_store";
}
