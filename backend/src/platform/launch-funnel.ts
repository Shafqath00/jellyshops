import type { SqlExecutor } from "../commerce/repository.js";

/**
 * How far new shops get on the way to selling, worked out from records the platform already keeps (no tracking code,
 * no personal data, nothing sent to a third party). Each step is "the first time this shop did X"; a shop can skip
 * steps, so every step is counted on its own and the drop-off is the gap between neighbours.
 */
export const FUNNEL_STEPS = [
  { id: "created", label: "Shop created" },
  { id: "design", label: "Chose a design" },
  { id: "product", label: "Added their own first product" },
  { id: "personalised", label: "Filled in Make it yours" },
  { id: "payments", label: "Connected payments" },
  { id: "live", label: "Published the shop" },
  { id: "order", label: "Received a first order" },
] as const;
export type FunnelStepId = (typeof FUNNEL_STEPS)[number]["id"];

export type FunnelStep = { id: FunnelStepId; label: string; shops: number; /** Share of the shops created in the period. */ share: number; /** Median hours from creation to this step, or null when no timing is recorded. */ medianHours: number | null };
export type LaunchFunnel = { days: number; shops: number; steps: FunnelStep[]; worstStep: { id: FunnelStepId; label: string; lost: number } | null };

/** Seconds since 1970 (UTC), or true for a step with no timestamp. */
type Row = Record<FunnelStepId, number | string | boolean | null>;

/** Some tables keep timestamps with a time zone and some without (meaning UTC); this reads both the same way. */
const epoch = (column: string) => `EXTRACT(EPOCH FROM (${column} AT TIME ZONE 'UTC'))`;

const tableExists = async (sql: SqlExecutor, name: string) =>
  Boolean((await sql.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [`public."${name}"`])).rows[0]?.t);

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round((sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2) * 10) / 10;
}

export async function launchFunnel(sql: SqlExecutor, days = 90, now = new Date()): Promise<LaunchFunnel> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const has = Object.fromEntries(await Promise.all(["StoreBrandKit", "StripeConnectedAccount", "StorefrontPublication", "StorefrontWorkspace", "Order"].map(async (name) => [name, await tableExists(sql, name)])));
  const when = (table: string, expression: string) => has[table] ? `(${expression})` : "NULL";
  const samples = (await sql.query<{ c: string | null }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'Product' AND column_name = 'sampleOf'`)).rows.length > 0;
  const result = await sql.query<Row>(
    `SELECT ${epoch(`s."createdAt"`)} AS "created",
       ${when("StorefrontWorkspace", `SELECT ${epoch(`MIN(w."updatedAt")`)} FROM "StorefrontWorkspace" w WHERE w."storeId" = s."id" AND w."starterPackId" IS NOT NULL`)} AS "design",
       (SELECT ${epoch(`MIN(p."createdAt")`)} FROM "Product" p WHERE p."storeId" = s."id" ${samples ? `AND p."sampleOf" IS NULL` : ""}) AS "product",
       ${when("StoreBrandKit", `SELECT ${epoch(`MIN(b."updatedAt")`)} FROM "StoreBrandKit" b WHERE b."storeId" = s."id"`)} AS "personalised",
       ${when("StripeConnectedAccount", `SELECT TRUE FROM "StripeConnectedAccount" a WHERE a."storeId" = s."id" AND a."isCurrent" AND a."cardPaymentsStatus" = 'active' LIMIT 1`)} AS "payments",
       ${when("StorefrontPublication", `SELECT ${epoch(`MIN(x."publishedAt")`)} FROM "StorefrontPublication" x WHERE x."storeId" = s."id"`)} AS "live",
       ${when("Order", `SELECT ${epoch(`MIN(o."createdAt")`)} FROM "Order" o WHERE o."storeId" = s."id" AND o."status" <> 'CANCELLED'`)} AS "order"
     FROM "Store" s WHERE s."archivedAt" IS NULL AND ${epoch(`s."createdAt"`)} >= $1`, [since.getTime() / 1000]);
  const rows = result.rows;
  const hours = (row: Row, id: FunnelStepId) => {
    const at = row[id], created = row.created;
    if (!at || typeof at === "boolean" || !created) return null;
    return Math.max(0, (Number(at) - Number(created)) / 3600);
  };
  const steps: FunnelStep[] = FUNNEL_STEPS.map(({ id, label }) => {
    const reached = rows.filter((row) => Boolean(row[id]));
    const timed = reached.map((row) => hours(row, id)).filter((value): value is number => value !== null);
    return { id, label, shops: reached.length, share: rows.length ? Math.round((reached.length / rows.length) * 1000) / 1000 : 0, medianHours: median(timed) };
  });
  let worst: LaunchFunnel["worstStep"] = null;
  for (let index = 1; index < steps.length; index += 1) {
    const lost = steps[index - 1]!.shops - steps[index]!.shops;
    if (lost > (worst?.lost ?? 0)) worst = { id: steps[index]!.id, label: steps[index]!.label, lost };
  }
  return { days, shops: rows.length, steps, worstStep: worst };
}
