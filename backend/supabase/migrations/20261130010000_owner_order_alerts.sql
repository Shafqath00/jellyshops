-- New-order alerts for the shop owner.
--
-- Before this, an owner only found out about an order by opening the admin. Now every order that is paid
-- (PENDING_PAYMENT -> PAID, or created already paid) gets one "OwnerOrderAlert" row, written by a trigger in the
-- same statement that marks it paid, so no order is missed and Stripe retrying the webhook never makes a second one.
-- The row drives both alerts:
-- * the admin's bell (unread until someone opens it: "seenAt");
-- * one email to the owner, sent by the scheduled job (backend/src/order-alerts/owner-alerts.ts). The job claims a
--   row before sending ("emailStatus" SENDING with "emailAvailableAt" as its lease), so several servers never send
--   the same alert twice.
-- Where the email goes is in "StoreOrderAlertSettings" (no row = email on, to the owner's sign-in email).

CREATE TABLE IF NOT EXISTS "OwnerOrderAlert" (
  "storeId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "seenAt" TIMESTAMPTZ,
  "emailStatus" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("emailStatus" IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED')),
  "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  "emailAvailableAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "emailSentAt" TIMESTAMPTZ,
  "emailTo" TEXT,
  "lastError" TEXT,
  CONSTRAINT "OwnerOrderAlert_pkey" PRIMARY KEY ("storeId", "orderId"),
  CONSTRAINT "OwnerOrderAlert_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OwnerOrderAlert_order_fkey" FOREIGN KEY ("storeId", "orderId") REFERENCES "Order"("storeId", "id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "OwnerOrderAlert_storeId_createdAt_idx" ON "OwnerOrderAlert" ("storeId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "OwnerOrderAlert_email_ready_idx" ON "OwnerOrderAlert" ("emailAvailableAt") WHERE "emailStatus" IN ('PENDING', 'SENDING');

CREATE TABLE IF NOT EXISTS "StoreOrderAlertSettings" (
  "storeId" TEXT NOT NULL,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  -- NULL = the shop owner's sign-in email.
  "emailTo" TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreOrderAlertSettings_pkey" PRIMARY KEY ("storeId"),
  CONSTRAINT "StoreOrderAlertSettings_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE OR REPLACE FUNCTION jelly_owner_order_alert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."status" = 'PAID' AND (TG_OP = 'INSERT' OR OLD."status" = 'PENDING_PAYMENT') THEN
    INSERT INTO "OwnerOrderAlert" ("storeId", "orderId") VALUES (NEW."storeId", NEW."id") ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS "Order_owner_alert" ON "Order";
CREATE TRIGGER "Order_owner_alert" AFTER INSERT OR UPDATE OF "status" ON "Order"
  FOR EACH ROW EXECUTE FUNCTION jelly_owner_order_alert();

-- Server-only, like every other store table: row security on, the backend role only, nothing for browser roles.
ALTER TABLE public."OwnerOrderAlert" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."StoreOrderAlertSettings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."OwnerOrderAlert" FROM PUBLIC;
REVOKE ALL ON public."StoreOrderAlertSettings" FROM PUBLIC;
DO $isolate$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public."OwnerOrderAlert" FROM anon;
    REVOKE ALL ON public."StoreOrderAlertSettings" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public."OwnerOrderAlert" FROM authenticated;
    REVOKE ALL ON public."StoreOrderAlertSettings" FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jelly_backend') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public."OwnerOrderAlert" TO jelly_backend;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public."StoreOrderAlertSettings" TO jelly_backend;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'OwnerOrderAlert' AND policyname = 'backend_access') THEN
      CREATE POLICY backend_access ON public."OwnerOrderAlert" TO jelly_backend USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'StoreOrderAlertSettings' AND policyname = 'backend_access') THEN
      CREATE POLICY backend_access ON public."StoreOrderAlertSettings" TO jelly_backend USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$isolate$;
