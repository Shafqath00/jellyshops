import { describe, expect, it } from "vitest";
import type { SqlExecutor } from "../../src/commerce/repository.js";
import { launchFunnel } from "../../src/platform/launch-funnel.js";
import { createPGliteDatabase, seedStore } from "./pglite.js";

const NOW = new Date("2026-12-17T12:00:00Z");

describe("launch funnel", () => {
  it("counts each step and the typical time to reach it, from existing records", async () => {
    const database = await createPGliteDatabase();
    const sql = database as unknown as SqlExecutor;
    try {
      for (const id of ["a", "b", "c"]) await seedStore(database, `store-${id}`, `shop-${id}`);
      await database.query(`UPDATE "Store" SET "createdAt" = '2026-12-10T00:00:00Z'`);
      // Shop a: design after 1 hour, own product after 3, personalised, published after 10, first order after 30.
      await database.query(`INSERT INTO "StorefrontWorkspace" ("storeId", "generation", "starterPackId", "updatedAt") VALUES ('store-a', 1, 'jelly-halo', '2026-12-10T01:00:00Z'), ('store-b', 1, 'jelly-halo', '2026-12-10T05:00:00Z')`);
      await database.query(`INSERT INTO "Product" ("id","storeId","title","slug","status","updatedAt","createdAt") VALUES ('p1','store-a','Mine','mine','ACTIVE',NOW(),'2026-12-10T03:00:00Z'), ('p2','store-b','Sample','sample','ACTIVE',NOW(),'2026-12-10T05:00:00Z')`);
      await database.query(`UPDATE "Product" SET "sampleOf" = 'jelly-halo' WHERE "id" = 'p2'`);
      await database.query(`INSERT INTO "StoreBrandKit" ("storeId", "document", "revision", "updatedAt") VALUES ('store-a', '{}'::jsonb, 1, '2026-12-10T04:00:00Z')`);
      // Shop c is outside the period.
      await database.query(`UPDATE "Store" SET "createdAt" = '2026-01-01T00:00:00Z' WHERE "id" = 'store-c'`);
      const funnel = await launchFunnel(sql, 30, NOW);
      expect(funnel.shops).toBe(2);
      const step = Object.fromEntries(funnel.steps.map((entry) => [entry.id, entry]));
      expect(step.created!.shops).toBe(2);
      expect(step.design!).toMatchObject({ shops: 2, medianHours: 3 });
      expect(step.product!).toMatchObject({ shops: 1, medianHours: 3, share: 0.5 });
      expect(step.personalised!).toMatchObject({ shops: 1, medianHours: 4 });
      expect(step.payments!.shops).toBe(0);
      expect(step.live!.shops).toBe(0);
      expect(funnel.worstStep).toMatchObject({ id: "product", lost: 1 });
    } finally { await database.close(); }
  });

  it("says nothing is lost when there are no shops", async () => {
    const database = await createPGliteDatabase();
    try {
      const funnel = await launchFunnel(database as unknown as SqlExecutor, 90, NOW);
      expect(funnel).toMatchObject({ shops: 0, worstStep: null });
      expect(funnel.steps.every((entry) => entry.shops === 0 && entry.medianHours === null)).toBe(true);
    } finally { await database.close(); }
  });
});
