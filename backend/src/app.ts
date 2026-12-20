import express, { type Express } from "express";
import { createBillingWebhookRouter } from "./billing/billing-webhook-route.js";
import { resolveAppDependencies } from "./app/dependencies.js";
import { configureMiddleware } from "./app/middleware.js";
import { mountCommerceRoutes, mountOrderRuntimeRoutes, mountStripeWebhooks } from "./app/routes/commerce.js";
import { mountInternalRoutes } from "./app/routes/internal.js";
import { mountMediaRoutes } from "./app/routes/media.js";
import {
  mountAdminRoutes,
  mountCatalogRoutes,
  mountContentRoutes,
  mountCustomerRoutes,
  mountStoreSettingsRoutes,
  mountTenantRoutes,
} from "./app/routes/merchant.js";
import { mountPublicStorefrontContextRoutes, mountStorefrontRoutes } from "./app/routes/storefront.js";
import type { AppDependencies } from "./app/types.js";
import { errorHandler, notFoundHandler } from "./http/errors.js";
import { isThemePackageUpload } from "./storefront/theme-packages/routes.js";
import { refreshStorefrontAfterChanges, storefrontRefresherFromEnv } from "./storefront/cache-refresh.js";
import { createStoreActivityRecorder, createStoreVisitRouter, recordMerchantActivity } from "./tenants/store-activity.js";

export { publicDocumentFromTemplate } from "./app/default-storefront-workspace.js";
export type { AppDependencies } from "./app/types.js";

export function createApp(dependencies: Partial<AppDependencies> = {}): Express {
  const context = resolveAppDependencies(dependencies);
  const app = express();
  const { orderRuntime } = context.routeDependencies;
  if (orderRuntime) app.locals.runOrderWorkers = orderRuntime.runWorkers;

  configureMiddleware(app, context.config);
  // Merchant changes ask the storefront to rebuild that store's cached pages (no-op unless STOREFRONT_REVALIDATE_URL is set).
  const refresher = dependencies.storefrontRefresher ?? storefrontRefresherFromEnv();
  context.storefrontRefresher = refresher;
  app.use(refreshStorefrontAfterChanges(refresher));
  // When each store was last used (merchant, paid order, shopper visit), for the inactive-store stages.
  const activity = createStoreActivityRecorder(context.routeDependencies.webhookSql);
  context.storeActivity = activity;
  app.use(recordMerchantActivity(activity));
  app.use("/api/public/stores", express.json({ limit: "1kb" }), createStoreVisitRouter(activity));

  // Stripe signatures require raw bytes, so mount webhooks before JSON parsing.
  mountStripeWebhooks(app, context);
  // Shops paying Jellyshop (Stripe Billing): its own endpoint and signing secret.
  if (context.routeDependencies.stripeBilling) app.use("/webhooks/stripe/billing", createBillingWebhookRouter(context.routeDependencies.stripeBilling));
  // Theme package uploads carry their files as base64 and get a larger limit of their own.
  const defaultJson = express.json({ limit: "2mb" });
  app.use((request, response, next) => isThemePackageUpload(request) ? next() : defaultJson(request, response, next));

  mountOrderRuntimeRoutes(app, context);
  mountStoreSettingsRoutes(app, context);
  mountCustomerRoutes(app, context);
  mountInternalRoutes(app, context);
  mountTenantRoutes(app, context);
  mountCommerceRoutes(app, context);
  mountAdminRoutes(app, context);
  mountCatalogRoutes(app, context);
  // One scheduled tick does the order work and then a step of any product import left running.
  const continueImports = app.locals.continueProductImports as undefined | (() => Promise<unknown>);
  if (continueImports) {
    const orderWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = orderWork ? await orderWork() : {};
      const imports = await continueImports().catch(() => ({ continued: 0, finished: 0 }));
      return { ...(result as object), imports };
    };
  }
  // ...and give back stock held by checkouts that were never paid (expired reservations). Its failure never stops the other work.
  const { reservationSweeper } = context.routeDependencies;
  if (reservationSweeper) {
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const released = await reservationSweeper.sweep().catch((error) => {
        console.error(JSON.stringify({ level: "error", message: "reservation sweep failed", error: error instanceof Error ? error.message : String(error) }));
        return 0;
      });
      return { ...(result as object), reservationsReleased: released };
    };
  }
  // ...and the billing work (expire ended trials, reminder emails). Its failure never stops the order work.
  const { billingJobs } = context.routeDependencies;
  if (billingJobs) {
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const billing = await billingJobs.run().catch(() => ({ ready: false, expired: 0, sent: 0, failed: 0, configured: false }));
      return { ...(result as object), billing };
    };
  }
  // ...and reminders for discounts that end soon. Its failure never stops the other work.
  const { discountReminders } = context.routeDependencies;
  if (discountReminders) {
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const discounts = await discountReminders.run().catch(() => ({ sent: 0, failed: 0, configured: false }));
      return { ...(result as object), discountReminders: discounts };
    };
  }
  // ...and emails to owners about newly paid orders. Its failure never stops the other work.
  const { ownerOrderAlerts } = context.routeDependencies;
  if (ownerOrderAlerts) {
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const alerts = await ownerOrderAlerts.runEmails().catch(() => ({ ready: false, configured: false, sent: 0, skipped: 0, failed: 0 }));
      return { ...(result as object), ownerOrderAlerts: alerts };
    };
  }
  // ...and publishing pages and blog posts whose scheduled time has come (then the storefront rebuilds those stores).
  const { contentService } = context.routeDependencies;
  if (contentService) {
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const published = await contentService.publishDue().catch(() => []);
      await Promise.all([...new Set(published.map((entry) => entry.storeId))].map((storeId) => refresher.storeChanged(storeId)));
      return { ...(result as object), scheduledContent: published.length };
    };
  }
  mountPublicStorefrontContextRoutes(app, context);
  mountContentRoutes(app, context);
  mountStorefrontRoutes(app, context);
  mountMediaRoutes(app, context);

  // Error handling must stay last.
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
