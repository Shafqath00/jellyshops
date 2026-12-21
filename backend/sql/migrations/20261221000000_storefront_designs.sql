-- Each inactive design stores the complete draft graph. Published snapshots stay independent.
ALTER TABLE "StorefrontWorkspace" ADD COLUMN IF NOT EXISTS "designName" text;
CREATE TABLE IF NOT EXISTS "StorefrontDesign" (
  "id" text PRIMARY KEY,
  "storeId" text NOT NULL REFERENCES "Store"("id") ON DELETE CASCADE,
  "name" text NOT NULL CHECK (length(trim("name")) BETWEEN 1 AND 80),
  "snapshot" jsonb NOT NULL CHECK (jsonb_typeof("snapshot") = 'object'),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "StorefrontDesign_store_idx" ON "StorefrontDesign" ("storeId", "updatedAt");
ALTER TABLE "StorefrontDesign" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "StorefrontDesign" FROM PUBLIC;
DO $isolate$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON "StorefrontDesign" FROM anon; END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON "StorefrontDesign" FROM authenticated; END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'jelly_backend') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "StorefrontDesign" TO jelly_backend;
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='StorefrontDesign' AND policyname='backend_access') THEN
      CREATE POLICY backend_access ON "StorefrontDesign" TO jelly_backend USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$isolate$;
