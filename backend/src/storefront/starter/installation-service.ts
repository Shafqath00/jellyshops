import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { COMPLETE_STARTER_PACK_IDS, type StarterMenuItem, type V4StarterPack } from "@jelly/storefront-registry";
import type { SectionNode } from "@jelly/storefront-schema";
import type { CommerceDatabase, SqlExecutor } from "../../commerce/repository.js";
import { ApiError } from "../../http/errors.js";
import { currentLayoutRevision, getStarterPack, isStarterPackId, resolveTheme, validateStarterPack, withGroupsInTemplates, withPlaceholderImages } from "@jelly/storefront-themes";
import { hasSectionGroupsColumn } from "../section-groups/service.js";
import { STARTER_PAGES, starterPageContent } from "./page-copy.js";
import { RETIRED_TEMPLATE_HANDLE_PREFIX } from "../workspace/repositories/template-repository.js";

export class StarterInstallationConflictError extends ApiError {
  constructor(message = "A starter can only be installed into an empty storefront workspace.") {
    super(409, "STARTER_INSTALL_CONFLICT", message);
  }
}

class StorefrontNotFoundError extends ApiError {
  constructor() { super(404, "STOREFRONT_NOT_FOUND", "Storefront was not found"); }
}

export interface StarterInstallationResult {
  storeId: string;
  starterPackId: string;
  starterPackVersion: string;
  generation: number;
  installed: boolean;
}

function toDatabaseType(type: string): string {
  return type.replaceAll("-", "_").toUpperCase();
}

function rekeyBlocks(blocks: SectionNode["blocks"], prefix: string): SectionNode["blocks"] {
  return blocks.map((block) => ({ ...block, id: `${prefix}:${block.id}`, ...(block.blocks ? { blocks: rekeyBlocks(block.blocks, prefix) } : {}) }));
}

function rekeySection(section: SectionNode, prefix: string): SectionNode {
  return { ...section, id: `${prefix}:${String(section.id)}`, blocks: rekeyBlocks(section.blocks, prefix) };
}

function rekeyMenuItems(items: StarterMenuItem[], prefix: string): StarterMenuItem[] {
  return items.map((item) => ({
    ...item,
    id: `${prefix}:${item.id}`,
    children: rekeyMenuItems(item.children, prefix),
  }));
}

function rekeyLayout(
  layout: V4StarterPack["templates"][number]["layout"],
  prefix: string,
  globalSectionIds: Map<string, string>,
): V4StarterPack["templates"][number]["layout"] {
  return { sections: layout.sections.map((placement) => placement.kind === "global"
    ? { ...placement, globalSectionId: globalSectionIds.get(placement.globalSectionId) ?? placement.globalSectionId }
    : { ...placement, section: rekeySection(placement.section, prefix) }) };
}

async function hasExistingWorkspaceState(sql: SqlExecutor, storeId: string): Promise<boolean> {
  const result = await sql.query<{ hasState: boolean }>(
    `SELECT (
       EXISTS (SELECT 1 FROM "StorefrontTemplate" WHERE "storeId" = $1)
       OR EXISTS (SELECT 1 FROM "GlobalSection" WHERE "storeId" = $1)
       OR EXISTS (SELECT 1 FROM "NavigationMenu" WHERE "storeId" = $1)
       OR EXISTS (SELECT 1 FROM "ThemeConfiguration" WHERE "storeId" = $1)
       OR EXISTS (SELECT 1 FROM "StorefrontTemplateAssignment" WHERE "storeId" = $1)
     ) AS "hasState"`,
    [storeId],
  );
  return result.rows[0]?.hasState === true;
}

/**
 * Whether the database has the layout revision column (migration 20261112000000). Until it is applied,
 * installs work as before and the revision is recognised from the draft later.
 */
