import {
  readBrandKit, slotFilled, validateBrandKit, valueSuitsSlot,
  type BrandKitDocument, type BrandKitProblem, type KitDefinition,
} from "@jelly/storefront-schema";
import { getKit } from "@jelly/storefront-themes/kit";
import type { CommerceDatabase, SqlExecutor } from "../commerce/repository.js";
import { ApiError } from "../http/errors.js";

export interface BrandKitActor { userId: string }

export interface StoredBrandKit {
  /** False until the migration has run; the admin then explains the brand kit isn't ready yet. */
  available: boolean;
  /** The store's current design, when it has one. */
  themeId: string | null;
  /** What that design asks for; null when the design has no kit. */
  kit: KitDefinition | null;
  document: BrandKitDocument;
  revision: number;
  /** Required slots still empty, as slot ids (empty when the design has no kit). */
  missing: string[];
}

async function tableReady(sql: SqlExecutor): Promise<boolean> {
  const result = await sql.query<{ table: string | null }>(`SELECT to_regclass('public."StoreBrandKit"')::text AS "table"`);
  return Boolean(result.rows[0]?.table);
}

/** The saved slot content of a store. Never fails: a missing table or row gives an empty kit. */
export async function readStoreBrandKit(sql: SqlExecutor, storeId: string): Promise<BrandKitDocument> {
  try {
    if (!await tableReady(sql)) return readBrandKit(null);
    const result = await sql.query<{ document: unknown }>(`SELECT "document" FROM "StoreBrandKit" WHERE "storeId" = $1`, [storeId]);
    return readBrandKit(result.rows[0]?.document);
  } catch {
    return readBrandKit(null);
  }
}

/**
 * The store's brand kit: what the current design asks for, what the merchant filled in, and saving it (strictly
 * checked, revision-guarded, photos confirmed to be this store's). Permissions are checked by the routes.
 */
export class BrandKitService {
  constructor(private readonly db: CommerceDatabase) {}

  async get(storeId: string): Promise<StoredBrandKit> {
    return this.db.transaction((sql) => this.read(sql, storeId));
  }

  private async read(sql: SqlExecutor, storeId: string, lock = false): Promise<StoredBrandKit & { exists: boolean }> {
    const theme = await sql.query<{ themeId: string }>(`SELECT "themeId" FROM "ThemeConfiguration" WHERE "storeId" = $1`, [storeId]).catch(() => ({ rows: [] as Array<{ themeId: string }> }));
    const themeId = theme.rows[0]?.themeId ?? null;
    const kit = themeId ? getKit(themeId) : null;
    if (!await tableReady(sql)) return { available: false, themeId, kit, document: readBrandKit(null), revision: 0, missing: [], exists: false };
    const result = await sql.query<{ document: unknown; revision: number }>(
      `SELECT "document", "revision" FROM "StoreBrandKit" WHERE "storeId" = $1${lock ? " FOR UPDATE" : ""}`, [storeId],
    );
    const row = result.rows[0];
    const document = readBrandKit(row?.document);
    const missing = kit ? kit.slots.filter((slot) => slot.required && !slotFilled(document.slots[slot.id])).map((slot) => slot.id) : [];
    return { available: true, themeId, kit, document, revision: row ? Number(row.revision) : 0, missing, exists: Boolean(row) };
  }

  async save(storeId: string, input: { revision: unknown; slots: unknown }, actor: BrandKitActor): Promise<StoredBrandKit> {
    if (typeof input.revision !== "number" || !Number.isInteger(input.revision) || input.revision < 0) {
      throw new ApiError(422, "BRAND_KIT_INVALID", "Reload the page and try again.");
    }
    const checked = validateBrandKit({ version: 1, slots: input.slots });
    if (!checked.ok) throw new ApiError(422, "BRAND_KIT_INVALID", "Some answers need fixing before they can be saved.", checked.problems);
    const document = checked.value;

    return this.db.transaction(async (sql) => {
      // Lock the store row first so two first-time saves can't both insert.
      const store = await sql.query(`SELECT "id" FROM "Store" WHERE "id" = $1 AND "archivedAt" IS NULL FOR UPDATE`, [storeId]);
      if (!store.rows[0]) throw new ApiError(404, "STORE_NOT_FOUND", "Store not found.");
      const current = await this.read(sql, storeId, true);
      if (!current.available) throw new ApiError(503, "BRAND_KIT_UNAVAILABLE", "Your brand kit isn't ready yet. Please try again later.");
      if (current.revision !== input.revision) {
        throw Object.assign(new ApiError(409, "BRAND_KIT_REVISION_CONFLICT", "This was changed in another window. Reload to see the latest before saving."), { currentRevision: current.revision });
      }
      const problems = await this.problems(sql, storeId, current.kit, document);
      if (problems.length) throw new ApiError(422, "BRAND_KIT_INVALID", "Some answers need fixing before they can be saved.", problems);
      if (JSON.stringify(sortKeys(current.document.slots)) === JSON.stringify(sortKeys(document.slots))) return stripExists(current);
      await sql.query(`
        INSERT INTO "StoreBrandKit" ("storeId", "document", "revision", "updatedAt", "updatedBy")
        VALUES ($1, $2::jsonb, $3, NOW(), $4)
        ON CONFLICT ("storeId") DO UPDATE SET "document" = EXCLUDED."document", "revision" = EXCLUDED."revision",
          "updatedAt" = EXCLUDED."updatedAt", "updatedBy" = EXCLUDED."updatedBy"
      `, [storeId, JSON.stringify(document), current.revision + 1, actor.userId]);
      return stripExists(await this.read(sql, storeId));
    });
  }

  /** Photos must be this store's files; values for the current design's slots must suit the slot. Other designs' slots are kept as given. */
  private async problems(sql: SqlExecutor, storeId: string, kit: KitDefinition | null, document: BrandKitDocument): Promise<BrandKitProblem[]> {
    const problems: BrandKitProblem[] = [];
    const slots = new Map((kit?.slots ?? []).map((slot) => [slot.id, slot]));
    for (const [id, value] of Object.entries(document.slots)) {
      const slot = slots.get(id);
      if (slot && !valueSuitsSlot(slot, value)) {
        problems.push({ path: id, message: slot.kind === "text" && slot.max ? `Keep this to ${slot.max} characters or fewer.` : slot.kind === "list" && slot.count ? `Add at most ${slot.count} entries.` : "That doesn't fit this question." });
        continue;
      }
      if (typeof value === "object" && !Array.isArray(value)) {
        const found = await sql.query(`SELECT 1 FROM "Media" WHERE "storeId" = $1 AND "id" = $2`, [storeId, value.mediaId]);
        if (!found.rows[0]) problems.push({ path: id, message: "That photo is no longer in your files. Choose another." });
      }
    }
    return problems;
  }
}

function stripExists({ exists: _exists, ...rest }: StoredBrandKit & { exists: boolean }): StoredBrandKit {
  return rest;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value as object).sort().map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]));
  return value;
}
