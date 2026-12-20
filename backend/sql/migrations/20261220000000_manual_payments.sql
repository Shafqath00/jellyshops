-- Manual payment methods (bank transfer, cash on delivery, pay in store): one JSON document per store.
-- Shape: { "bank_transfer": { enabled, label, instructions, holdDays }, "cash_on_delivery": { enabled, label, instructions, feeMinor, maxOrderMinor }, "pay_in_store": { enabled, label, instructions } }
-- Checked by the application (src/payments/manual-methods.ts); the database only insists on an object.
ALTER TABLE "StoreSettings"
  ADD COLUMN IF NOT EXISTS "manualPayments" jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "StoreSettings"
  DROP CONSTRAINT IF EXISTS "StoreSettings_manualPayments_object";
ALTER TABLE "StoreSettings"
  ADD CONSTRAINT "StoreSettings_manualPayments_object" CHECK (jsonb_typeof("manualPayments") = 'object');
