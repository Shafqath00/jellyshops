import {
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type { z } from "zod";

import type { CatalogReader } from "../catalog/service.js";
import { ApiError } from "../http/errors.js";
import type { StripeAccountService } from "../stripe/accounts/service.js";
import type { CheckoutPolicy } from "../tenants/settings.js";
import { deliveryChargeFor, includedVat, readVatSnapshot, type DeliveryRates, type VatDetails } from "@jelly/storefront-schema";

/** The policy's delivery rules; a policy without them (older callers) means home delivery only at the flat charge. */
function ratesOf(policy: CheckoutPolicy): DeliveryRates {
  return policy.delivery ?? { country: policy.country, domesticMinor: policy.shippingMinor, freeOverMinor: null, internationalMinor: null, countries: [] };
}

import {
  PaymentIntentService,
  type PaymentIntentGateway,
  type PreparedPayment,
} from "./payment-intents.js";
import {
  cancelExistingAttempt,
  findExistingAttempt,
  tryReuseAttempt,
} from "./checkout-attempts.js";
import {
  checkoutInputSchema,
  validateCart,
  type ValidatedCart,
} from "./checkout-cart.js";
import { PublicOrderRateLimiter } from "./rate-limit.js";
import { DEFAULT_HOLD_DAYS, MANUAL_METHODS, readManualPayments, type ManualMethod } from "../payments/manual-methods.js";
import { recordOrderDiscounts, type DiscountSql } from "../discounts/service.js";
import { lineKey, requireBagDiscounts, type BagDiscounts, type BagInput } from "../discounts/checkout-discounts.js";

/** Stripe refuses smaller charges; a code may not bring an order below this. */
const MIN_CHARGE_MINOR = 50;
import type {
  CheckoutAttemptRow,
  CommerceRepository,
  CommerceTransaction,
  OrderRow,
} from "./repository.js";
import type {
  BeginCheckoutInput,
  CheckoutAttemptResult,
} from "./types.js";
import { buildPublicProgress, buildPublicShipments, buildPublicTimeline } from "./public-order-progress.js";

const CHECKOUT_TTL_MS = 15 * 60 * 1000;

export interface CheckoutServiceDeps {
  repository: CommerceRepository;
  catalog: CatalogReader;
  stripeAccountService: StripeAccountService;
  stripeGateway?: PaymentIntentGateway;
  checkoutPolicy: { getCheckoutPolicy(storeId: string): Promise<CheckoutPolicy> };
  enabledCountries?: readonly string[];
  enhancedSnapshots?: boolean;
  isTest?: boolean;
}

/** The bag as the discount calculation sees it. */
function bagOf(cart: ValidatedCart, currency: string, email: string | undefined, code: string | undefined): BagInput {
  return {
    lines: cart.lines.map((line) => ({ variantId: line.variantId, productId: line.productId, configurationKey: line.configurationKey, unitPriceMinor: line.unitPriceMinor, quantity: line.quantity })),
    shippingMinor: cart.shippingMinor, hasDelivery: cart.lines.some((line) => line.fulfillmentType !== "DIGITAL"), currency, email, code,
  };
}

function assertChargeable(discount: Pick<BagDiscounts, "totalMinor">): void {
  if (discount.totalMinor < MIN_CHARGE_MINOR) throw new ApiError(422, "DISCOUNT_NOT_APPLICABLE", "This code would make the order free, and this shop can't take free orders yet.");
}

const DELIVERY_FIELDS = ["name", "line1", "line2", "city", "region", "postalCode", "country"] as const;

/** Only the address lines of a delivery snapshot, as plain short strings. */
export function publicDelivery(snapshot: unknown, customerName?: unknown): Partial<Record<(typeof DELIVERY_FIELDS)[number], string>> | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const source: Record<string, unknown> = { name: customerName, ...(snapshot as Record<string, unknown>) };
  const address = Object.fromEntries(DELIVERY_FIELDS.flatMap((key) => typeof source[key] === "string" && source[key] ? [[key, (source[key] as string).slice(0, 200)]] : []));
  return Object.keys(address).length ? address : null;
}

const MAX_OPEN_MANUAL_ORDERS = 3;

interface ManualOrderTerms { method: ManualMethod; holdDays: number; feeMinor: number; label: string; instructions: string }

export class CheckoutService {
  private readonly publicOrderRateLimiter: PublicOrderRateLimiter;

