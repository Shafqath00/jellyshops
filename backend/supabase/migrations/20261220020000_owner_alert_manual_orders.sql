-- New-order alerts for orders paid outside the card form.
--
-- The alert trigger from 20261130010000 wrote a row only when an order became PAID. A bank transfer, cash on
-- delivery or pay in store order is placed as AWAITING_PAYMENT, so the owner heard nothing until they happened to open
-- Orders. Now an order placed as AWAITING_PAYMENT gets its alert at once. When it is later marked paid
-- (AWAITING_PAYMENT -> PAID) no second alert is written: the row already exists and the insert does nothing.

CREATE OR REPLACE FUNCTION jelly_owner_order_alert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."status" = 'PAID' AND (TG_OP = 'INSERT' OR OLD."status" IN ('PENDING_PAYMENT', 'AWAITING_PAYMENT')))
     OR (NEW."status" = 'AWAITING_PAYMENT' AND (TG_OP = 'INSERT' OR OLD."status" IS DISTINCT FROM 'AWAITING_PAYMENT')) THEN
    INSERT INTO "OwnerOrderAlert" ("storeId", "orderId") VALUES (NEW."storeId", NEW."id") ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
