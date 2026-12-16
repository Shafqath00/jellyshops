-- Brand kit (docs/plans/2026-12-16-simple-launch-architecture.md, phase 2).
-- One row per store holding the content the merchant gave the template's slots ("Your shop in one line", "Main
-- photo", ...). Sections point at a slot with a `{ kind: "brand", slot }` binding, so filling a slot once changes
-- every place that uses it. Additive only: one new table, nothing existing changes. Until it exists the brand kit API
-- answers `available: false` and bindings simply show the template's own starter text.
--
-- "document" is checked by the shared schema in @jelly/storefront-schema on every save; "revision" stops two
-- sessions overwriting each other.

CREATE TABLE IF NOT EXISTS "StoreBrandKit" (
  "storeId" TEXT NOT NULL,
  "document" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedBy" TEXT,
  CONSTRAINT "StoreBrandKit_pkey" PRIMARY KEY ("storeId"),
  CONSTRAINT "StoreBrandKit_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StoreBrandKit_document_check" CHECK (jsonb_typeof("document") = 'object' AND pg_column_size("document") <= 65536),
  CONSTRAINT "StoreBrandKit_revision_check" CHECK ("revision" >= 0)
);

-- Server-only, like every other store table: row security on, the backend role only, nothing for browser roles.
ALTER TABLE public."StoreBrandKit" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."StoreBrandKit" FROM PUBLIC;
DO $isolate$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public."StoreBrandKit" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public."StoreBrandKit" FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jelly_backend') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public."StoreBrandKit" TO jelly_backend;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'StoreBrandKit' AND policyname = 'backend_access') THEN
      CREATE POLICY backend_access ON public."StoreBrandKit" TO jelly_backend USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$isolate$;
