import { productImageSnapshot } from "../catalog/product-image-snapshot.js";
import { createHash } from "node:crypto";
import { hasQuantityRule, normalisePersonalisation, personalisationKey, quantityProblem, readPersonalisationFields, readQuantityRule, validatePersonalisation, validateProductSelections, type ProductOptionLike } from "@jelly/storefront-schema";
import { z } from "zod";

import type { CatalogReader } from "../catalog/service.js";
import { ApiError } from "../http/errors.js";

import type { CommerceRepository } from "./repository.js";
import type { BeginCheckoutInput } from "./types.js";

export const checkoutInputSchema = z.object({
  storeId: z.string().min(1),
  cartKey: z.string().min(1),
  currency: z.string().length(3).transform((value) => value.toUpperCase()),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(999),
        configurationSelections: z.array(z.object({ optionId: z.string().min(1), valueId: z.string().min(1) })).max(20).optional(),
        personalisation: z.array(z.object({ fieldId: z.string().min(1).max(80), value: z.string().max(2000) })).max(5).optional(),
      }),
    )
    .min(1).max(50),
  customerSnapshot: customerSnapshotSchema(),
  deliverySnapshot: z
    .record(z.string(), z.unknown())
    .refine(withinSnapshotSize)
    .optional(),
  /** A discount code the shopper typed; checked again on the server when the order is made. */
  discountCode: z.string().trim().max(60).optional(),
});

/** Largest JSON size accepted for the buyer or delivery details (they are copied into the order). */
const MAX_SNAPSHOT_BYTES = 8_000;

function withinSnapshotSize(value: unknown): boolean {
  return JSON.stringify(value).length <= MAX_SNAPSHOT_BYTES;
}

/**
 * Buyer details as typed at checkout. A real email is required (receipts go to it); other
 * fields are kept as sent (emails and the order page read address, billingAddress
 * and note) but the whole snapshot is capped in size.
 */
function customerSnapshotSchema() {
  return z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      email: z.string().trim().max(254).email(),
      phone: z.string().trim().max(40).optional(),
    })
    .passthrough()
    .refine(withinSnapshotSize);
}

export interface ValidatedLine {
  variantId: string;
  productId: string;
  quantity: number;
  titleSnapshot: string;
  skuSnapshot: string | null;
  imageSnapshot: string | null;
  productTitleSnapshot: string | null;
  variantTitleSnapshot: string;
  fulfillmentType: "PHYSICAL" | "DIGITAL";
  unitPriceMinor: number;
  configurationSnapshot: Array<{ optionId: string; valueId: string; optionName: string; valueLabel: string; priceAdjustmentMinor: number }>;
  configurationKey: string;
}

export interface ValidatedCart {
  lines: ValidatedLine[];
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
  cartHash: string;
}

export interface CartValidationDeps {
  repository: CommerceRepository;
  catalog: CatalogReader;
  enhancedSnapshots?: boolean;
}

function createCartHash(
  currency: string,
  shippingMinor: number,
  lines: ValidatedLine[],
): string {
  const items = lines
    .map(
      (line) =>
        JSON.stringify([line.variantId, line.quantity, line.unitPriceMinor, line.configurationKey]),
    )
    .sort();

  const value = [
    currency,
    shippingMinor,
    items.join("|"),
  ].join(":");

  return createHash("sha256")
    .update(value)
    .digest("hex");
}

