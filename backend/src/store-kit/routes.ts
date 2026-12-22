import { Router } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import type { StoreKitInstaller } from "./installer.js";

const installSchema = z.object({ themeId: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*(?::[a-z0-9]+(?:-[a-z0-9]+)*)?$/).max(80) }).strict();

/**
 * Merchant routes under `/api/stores/:storeId/store-kit`:
 * `GET /` what sample content exists and is in the store, `POST /install` add a template's samples (call again
 * while `done` is false), `POST /archive-samples` take the sample products off sale.
 */
export function createStoreKitRouter(installer: StoreKitInstaller, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });
  const view = [requireMerchant(authProvider), requireStorePermission("catalog:view")];
  const edit = [requireMerchant(authProvider), requireStorePermission("catalog:edit")];

  router.get("/", ...view, async (request, response) => {
    response.json(await installer.status(request.storeContext!.storeId));
  });

  router.post("/install", ...edit, async (request, response) => {
    const { themeId } = installSchema.parse(request.body);
    response.json(await installer.install(request.storeContext!.storeId, themeId));
  });

  router.post("/archive-samples", ...edit, async (request, response) => {
    response.json(await installer.archiveSamples(request.storeContext!.storeId));
  });

  return router;
}
