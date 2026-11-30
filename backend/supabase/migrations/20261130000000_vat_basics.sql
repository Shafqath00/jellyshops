-- VAT basics: a store says whether it is VAT registered, its VAT number and its rate. Prices stay VAT-inclusive, so
-- totals never change; each order keeps a copy of the rate and number it was sold under, for its emails and invoice.
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "vatRegistered" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "vatNumber" TEXT;
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "vatRatePercent" NUMERIC(5,2) NOT NULL DEFAULT 20;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "vatSnapshot" JSONB;

DO $$ BEGIN
  ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_vatRatePercent_check" CHECK ("vatRatePercent" >= 0 AND "vatRatePercent" <= 50);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_vatNumber_check" CHECK ("vatNumber" IS NULL OR length("vatNumber") <= 20);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
