-- Shipping basics: free delivery at home over an item total, and delivery to a list of other countries at one charge.
-- All three are optional; a store with none set keeps its single flat home charge exactly as before.
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "freeShippingOverMinor" INTEGER;
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "internationalShippingMinor" INTEGER;
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "deliveryCountries" TEXT[] NOT NULL DEFAULT '{}';

DO $$ BEGIN
  ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_freeShippingOverMinor_check" CHECK ("freeShippingOverMinor" IS NULL OR "freeShippingOverMinor" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_internationalShippingMinor_check" CHECK ("internationalShippingMinor" IS NULL OR "internationalShippingMinor" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_deliveryCountries_check" CHECK (cardinality("deliveryCountries") <= 60);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
