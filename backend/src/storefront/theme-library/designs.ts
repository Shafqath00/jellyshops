import { randomUUID } from "node:crypto";
import type { CommerceDatabase, SqlExecutor } from "../../commerce/repository.js";
import { ApiError } from "../../http/errors.js";

// Order matters for the composite template foreign key. The catalog, content records,
// assets and published snapshots are store resources shared by every design.
const tables = ["ThemeConfiguration", "NavigationMenu", "GlobalSection", "SectionPreset", "StorefrontTemplate", "StorefrontTemplateAssignment"] as const;
type Table = typeof tables[number];
type Row = { storeId: string; revision: number; [key: string]: unknown };
type Workspace = { generation: number; sectionGroups: unknown; layoutRevision: number | null; designName: string | null; starterPackId: string | null; starterPackVersion: string | null };
type Snapshot = Pick<Workspace, "sectionGroups" | "layoutRevision"> & Partial<Pick<Workspace, "starterPackId" | "starterPackVersion">> & { version: 1; data: Record<Table, Row[]> };
const ORIGINAL = "Original design";

function sameName(a: string, b: string) { return a.trim().toLowerCase() === b.trim().toLowerCase(); }

async function lock(sql: SqlExecutor, storeId: string, expected: number) {
  const state = (await sql.query<Workspace>('SELECT "generation", "sectionGroups", "layoutRevision", "designName", "starterPackId", "starterPackVersion" FROM "StorefrontWorkspace" WHERE "storeId"=$1 FOR UPDATE', [storeId])).rows[0];
  if (!state || state.generation !== expected) throw new ApiError(409, "DESIGN_CHANGED", "Your draft changed. Refresh the editor before trying again.");
  return state;
}

async function capture(sql: SqlExecutor, storeId: string, state: Workspace): Promise<Snapshot> {
  const data = {} as Record<Table, Row[]>;
  for (const table of tables) {
    data[table] = (await sql.query<Row>(`SELECT * FROM "${table}" WHERE "storeId"=$1`, [storeId])).rows;
  }
  if (!data.ThemeConfiguration.length || !data.StorefrontTemplate.length) throw new ApiError(409, "DESIGN_EMPTY", "Set up a theme first.");
  return { version: 1, data, sectionGroups: state.sectionGroups, layoutRevision: state.layoutRevision, starterPackId: state.starterPackId, starterPackVersion: state.starterPackVersion };
}

export class DesignService {
  constructor(private readonly db: CommerceDatabase) {}

  list(storeId: string) {
    return this.db.transaction(async sql => {
      const active = (await sql.query('SELECT "designName" FROM "StorefrontWorkspace" WHERE "storeId"=$1', [storeId])).rows[0];
      const designs = (await sql.query(`SELECT "id","name","updatedAt", "snapshot"#>>'{data,ThemeConfiguration,0,themeId}' AS "themeId",
        jsonb_array_length("snapshot"#>'{data,StorefrontTemplate}') AS "templateCount"
        FROM "StorefrontDesign" WHERE "storeId"=$1 ORDER BY "updatedAt" DESC`, [storeId])).rows;
      return { activeName: active?.designName ?? ORIGINAL, designs };
    });
  }

  duplicate(storeId: string, name: string, generation: number) {
    return this.db.transaction(async sql => {
      const state = await lock(sql, storeId, generation);
      const existing = (await sql.query<{name: string}>('SELECT "name" FROM "StorefrontDesign" WHERE "storeId"=$1', [storeId])).rows;
      if (existing.length >= 20) throw new ApiError(409, "DESIGN_LIMIT", "You can keep up to 20 design copies.");
      if ([state.designName ?? ORIGINAL, ...existing.map(row => row.name)].some(value => sameName(value, name))) throw new ApiError(409, "DESIGN_NAME", "Choose a different design name.");
      const snapshot = await capture(sql, storeId, state);
      const id = randomUUID();
      await sql.query('INSERT INTO "StorefrontDesign" ("id","storeId","name","snapshot") VALUES ($1,$2,$3,$4::jsonb)', [id, storeId, name, JSON.stringify(snapshot)]);
      return { id };
    });
  }

