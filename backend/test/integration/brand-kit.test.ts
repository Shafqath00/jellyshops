import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../src/http/errors.js";
import { BrandKitService, readStoreBrandKit } from "../../src/brand-kit/service.js";
import type { SqlExecutor } from "../../src/commerce/repository.js";
import { createPGliteDatabase, seedStore, type IntegrationDatabase } from "./pglite.js";

describe("brand kit service", () => {
  let database: IntegrationDatabase;
  let sql: SqlExecutor;
  let service: BrandKitService;
  const actor = { userId: "user-1" };

  beforeEach(async () => {
    database = await createPGliteDatabase();
    sql = { query: (text: string, values?: unknown[]) => database.query(text, values) as never };
    service = new BrandKitService({ transaction: (work) => work(sql) });
    await seedStore(database, "store-a", "store-a");
    await seedStore(database, "store-b", "store-b");
    await database.query(`INSERT INTO "ThemeConfiguration" ("storeId","themeId","settings","updatedAt") VALUES ('store-a','jelly-resthaven','{}',NOW())`);
    await database.query(`INSERT INTO "Media" ("id","storeId","type","storageKey","url","mimeType","byteSize","originalName") VALUES ('m-a','store-a','image','k1','/api/public/media/store-a/m-a','image/webp',1,'a.webp'), ('m-b','store-b','image','k2','/api/public/media/store-b/m-b','image/webp',1,'b.webp')`);
  });
  afterEach(async () => { await database.close(); });

  it("starts empty, with the design's slots and the required ones missing", async () => {
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ available: true, themeId: "jelly-resthaven", revision: 0, missing: ["tagline", "heroPhoto"] });
    expect(kit.kit?.slots.length).toBeGreaterThan(5);
    expect(await service.get("store-b")).toMatchObject({ themeId: null, kit: null, missing: [] });
  });

  it("gives the built-in Jelly Minimal design its own slots, with only the main line required", async () => {
    await database.query(`UPDATE "ThemeConfiguration" SET "themeId" = 'jelly-signature' WHERE "storeId" = 'store-a'`);
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ themeId: "jelly-signature", missing: ["tagline"] });
    expect(kit.kit?.slots.map((slot) => slot.id)).toEqual(["tagline", "intro", "heroPhoto", "storyTitle", "story", "storyPhoto"]);
  });

  it("gives Jelly Avenue its own slots, with only the main line required", async () => {
    await database.query(`UPDATE "ThemeConfiguration" SET "themeId" = 'jelly-avenue' WHERE "storeId" = 'store-a'`);
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ themeId: "jelly-avenue", missing: ["tagline"] });
    expect(kit.kit?.slots).toHaveLength(8);
  });

  it("gives Jelly Forma its own slots, with only the main line required", async () => {
    await database.query(`UPDATE "ThemeConfiguration" SET "themeId" = 'jelly-forma' WHERE "storeId" = 'store-a'`);
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ themeId: "jelly-forma", missing: ["tagline"] });
    expect(kit.kit?.slots.map((slot) => slot.id)).toEqual(["tagline", "heroPhoto", "storyTitle", "story", "storyPhoto"]);
  });

  it("gives Jelly Diode its own slots, with only the main line required", async () => {
    await database.query(`UPDATE "ThemeConfiguration" SET "themeId" = 'jelly-diode' WHERE "storeId" = 'store-a'`);
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ themeId: "jelly-diode", missing: ["tagline"] });
    expect(kit.kit?.slots).toHaveLength(6);
  });

  it("gives Jelly Harbour the kit of the design it builds on", async () => {
    await database.query(`UPDATE "ThemeConfiguration" SET "themeId" = 'jelly-harbour' WHERE "storeId" = 'store-a'`);
    const kit = await service.get("store-a");
    expect(kit).toMatchObject({ themeId: "jelly-harbour", missing: ["tagline"] });
    expect(kit.kit?.slots).toHaveLength(6);
  });

  it("saves, bumps the revision, and reads back for storefront bindings", async () => {
    const saved = await service.save("store-a", { revision: 0, slots: { tagline: "Beds for sleep", heroPhoto: { mediaId: "m-a" }, promise: ["a", "b"] } }, actor);
    expect(saved).toMatchObject({ revision: 1, missing: [] });
    expect((await readStoreBrandKit(sql, "store-a")).slots.tagline).toBe("Beds for sleep");
    expect((await readStoreBrandKit(sql, "store-b")).slots).toEqual({});
  });

  it("does not bump the revision when nothing changed", async () => {
    await service.save("store-a", { revision: 0, slots: { tagline: "Same" } }, actor);
    expect((await service.save("store-a", { revision: 1, slots: { tagline: "Same" } }, actor)).revision).toBe(1);
  });

  it("refuses a stale revision, with the current one", async () => {
    await service.save("store-a", { revision: 0, slots: { tagline: "One" } }, actor);
    await expect(service.save("store-a", { revision: 0, slots: { tagline: "Two" } }, actor)).rejects.toMatchObject({ status: 409, code: "BRAND_KIT_REVISION_CONFLICT" });
  });

  it("refuses a value that does not suit its slot, with the slot named", async () => {
    const error = await service.save("store-a", { revision: 0, slots: { tagline: "x".repeat(61), promise: ["1", "2", "3", "4", "5"] } }, actor).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    const details = (error as ApiError).issues as unknown as Array<{ path: string; message: string }> ?? [];
    expect(details.map(({ path }) => path).sort()).toEqual(["promise", "tagline"]);
  });

  it("refuses a photo from another store or a deleted file", async () => {
    await expect(service.save("store-a", { revision: 0, slots: { heroPhoto: { mediaId: "m-b" } } }, actor)).rejects.toMatchObject({ code: "BRAND_KIT_INVALID" });
    await expect(service.save("store-a", { revision: 0, slots: { heroPhoto: { mediaId: "gone" } } }, actor)).rejects.toMatchObject({ code: "BRAND_KIT_INVALID" });
  });

  it("keeps content for slots of other designs, so switching templates loses nothing", async () => {
    await service.save("store-a", { revision: 0, slots: { tagline: "Keep", someOtherDesignSlot: "Also keep" } }, actor);
    expect((await readStoreBrandKit(sql, "store-a")).slots).toMatchObject({ tagline: "Keep", someOtherDesignSlot: "Also keep" });
  });

  it("answers available: false before the migration has run", async () => {
    await database.exec(`DROP TABLE "StoreBrandKit"`);
    expect(await service.get("store-a")).toMatchObject({ available: false, revision: 0 });
    expect((await readStoreBrandKit(sql, "store-a")).slots).toEqual({});
    await expect(service.save("store-a", { revision: 0, slots: {} }, actor)).rejects.toMatchObject({ status: 503 });
  });
});