  constructor(
    private readonly deps: CheckoutServiceDeps,
  ) {
    this.publicOrderRateLimiter =
      // The order page checks every few seconds while a payment is being confirmed; links are long and random, so this only guards load.
      new PublicOrderRateLimiter(deps.repository, { limit: 30 });
  }

  async preparePayment(
    attemptId: string,
    storeId: string,
    customerId?: string,
  ): Promise<PreparedPayment> {
    const gateway = this.deps.stripeGateway;

    if (!gateway) {
      throw new ApiError(
        503,
        "MERCHANT_PAYMENTS_UNAVAILABLE",
        "Payments are not configured.",
      );
    }

    const service = new PaymentIntentService({
      repository: this.deps.repository,
      stripeGateway: gateway,
    });

    const { accountMode } = await this.deps.checkoutPolicy.getCheckoutPolicy(storeId);
    if (accountMode === "required" && !customerId) throw new ApiError(401, "CUSTOMER_AUTH_REQUIRED", "Sign in to check out.");
    return service.preparePayment(
      attemptId,
      storeId,
      { customerId, accountMode },
    );
  }

  async getPublicOrder(
    storeId: string,
    publicToken: string,
  ) {
    if (
      !storeId?.trim() ||
      !publicToken?.trim()
    ) {
      throw new ApiError(
        404,
        "ORDER_NOT_FOUND",
        "Order not found.",
      );
    }

    const order =
      await this.deps.repository.getPublicOrder(
        storeId,
        publicToken,
      );

    if (!order) {
      throw new ApiError(
        404,
        "ORDER_NOT_FOUND",
        "Order not found.",
      );
    }

    // Explicit public projection: never serialize staff metadata or Stripe IDs.
    const source = order.order;
    const manualPayment = await this.manualPaymentFor(storeId, source);
    const shipments = buildPublicShipments(order.shipments, order.items);
    const timeline = buildPublicTimeline(source.createdAt, order.events);
    // The VAT the order was sold under (prices include it), as on the receipt email.
    const vat = readVatSnapshot((source as { vatSnapshot?: unknown }).vatSnapshot);
    return {
      order: {
        number: source.number, status: source.status, currency: source.currency,
        subtotalMinor: source.subtotalMinor, shippingMinor: source.shippingMinor,
        ...(Number((source as { discountMinor?: unknown }).discountMinor ?? 0) > 0 ? { discountMinor: (source as { discountMinor?: unknown }).discountMinor, discountCode: (source as { discountCode?: unknown }).discountCode ?? null } : {}),
        totalMinor: source.totalMinor, createdAt: source.createdAt,
        // The delivery address the shopper typed, shown back to the holder of the private order link (never the email or phone).
        delivery: publicDelivery((source as { deliverySnapshot?: unknown }).deliverySnapshot, (source as { customerSnapshot?: { name?: unknown } }).customerSnapshot?.name),
        ...("balanceDueMinor" in source ? { balanceDueMinor: source.balanceDueMinor } : {}),
        ...(vat ? { vat: { rate: vat.rate, number: vat.number ?? null, includedMinor: includedVat(Number(source.totalMinor), vat.rate) } } : {}),
      },
      items: order.items.map((item) => {
        const { titleSnapshot, imageSnapshot, unitPriceMinor, quantity, configurationSnapshot } = item;
        const fulfillmentType = (item as { fulfillmentType?: unknown }).fulfillmentType === "DIGITAL" ? "DIGITAL" : "PHYSICAL";
        return { titleSnapshot, imageSnapshot, unitPriceMinor, quantity, configurationSnapshot, fulfillmentType };
      }),
      payment: order.payment ? { status: order.payment.status } : null,
      ...(manualPayment ? { manualPayment } : {}),
      shipments,
      timeline,
      progress: buildPublicProgress({ status: source.status, timeline, shipments }),
    };
  }

  assertPublicOrderAccess(
    storeId: string,
    ip: string,
  ): Promise<void> {
    return this.publicOrderRateLimiter.assertAllowed(
      storeId,
      ip,
    );
  }

