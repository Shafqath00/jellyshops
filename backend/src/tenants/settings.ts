import { Router } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import type { CommerceDatabase, SqlExecutor } from "../commerce/repository.js";
import { ApiError } from "../http/errors.js";
import { businessTypeSchema, storeCategorySchema, storeDescriptionSchema, validTimezone } from "../onboarding/schema.js";
import { recordAddressChange } from "./slug-history.js";
import { existingStoreSlugSchema, storeSlugSchema } from "./store-slug.js";
import { MAX_DELIVERY_COUNTRIES, MAX_VAT_RATE, normaliseDeliveryCountries, normaliseVatNumber, vatNumberProblem, type DeliveryRates, type VatDetails } from "@jelly/storefront-schema";

export const MARKET_CURRENCIES: Readonly<Record<string, string>> = { IN: "INR", GB: "GBP", US: "USD" };
export interface CheckoutPolicy { accountMode?: "optional" | "guest" | "required"; currency: string; country: string; shippingMinor: number; /** Missing = home delivery only at `shippingMinor`. */ delivery?: DeliveryRates; /** Set when the store is VAT registered (prices include VAT). */ vat?: VatDetails | null }
export interface StoreSettings extends Omit<CheckoutPolicy, "delivery" | "vat"> {
  id: string; name: string; slug: string; contactEmail: string | null; timezone: string; revision: number; shippingCopy: string;
  description: string; category: string; businessType: string;
  /** Shipping basics (migration 20261129010000_delivery_rates): null / empty until the store sets them. */
  freeShippingOverMinor: number | null; internationalShippingMinor: number | null; deliveryCountries: string[];
  /** False until the delivery migration is applied (the admin page then hides those settings). */
  deliveryRatesAvailable?: boolean;
  deliveryReviewed?: boolean; taxReviewed?: boolean; setupReviewAvailable?: boolean;
  /** VAT basics (migration 20261130000000_vat_basics): off until the store says it is VAT registered. */
  vatRegistered: boolean; vatNumber: string | null; vatRatePercent: number;
  /** False until the VAT migration is applied (the admin page then hides the VAT settings). */
  vatAvailable?: boolean;
}

/** The VAT the store sells under, or null when it is not VAT registered. */
export function vatOf(settings: Pick<StoreSettings, "vatRegistered" | "vatNumber" | "vatRatePercent">): VatDetails | null {
  return settings.vatRegistered && settings.vatRatePercent > 0 ? { rate: Number(settings.vatRatePercent), number: settings.vatNumber ?? "" } : null;
}

