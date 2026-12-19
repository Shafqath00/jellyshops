import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { errorHandler } from "../../http/errors.js";
import { hashPassword, PREVIEW_LINK_MS, PREVIEW_SESSION_MS, previewToken, previewTokenValid } from "./password.js";
import { createPublicAccessRouter } from "./routes.js";
import { StorefrontAccessService } from "./service.js";

/** A stand-in database: one store with a launch state and an optional password row. */
function fakeSql(state: { launchState?: string; missingColumn?: boolean; password?: { hash: string; message: string } }) {
  return {
    async query<T>(text: string) {
      if (text.includes(`FROM "StorefrontAccess"`)) return { rows: (state.password ? [{ passwordHash: state.password.hash, enabled: true, message: state.password.message }] : []) as T[] };
      if (text.includes(`"launchState" FROM "Store"`)) {
        if (state.missingColumn) throw Object.assign(new Error("column does not exist"), { code: "42703" });
        return { rows: (state.launchState ? [{ launchState: state.launchState }] : []) as T[] };
      }
      return { rows: [] as T[] };
    },
  };
}

const secret = "test-preview-secret";

describe("opening soon: shops that have not gone live", () => {
  it("are closed to visitors and open to a valid owner preview", async () => {
    let clock = 1_000;
    const service = new StorefrontAccessService(fakeSql({ launchState: "setting-up" }), () => clock, { previewSecret: secret });
    expect(await service.status("store-a")).toEqual({ protected: true, unlocked: false, message: "", opening: true });

    const link = service.previewLink("store-a");
    const session = service.exchangePreview("store-a", link);
    expect(session).toBeTruthy();
    expect((await service.status("store-a", session)).unlocked).toBe(true);
    // A link token is not a session, and a session for one shop does not open another.
    expect((await service.status("store-a", link)).unlocked).toBe(false);
    expect(service.exchangePreview("store-b", link)).toBeNull();

    clock += PREVIEW_LINK_MS + 1;
    expect(service.exchangePreview("store-a", link)).toBeNull();
    clock += PREVIEW_SESSION_MS;
    expect((await service.status("store-a", session)).unlocked).toBe(false);
  });

  it("stay open when the shop is live, before the migration, or without a preview secret", async () => {
    expect((await new StorefrontAccessService(fakeSql({ launchState: "live" }), undefined, { previewSecret: secret }).status("store-a")).protected).toBe(false);
    expect((await new StorefrontAccessService(fakeSql({ missingColumn: true }), undefined, { previewSecret: secret }).status("store-a")).protected).toBe(false);
    expect((await new StorefrontAccessService(fakeSql({ launchState: "setting-up" })).status("store-a")).protected).toBe(false);
  });

  it("keep a password page's message, and let the owner preview past it", async () => {
    const service = new StorefrontAccessService(fakeSql({ launchState: "setting-up", password: { hash: await hashPassword("pass"), message: "Members only" } }), () => 5, { previewSecret: secret });
    expect(await service.status("store-a")).toEqual({ protected: true, unlocked: false, message: "Members only" });
    const session = service.exchangePreview("store-a", service.previewLink("store-a"));
    expect((await service.status("store-a", session)).unlocked).toBe(true);
  });

  it("refuses forged and malformed tokens", () => {
    const good = previewToken(secret, "store-a", "session", 0);
    expect(previewTokenValid(secret, "store-a", "session", good, 1)).toBe(true);
    expect(previewTokenValid("other", "store-a", "session", good, 1)).toBe(false);
    expect(previewTokenValid(secret, "store-a", "session", good.replace(/\.(\d+)\./, (_m, n) => `.${Number(n) + 1}.`), 1)).toBe(false);
    for (const bad of [undefined, "", "session", "session.x.y", "x".repeat(300)]) expect(previewTokenValid(secret, "store-a", "session", bad, 1)).toBe(false);
  });

  it("swaps a link for a session over the public route", async () => {
    const service = new StorefrontAccessService(fakeSql({ launchState: "setting-up" }), () => 10, { previewSecret: secret });
    const app = express().use(express.json()).use("/s/:storeId", createPublicAccessRouter(service)).use(errorHandler);
    const ok = await request(app).post("/s/store-a/preview").send({ token: service.previewLink("store-a") });
    expect(ok.status).toBe(200);
    expect(ok.headers["cache-control"]).toBe("no-store");
    expect(previewTokenValid(secret, "store-a", "session", ok.body.token, 11)).toBe(true);
    const bad = await request(app).post("/s/store-a/preview").send({ token: "link.99.nope" });
    expect(bad.status).toBe(401);
    expect(bad.body.error?.code ?? bad.body.code).toBe("PREVIEW_EXPIRED");
  });
});
