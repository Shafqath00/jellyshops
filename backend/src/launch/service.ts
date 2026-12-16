import { ApiError } from "../http/errors.js";
import { launchChecks, type LaunchCheck, type LaunchFacts } from "./checks.js";

export interface LaunchSql { query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }> }

export interface LaunchPorts {
  sql: LaunchSql;
  /** The admin summary's setup flags (payments, policies, business, shipping). */
  setup(storeId: string): Promise<{ payments: boolean; policies: boolean; business: boolean; shipping: boolean }>;
  /** Whether the plan lets the shop trade; true when billing is not tracked for it. */
  canTrade(storeId: string): Promise<boolean>;
  publishPage(storeId: string, pageId: string): Promise<unknown>;
  publishDesign(storeId: string, expectedGeneration: number, idempotencyKey: string, actorUserId: string): Promise<{ ok: boolean; diagnostics?: unknown[] }>;
  switchOffPassword(storeId: string): Promise<void>;
  archiveSamples(storeId: string): Promise<{ products: number; reviews: number }>;
}

export type LaunchState = "setting-up" | "ready" | "live";
export interface LaunchStatus { state: LaunchState; launchedAt: string | null; checks: LaunchCheck[]; ready: boolean }
export interface GoLiveResult { state: "live"; launchedAt: string; pagesPublished: number; samplesArchived: number; passwordSwitchedOff: boolean }

/** Pages the starter installs as drafts; Go live publishes them (together with any sample pages). */
const STARTER_PAGE_HANDLES = ["about", "faq", "privacy", "returns", "shipping", "terms"];

function missingColumn(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "42703";
}

/**
 * One list of launch checks and one Go live action. Go live runs its steps in the order that keeps a failure
 * harmless: pages first (nobody sees them while a password is on), then the design, then the steps that change
 * what shoppers can buy or see (samples off sale, password off), then the record. Every step can be repeated, so
 * pressing Go live again finishes what an earlier attempt did not.
 */
export class LaunchService {
  constructor(private readonly ports: LaunchPorts) {}

  private async sampleCount(storeId: string): Promise<{ real: number; samples: number }> {
    try {
      const { rows } = await this.ports.sql.query<{ real: number; samples: number }>(
        `SELECT COUNT(*) FILTER (WHERE "sampleOf" IS NULL)::int AS real, COUNT(*) FILTER (WHERE "sampleOf" IS NOT NULL)::int AS samples
         FROM "Product" WHERE "storeId" = $1 AND "status" = 'ACTIVE'`, [storeId]);
      return { real: rows[0]?.real ?? 0, samples: rows[0]?.samples ?? 0 };
    } catch (error) {
      // Before the sample-content migration every product is the shop's own.
      if (!missingColumn(error)) throw error;
      const { rows } = await this.ports.sql.query<{ real: number }>(`SELECT COUNT(*)::int AS real FROM "Product" WHERE "storeId" = $1 AND "status" = 'ACTIVE'`, [storeId]);
      return { real: rows[0]?.real ?? 0, samples: 0 };
    }
  }

  private async record(storeId: string): Promise<{ state: LaunchState; launchedAt: string | null }> {
    try {
      const { rows } = await this.ports.sql.query<{ launchState: LaunchState; launchedAt: Date | null }>(`SELECT "launchState", "launchedAt" FROM "Store" WHERE "id" = $1`, [storeId]);
      if (!rows[0]) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
      return { state: rows[0].launchState, launchedAt: rows[0].launchedAt ? new Date(rows[0].launchedAt).toISOString() : null };
    } catch (error) {
      if (!missingColumn(error)) throw error;
      const { rows } = await this.ports.sql.query<{ live: boolean }>(`SELECT ("currentPublicationId" IS NOT NULL) AS live FROM "Store" WHERE "id" = $1`, [storeId]);
      if (!rows[0]) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
      return { state: rows[0].live ? "live" : "setting-up", launchedAt: null };
    }
  }

  async status(storeId: string): Promise<LaunchStatus> {
    const [setup, plan, products, record] = await Promise.all([this.ports.setup(storeId), this.ports.canTrade(storeId), this.sampleCount(storeId), this.record(storeId)]);
    const facts: LaunchFacts = { ...setup, plan, realProducts: products.real, sampleProducts: products.samples };
    const checks = launchChecks(facts);
    const ready = checks.every((check) => check.done);
    return { state: record.state === "live" ? "live" : ready ? "ready" : "setting-up", launchedAt: record.launchedAt, checks, ready };
  }

  async goLive(storeId: string, actorUserId: string, input: { samples?: "archive" | "keep" }): Promise<GoLiveResult> {
    const status = await this.status(storeId);
    const samples = status.checks.find((check) => check.id === "samples");
    if (samples && !samples.done && !input.samples) {
      throw new ApiError(409, "LAUNCH_SAMPLES_ON_SALE", "Some sample products are still for sale. Choose to take them off sale, or say you want to keep them because they are real.");
    }

    const pages = await this.draftPages(storeId);
    for (const id of pages) await this.ports.publishPage(storeId, id);

    const generation = await this.generation(storeId);
    const published = await this.ports.publishDesign(storeId, generation, `go-live-${generation}`, actorUserId);
    if (!published.ok) {
      const first = (published.diagnostics ?? [])[0] as { message?: string } | undefined;
      throw new ApiError(422, "LAUNCH_PUBLISH_FAILED", first?.message ? `Your design can't be published yet: ${first.message}` : "Your design can't be published yet. Open the designer to see what needs fixing.");
    }

    const archived = input.samples === "keep" ? { products: 0, reviews: 0 } : await this.ports.archiveSamples(storeId);
    await this.ports.switchOffPassword(storeId);
    const launchedAt = await this.markLive(storeId);
    return { state: "live", launchedAt, pagesPublished: pages.length, samplesArchived: archived.products, passwordSwitchedOff: true };
  }

  private async draftPages(storeId: string): Promise<string[]> {
    const handles = STARTER_PAGE_HANDLES;
    const query = (withSamples: boolean) => this.ports.sql.query<{ id: string }>(
      `SELECT "id" FROM "StorePage" WHERE "storeId" = $1 AND "status" = 'DRAFT' AND "archivedAt" IS NULL AND "scheduledAt" IS NULL
         AND ("handle" = ANY($2::text[])${withSamples ? ` OR "sampleOf" IS NOT NULL` : ""})`, [storeId, handles]);
    try {
      return (await query(true)).rows.map((row) => row.id);
    } catch (error) {
      if (!missingColumn(error)) throw error;
      return (await query(false)).rows.map((row) => row.id);
    }
  }

  private async generation(storeId: string): Promise<number> {
    const { rows } = await this.ports.sql.query<{ generation: number }>(`SELECT "generation" FROM "StorefrontWorkspace" WHERE "storeId" = $1`, [storeId]);
    if (!rows[0]) throw new ApiError(422, "LAUNCH_NO_DESIGN", "This shop has no design yet. Choose one in the designer first.");
    return Number(rows[0].generation);
  }

  private async markLive(storeId: string): Promise<string> {
    try {
      const { rows } = await this.ports.sql.query<{ launchedAt: Date }>(
        `UPDATE "Store" SET "launchState" = 'live', "launchedAt" = COALESCE("launchedAt", NOW()) WHERE "id" = $1 RETURNING "launchedAt"`, [storeId]);
      return new Date(rows[0]!.launchedAt).toISOString();
    } catch (error) {
      if (!missingColumn(error)) throw error;
      return new Date().toISOString();
    }
  }
}
