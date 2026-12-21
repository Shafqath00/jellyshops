-- An intentional free delivery fee and a confirmed non-VAT shop can both match the defaults.
ALTER TABLE "StoreSettings"
  ADD COLUMN IF NOT EXISTS "deliveryReviewed" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "taxReviewed" boolean NOT NULL DEFAULT false;
