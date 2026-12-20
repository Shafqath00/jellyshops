import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { requireMerchant, requireStorePermission } from "../auth/middleware.js";
import type { AuthProvider } from "../auth/types.js";
import { ApiError } from "../http/errors.js";
import type { MediaService } from "./service.js";
import type { StockPhotoService } from "./stock-photos.js";

/** `GET …/stock-photos?q=&page=` searches; `POST …/stock-photos/import {id}` saves one to the store's files. */
export function createStockPhotoRouter(stock: StockPhotoService, media: MediaService, authProvider: AuthProvider): Router {
  const router = Router({ mergeParams: true });
  const limit = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (request) => (request.ip ? ipKeyGenerator(request.ip) : "unknown"),
    handler: (_request, _response, next) => next(new ApiError(429, "STOCK_PHOTOS_BUSY", "That's a lot of searching. Wait a minute and try again.")) });
  router.use(requireMerchant(authProvider));
  router.get<{ storeId: string }>("/", requireStorePermission("storefront:view"), limit, async (request, response) => {
    if (!stock.available) { response.json({ available: false, photos: [], hasMore: false }); return; }
    const result = await stock.search(String(request.query.q ?? ""), Number(request.query.page ?? 1));
    response.json({ available: true, ...result });
  });
  router.post<{ storeId: string }>("/import", requireStorePermission("media:upload"), limit, async (request, response) => {
    const { buffer, fileName, credit } = await stock.download(String((request.body as { id?: unknown } | undefined)?.id ?? ""));
    const file = { buffer, originalname: fileName, mimetype: "image/jpeg", size: buffer.length, fieldname: "file", encoding: "7bit" } as Express.Multer.File;
    const record = await media.upload(request.storeContext!.storeId, file);
    response.status(201).json({ media: record, credit: { photographer: credit.photographer, photographerUrl: credit.photographerUrl, pageUrl: credit.pageUrl, alt: credit.alt } });
  });
  return router;
}
