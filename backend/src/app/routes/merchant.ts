import type { Express } from "express";
import { createAdminRouter } from "../../admin/routes.js";
import { requireMerchant, requireStorePermission } from "../../auth/middleware.js";
import { createSignInHandoffRouter, supabaseHandoffTokenMaker } from "../../auth/sign-in-handoff.js";
import { createPublicStoreBySlugRouter, createPublicStoreRouter } from "../../catalog/public-store.js";
import { createCatalogAdminRouter, createCatalogRouter, createPublicCatalogRouter } from "../../catalog/routes.js";
import { createProductBulkRouter } from "../../catalog-bulk/routes.js";
import { ProductBulkService } from "../../catalog-bulk/service.js";
import { StoreKitInstaller } from "../../store-kit/installer.js";
import { storeKitPhotoSource } from "../../store-kit/photo-source.js";
import { createStoreKitRouter } from "../../store-kit/routes.js";
import { createLaunchRouter } from "../../launch/routes.js";
import { LaunchService } from "../../launch/service.js";
import { announceLive } from "../../launch/live-email.js";
import { StorefrontAccessService } from "../../storefront/access/service.js";
import { previewSecret } from "../../storefront/access/preview-secret.js";
import { PublicOrderRateLimiter } from "../../commerce/rate-limit.js";
import { createContentRouter, createPublicContentRedirectRouter } from "../../content/routes.js";
import { createCustomDataRouter } from "../../custom-data/routes.js";
import { createCustomerRouter, createEngagementRouter, createMerchantEngagementRouter } from "../../customers/routes.js";
import { createMerchantRouter } from "../../tenants/routes.js";
import { createRetiredAddressRouter } from "../../tenants/slug-history.js";
import { createPlatformRouter } from "../../platform/platform-admin.js";
import { createOnboardingProvisioner } from "../../onboarding/provision-store.js";
import { createOnboardingRouter } from "../../onboarding/routes.js";
import { OnboardingService } from "../../onboarding/service.js";
import { createTaxonomyRouter } from "../../taxonomy/routes.js";
import { SqlTaxonomyRepository } from "../../taxonomy/sql-repository.js";
import { TaxonomyService } from "../../taxonomy/service.js";
import { createStoreSettingsRouter, StoreSettingsRepository } from "../../tenants/settings.js";
import { supabasePool } from "../database.js";
import type { AppContext } from "../types.js";
import { createBillingRouter } from "../../billing/routes.js";
import { createBrandKitRouter } from "../../brand-kit/routes.js";
import { BrandKitService } from "../../brand-kit/service.js";
import { UrlRedirectService } from "../../preferences/redirects.js";
import { createPreferencesRouter, createPublicPreferencesRouter, createRedirectsRouter } from "../../preferences/routes.js";
import { StorePreferencesService } from "../../preferences/service.js";
import { createManualOrderRouter, ManualOrderService } from "../../commerce/manual-orders.js";
import { createManualPaymentsRouter, createPublicPaymentMethodsRouter, ManualPaymentsService } from "../../payments/manual-methods.js";

export function mountStoreSettingsRoutes(app: Express, context: AppContext): void {
  const { authProvider } = context;
  const { commerceDatabase } = context.routeDependencies;
  if (commerceDatabase) {
    app.use("/api/stores/:storeId/settings", createStoreSettingsRouter(authProvider, new StoreSettingsRepository(commerceDatabase)));
    // Manual payment methods (bank transfer, cash on delivery, pay in store).
    const manualPayments = new ManualPaymentsService(commerceDatabase);
    app.use("/api/stores/:storeId/manual-payments", createManualPaymentsRouter(manualPayments, authProvider));
    app.use("/api/public/stores/:storeId/payment-methods", createPublicPaymentMethodsRouter(manualPayments));
    // Marking a manual order paid or cancelling it, and the scheduled hold expiry, reminders and stock settling.
    const manualOrders = new ManualOrderService(commerceDatabase);
    app.use("/api/stores/:storeId/orders", createManualOrderRouter(manualOrders, authProvider));
    const earlierWork = app.locals.runOrderWorkers as undefined | (() => Promise<unknown>);
    app.locals.runOrderWorkers = async () => {
      const result = earlierWork ? await earlierWork() : {};
      const manual = await manualOrders.runExpiry().catch((error) => {
        console.error(JSON.stringify({ level: "error", message: "manual order expiry failed", error: error instanceof Error ? error.message : String(error) }));
        return { expired: 0, reminded: 0, settled: 0 };
      });
      return { ...(result as object), manualOrders: manual };
    };
    // Store preferences (search listing, sharing, business details, policies, tracking, cookies) and URL redirects.
    const preferences = new StorePreferencesService(commerceDatabase, async (storeId, mediaId) => {
      const record = await context.mediaService.find(storeId, mediaId);
      return record ? { id: record.id, url: record.publicUrl ?? record.url, mimeType: record.mimeType, width: record.width, height: record.height } : null;
    });
    const redirects = new UrlRedirectService(commerceDatabase);
    app.use("/api/stores/:storeId/preferences", createPreferencesRouter(authProvider, preferences, commerceDatabase));
    app.use("/api/stores/:storeId/redirects", createRedirectsRouter(authProvider, redirects));
    app.use("/api/public/stores/:storeId", createPublicPreferencesRouter(preferences, redirects));
    // The content a template asks its merchant for (brand kit, phase 2 of the simple-launch plan).
    app.use("/api/stores/:storeId/brand-kit", createBrandKitRouter(new BrandKitService(commerceDatabase), authProvider));
  }
  // Plan, trial and usage for the Billing page and the admin banners.
  const { storeBilling, planLimits, stripeBilling } = context.routeDependencies;
  if (storeBilling && planLimits) {
    app.use("/api/stores/:storeId", createBillingRouter(storeBilling, planLimits, authProvider, { enforced: context.config.billingEnforced, stripe: stripeBilling }));
  }
}

