import { Router } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import type { BrandKitService } from "./service.js";

const saveSchema = z.object({ revision: z.number().int().min(0), slots: z.record(z.string(), z.unknown()) }).strict();

/**
 * Merchant routes under `/api/stores/:storeId/brand-kit`: `GET /` the current design's slots with what the merchant
 * has filled in, `PUT /` save the slot content (all of it; a slot left out is cleared). Viewing needs
 * `storefront:view`, saving `storefront:edit`.
 */
export function createBrandKitRouter(service: BrandKitService, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });

  router.get("/", requireMerchant(authProvider), requireStorePermission("storefront:view"), async (request, response) => {
    response.json(await service.get(request.storeContext!.storeId));
  });

  router.put("/", requireMerchant(authProvider), requireStorePermission("storefront:edit"), async (request, response) => {
    const body = saveSchema.parse(request.body);
    response.json(await service.save(request.storeContext!.storeId, body, { userId: request.merchant!.userId }));
  });

  return router;
}
