import { Router } from "express";
import { z } from "zod";
import { themeVersionSchema } from "@jelly/storefront-schema";
import { requireMerchant, requireStorePermission } from "../../auth/middleware.js";
import type { AuthProvider } from "../../auth/types.js";
import type { DesignService } from "./designs.js";
import type { ThemeLibraryService } from "./service.js";

const saveSchema = z.object({
  name: z.string(),
  themeId: z.string().min(1).max(100),
  themeVersion: themeVersionSchema.optional(),
  settings: z.record(z.string(), z.unknown()),
}).strict();
const renameSchema = z.object({ name: z.string() }).strict();

type Api = Pick<ThemeLibraryService, "list" | "save" | "rename" | "remove">;

/** `/api/stores/:storeId/storefront/theme-library`: the merchant's saved looks. */
export function createThemeLibraryRouter(service: Api, authProvider: AuthProvider, designs?: DesignService): Router {
  const router = Router({ mergeParams: true });
  const base = "/theme-library";
  if (designs) {
    const generation = z.object({ generation: z.number().int().nonnegative() }).strict();
    const edit = [requireMerchant(authProvider), requireStorePermission("storefront:edit")];
    router.get("/designs", requireMerchant(authProvider), requireStorePermission("storefront:view"), async (req, res, next) => {
      try { res.json(await designs.list(req.storeContext!.storeId)); } catch (error) { next(error); }
    });
    router.post("/designs", ...edit, async (req, res, next) => {
      try {
        const body = generation.extend({ name: z.string().trim().min(1).max(80) }).parse(req.body);
        res.status(201).json(await designs.duplicate(req.storeContext!.storeId, body.name, body.generation));
      } catch (error) { next(error); }
    });
    router.patch("/designs/:id", ...edit, async (req, res, next) => {
      try {
        const body = z.object({ name: z.string().trim().min(1).max(80) }).strict().parse(req.body);
        res.json(await designs.rename(req.storeContext!.storeId, String(req.params.id), body.name));
      } catch (error) { next(error); }
    });
    router.delete("/designs/:id", ...edit, async (req, res, next) => {
      try { res.json(await designs.remove(req.storeContext!.storeId, String(req.params.id))); } catch (error) { next(error); }
    });
    router.post("/designs/:id/open", ...edit, async (req, res, next) => {
      try { res.json(await designs.open(req.storeContext!.storeId, String(req.params.id), generation.parse(req.body).generation)); }
      catch (error) { next(error); }
    });
  }
  router.get(base, requireMerchant(authProvider), requireStorePermission("storefront:view"), async (request, response, next) => {
    try { response.json({ looks: await service.list(request.storeContext!.storeId) }); } catch (error) { next(error); }
  });
  router.post(base, requireMerchant(authProvider), requireStorePermission("storefront:edit"), async (request, response, next) => {
    try { response.status(201).json({ look: await service.save(request.storeContext!.storeId, saveSchema.parse(request.body ?? {})) }); } catch (error) { next(error); }
  });
  router.patch(`${base}/:lookId`, requireMerchant(authProvider), requireStorePermission("storefront:edit"), async (request, response, next) => {
    try { response.json({ look: await service.rename(request.storeContext!.storeId, String(request.params.lookId), renameSchema.parse(request.body ?? {}).name) }); } catch (error) { next(error); }
  });
  router.delete(`${base}/:lookId`, requireMerchant(authProvider), requireStorePermission("storefront:edit"), async (request, response, next) => {
    try { await service.remove(request.storeContext!.storeId, String(request.params.lookId)); response.status(204).end(); } catch (error) { next(error); }
  });
  return router;
}