export function mountCustomerRoutes(app: Express, context: AppContext): void {
  const { customerService, commerceRepository, verifyCustomer, authProvider } = context;
  if (customerService && commerceRepository) {
    const limiter = new PublicOrderRateLimiter(commerceRepository, { namespace: "store-engagement", limit: 10, code: "ENGAGEMENT_RATE_LIMITED" });
    if (verifyCustomer) app.use("/api/public/stores/:storeId/customer", createCustomerRouter(customerService, verifyCustomer));
    app.use("/api/public/stores/:storeId/engagement", createEngagementRouter(customerService, (storeId, ip) => limiter.assertAllowed(storeId, ip)));
    app.use("/api/stores/:storeId/engagement", createMerchantEngagementRouter(customerService, authProvider));
  }
}

export function mountTenantRoutes(app: Express, context: AppContext): void {
  const { routeDependencies: deps, authProvider } = context;

  if (!deps.tenantRepository) {
    return;
  }

  const onboarding = deps.commerceDatabase
    ? new OnboardingService(deps.commerceDatabase, createOnboardingProvisioner(context.mediaStorage))
    : undefined;
  if (onboarding) app.use("/api/onboarding", createOnboardingRouter(authProvider, onboarding));
  // Where a shop's old (retired) address moved to; the storefront redirects old links with it.
  if (deps.commerceDatabase) app.use("/api/public/slugs", createRetiredAddressRouter(deps.commerceDatabase));
  // Platform super-admin (platform.jellyshop.io): listed admins with a second sign-in step only.
  if (deps.commerceDatabase) app.use("/api/platform", createPlatformRouter(authProvider, deps.commerceDatabase));
  // Signs a merchant in on the admin host from the main site (shop subdomains). Needs Supabase sign-in and its secret key.
  const { config } = context;
  const handoffTokens = config.authProvider === "supabase" && config.supabaseUrl && config.supabaseSecretKey
    ? supabaseHandoffTokenMaker({ url: config.supabaseUrl, secretKey: config.supabaseSecretKey })
    : null;
  app.use("/api/auth/handoff", createSignInHandoffRouter(authProvider, handoffTokens));

  app.use(
    "/api",
    createMerchantRouter(
      authProvider,
      deps.tenantRepository,
      onboarding,
    ),
  );
}

export function mountAdminRoutes(app: Express, context: AppContext): void {
  const { adminServices: services, authProvider } = context;

  if (!services) return;
  app.use("/api/stores/:storeId", createAdminRouter(services, authProvider));
}

