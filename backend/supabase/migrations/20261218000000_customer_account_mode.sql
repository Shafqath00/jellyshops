-- Keep existing storefronts open to guests and registered customers.
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "accountMode" TEXT NOT NULL DEFAULT 'optional'
  CHECK ("accountMode" IN ('optional', 'guest', 'required'));
ALTER TABLE "StoreCustomer" ADD COLUMN IF NOT EXISTS "suspended" BOOLEAN NOT NULL DEFAULT false;
