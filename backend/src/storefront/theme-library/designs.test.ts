import { expect, it } from "vitest";
import { createPGliteDatabase, seedStore } from "../../../test/integration/pglite.js";
import type { CommerceDatabase } from "../../commerce/repository.js";
import { DesignService } from "./designs.js";

it("switches entire independent drafts and rejects cross-store and stale writes", async () => {
  const db = await createPGliteDatabase();
  try {
    await seedStore(db, "a", "shop-a");
    await seedStore(db, "b", "shop-b");
    await db.exec(`
      INSERT INTO "StorefrontWorkspace" ("storeId","generation","updatedAt","sectionGroups","layoutRevision") VALUES ('a',8,now(),'{"header":["g"]}',2),('b',8,now(),NULL,NULL);
      INSERT INTO "ThemeConfiguration" ("storeId","themeId","settings","updatedAt") VALUES ('a','jelly-resthaven','{"color":"red"}',now());
      INSERT INTO "NavigationMenu" ("id","storeId","name","handle","items","updatedAt") VALUES ('menu','a','Shop','menu','[]',now());
      INSERT INTO "GlobalSection" ("id","storeId","name","section","updatedAt") VALUES ('g','a','Header','{"type":"header"}',now());
      INSERT INTO "SectionPreset" ("id","storeId","name","section","updatedAt") VALUES ('p','a','Hero','{"type":"hero"}',now());
      INSERT INTO "StorefrontTemplate" ("id","storeId","type","handle","name","layout","updatedAt") VALUES ('t','a','PRODUCT','bed','Bed','{"sections":[{"globalSectionId":"g"}]}',now());
      INSERT INTO "StorefrontTemplateAssignment" ("storeId","resourceType","resourceId","templateId","updatedAt") VALUES ('a','product','bed','t',now());
    `);
    const service = new DesignService(db as unknown as CommerceDatabase);
    const copy = await service.duplicate("a", "Summer", 8);
    expect((await service.list("b")).designs).toEqual([]);
    await expect(service.open("b", copy.id, 8)).rejects.toThrow(/available/);
    await expect(service.open("a", copy.id, 7)).rejects.toThrow(/changed/);
    await db.exec(`UPDATE "StorefrontTemplate" SET "name"='Winter'; DELETE FROM "NavigationMenu"; UPDATE "StorefrontWorkspace" SET "sectionGroups"=NULL WHERE "storeId"='a'`);
    const result = await service.open("a",copy.id,8);
    expect((await service.list("a")).activeName).toBe("Summer");
    expect((await db.query('SELECT "name" FROM "NavigationMenu"')).rows).toEqual([{name:"Shop"}]);
    expect((await db.query('SELECT "sectionGroups" FROM "StorefrontWorkspace" WHERE "storeId"=\'a\'')).rows[0]).toEqual({sectionGroups:{header:["g"]}});
    const assigned = () => db.query('SELECT t."name" FROM "StorefrontTemplate" t JOIN "StorefrontTemplateAssignment" a ON a."templateId"=t."id"');
    expect((await assigned()).rows).toEqual([{name:"Bed"}]);
    await service.open("a",result.previousId,9);
    expect((await assigned()).rows).toEqual([{name:"Winter"}]);
    expect((await db.query('SELECT * FROM "NavigationMenu"')).rows).toEqual([]);
  } finally { await db.close(); }
}, 60000);

it("renames and deletes copies, never the open design, and keeps names unique", async () => {
  const db = await createPGliteDatabase();
  try {
    await seedStore(db, "a", "shop-a");
    await db.exec(`
      INSERT INTO "StorefrontWorkspace" ("storeId","generation","updatedAt","starterPackId") VALUES ('a',3,now(),'jelly-resthaven');
      INSERT INTO "ThemeConfiguration" ("storeId","themeId","settings","updatedAt") VALUES ('a','jelly-resthaven','{}',now());
      INSERT INTO "StorefrontTemplate" ("id","storeId","type","handle","name","layout","updatedAt") VALUES ('t','a','HOME','default','Home','{"sections":[]}',now());
    `);
    const service = new DesignService(db as unknown as CommerceDatabase);
    const copy = await service.duplicate("a", "Summer", 3);
    const snapshot = (await db.query<{ snapshot: { starterPackId: string } }>('SELECT "snapshot" FROM "StorefrontDesign"')).rows[0]!.snapshot;
    expect(snapshot.starterPackId).toBe("jelly-resthaven");
    await expect(service.rename("a", copy.id, "original design")).rejects.toThrow(/different/);
    await service.rename("a", copy.id, "Winter");
    await service.rename("a", "active", "Main look");
    const list = await service.list("a");
    expect(list.activeName).toBe("Main look");
    expect(list.designs.map((row: { name: string }) => row.name)).toEqual(["Winter"]);
    await service.remove("a", copy.id);
    expect((await service.list("a")).designs).toEqual([]);
    await expect(service.remove("a", copy.id)).rejects.toThrow(/no longer/);
  } finally { await db.close(); }
}, 60000);