// The VAT columns arrive with their own migration; until it is applied, reading gives "not registered" and saving is refused.
let vatColumnsReady = false;
async function hasVatColumns(sql: SqlExecutor): Promise<boolean> {
  if (vatColumnsReady) return true;
  const found = await sql.query<{ ready: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'StoreSettings' AND column_name = 'vatRegistered') AS ready`);
  vatColumnsReady = Boolean(found.rows[0]?.ready);
  return vatColumnsReady;
}
const money = z.number().int().nonnegative().max(2147483647);

/** The delivery rule checkout and the storefront share (@jelly/storefront-schema delivery-rates.ts). */
export function deliveryRatesOf(settings: Pick<StoreSettings, "country" | "shippingMinor" | "freeShippingOverMinor" | "internationalShippingMinor" | "deliveryCountries">): DeliveryRates {
  return { country: settings.country, domesticMinor: settings.shippingMinor, freeOverMinor: settings.freeShippingOverMinor, internationalMinor: settings.internationalShippingMinor, countries: settings.deliveryCountries };
}

// The delivery columns arrive with a migration; until it is applied, saving them is refused and reading gives the defaults.
let deliveryColumnsReady = false;
async function hasDeliveryColumns(sql: SqlExecutor): Promise<boolean> {
  if (deliveryColumnsReady) return true;
  const found = await sql.query<{ ready: boolean }>(`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'StoreSettings' AND column_name = 'deliveryCountries') AS ready`);
  deliveryColumnsReady = Boolean(found.rows[0]?.ready);
  return deliveryColumnsReady;
}
const patchSchema = z.object({
  accountMode: z.enum(["optional", "guest", "required"]).optional(),
  revision: z.number().int().nonnegative(),
  name: z.string().trim().min(1).max(120).optional(),
  slug: existingStoreSlugSchema.optional(),
  contactEmail: z.email().nullable().optional(),
  timezone: z.string().refine(validTimezone).optional(),
  shippingMinor: z.number().int().nonnegative().max(2147483647).optional(),
  shippingCopy: z.string().trim().max(500).optional(),
  freeShippingOverMinor: money.nullable().optional(),
  internationalShippingMinor: money.nullable().optional(),
  vatRegistered: z.boolean().optional(),
  vatNumber: z.string().trim().max(30).nullable().optional(),
  vatRatePercent: z.number().min(0).max(MAX_VAT_RATE).multipleOf(0.01).optional(),
  deliveryCountries: z.array(z.string().trim().regex(/^[A-Za-z]{2}$/)).max(MAX_DELIVERY_COUNTRIES).optional(),
  description: storeDescriptionSchema.optional(),
  category: storeCategorySchema.optional(),
  businessType: businessTypeSchema.optional(),
}).strict();
type Patch = z.infer<typeof patchSchema>;

export class StoreSettingsRepository {
  constructor(private readonly db: CommerceDatabase) {}

  private async read(sql: SqlExecutor, storeId: string): Promise<StoreSettings> {
    const result = await sql.query<StoreSettings>(`
      SELECT s."id", s."name", s."slug", s."currency", s."country", ss."contactEmail",
        COALESCE(to_jsonb(ss)->>'accountMode', 'optional') AS "accountMode",
        COALESCE(ss."timezone", 'UTC') AS timezone,
        COALESCE(ss."revision", 0) AS revision,
        EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = '"StoreSettings"'::regclass AND attname = 'deliveryReviewed' AND NOT attisdropped) AS "setupReviewAvailable",
        COALESCE((to_jsonb(ss)->>'deliveryReviewed')::boolean, false) AS "deliveryReviewed",
        COALESCE((to_jsonb(ss)->>'taxReviewed')::boolean, false) AS "taxReviewed",
        COALESCE(ss."shippingMinor", 0) AS "shippingMinor",
        COALESCE(ss."shippingCopy", '') AS "shippingCopy",
        COALESCE(ss."description", '') AS "description",
        COALESCE(ss."category", '') AS "category",
        COALESCE(ss."businessType", '') AS "businessType",
        (to_jsonb(ss)->>'freeShippingOverMinor')::int AS "freeShippingOverMinor",
        (to_jsonb(ss)->>'internationalShippingMinor')::int AS "internationalShippingMinor",
        COALESCE(ARRAY(SELECT jsonb_array_elements_text(to_jsonb(ss)->'deliveryCountries')), '{}') AS "deliveryCountries",
        COALESCE((to_jsonb(ss)->>'vatRegistered')::boolean, false) AS "vatRegistered",
        to_jsonb(ss)->>'vatNumber' AS "vatNumber",
        COALESCE((to_jsonb(ss)->>'vatRatePercent')::numeric, 20)::float AS "vatRatePercent"
      FROM "Store" s LEFT JOIN "StoreSettings" ss ON ss."storeId" = s."id"
      WHERE s."id" = $1 AND s."archivedAt" IS NULL
    `, [storeId]);
    const found = result.rows[0];
    if (!found) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
    const vatReady = await hasVatColumns(sql);
    const row = { ...found, vatRatePercent: Number(found.vatRatePercent), vatAvailable: vatReady };
    // Before the delivery migration the admin page must not offer settings it cannot save: leave them out.
    if (!await hasDeliveryColumns(sql)) return { ...row, freeShippingOverMinor: null, internationalShippingMinor: null, deliveryCountries: [], deliveryRatesAvailable: false };
    return { ...row, deliveryRatesAvailable: true };
  }
  get(storeId: string): Promise<StoreSettings> { return this.db.transaction((sql) => this.read(sql, storeId)); }
  async getCheckoutPolicy(storeId: string): Promise<CheckoutPolicy> {
    const store = await this.get(storeId);
    if (MARKET_CURRENCIES[store.country] !== store.currency) throw new ApiError(409, "STORE_MARKET_INVALID", "This store's country and currency require review before checkout can open.");
    return { accountMode: store.accountMode, currency: store.currency, country: store.country, shippingMinor: store.shippingMinor, delivery: deliveryRatesOf(store), vat: vatOf(store) };
  }
  async update(storeId: string, raw: Patch): Promise<StoreSettings> {
    const parsed = patchSchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(422, "SETTINGS_INVALID", "Check the store settings and try again.");
    const input = parsed.data;
    try {
      return await this.db.transaction(async (sql) => {
        await sql.query(`SELECT "id" FROM "Store" WHERE "id" = $1 FOR UPDATE`, [storeId]);
        const current = await this.read(sql, storeId);
        const touchesDelivery = input.freeShippingOverMinor !== undefined || input.internationalShippingMinor !== undefined || input.deliveryCountries !== undefined;
        const touchesVat = input.vatRegistered !== undefined || input.vatNumber !== undefined || input.vatRatePercent !== undefined;
        if (touchesVat && !await hasVatColumns(sql)) throw new ApiError(409, "VAT_SETTINGS_UNAVAILABLE", "VAT settings are not available on this store yet.");
        const vatNumber = input.vatNumber === undefined ? current.vatNumber : input.vatNumber ? normaliseVatNumber(input.vatNumber) : null;
        const vatProblem = vatNumber ? vatNumberProblem(vatNumber) : null;
        if (touchesVat && vatProblem) throw new ApiError(422, "VAT_NUMBER_INVALID", vatProblem);
        if (touchesDelivery && !await hasDeliveryColumns(sql)) throw new ApiError(409, "DELIVERY_SETTINGS_UNAVAILABLE", "Free delivery and delivery abroad are not available on this store yet.");
        if (current.revision !== input.revision) throw new ApiError(409, "SETTINGS_REVISION_CONFLICT", "Settings changed in another session. Reload before saving.");
        if (input.slug !== undefined && input.slug !== current.slug) {
          const address = storeSlugSchema.safeParse(input.slug);
          if (!address.success) throw new ApiError(422, "STORE_SLUG_INVALID", address.error.issues[0]?.message ?? "This address isn't available. Try another.");
          // With address history the old address keeps redirecting, so a live shop may move. Without it (migration not
          // applied yet) the earlier rule stands: no change once the shop is published or has an order.
          if (!await recordAddressChange(sql, storeId, current.slug, input.slug)) {
            const used = await sql.query(`SELECT 1 FROM "StorefrontPublication" WHERE "storeId" = $1 UNION ALL SELECT 1 FROM "Order" WHERE "storeId" = $1 LIMIT 1`, [storeId]);
            if (used.rows.length) throw new ApiError(422, "STORE_SLUG_LOCKED", "The store address cannot change after publication or an order.");
          }
        }
        await sql.query(`UPDATE "Store" SET "name" = $2, "slug" = $3, "updatedAt" = NOW() WHERE "id" = $1`, [storeId, input.name ?? current.name, input.slug ?? current.slug]);
        await sql.query(`
          INSERT INTO "StoreSettings" ("storeId", "contactEmail", "timezone", "shippingMinor", "shippingCopy", "revision", "description", "category", "businessType")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT ("storeId") DO UPDATE SET
            "contactEmail" = EXCLUDED."contactEmail", "timezone" = EXCLUDED."timezone",
            "shippingMinor" = EXCLUDED."shippingMinor", "shippingCopy" = EXCLUDED."shippingCopy",
            "revision" = EXCLUDED."revision", "description" = EXCLUDED."description",
            "category" = EXCLUDED."category", "businessType" = EXCLUDED."businessType"
        `, [
          storeId, input.contactEmail === undefined ? current.contactEmail : input.contactEmail,
          input.timezone ?? current.timezone, input.shippingMinor ?? current.shippingMinor,
          input.shippingCopy ?? current.shippingCopy, current.revision + 1,
          input.description ?? current.description, input.category ?? current.category,
          input.businessType ?? current.businessType,
        ]);
        const reviewedDelivery = input.shippingMinor !== undefined || input.shippingCopy !== undefined || touchesDelivery;
        if (current.setupReviewAvailable && (reviewedDelivery || touchesVat)) {
          await sql.query(`UPDATE "StoreSettings" SET "deliveryReviewed" = "deliveryReviewed" OR $2,
            "taxReviewed" = "taxReviewed" OR $3 WHERE "storeId" = $1`, [storeId, reviewedDelivery, touchesVat]);
        }
        if (input.accountMode !== undefined) {
          await sql.query('UPDATE "StoreSettings" SET "accountMode" = $2 WHERE "storeId" = $1', [storeId, input.accountMode]);
        }
        if (touchesVat) {
          await sql.query(`UPDATE "StoreSettings" SET "vatRegistered" = $2, "vatNumber" = $3, "vatRatePercent" = $4 WHERE "storeId" = $1`, [
            storeId, input.vatRegistered ?? current.vatRegistered, vatNumber, input.vatRatePercent ?? current.vatRatePercent,
          ]);
        }
        if (touchesDelivery) {
          await sql.query(`UPDATE "StoreSettings" SET "freeShippingOverMinor" = $2, "internationalShippingMinor" = $3, "deliveryCountries" = $4 WHERE "storeId" = $1`, [
            storeId,
            input.freeShippingOverMinor === undefined ? current.freeShippingOverMinor : input.freeShippingOverMinor,
            input.internationalShippingMinor === undefined ? current.internationalShippingMinor : input.internationalShippingMinor,
            normaliseDeliveryCountries(input.deliveryCountries ?? current.deliveryCountries, current.country),
          ]);
        }
        return this.read(sql, storeId);
      });
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new ApiError(422, "STORE_SLUG_TAKEN", "That store address is already in use.");
      throw error;
    }
  }
}

export function createStoreSettingsRouter(auth: AuthProvider, settings: StoreSettingsRepository): Router {
  const router = Router({ mergeParams: true });
  router.use(requireMerchant(auth), requireStorePermission("settings:manage"));
  router.get<{ storeId: string }>("/", async (request, response) => { response.setHeader("Cache-Control", "no-store"); response.json({ settings: await settings.get(String(request.params.storeId)) }); });
  router.patch<{ storeId: string }>("/", async (request, response) => { response.setHeader("Cache-Control", "no-store"); response.json({ settings: await settings.update(String(request.params.storeId), request.body) }); });
  return router;
}
