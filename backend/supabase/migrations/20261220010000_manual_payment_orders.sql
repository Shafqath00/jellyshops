-- Orders paid outside the card form (bank transfer, cash on delivery, pay in store).
-- 1. Every order and payment records how it is paid; existing rows are card payments.
-- 2. A manual payment has no Stripe account, so Payment."stripeAccountId" may be empty (card payments still need one).
-- 3. New order status AWAITING_PAYMENT: the order is placed, the money has not arrived. It may be marked paid, or the
--    shop may carry on (cash on delivery, pay in store) or cancel. Same list as backend/src/commerce/order-status.ts.

-- The status list is also a table check, so the new status has to be allowed there as well.
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_status_check";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_status_check" CHECK ("status" IN ('PENDING_PAYMENT', 'AWAITING_PAYMENT', 'PAID', 'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'));

ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT NOT NULL DEFAULT 'card';
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_paymentMethod_check";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_paymentMethod_check" CHECK ("paymentMethod" IN ('card', 'bank_transfer', 'cash_on_delivery', 'pay_in_store'));

ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "method" TEXT NOT NULL DEFAULT 'card',
  ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "markedPaidBy" TEXT;
ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_method_check";
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_method_check" CHECK ("method" IN ('card', 'bank_transfer', 'cash_on_delivery', 'pay_in_store'));

ALTER TABLE "Payment" ALTER COLUMN "stripeAccountId" DROP NOT NULL;
ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_card_needs_account";
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_card_needs_account" CHECK ("method" <> 'card' OR "stripeAccountId" IS NOT NULL);

CREATE OR REPLACE FUNCTION jelly_order_status_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE allowed TEXT[];
BEGIN
 IF NEW."status" IS NOT DISTINCT FROM OLD."status" THEN RETURN NEW; END IF;
 allowed := CASE OLD."status"
  WHEN 'PENDING_PAYMENT' THEN ARRAY['PAID','CANCELLED']
  WHEN 'AWAITING_PAYMENT' THEN ARRAY['PAID','CONFIRMED','PROCESSING','SHIPPED','CANCELLED']
  WHEN 'PENDING' THEN ARRAY['PAID','CANCELLED']
  WHEN 'PAID' THEN ARRAY['CONFIRMED','PROCESSING','SHIPPED','CANCELLED','REFUNDED']
  WHEN 'CONFIRMED' THEN ARRAY['PROCESSING','SHIPPED','CANCELLED','REFUNDED']
  WHEN 'PROCESSING' THEN ARRAY['SHIPPED','REFUNDED']
  WHEN 'SHIPPED' THEN ARRAY['DELIVERED','REFUNDED']
  WHEN 'DELIVERED' THEN ARRAY['REFUNDED']
  ELSE ARRAY[]::TEXT[]
 END;
 IF NOT (NEW."status" = ANY(allowed)) THEN
  RAISE EXCEPTION 'ORDER_TRANSITION_INVALID: % to %', OLD."status", NEW."status" USING ERRCODE = 'check_violation';
 END IF;
 RETURN NEW;
END $$;

-- Emails for orders paid outside the card form.
-- * ORDER_RECEIVED: "we have your order, here is how to pay" (queued by checkout once the order and its lines exist).
-- * PAYMENT_REMINDER: a bank transfer is still unpaid and its hold ends soon (queued by the scheduled job).
-- * The order confirmation (PLACED) is queued when a manual order is marked paid, as it is for card orders.
ALTER TABLE "OrderNotification" DROP CONSTRAINT IF EXISTS "OrderNotification_type_check";
ALTER TABLE "OrderNotification" ADD CONSTRAINT "OrderNotification_type_check" CHECK ("type" IN (
  'PLACED', 'PAYMENT_CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED',
  'SHIPMENT_DELAYED', 'DELIVERY_FAILED', 'CANCELLED', 'REFUND_PROCESSED', 'DIGITAL_READY',
  'ORDER_RECEIVED', 'PAYMENT_REMINDER'
));

CREATE OR REPLACE FUNCTION jelly_order_notifications() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW."status"='PAID' THEN PERFORM jelly_queue_notification(NEW."storeId",NEW."id",'PLACED','placed:'||NEW."id"); END IF;
 ELSIF NEW."status" IS DISTINCT FROM OLD."status" THEN
  IF NEW."status"='PAID' AND OLD."status" IN ('PENDING_PAYMENT','AWAITING_PAYMENT') THEN PERFORM jelly_queue_notification(NEW."storeId",NEW."id",'PLACED','placed:'||NEW."id"); END IF;
  IF NEW."status" IN ('PROCESSING','SHIPPED','DELIVERED') THEN PERFORM jelly_queue_notification(NEW."storeId",NEW."id",NEW."status",lower(NEW."status")||':'||NEW."id"); END IF;
  IF NEW."status"='CANCELLED' AND OLD."status"<>'PENDING_PAYMENT' THEN PERFORM jelly_queue_notification(NEW."storeId",NEW."id",'CANCELLED','cancelled:'||NEW."id"); END IF;
  IF NEW."status" IN ('CANCELLED','REFUNDED') THEN UPDATE "DigitalEntitlement" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "storeId"=NEW."storeId" AND "orderId"=NEW."id" AND "revokedAt" IS NULL; END IF;
 END IF; RETURN NEW;
END $$;
