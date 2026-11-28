import { BILLING_CONFIG } from "./limits-config.js";
import { emailClaimKey, trialClaimsReady } from "./trial-claims.js";

/**
 * What the store switcher needs to show about each store's plan (status badge, trial days left), and what a new
 * store would cost the signed-in person. Read-only; nothing here changes billing.
 */
export interface StoreBillingBadge {
  status: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
}

export interface NewStoreTerms {
  /** False once this person (account or email) has had a free trial: the next store pays at once. */
  trialAvailable: boolean;
  trialDays: number;
  prices: { currency: string; monthMinor: number; yearMinor: number };
  /** Stores they own now, and the most they may own. */
  storeCount: number;
  storeLimit: number;
}

interface Sql {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Billing rows for these stores. Read through `to_jsonb` so a database without the newer columns (grace) still
 * answers; a database without the billing table answers with no badges. Never call inside a transaction.
 */
export async function storeBillingBadges(sql: Sql, storeIds: string[]): Promise<Map<string, StoreBillingBadge>> {
  const badges = new Map<string, StoreBillingBadge>();
  if (storeIds.length === 0) return badges;
  try {
    const result = await sql.query(
      `SELECT b."storeId", b."status", to_jsonb(b)->>'trialEndsAt' AS "trialEndsAt", to_jsonb(b)->>'graceEndsAt' AS "graceEndsAt"
       FROM "StoreBilling" b WHERE b."storeId" = ANY($1::text[])`,
      [storeIds],
    );
    for (const row of result.rows as Array<{ storeId: string; status: string; trialEndsAt: unknown; graceEndsAt: unknown }>) {
      badges.set(row.storeId, { status: row.status, trialEndsAt: iso(row.trialEndsAt), graceEndsAt: iso(row.graceEndsAt) });
    }
  } catch (error) {
    if ((error as { code?: string }).code !== "42P01") throw error;
  }
  return badges;
}

/** Whether this person may still start a trial, and how many stores they own. */
export async function newStoreTerms(sql: Sql, ownerUid: string): Promise<NewStoreTerms> {
  const owner = await sql.query(
    `SELECT u."id", u."email",
            (SELECT count(*)::int FROM "Store" s WHERE s."owner_user_id" = $1::uuid AND s."archivedAt" IS NULL) AS "storeCount"
     FROM "User" u WHERE u."firebaseUid" = $1::text LIMIT 1`,
    [ownerUid],
  );
  const row = owner.rows[0] as { id: number; email: string | null; storeCount: number } | undefined;
  let trialAvailable = true;
  if (row && (await trialClaimsReady(sql))) {
    const keys: Array<[string, string]> = [["user", String(row.id)]];
    if (row.email && row.email.includes("@")) keys.push(["email", emailClaimKey(row.email)]);
    const taken = await sql.query(
      `SELECT 1 FROM "TrialClaim" WHERE ("kind", "value") IN (${keys.map((_, index) => `($${index * 2 + 1}, $${index * 2 + 2})`).join(", ")}) LIMIT 1`,
      keys.flat(),
    );
    trialAvailable = taken.rows.length === 0;
  }
  return {
    trialAvailable,
    trialDays: BILLING_CONFIG.trialDays,
    prices: { ...BILLING_CONFIG.prices },
    storeCount: row?.storeCount ?? 0,
    storeLimit: BILLING_CONFIG.storeLimits.perOwner,
  };
}

/**
 * Refuses a new store past the per-person limits. Runs inside the store's transaction, after a lock on the owner,
 * so two quick requests cannot both slip past the limit.
 */
export async function assertCanCreateStore(sql: Sql, ownerUid: string): Promise<{ code: string; message: string; status: number } | null> {
  await sql.query(`SELECT pg_advisory_xact_lock(hashtext('jelly-store-create:' || $1))`, [ownerUid]);
  const result = await sql.query(
    `SELECT count(*) FILTER (WHERE "archivedAt" IS NULL)::int AS "owned",
            count(*) FILTER (WHERE "createdAt" > NOW() - INTERVAL '1 day')::int AS "recent"
     FROM "Store" WHERE "owner_user_id" = $1::uuid`,
    [ownerUid],
  );
  const { owned, recent } = (result.rows[0] ?? { owned: 0, recent: 0 }) as { owned: number; recent: number };
  const { perOwner, perDay } = BILLING_CONFIG.storeLimits;
  if (owned >= perOwner) {
    return { status: 409, code: "STORE_LIMIT", message: `You already have ${owned} stores, the most one account can have. Contact us if you need more.` };
  }
  if (recent >= perDay) {
    return { status: 429, code: "STORE_CREATE_RATE_LIMIT", message: `You've created ${recent} stores in the last day. Try again tomorrow.` };
  }
  return null;
}
