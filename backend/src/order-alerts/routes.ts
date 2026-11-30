import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import { ApiError } from "../http/errors.js";
import type { OwnerOrderAlertService } from "./owner-alerts.js";

const settingsSchema = z.object({
  emailEnabled: z.boolean(),
  emailTo: z.union([z.email().max(254), z.literal(""), z.null()]),
}).strict();

const handle = (work: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => {
  void work(req, res).catch(next);
};

/**
 * Merchants, under `/api/stores/:storeId/order-alerts`:
 *   GET /            the bell: newest paid orders and how many are unread (anyone who sees orders)
 *   POST /seen       mark them all read
 *   GET /settings    who gets the new-order email     PUT /settings {emailEnabled, emailTo}   (owners and admins)
 */
export function createOrderAlertRouter(service: OwnerOrderAlertService, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });
  router.use(requireMerchant(authProvider));
  router.get("/", requireStorePermission("orders:view"), handle(async (req, res) => {
    res.set("Cache-Control", "private, no-store").json(await service.list(req.storeContext!.storeId));
  }));
  router.post("/seen", requireStorePermission("orders:view"), handle(async (req, res) => {
    res.json(await service.markSeen(req.storeContext!.storeId));
  }));
  router.get("/settings", requireStorePermission("settings:manage"), handle(async (req, res) => {
    res.json(await service.settings(req.storeContext!.storeId));
  }));
  router.put("/settings", requireStorePermission("settings:manage"), handle(async (req, res) => {
    const parsed = settingsSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new ApiError(422, "ORDER_ALERTS_INPUT_INVALID", "Enter a valid email address, or leave it empty to use your sign-in email.");
    res.json(await service.saveSettings(req.storeContext!.storeId, { emailEnabled: parsed.data.emailEnabled, emailTo: parsed.data.emailTo || null }));
  }));
  return router;
}
