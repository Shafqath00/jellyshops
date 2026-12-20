import type { Express } from "express";
import { createMediaRouter, createPublicMediaRouter } from "../../media/routes.js";
import { createStockPhotoRouter } from "../../media/stock-photo-routes.js";
import { StockPhotoService } from "../../media/stock-photos.js";
import type { AppContext } from "../types.js";

export function mountMediaRoutes(app: Express, context: AppContext): void {
  const { mediaService, authProvider, config } = context;
  const { planLimits } = context.routeDependencies;

  app.use(
    "/api/stores/:storeId/media",
    createMediaRouter(
      mediaService,
      authProvider,
      config.maxUploadBytes,
      planLimits,
    ),
  );

  app.use("/api/stores/:storeId/stock-photos", createStockPhotoRouter(new StockPhotoService(config.pexelsApiKey), mediaService, authProvider));

  app.use(
    "/api/public/media",
    createPublicMediaRouter(
      mediaService,
    ),
  );
}