  async assertCheckoutAccess(storeId: string, ip: string, key: string, preparation = false): Promise<void> {
    const store = await this.deps.repository.transaction((tx) => tx.query(`SELECT "id" FROM "Store" WHERE "id" = $1 AND "archivedAt" IS NULL`, [storeId]));
    if (!store.rows.length) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
    const namespace = preparation ? "checkout-payment" : "checkout-attempt";
    await new PublicOrderRateLimiter(this.deps.repository, { namespace, limit: preparation ? 60 : 20, code: "CHECKOUT_RATE_LIMITED" }).assertAllowed(storeId, ip);
    await new PublicOrderRateLimiter(this.deps.repository, { namespace: `${namespace}:cart`, limit: preparation ? 30 : 5, code: "CHECKOUT_RATE_LIMITED" }).assertAllowed(storeId, key);
  }

  async assertDiscountCheckAccess(storeId: string, ip: string): Promise<void> {
    await new PublicOrderRateLimiter(this.deps.repository, { namespace: "checkout-discount", limit: 30, code: "CHECKOUT_RATE_LIMITED" }).assertAllowed(storeId, ip);
  }

  /**
   * The discounts on this bag for the bag page and the order summary: the store's automatic discounts plus the typed code,
   * if any. A typed code that can't be used throws a 422 in the shopper's words. The order itself works them out again.
   */
  async previewDiscount(storeId: string, input: { code?: string; currency: string; items: BeginCheckoutInput["items"]; email?: string; country?: string }) {
    const policy = await this.deps.checkoutPolicy.getCheckoutPolicy(storeId);
    const currency = input.currency.toUpperCase();
    if (currency !== policy.currency) throw new ApiError(422, "CHECKOUT_CURRENCY_MISMATCH", "Use the store's currency to check out.");
    const parsedItems = checkoutInputSchema.shape.items.safeParse(input.items);
    if (!parsedItems.success) throw new ApiError(422, "DISCOUNT_INPUT_INVALID", "Enter a discount code.");
    // The bag page has no address yet: home delivery unless checkout says where.
    const country = input.country?.toUpperCase() ?? policy.country;
    const cart = await validateCart(this.deps, storeId, currency, parsedItems.data, (subtotalMinor) => deliveryChargeFor(ratesOf(policy), country, subtotalMinor) ?? policy.shippingMinor);
    const result = await this.deps.repository.transaction((tx) => requireBagDiscounts(tx as unknown as DiscountSql, storeId, bagOf(cart, currency, input.email, input.code)));
    if (result.discounts.length) assertChargeable(result);
    return {
      code: result.code, label: result.code ? result.discounts.find((line) => line.code === result.code)?.label ?? null : null,
      subtotalMinor: result.subtotalMinor, discountMinor: result.discountMinor, shippingMinor: result.shippingMinor, totalMinor: result.totalMinor, currency,
      discounts: result.discounts.map(({ discountId: _id, ...line }) => line),
    };
  }