  // A swap keeps both revisions. IDs stay local to the graph so embedded menu,
  // translation, global-section and resource references survive a round trip.
  open(storeId: string, id: string, generation: number) {
    return this.db.transaction(async sql => {
      const state = await lock(sql, storeId, generation);
      const saved = (await sql.query<{name:string; snapshot:Snapshot}>('SELECT "name","snapshot" FROM "StorefrontDesign" WHERE "storeId"=$1 AND "id"=$2 FOR UPDATE', [storeId,id])).rows[0];
      if (!saved) throw new ApiError(404, "DESIGN_MISSING", "That copy is no longer available.");
      const next = saved.snapshot;
      if (next.version !== 1 || !next.data.ThemeConfiguration.length || !next.data.StorefrontTemplate.length ||
          tables.some(table => !Array.isArray(next.data[table]) || next.data[table].some(row => row.storeId !== storeId))) {
        throw new ApiError(409, "DESIGN_INVALID", "This copy cannot be opened.");
      }
      const current = await capture(sql, storeId, state);
      const previousId = randomUUID();
      await sql.query('UPDATE "StorefrontDesign" SET "id"=$3,"name"=$4,"snapshot"=$5::jsonb,"updatedAt"=now() WHERE "storeId"=$1 AND "id"=$2', [storeId,id,previousId,state.designName ?? ORIGINAL,JSON.stringify(current)]);
      for (const table of [...tables].reverse()) await sql.query(`DELETE FROM "${table}" WHERE "storeId"=$1`, [storeId]);
      for (const table of tables) {
        if (!next.data[table].length) continue;
        // Reject stale saves from tabs still editing either earlier draft.
        const revision = [...current.data[table], ...next.data[table]].reduce((max,row) => Math.max(max,row.revision), generation) + 1;
        const rows = next.data[table].map(row => ({ ...row, revision, updatedAt: new Date().toISOString() }));
        await sql.query(`INSERT INTO "${table}" SELECT * FROM jsonb_populate_recordset(NULL::"${table}", $1::jsonb)`, [JSON.stringify(rows)]);
      }
      await sql.query(`UPDATE "StorefrontWorkspace" SET "generation"="generation"+1,"updatedAt"=now(),"designName"=$2,"sectionGroups"=$3::jsonb,"layoutRevision"=$4,
        "starterPackId"=COALESCE($5,"starterPackId"),"starterPackVersion"=COALESCE($6,"starterPackVersion") WHERE "storeId"=$1`,
        [storeId,saved.name,next.sectionGroups == null ? null : JSON.stringify(next.sectionGroups),next.layoutRevision,next.starterPackId ?? null,next.starterPackVersion ?? null]);
      return { generation: generation + 1, previousId };
    });
  }

  /** Renames a stored copy, or the design open in the editor when `id` is "active". */
  rename(storeId: string, id: string, name: string) {
    return this.db.transaction(async sql => {
      const active = (await sql.query<{ designName: string | null }>('SELECT "designName" FROM "StorefrontWorkspace" WHERE "storeId"=$1 FOR UPDATE', [storeId])).rows[0];
      if (!active) throw new ApiError(404, "DESIGN_MISSING", "Set up a theme first.");
      const others = (await sql.query<{ id: string; name: string }>('SELECT "id","name" FROM "StorefrontDesign" WHERE "storeId"=$1', [storeId])).rows;
      if (id !== "active" && !others.some(row => row.id === id)) throw new ApiError(404, "DESIGN_MISSING", "That copy is no longer available.");
      const taken = [...(id === "active" ? [] : [active.designName ?? ORIGINAL]), ...others.filter(row => row.id !== id).map(row => row.name)];
      if (taken.some(value => sameName(value, name))) throw new ApiError(409, "DESIGN_NAME", "Choose a different design name.");
      if (id === "active") await sql.query('UPDATE "StorefrontWorkspace" SET "designName"=$2 WHERE "storeId"=$1', [storeId, name]);
      else await sql.query('UPDATE "StorefrontDesign" SET "name"=$3 WHERE "storeId"=$1 AND "id"=$2', [storeId, id, name]);
      return { name };
    });
  }

  /** Deletes a stored copy. The design open in the editor can never be deleted. */
  remove(storeId: string, id: string) {
    return this.db.transaction(async sql => {
      const result = await sql.query('DELETE FROM "StorefrontDesign" WHERE "storeId"=$1 AND "id"=$2 RETURNING "id"', [storeId, id]);
      if (!result.rows.length) throw new ApiError(404, "DESIGN_MISSING", "That copy is no longer available.");
      return { removed: true };
    });
  }
}
