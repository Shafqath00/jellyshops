-- Order management (and the customer emails that hang off it) is now ON unless a store switches it off.
-- Before this, a store with no settings row sent no order confirmation, shipping or refund emails at all,
-- and new stores never had a row. Stores that explicitly switched it off (a row with enabled = FALSE) stay off.

ALTER TABLE "StoreOrderManagementSettings" ALTER COLUMN enabled SET DEFAULT TRUE;

CREATE OR REPLACE FUNCTION jelly_queue_notification(s TEXT,o TEXT,t TEXT,k TEXT,extra JSONB DEFAULT '{}') RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE n TEXT;
BEGIN
 IF EXISTS(SELECT 1 FROM "StoreOrderManagementSettings" WHERE "storeId"=s AND enabled=FALSE) THEN RETURN; END IF;
 n:=md5(random()::text||clock_timestamp()::text);
 INSERT INTO "OrderNotification"("id","storeId","orderId","type","dedupeKey","snapshot") SELECT n,s,o,t,k,to_jsonb(ord)||jsonb_build_object('items',COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM "OrderItem" i WHERE i."storeId"=s AND i."orderId"=o),'[]'::jsonb))||extra FROM "Order" ord WHERE ord."storeId"=s AND ord."id"=o ON CONFLICT("dedupeKey") DO NOTHING;
 IF FOUND THEN INSERT INTO "OrderEvent"("id","storeId","orderId","type","details") VALUES(md5(random()::text),s,o,'NOTIFICATION_QUEUED',jsonb_build_object('notificationId',n,'type',t)); END IF;
END $$;