  async begin(
    rawInput: BeginCheckoutInput,
    customerId?: string,
    manualMethod?: ManualMethod,
  ): Promise<CheckoutAttemptResult> {
    const input = { ...this.parseInput(rawInput), customerId };

    const policy = await this.deps.checkoutPolicy.getCheckoutPolicy(input.storeId);
    if (policy.accountMode === "required" && !customerId) {
      throw new ApiError(401, "CUSTOMER_AUTH_REQUIRED", "Sign in to check out. Your bag is saved.");
    }
    if (policy.accountMode === "guest" && customerId) {
      throw new ApiError(403, "CUSTOMER_ACCOUNTS_DISABLED", "This shop accepts guest orders only. Refresh to continue as a guest.");
    }
    if (input.currency !== policy.currency) throw new ApiError(422, "CHECKOUT_CURRENCY_MISMATCH", "Use the store's currency to check out.");
    const countries = [input.deliverySnapshot?.country, (input.deliverySnapshot?.address as Record<string, unknown> | undefined)?.country, (input.customerSnapshot.address as Record<string, unknown> | undefined)?.country].filter((value) => value !== undefined);
    // One delivery country per order, and only one the shop delivers to (its own, or one it listed in Shipping and delivery).
    const deliveryCountry = countries.length ? String(countries[0]).toUpperCase() : policy.country;
    if (countries.some((country) => String(country).toUpperCase() !== deliveryCountry) || deliveryChargeFor(ratesOf(policy), deliveryCountry, 0) === null) throw new ApiError(422, "CHECKOUT_DELIVERY_COUNTRY_INVALID", "This shop doesn't deliver to that country.");
    if (!manualMethod && this.deps.enabledCountries && !this.deps.enabledCountries.includes(policy.country)) throw new ApiError(409, "MARKET_PAYMENTS_UNAVAILABLE", "Payments are not yet available for this store's country.");

    const cart = await validateCart(
      this.deps,
      input.storeId,
      input.currency,
      input.items,
      (subtotalMinor) => deliveryChargeFor(ratesOf(policy), deliveryCountry, subtotalMinor) ?? policy.shippingMinor,
    );
    if (cart.lines.some((line) => line.fulfillmentType !== "DIGITAL") && !countries.length) throw new ApiError(422, "CHECKOUT_DELIVERY_COUNTRY_INVALID", "Enter a delivery address.");
    const stripeAccountId = manualMethod ? null : await this.getStripeAccountId(input.storeId);

    // Buyer/delivery changes must not reuse an attempt holding an older snapshot.
    const discountCode = input.discountCode?.trim() || undefined;
    cart.cartHash = createHash("sha256").update(JSON.stringify([cart.cartHash, input.customerSnapshot, input.deliverySnapshot ?? null, customerId ?? null, discountCode?.toUpperCase() ?? null])).digest("hex");

    if (manualMethod) cart.cartHash = createHash("sha256").update(cart.cartHash + ":" + manualMethod).digest("hex");

    return this.deps.repository.withCheckoutLock(
      input.storeId,
      input.cartKey,
      async (tx) => {
        const existing =
          await findExistingAttempt(
            tx,
            input.storeId,
            input.cartKey,
          );

        if (existing) {
          const reused =
            await tryReuseAttempt(
              tx,
              existing,
              cart.cartHash,
            );

          if (reused) {
            return reused;
          }

          await cancelExistingAttempt(
              this.deps,
              tx,
            existing,
            input.storeId,
          );
        }

        // Checked inside the lock, after any earlier attempt for this bag gave its use back.
        // Automatic discounts and the typed code, locked so limited uses can't be taken twice.
        const bag = await requireBagDiscounts(tx as unknown as DiscountSql, input.storeId, bagOf(cart, input.currency, input.customerSnapshot.email, discountCode), { lock: true });
        const discount = bag.discounts.length ? bag : undefined;
        if (discount) assertChargeable(discount);
        let priced: ValidatedCart = discount ? { ...cart, shippingMinor: discount.shippingMinor, totalMinor: discount.totalMinor } : cart;
        const manual = manualMethod ? await this.manualTerms(tx, input.storeId, manualMethod, input.customerSnapshot.email, priced) : undefined;
        // A handling fee the shop set for this method is part of the order's delivery line.
        if (manual?.feeMinor) priced = { ...priced, shippingMinor: priced.shippingMinor + manual.feeMinor, totalMinor: priced.totalMinor + manual.feeMinor };

        return this.createCheckout(
          tx,
          input,
          priced,
          stripeAccountId,
          discount,
          policy.vat ?? null,
          manual,
        );
      },
    );
  }

  /** What a shopper still has to do for an order placed with a manual method: how, how much, and the shop's instructions. */
  private async manualPaymentFor(storeId: string, order: { status: string; paymentMethod?: unknown; totalMinor: number; currency: string }) {
    const method = typeof order.paymentMethod === "string" ? order.paymentMethod : "card";
    if (method === "card" || (MANUAL_METHODS as readonly string[]).indexOf(method) < 0) return null;
    const settings = await this.deps.repository.transaction((tx) => tx.query<{ doc: unknown }>(`SELECT to_jsonb(ss)->'manualPayments' AS doc FROM "StoreSettings" ss WHERE ss."storeId" = $1`, [storeId]));
    const chosen = readManualPayments(settings.rows[0]?.doc)[method as ManualMethod];
    return {
      method, label: chosen.label, instructions: order.status === "AWAITING_PAYMENT" ? chosen.instructions : "",
      awaiting: order.status === "AWAITING_PAYMENT", amountDueMinor: order.status === "AWAITING_PAYMENT" ? order.totalMinor : 0, currency: order.currency,
    };
  }