export async function hasLayoutRevisionColumn(sql: SqlExecutor): Promise<boolean> {
  const result = await sql.query<{ present: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'StorefrontWorkspace' AND column_name = 'layoutRevision') AS "present"`,
  );
  return result.rows[0]?.present === true;
}

export class StorefrontStarterInstallationService {
  constructor(
    private readonly database: CommerceDatabase,
    private readonly id: () => string = randomUUID,
  ) {}

  /** `artifactId` is the uploaded theme version the draft uses (null for the built-in themes). */
  async install(storeId: string, starterPackId: string, options?: { replaceDraft: boolean; expectedGeneration: number }, artifactId: string | null = null, themeVersion?: string): Promise<StarterInstallationResult> {
    if (!isStarterPackId(starterPackId)) {
      throw new RangeError("Unknown V4 starter pack");
    }
    // A fresh store starts with placeholder drawings for every photo; the design's own photography stays in the preview.
    const starter = withPlaceholderImages(getStarterPack(starterPackId, themeVersion));
    const issues = validateStarterPack(starter);
    if (issues.length) throw new Error(`Invalid V4 starter pack: ${issues.map(({ message }) => message).join("; ")}`);

    return this.database.transaction(async (sql) => {
      // A database without the section groups column keeps the header and footer inside every template.
      const groupsAvailable = await hasSectionGroupsColumn(sql);
      const pack = groupsAvailable ? starter : withGroupsInTemplates(starter);
      const store = await sql.query<{ id: string }>(`SELECT "id" FROM "Store" WHERE "id" = $1 FOR UPDATE`, [storeId]);
      if (!store.rows[0]) throw new StorefrontNotFoundError();

      await sql.query(
        `INSERT INTO "StorefrontWorkspace" ("storeId", "generation", "updatedAt") VALUES ($1, 0, CURRENT_TIMESTAMP) ON CONFLICT ("storeId") DO NOTHING`,
        [storeId],
      );
      const workspace = await sql.query<{ generation: number; starterPackId: string | null; starterPackVersion: string | null }>(
        `SELECT "generation", "starterPackId", "starterPackVersion" FROM "StorefrontWorkspace" WHERE "storeId" = $1 FOR UPDATE`,
        [storeId],
      );
      const current = workspace.rows[0];
      if (options && Number(current?.generation ?? 0) !== options.expectedGeneration) throw new StarterInstallationConflictError("The draft changed. Reload before replacing it.");
      if ((COMPLETE_STARTER_PACK_IDS as readonly string[]).includes(pack.id)) {
        const collisions = await sql.query<{ handle: string; content: unknown }>('SELECT "handle", "content" FROM "StorePage" WHERE "storeId"=$1 AND "handle"=ANY($2::text[])', [storeId, ["account", "wishlist", "checkout", "order", "search", "cart", "collections", "products", "shop", "contact", "newsletter"]]);
        // A page an earlier install seeded itself (still holding the starter's own placeholder text) is not a conflict.
        const ownStarterPage = (row: { handle: string; content: unknown }) => STARTER_PAGES.some((page) => page.handle === row.handle)
          && isDeepStrictEqual(typeof row.content === "string" ? JSON.parse(row.content) : row.content, JSON.parse(JSON.stringify(starterPageContent(row.handle))));
        const conflicts = collisions.rows.filter((row) => !ownStarterPage(row));
        if (conflicts.length) throw new StarterInstallationConflictError(`Rename conflicting content paths before installing: ${conflicts.map((row) => row.handle).join(", ")}.`);
      }
      if (!options?.replaceDraft && current?.starterPackId === pack.id && current.starterPackVersion === pack.version) {
        return { storeId, starterPackId: pack.id, starterPackVersion: pack.version, generation: Number(current.generation), installed: false };
      }
      const hasState = current?.starterPackId || await hasExistingWorkspaceState(sql, storeId);
      if (hasState && !options?.replaceDraft) throw new StarterInstallationConflictError();

      const installationId = this.id();
      if (hasState) {
        // Retain old templates and shared sections so saved drafts remain inspectable.
        // Publications contain immutable snapshots and are never modified here.
        await sql.query('DELETE FROM "StorefrontTemplateAssignment" WHERE "storeId"=$1', [storeId]);
        await sql.query(`UPDATE "StorefrontTemplate" SET "handle"=$3 || substr(md5("id" || $2),1,24), "revision"="revision"+1 WHERE "storeId"=$1 AND "handle"='default'`, [storeId, installationId, RETIRED_TEMPLATE_HANDLE_PREFIX]);
        await sql.query(`UPDATE "NavigationMenu" SET "handle"='previous-' || substr(md5("id" || $2),1,24), "revision"="revision"+1 WHERE "storeId"=$1`, [storeId, installationId]);
      }
      const installedGlobalIds = new Map<string, string>();
      for (const global of pack.globalSections) installedGlobalIds.set(global.section.id, `${installationId}:${global.section.id}`);
      const installedTemplateIds = new Map(pack.templates.map((template) => [template.key, `${installationId}:${template.key}`]));
      const now = new Date();

      for (const global of pack.globalSections) {
        const sectionId = installedGlobalIds.get(global.section.id)!;
        await sql.query(
          `INSERT INTO "GlobalSection" ("id", "storeId", "revision", "name", "section", "createdAt", "updatedAt") VALUES ($1, $2, 0, $3, $4::jsonb, $5, $5)`,
          [sectionId, storeId, global.name, JSON.stringify(rekeySection(global.section, installationId)), now],
        );
      }

      for (const template of pack.templates) {
        await sql.query(
          `INSERT INTO "StorefrontTemplate" ("id", "storeId", "revision", "type", "handle", "name", "layout", "createdAt", "updatedAt") VALUES ($1, $2, 0, $3::"StorefrontTemplateType", $4, $5, $6::jsonb, $7, $7)`,
          [installedTemplateIds.get(template.key), storeId, toDatabaseType(template.type), template.handle, template.name, JSON.stringify(rekeyLayout(template.layout, installationId, installedGlobalIds)), now],
        );
      }

      for (const menu of pack.menus) {
        await sql.query(
          `INSERT INTO "NavigationMenu" ("id", "storeId", "revision", "name", "handle", "items", "createdAt", "updatedAt") VALUES ($1, $2, 0, $3, $4, $5::jsonb, $6, $6)`,
          [`${installationId}:${menu.key}`, storeId, menu.name, menu.handle, JSON.stringify(rekeyMenuItems(menu.items, installationId)), now],
        );
      }

      await sql.query(
        `INSERT INTO "ThemeConfiguration" ("storeId", "revision", "themeId", "themeVersion", "settings", "draftArtifactId", "updatedAt") VALUES ($1, 0, $2, $3, $4::jsonb, $6, $5)
         ON CONFLICT ("storeId") DO UPDATE SET "revision"="ThemeConfiguration"."revision"+1,"themeId"=EXCLUDED."themeId","themeVersion"=EXCLUDED."themeVersion","settings"=EXCLUDED."settings","draftArtifactId"=EXCLUDED."draftArtifactId","updatedAt"=EXCLUDED."updatedAt"`,
        // Published stores pin the theme's own version; the starter pack's version is tracked on the workspace.
        [storeId, pack.theme.themeId, resolveTheme(pack.theme.themeId, pack.theme.settings, themeVersion).version, JSON.stringify(pack.theme.settings), now, artifactId],
      );
      // Every design gets the same draft information pages (About, FAQ, shipping, returns, privacy, terms), so a shop's footer links have a page to write.
      {
        for (const page of STARTER_PAGES) {
          await sql.query(`INSERT INTO "StorePage" ("id","storeId","title","handle","content","featuredMediaId","status","publishedAt","seoTitle","seoDescription","socialMediaId","noindex","canonicalOverride","createdAt","updatedAt")
            SELECT $1,$2,$3,$4,$5::jsonb,NULL,'DRAFT',NULL,NULL,NULL,NULL,TRUE,NULL,$6,$6
            WHERE NOT EXISTS (SELECT 1 FROM "StorePage" WHERE "storeId"=$2 AND "handle"=$4)`, [`${installationId}:page:${page.handle}`, storeId, page.title, page.handle, JSON.stringify(starterPageContent(page.handle)), now]);
        }
      }
      const updatedWorkspace = await sql.query<{ generation: number }>(
        `UPDATE "StorefrontWorkspace" SET "generation" = "generation" + 1, "starterPackId" = $2, "starterPackVersion" = $3, "updatedAt" = $4 WHERE "storeId" = $1 RETURNING "generation"`,
        [storeId, pack.id, pack.version, now],
      );
      // The design's header, footer and overlay groups; a design without them clears the groups of the design it replaces.
      if (groupsAvailable) {
        const installed = (ids: string[]) => ids.map((id) => installedGlobalIds.get(id)!);
        const groups = pack.sectionGroups && { header: installed(pack.sectionGroups.header), footer: installed(pack.sectionGroups.footer), overlay: installed(pack.sectionGroups.overlay) };
        await sql.query(`UPDATE "StorefrontWorkspace" SET "sectionGroups" = $2::jsonb WHERE "storeId" = $1`, [storeId, groups ? JSON.stringify(groups) : null]);
      }
      // The starter layout this draft is built from: a later layout upgrade starts from here.
      if (await hasLayoutRevisionColumn(sql)) await sql.query(`UPDATE "StorefrontWorkspace" SET "layoutRevision" = $2 WHERE "storeId" = $1`, [storeId, currentLayoutRevision(pack.theme.themeId)]);
      return { storeId, starterPackId: pack.id, starterPackVersion: pack.version, generation: Number(updatedWorkspace.rows[0]?.generation ?? 1), installed: true };
    });
  }
}
