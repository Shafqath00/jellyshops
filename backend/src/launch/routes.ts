import { Router } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import type { LaunchService } from "./service.js";

const goLiveSchema = z.object({ samples: z.enum(["archive", "keep"]).optional() }).strict();

/** `GET /launch/checks` the one checklist, `POST /launch` Go live (publishes, so it needs publish rights). */
export function createLaunchRouter(service: LaunchService, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });
  router.get("/checks", requireMerchant(authProvider), requireStorePermission("storefront:view"), async (request, response) => {
    response.json(await service.status(request.storeContext!.storeId));
  });
  router.post("/", requireMerchant(authProvider), requireStorePermission("storefront:publish"), async (request, response) => {
    const input = goLiveSchema.parse(request.body ?? {});
    response.status(200).json(await service.goLive(request.storeContext!.storeId, request.storeContext!.userId, input));
  });
  return router;
}
