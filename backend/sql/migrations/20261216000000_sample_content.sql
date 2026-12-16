-- Sample content (docs/plans/2026-12-16-simple-launch-architecture.md, phase 1).
-- A store can start full of a template's sample products, collections, pages, reviews and photos. Each row the
-- store kit installer creates records which template it came from in "sampleOf", so the admin can label it
-- "Sample" and the merchant (later, Go live) can replace or remove the samples. NULL = the merchant's own content.
-- Additive only: nullable columns, no new table, so older backend code keeps working.

ALTER TABLE "Product"       ADD COLUMN IF NOT EXISTS "sampleOf" TEXT;
ALTER TABLE "Collection"    ADD COLUMN IF NOT EXISTS "sampleOf" TEXT;
ALTER TABLE "StorePage"     ADD COLUMN IF NOT EXISTS "sampleOf" TEXT;
ALTER TABLE "ProductReview" ADD COLUMN IF NOT EXISTS "sampleOf" TEXT;
ALTER TABLE "Media"         ADD COLUMN IF NOT EXISTS "sampleOf" TEXT;

DO $checks$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['Product', 'Collection', 'StorePage', 'ProductReview', 'Media'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_sampleOf_check') THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ("sampleOf" IS NULL OR "sampleOf" ~ ''^[a-z0-9]+(-[a-z0-9]+)*$'' AND char_length("sampleOf") <= 80)', t, t || '_sampleOf_check');
    END IF;
  END LOOP;
END
$checks$;

-- Counting and clearing a store's samples is always "this store, sample rows only".
CREATE INDEX IF NOT EXISTS "Product_storeId_sampleOf_idx" ON "Product" ("storeId", "sampleOf") WHERE "sampleOf" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "Collection_storeId_sampleOf_idx" ON "Collection" ("storeId", "sampleOf") WHERE "sampleOf" IS NOT NULL;
