-- Go live (docs/plans/2026-12-16-simple-launch-architecture.md, phase 4).
-- Where a shop is on its way to opening: 'setting-up' (default), 'ready' (reserved for a stored "ready" later) or
-- 'live' (the owner pressed Go live, or the shop was already published before this existed). Additive only: two
-- columns on "Store"; row security and grants on the table are unchanged. Until the columns exist the launch API
-- works out the state from the published design and cannot record the launch time.

ALTER TABLE "Store" ADD COLUMN IF NOT EXISTS "launchState" TEXT NOT NULL DEFAULT 'setting-up';
ALTER TABLE "Store" ADD COLUMN IF NOT EXISTS "launchedAt" TIMESTAMPTZ;
ALTER TABLE "Store" DROP CONSTRAINT IF EXISTS "Store_launchState_check";
ALTER TABLE "Store" ADD CONSTRAINT "Store_launchState_check" CHECK ("launchState" IN ('setting-up', 'ready', 'live'));

-- Shops that were already published count as live (their launch time is unknown, so it stays empty).
UPDATE "Store" SET "launchState" = 'live' WHERE "currentPublicationId" IS NOT NULL AND "launchState" = 'setting-up';