export function mountCatalogRoutes(app: Express, context: AppContext): void {
  const { authProvider, catalogService } = context;
  const deps = { ...context.routeDependencies, catalogService };

  app.use(
    "/api/demo/catalog",
    createCatalogRouter(),
  );

  if (supabasePool) {
    app.use(
      "/api/public/storefronts/:slug",
      createPublicStoreBySlugRouter(supabasePool),
    );
    app.use(
      "/api/public/stores/:storeId",
      createPublicStoreRouter(supabasePool),
    );
  }

  if (!deps.catalogService) {
    return;
  }

  // Product import and export need the database for the import record; mounted first so its paths are found before the catalogue's.
  const bulkDatabase = context.routeDependencies.commerceDatabase;
  if (bulkDatabase) {
    const bulk = new ProductBulkService(
        { query: (text: string, values?: unknown[]) => bulkDatabase.transaction((transaction) => transaction.query(text, values)) } as never, deps.catalogService, Date.now,
        // Photos go through the same media service as every other upload, so they are checked and resized the same way.
        { upload: (storeId, fileName, contents) => context.mediaService.upload(storeId, { buffer: contents, originalname: fileName } as Express.Multer.File) },
      );
    app.use("/api/stores/:storeId/catalog", createProductBulkRouter(bulk, authProvider, context.config.maxUploadBytes));
    // The scheduled worker carries on imports whose page was closed (see createApp).
    app.locals.continueProductImports = () => bulk.continueStalled();
  }

  // Sample content from a template's demo pack (store kit, phase 1 of the simple-launch plan).
  if (supabasePool && context.routeDependencies.contentService) {
    const installer = new StoreKitInstaller({
      sql: supabasePool,
      catalog: deps.catalogService,
      content: context.routeDependencies.contentService,
      media: { upload: (storeId, fileName, contents) => context.mediaService.upload(storeId, { buffer: contents, originalname: fileName, mimetype: "image/webp", size: contents.length } as Express.Multer.File) },
      photos: storeKitPhotoSource(),
    });
    app.use("/api/stores/:storeId/store-kit", createStoreKitRouter(installer, authProvider));

    // One checklist and one Go live action (simple-launch plan, phase 4).
    const { storeBilling } = context.routeDependencies;
    const publication = context.routeDependencies.storefrontPublicationApi;
    const summary = context.adminServices?.summary;
    if (publication && summary) {
      const access = new StorefrontAccessService(supabasePool as never, undefined, { previewSecret: previewSecret(context) });
      const launch = new LaunchService({
        sql: supabasePool,
        setup: async (storeId) => (await summary.getSummary(storeId)).setup,
        canTrade: async (storeId) => {
          if (!storeBilling) return true;
          const state = await storeBilling.state(storeId);
          return state.status === "none" || state.status === "trialing" || state.status === "active" || state.status === "exempt";
        },
        publishPage: (storeId, pageId) => context.routeDependencies.contentService!.publishPage(storeId, pageId),
        publishDesign: (storeId, generation, key, actor) => publication.publish(storeId, generation, key, actor),
        switchOffPassword: async (storeId) => { await access.saveSettings(storeId, { enabled: false }); },
        archiveSamples: (storeId) => installer.archiveSamples(storeId),
        announceLive: (storeId) => announceLive(supabasePool!, context.routeDependencies.orderRuntime?.transport, context.routeDependencies.orderRuntime?.publicBaseUrl, storeId),
      });
      app.use("/api/stores/:storeId/launch", createLaunchRouter(launch, authProvider));
    }
  }

  app.use(
    "/api/stores/:storeId/catalog",
    createCatalogAdminRouter(
      deps.catalogService,
      authProvider,
    ),
  );

  const { commerceDatabase } = context.routeDependencies;
  if (commerceDatabase) {
    app.use("/api/stores/:storeId/taxonomy", createTaxonomyRouter(new TaxonomyService(new SqlTaxonomyRepository(commerceDatabase)), authProvider));
  }

  app.use(
    "/api/public/stores/:storeId/catalog",
    createPublicCatalogRouter(
      deps.catalogService,
    ),
  );
}

export function mountContentRoutes(app: Express, context: AppContext): void {
  const { routeDependencies: deps, authProvider } = context;

  if (deps.contentService) {
    app.use(
      "/api/stores/:storeId/content",
      createContentRouter(
        deps.contentService,
        authProvider,
      ),
    );
    app.use("/api/public/stores/:storeId", createPublicContentRedirectRouter(deps.contentService));
  }

  if (
    deps.customDataService &&
    deps.metaobjectService &&
    deps.dynamicSourceRegistry
  ) {
    app.use(
      "/api/stores/:storeId/custom-data",
      createCustomDataRouter(
        {
          customData:
            deps.customDataService,
          metaobjects:
            deps.metaobjectService,
          registry:
            deps.dynamicSourceRegistry,
          ownerValues:
            deps.ownerMetafieldService,
        },
        authProvider,
      ),
    );
  }

  app.get(
    "/api/stores/:storeId/custom-data/dynamic-sources",
    requireMerchant(authProvider),
    requireStorePermission(
      "storefront:view",
    ),
    (_request, response) => {
      response.json([
        {
          id: "resource:store:name",
          label: "Store name",
          valueType: "string",
          requiredContext: "any",
          binding: {
            kind: "resource_field",
            resource: "store",
            field: "name",
          },
        },
      ]);
    },
  );
}