/** Re-prices every line from the catalog and returns the server-authoritative cart. */
export async function validateCart(
  deps: CartValidationDeps,
  storeId: string,
  currency: string,
  items: BeginCheckoutInput["items"],
  /** A fixed charge, or one worked out from the item total (free delivery over an amount). */
  shipping: number | ((subtotalMinor: number) => number),
): Promise<ValidatedCart> {
  // Quantity rules (minimum, steps, most per order) apply per variant, adding up every line of that variant.
  const ruled = new Map<string, { rule: ReturnType<typeof readQuantityRule>; name: string; quantity: number }>();
  const lines = await Promise.all(
    items.map(async (item) => {
      const variant =
        await deps.catalog.getVariant(
          storeId,
          item.variantId,
        );

      if (!variant) {
        throw new ApiError(
          422,
          "CHECKOUT_INPUT_INVALID",
          `Variant not found: ${item.variantId}`,
        );
      }

      if (variant.sellable === false) {
        throw new ApiError(409, "VARIANT_UNAVAILABLE", `This combination is no longer sold: ${item.variantId}`);
      }

      if (!variant.available) {
        throw new ApiError(
          409,
          "OUT_OF_STOCK",
          `Variant out of stock: ${item.variantId}`,
        );
      }

      const product = await deps.catalog.getProduct(storeId, variant.productId);
      const fulfillmentType = (product as { fulfillmentType?: string } | null)?.fulfillmentType === "DIGITAL" ? "DIGITAL" as const : "PHYSICAL" as const;
      if (fulfillmentType === "DIGITAL" && deps.enhancedSnapshots) {
        const assets = await deps.repository.transaction((tx) => tx.query('SELECT "id" FROM "DigitalAsset" WHERE "storeId"=$1 AND "productId"=$2 AND "archivedAt" IS NULL LIMIT 1', [storeId, variant.productId]));
        if (!assets.rows.length) throw new ApiError(409, "DIGITAL_FILE_UNAVAILABLE", "This digital product is not ready for purchase.");
      }
      const quantityRule = readQuantityRule((product as { quantityRule?: unknown } | null)?.quantityRule);
      if (hasQuantityRule(quantityRule)) {
        const entry = ruled.get(variant.id) ?? { rule: quantityRule, name: String((product as { title?: unknown } | null)?.title ?? "This product"), quantity: 0 };
        entry.quantity += item.quantity;
        ruled.set(variant.id, entry);
      }
      const productOptions = (product?.options ?? []) as Array<{ id: string; name: string; type?: string; required?: boolean; multiple?: boolean; values?: Array<{ id: string; label: string; priceAdjustmentMinor?: number; priceAdjustment?: number }> }>;
      const selections = item.configurationSelections ?? [];
      // One shared rule set with the storefront and builder: required, hidden-by-condition, single vs several, min and max.
      const [firstProblem] = validateProductSelections(productOptions.map((option) => ({ ...option, type: option.type === "variant" || option.type === "addon" ? option.type : "configuration", required: Boolean(option.required), values: option.values ?? [] })) as ProductOptionLike[], selections);
      if (firstProblem) throw new ApiError(422, "CHECKOUT_INPUT_INVALID", firstProblem.message);
      const snapshot = selections.map((selection) => {
        const option = productOptions.find((candidate) => candidate.id === selection.optionId)!;
        const value = option.values?.find((candidate) => candidate.id === selection.valueId)!;
        if (option.type === "variant" && variant.options[option.id] !== value.id) throw new ApiError(422, "CHECKOUT_INPUT_INVALID", "Configuration does not match the selected variant.");
        const priceAdjustmentMinor = Number.isFinite(value.priceAdjustmentMinor) ? Number(value.priceAdjustmentMinor) : Number.isFinite(value.priceAdjustment) ? Math.round(Number(value.priceAdjustment) * 100) : 0;
        return { optionId: option.id, valueId: value.id, optionName: option.name, valueLabel: value.label, priceAdjustmentMinor };
      });
      // Personalisation (engraving, gift message): checked against the product's fields, stored with the other choices
      // as "Field: text", priced through the same snapshot, and kept apart from other lines by a hash of the text.
      const fields = readPersonalisationFields((product as { personalisation?: unknown } | null)?.personalisation);
      const entries = item.personalisation ?? [];
      const [personalisationProblem] = validatePersonalisation(fields, entries);
      if (personalisationProblem) throw new ApiError(422, "CHECKOUT_INPUT_INVALID", personalisationProblem.message);
      const personalised = normalisePersonalisation(fields, entries);
      for (const entry of personalised) {
        const field = fields.find((candidate) => candidate.id === entry.fieldId)!;
        snapshot.push({ optionId: `personalisation:${field.id}`, valueId: "text", optionName: field.label, valueLabel: entry.value, priceAdjustmentMinor: field.priceAdjustmentMinor ?? 0 });
      }
      const unitPriceMinor = variant.priceMinor + snapshot.filter((selection) => productOptions.find((option) => option.id === selection.optionId)?.type !== "variant").reduce((total, selection) => total + selection.priceAdjustmentMinor, 0);
      if (!Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 0) throw new ApiError(422, "CHECKOUT_PRICE_INVALID", "This product's price requires review.");
      return {
        variantId: variant.id,
        productId: variant.productId,
        quantity: item.quantity,
        titleSnapshot: product?.title && product.title !== variant.title ? `${product.title} — ${variant.title}` : variant.title,
        skuSnapshot: variant.sku,
        imageSnapshot: productImageSnapshot(storeId, product?.media ?? [], product?.options ?? [], selections, variant.options, variant.mediaId ?? null),
        productTitleSnapshot: product?.title ?? null,
        variantTitleSnapshot: variant.title,
        fulfillmentType,
        unitPriceMinor,
        configurationSnapshot: snapshot,
        configurationKey: [...snapshot.filter((selection) => selection.valueId !== "text").map((selection) => `${selection.optionId}:${selection.valueId}`).sort(), personalisationKey(personalised)].filter(Boolean).join("|"),
      };
    }),
  );

  for (const { rule, name, quantity } of ruled.values()) {
    const problem = quantityProblem(rule, quantity, name);
    if (problem) throw new ApiError(422, "QUANTITY_RULE", problem);
  }

  const subtotalMinor = lines.reduce(
    (total, line) =>
      total +
      line.unitPriceMinor *
        line.quantity,
    0,
  );

  let shippingMinor = typeof shipping === "function" ? shipping(subtotalMinor) : shipping;
  if (lines.every((line) => line.fulfillmentType === "DIGITAL")) shippingMinor = 0;
  const totalMinor = subtotalMinor + shippingMinor;
  if (!Number.isSafeInteger(totalMinor) || totalMinor < 0) throw new ApiError(422, "CHECKOUT_PRICE_INVALID", "The checkout total is invalid.");

  return {
    lines,
    subtotalMinor,
    shippingMinor,
    totalMinor,
    cartHash: createCartHash(
      currency,
      shippingMinor,
      lines,
    ),
  };
}