  /**
   * Finishes a manual order inside the checkout transaction. The payment row records its method. Cash on delivery and pay
   * in store sell the stock now (same statement shape the card webhook uses); a bank transfer keeps its hold until the
   * money arrives or the hold ends.
   */
  private async settleManualOrder(tx: CommerceTransaction, storeId: string, orderId: string, attemptId: string, manual: ManualOrderTerms, totalMinor: number, expiresAt: Date): Promise<void> {
    await tx.query('UPDATE "Payment" SET "method" = $3 WHERE "storeId" = $1 AND "orderId" = $2', [storeId, orderId, manual.method]);
    // "We've received your order, here is how to pay." Queued now that the order and its lines exist, with the shop's own instructions.
    const holdUntil = manual.method === "bank_transfer" ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(expiresAt) : undefined;
    await tx.query("SELECT jelly_queue_notification($1, $2, 'ORDER_RECEIVED', $3, $4::jsonb)", [storeId, orderId, "received:" + orderId, JSON.stringify({ manualPayment: { label: manual.label, instructions: manual.instructions, amountDueMinor: totalMinor, ...(holdUntil ? { holdUntil } : {}) } })]);
    if (manual.method === "bank_transfer") {
      await tx.query('UPDATE "CheckoutAttempt" SET "status" = \'READY\' WHERE "id" = $1', [attemptId]);
      return;
    }
    await tx.query(`
      WITH sold AS (
        UPDATE "InventoryReservation" SET "status" = 'SOLD' WHERE "attemptId" = $1 AND "status" = 'HELD' RETURNING "storeId", "variantId", "quantity"
      ), totals AS (
        SELECT "storeId", "variantId", SUM("quantity")::integer AS "quantity" FROM sold GROUP BY "storeId", "variantId"
      )
      UPDATE "InventoryLevel" AS inventory SET "reserved" = inventory."reserved" - totals."quantity", "quantity" = inventory."quantity" - totals."quantity", "updatedAt" = CURRENT_TIMESTAMP
      FROM totals WHERE inventory."storeId" = totals."storeId" AND inventory."variantId" = totals."variantId"`, [attemptId]);
    await tx.query('UPDATE "CheckoutAttempt" SET "status" = \'SUCCEEDED\' WHERE "id" = $1', [attemptId]);
  }

  /** What the shop allows for a manual method, checked against this order. Refuses with the shopper's words. */
  private async manualTerms(tx: CommerceTransaction, storeId: string, method: ManualMethod, email: unknown, cart: ValidatedCart): Promise<ManualOrderTerms> {
    const row = await tx.query<{ doc: unknown }>(`SELECT to_jsonb(ss)->'manualPayments' AS doc FROM "StoreSettings" ss WHERE ss."storeId" = $1`, [storeId]);
    const setting = readManualPayments(row.rows[0]?.doc)[method];
    if (!setting?.enabled) throw new ApiError(409, "PAYMENT_METHOD_UNAVAILABLE", "This way of paying isn't available. Choose another.");
    const total = cart.totalMinor + (setting.feeMinor ?? 0);
    if (setting.maxOrderMinor && total > setting.maxOrderMinor) throw new ApiError(422, "MANUAL_ORDER_TOO_LARGE", "This order is too large to pay this way. Choose another way to pay.");
    if (method !== "bank_transfer") {
      // Cash on delivery and pay in store hold nothing against the shopper, so cap open unpaid orders per email.
      const address = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (!address) throw new ApiError(422, "CHECKOUT_INPUT_INVALID", "Enter your email address.");
      const open = await tx.query<{ count: string }>(`SELECT COUNT(*) AS count FROM "Order" WHERE "storeId" = $1 AND "status" = 'AWAITING_PAYMENT' AND "paymentMethod" <> 'bank_transfer' AND lower("customerSnapshot"->>'email') = $2`, [storeId, address]);
      if (Number(open.rows[0]?.count ?? 0) >= MAX_OPEN_MANUAL_ORDERS) throw new ApiError(429, "MANUAL_ORDER_LIMIT", "You already have orders waiting to be paid. Pay for those first, or choose another way to pay.");
    }
    return { method, holdDays: setting.holdDays ?? DEFAULT_HOLD_DAYS, feeMinor: setting.feeMinor ?? 0, label: setting.label, instructions: setting.instructions };
  }

  private parseInput(
    input: BeginCheckoutInput,
  ) {
    const parsed =
      checkoutInputSchema.safeParse(input);

    if (!parsed.success) {
      throw new ApiError(
        422,
        "CHECKOUT_INPUT_INVALID",
        "Invalid checkout input.",
      );
    }

    return parsed.data;
  }

