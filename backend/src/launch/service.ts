import { isDeepStrictEqual } from "node:util";
import { ApiError } from "../http/errors.js";
import { STARTER_PAGES, starterPageContent } from "../storefront/starter/page-copy.js";
import { getStarterPack, isStarterPackId } from "@jelly/storefront-themes";
import { unchangedStarterOffers } from "./starter-offers.js";
import { automaticPageContent, type ShopFacts } from "./automatic-pages.js";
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
  /** Tells the owner their shop is open, the first time it goes live. */
  announceLive?(storeId: string): Promise<void>;
}

export type LaunchState = "setting-up" | "ready" | "live";
export interface LaunchStatus { state: LaunchState; launchedAt: string | null; checks: LaunchCheck[]; ready: boolean }
export interface GoLiveResult { state: "live"; launchedAt: string; pagesPublished: number; /** Starter pages still holding the placeholder text, left as drafts. */ pagesToWrite: string[]; samplesArchived: number; passwordSwitchedOff: boolean }

const STARTER_PAGE_HANDLES: readonly string[] = STARTER_PAGES.map((page) => page.handle);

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

  private async sampleCount(storeId: string): Promise<{ real: number; samples: number; digitalOnly?: boolean }> {
    try {
      const { rows } = await this.ports.sql.query<{ real: number; samples: number; digitalOnly: boolean }>(
        `SELECT COUNT(*) FILTER (WHERE "sampleOf" IS NULL)::int AS real, COUNT(*) FILTER (WHERE "sampleOf" IS NOT NULL)::int AS samples,
          bool_and(COALESCE(to_jsonb(p)->>'fulfillmentType', 'PHYSICAL') = 'DIGITAL') FILTER (WHERE "sampleOf" IS NULL) AS "digitalOnly"
         FROM "Product" p WHERE "storeId" = $1 AND "status" = 'ACTIVE'`, [storeId]);
      return { real: rows[0]?.real ?? 0, samples: rows[0]?.samples ?? 0, digitalOnly: rows[0]?.digitalOnly === true };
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

  /** Offer lines from the installed design that the draft still says word for word. Any failure means no warning, never a blocked launch. */
  private async starterOffers(storeId: string): Promise<string[]> {
    try {
      const workspace = await this.ports.sql.query<{ starterPackId: string | null; starterPackVersion: string | null }>(`SELECT "starterPackId", "starterPackVersion" FROM "StorefrontWorkspace" WHERE "storeId" = $1`, [storeId]);
      const id = workspace.rows[0]?.starterPackId;
      if (!id || !isStarterPackId(id)) return [];
      const templates = await this.ports.sql.query<{ layout: unknown }>(`SELECT "layout" FROM "StorefrontTemplate" WHERE "storeId" = $1 AND "handle" = 'default'`, [storeId]);
      const sections = await this.ports.sql.query<{ section: unknown }>(`SELECT "section" FROM "GlobalSection" WHERE "storeId" = $1`, [storeId]);
      const draft = [templates.rows.map((row) => row.layout), sections.rows.map((row) => row.section)];
      return unchangedStarterOffers(getStarterPack(id, workspace.rows[0]?.starterPackVersion ?? undefined), draft);
    } catch { return []; }
  }

  async status(storeId: string): Promise<LaunchStatus> {
    const [setup, plan, products, record] = await Promise.all([this.ports.setup(storeId), this.ports.canTrade(storeId), this.sampleCount(storeId), this.record(storeId)]);
    const starterOffers = await this.starterOffers(storeId);
    const facts: LaunchFacts = { ...setup, plan, realProducts: products.real, sampleProducts: products.samples, starterOffers };
    const checks = launchChecks(facts).filter(check => !products.digitalOnly || check.id !== "shipping");
    // The offers check is advice about wording, so it never holds the shop back from "ready".
    const ready = checks.filter((check) => check.id !== "offers").every((check) => check.done);
    return { state: record.state === "live" ? "live" : ready ? "ready" : "setting-up", launchedAt: record.launchedAt, checks, ready };
  }

  async goLive(storeId: string, actorUserId: string, input: { samples?: "archive" | "keep" }): Promise<GoLiveResult> {
    const status = await this.status(storeId);
    const samples = status.checks.find((check) => check.id === "samples");
    if (samples && !samples.done && !input.samples) {
      throw new ApiError(409, "LAUNCH_SAMPLES_ON_SALE", "Some sample products are still for sale. Choose to take them off sale, or say you want to keep them because they are real.");
    }

    const { publish: pages, toWrite } = await this.draftPages(storeId);
    for (const id of pages) await this.ports.publishPage(storeId, id);

    const generation = await this.generation(storeId);
    const published = await this.ports.publishDesign(storeId, generation, `go-live-${generation}`, actorUserId);
    if (!published.ok) {
      const first = (published.diagnostics ?? [])[0] as { message?: string } | undefined;
      throw new ApiError(422, "LAUNCH_PUBLISH_FAILED", first?.message ? `Your design can't be published yet: ${first.message}` : "Your design can't be published yet. Open the designer to see what needs fixing.");
    }

    const archived = input.samples === "keep" ? { products: 0, reviews: 0 } : await this.ports.archiveSamples(storeId);
    await this.ports.switchOffPassword(storeId);
    const { launchedAt, first } = await this.markLive(storeId);
    // The shop is already open: a failed email must never make Go live look like it failed.
    if (first && status.state !== "live") await this.ports.announceLive?.(storeId).catch(() => undefined);
    return { state: "live", launchedAt, pagesPublished: pages.length, pagesToWrite: toWrite, samplesArchived: archived.products, passwordSwitchedOff: true };
  }

  /**
   * Draft pages to publish: sample pages, and the starter information pages once the owner has written them. A starter
   * page still holding the placeholder prompts ("Add your usual dispatch times here") stays a draft, so shoppers never
   * read instructions meant for the owner; those handles are returned so the owner can be told.
   */
  private async draftPages(storeId: string): Promise<{ publish: string[]; toWrite: string[] }> {
    const query = (withSamples: boolean) => this.ports.sql.query<{ id: string; handle: string; content: unknown; sample: boolean }>(
      `SELECT "id", "handle", "content", ${withSamples ? `("sampleOf" IS NOT NULL)` : "FALSE"} AS "sample" FROM "StorePage"
       WHERE "storeId" = $1 AND "status" = 'DRAFT' AND "archivedAt" IS NULL AND "scheduledAt" IS NULL
         AND ("handle" = ANY($2::text[])${withSamples ? ` OR "sampleOf" IS NOT NULL` : ""})`, [storeId, STARTER_PAGE_HANDLES]);
    let rows;
    try {
      rows = (await query(true)).rows;
    } catch (error) {
      if (!missingColumn(error)) throw error;
      rows = (await query(false)).rows;
    }
    const publish: string[] = [], toWrite: string[] = [];
    let facts: ShopFacts | null | undefined;
    for (const row of rows) {
      const placeholder = !row.sample && isDeepStrictEqual(typeof row.content === "string" ? JSON.parse(row.content) : row.content, starterPageContent(row.handle));
      if (!placeholder) { publish.push(row.id); continue; }
      // The privacy policy and contact page can be written from the shop's own details (Shopify does the same).
      facts = facts === undefined ? await this.shopFacts(storeId) : facts;
      const automatic = facts ? automaticPageContent(row.handle, facts) : null;
      if (!automatic) { toWrite.push(row.handle); continue; }
      await this.ports.sql.query(`UPDATE "StorePage" SET "content" = $3::jsonb, "updatedAt" = NOW() WHERE "storeId" = $1 AND "id" = $2`, [storeId, row.id, JSON.stringify(automatic)]);
      publish.push(row.id);
    }
    return { publish, toWrite };
  }

  /** The shop's name, country, contact email and business address, for its automatic pages. */
  private async shopFacts(storeId: string): Promise<ShopFacts | null> {
    const { rows } = await this.ports.sql.query<{ name: string; country: string; contactEmail: string | null }>(
      `SELECT s."name", s."country", ss."contactEmail" FROM "Store" s LEFT JOIN "StoreSettings" ss ON ss."storeId" = s."id" WHERE s."id" = $1`, [storeId]);
    if (!rows[0]) return null;
    let address: string[] = [];
    try {
      const saved = await this.ports.sql.query<{ address: Record<string, unknown> | null }>(`SELECT "document"->'business'->'address' AS "address" FROM "StorePreferences" WHERE "storeId" = $1`, [storeId]);
      const parts = saved.rows[0]?.address ?? {};
      const line = (key: string) => typeof parts[key] === "string" ? (parts[key] as string).trim() : "";
      address = [line("line1"), line("line2"), [line("city"), line("region")].filter(Boolean).join(", "), line("postalCode")].filter(Boolean);
    } catch {
      // Before the store preferences table exists there is no saved address.
    }
    const email = rows[0].contactEmail?.trim();
    return { name: rows[0].name, country: rows[0].country, contactEmail: email || null, address };
  }

  private async generation(storeId: string): Promise<number> {
    const { rows } = await this.ports.sql.query<{ generation: number }>(`SELECT "generation" FROM "StorefrontWorkspace" WHERE "storeId" = $1`, [storeId]);
    if (!rows[0]) throw new ApiError(422, "LAUNCH_NO_DESIGN", "This shop has no design yet. Choose one in the designer first.");
    return Number(rows[0].generation);
  }

  /** Records the launch. `first` is true for the one call that set the launch time. */
  private async markLive(storeId: string): Promise<{ launchedAt: string; first: boolean }> {
    try {
      const { rows } = await this.ports.sql.query<{ launchedAt: Date; first: boolean }>(
        `UPDATE "Store" s SET "launchState" = 'live', "launchedAt" = COALESCE(s."launchedAt", NOW())
         FROM (SELECT "id", "launchedAt" IS NULL AS first FROM "Store" WHERE "id" = $1 FOR UPDATE) before
         WHERE s."id" = before."id" RETURNING s."launchedAt", before.first`, [storeId]);
      return { launchedAt: new Date(rows[0]!.launchedAt).toISOString(), first: rows[0]!.first };
    } catch (error) {
      if (!missingColumn(error)) throw error;
      return { launchedAt: new Date().toISOString(), first: false };
    }
  }
}