  private async getStripeAccountId(
    storeId: string,
  ): Promise<string> {
    const ready =
      await this.deps.stripeAccountService
        .getLivePaymentReadiness(storeId);

    if (!ready) {
      throw new ApiError(
        409,
        "MERCHANT_PAYMENTS_UNAVAILABLE",
        "Merchant cannot accept payments at this time.",
      );
    }

    const status =
      await this.deps.stripeAccountService
        .getStatus(storeId);

    if (!status.stripeAccountId) {
      throw new ApiError(
        409,
        "MERCHANT_PAYMENTS_UNAVAILABLE",
        "Merchant cannot accept payments at this time.",
      );
    }

    return status.stripeAccountId;
  }


  private async createCheckout(
    tx: CommerceTransaction,
    input: z.infer<typeof checkoutInputSchema> & { customerId?: string },
    cart: ValidatedCart,
    stripeAccountId: string | null,
    discount?: BagDiscounts,
    vat: VatDetails | null = null,
    manual?: ManualOrderTerms,
  ): Promise<CheckoutAttemptResult> {
    const orderId =
      `order-${randomUUID()}`;

    const publicToken =
      randomBytes(32).toString("base64url");

    await tx.query(
      `
        INSERT INTO "Order" (
          "id",
          "storeId",
          "number",
          "publicToken",
          "status",
          "customerSnapshot",
          "subtotalMinor",
          "shippingMinor",
          "totalMinor",
          "currency"
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10
        )
      `,
      [
        orderId,
        input.storeId,
        await tx.nextOrderNumber(input.storeId),
        publicToken,
        manual ? "AWAITING_PAYMENT" : "PENDING_PAYMENT",
        input.customerSnapshot,
        cart.subtotalMinor,
        cart.shippingMinor,
        cart.totalMinor,
        input.currency,
      ],
    );

    // Only written when a code is used, so checkout keeps working before the discount migration is applied.
    if (discount) {
      await tx.query('UPDATE "Order" SET "discountCode" = $3, "discountMinor" = $4, "taxMinor" = 0 WHERE "storeId" = $1 AND "id" = $2', [input.storeId, orderId, discount.code, discount.discountMinor]);
      await recordOrderDiscounts(tx as unknown as DiscountSql, input.storeId, orderId, discount.applied);
    }
    // A copy of the VAT the order is sold under (VAT-inclusive prices: the total does not change). Only written for VAT
    // registered stores, which exist only once the VAT migration is applied.
    if (vat) await tx.query('UPDATE "Order" SET "vatSnapshot" = $3::jsonb WHERE "storeId" = $1 AND "id" = $2', [input.storeId, orderId, JSON.stringify({ rate: vat.rate, number: vat.number })]);
    if (input.customerId) await tx.query('UPDATE "Order" SET "customerId" = $3 WHERE "storeId" = $1 AND "id" = $2', [input.storeId, orderId, input.customerId]);
    if (this.deps.enhancedSnapshots) {
      await tx.query('UPDATE "Order" SET "deliverySnapshot"=$3::jsonb,"billingAddress"=$4::jsonb,"customerNote"=$5,"isTest"=$6 WHERE "storeId"=$1 AND "id"=$2', [input.storeId, orderId, input.deliverySnapshot ? JSON.stringify(input.deliverySnapshot) : null, input.customerSnapshot.billingAddress ? JSON.stringify(input.customerSnapshot.billingAddress) : null, typeof input.customerSnapshot.note === "string" ? input.customerSnapshot.note.slice(0,10000) : null, this.deps.isTest ?? false]);
    }

    // Refunds and order edits read each line's share of the discount.
    const lineDiscounts = cart.lines.map((line) => discount?.lineDiscounts[lineKey(line)] ?? 0);
    for (const line of cart.lines) {
      await tx.query(
        `
          INSERT INTO "OrderItem" (
            "orderId",
            "storeId",
            "variantId",
            "titleSnapshot",
            "skuSnapshot",
            "imageSnapshot",
            "unitPriceMinor",
            "quantity",
            "configurationSnapshot"
            ,"configurationKey"
          )
          VALUES (
            $1, $2, $3, $4,
            $5, $6, $7, $8, $9, $10
          )
        `,
        [
          orderId,
          input.storeId,
          line.variantId,
          line.titleSnapshot,
          line.skuSnapshot,
          line.imageSnapshot,
          line.unitPriceMinor,
          line.quantity,
          JSON.stringify(line.configurationSnapshot),
          line.configurationKey,
        ],
      );
      if (discount) await tx.query('UPDATE "OrderItem" SET "discountMinor" = $5, "taxMinor" = 0 WHERE "storeId" = $1 AND "orderId" = $2 AND "variantId" = $3 AND "configurationKey" = $4', [input.storeId, orderId, line.variantId, line.configurationKey, lineDiscounts[cart.lines.indexOf(line)] ?? 0]);
      if (this.deps.enhancedSnapshots) await tx.query('UPDATE "OrderItem" SET "productTitleSnapshot"=$4,"variantTitleSnapshot"=$5,"fulfillmentType"=$6 WHERE "storeId"=$1 AND "orderId"=$2 AND "variantId"=$3 AND "configurationKey"=$7', [input.storeId, orderId, line.variantId, line.productTitleSnapshot, line.variantTitleSnapshot, line.fulfillmentType, line.configurationKey]);
    }

    if (manual) await tx.query('UPDATE "Order" SET "paymentMethod" = $3 WHERE "storeId" = $1 AND "id" = $2', [input.storeId, orderId, manual.method]);

    const paymentId =
      `pay-${randomUUID()}`;

    await tx.query(
      // The method is only written for manual payments, so card checkout keeps working before the manual-payments migration.
      `
        INSERT INTO "Payment" (
          "id",
          "storeId",
          "orderId",
          "stripeAccountId",
          "paymentIntentId",
          "chargeId",
          "status",
          "amountMinor",
          "currency"${manual ? ", \"method\"" : ""}
        )
        VALUES (
          $1, $2, $3, $4, NULL,
          NULL, 'PENDING', $5, $6${manual ? ", $7" : ""}
        )
      `,
      [
        paymentId,
        input.storeId,
        orderId,
        stripeAccountId,
        cart.totalMinor,
        input.currency,
        ...(manual ? [manual.method] : []),
      ],
    );

    const attemptId =
      `attempt-${randomUUID()}`;

    const stripeIdempotencyKey =
      randomBytes(32).toString("hex");

    const expiresAt = new Date(
      Date.now() + (manual?.method === "bank_transfer" ? manual.holdDays * 24 * 60 * 60 * 1000 : CHECKOUT_TTL_MS),
    );

    await tx.query(
      `
        INSERT INTO "CheckoutAttempt" (
          "id",
          "orderId",
          "storeId",
          "cartKey",
          "cartHash",
          "stripeIdempotencyKey",
          "paymentIntentId",
          "status",
          "expiresAt"
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, NULL,
          'PAYMENT_INTENT_CREATING',
          $7
        )
      `,
      [
        attemptId,
        orderId,
        input.storeId,
        input.cartKey,
        cart.cartHash,
        stripeIdempotencyKey,
        expiresAt,
      ],
    );

    try {
      const physicalItems = input.items.filter((item) => cart.lines.some((line) => line.variantId === item.variantId && line.fulfillmentType !== "DIGITAL"));
      if (physicalItems.length) await tx.reserveVariants({
        storeId: input.storeId,
        attemptId,
        items: physicalItems,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes(
          "Insufficient inventory",
        )
      ) {
        throw new ApiError(
          409,
          "OUT_OF_STOCK",
          "One or more items are out of stock.",
        );
      }

      throw error;
    }

    if (manual) await this.settleManualOrder(tx, input.storeId, orderId, attemptId, manual, cart.totalMinor, expiresAt);
    if (this.deps.enhancedSnapshots) await tx.query(`INSERT INTO "OrderRevision" (id,"storeId","orderId",number,status,snapshot,"idempotencyKey","requestHash","appliedAt") SELECT 'original-'||o.id,o."storeId",o.id,1,'APPLIED',jsonb_build_object('order',to_jsonb(o),'items',COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM "OrderItem" i WHERE i."storeId"=o."storeId" AND i."orderId"=o.id),'[]'::jsonb)),'original','original',o."createdAt" FROM "Order" o WHERE o."storeId"=$1 AND o.id=$2 ON CONFLICT DO NOTHING`, [input.storeId, orderId]);
    return {
      attemptId,
      orderId,
      publicToken,
    };
  }
}
