import type { Express } from "express";
import { requireMerchant, requireStorePermission } from "../../auth/middleware.js";
import { createStorefrontCompilerRouter } from "../../storefront/compiler/routes.js";
import { createPublicStorefrontContextRouter } from "../../storefront/context/routes.js";
import { createStorefrontPublicationRouter } from "../../storefront/publication/routes.js";
import { createStorefrontRouter } from "../../storefront/routes.js";
import { createStorefrontStarterRouter } from "../../storefront/starter/routes.js";
import { createStorefrontWorkspaceRouter } from "../../storefront/workspace/routes.js";
import { defaultStorefrontWorkspaceApi } from "../default-storefront-workspace.js";
import type { AppContext } from "../types.js";
import type { SqlExecutor } from "../../commerce/repository.js";
import { SqlCustomDataRepository } from "../../custom-data/sql-repository.js";
import { readStoreBrandKit } from "../../brand-kit/service.js";
import { StorefrontBindingValueService } from "../../dynamic-sources/binding-values.js";
import { createEditorBindingValuesRouter, createPublicBindingValuesRouter } from "../../dynamic-sources/binding-values-routes.js";
import { DynamicValueResolver } from "../../dynamic-sources/resolver.js";
import { createPublicMetaobjectRouter, PublicMetaobjectService } from "../../custom-data/public-metaobjects.js";
import { createMerchantAccessRouter, createPublicAccessRouter } from "../../storefront/access/routes.js";
import { StorefrontAccessService } from "../../storefront/access/service.js";
import { DesignService } from "../../storefront/theme-library/designs.js";
import { createThemeLibraryRouter } from "../../storefront/theme-library/routes.js";
import { ThemeLibraryService } from "../../storefront/theme-library/service.js";
import { createPublicThemeVersionRouter, createThemePackageRouter } from "../../storefront/theme-packages/routes.js";
import { ThemePackageService } from "../../storefront/theme-packages/service.js";
import { createDeveloperTokenRouter } from "../../developer-tokens/routes.js";
import { createMerchantReviewRouter, createPublicReviewRouter } from "../../reviews/routes.js";
import { ProductReviewService } from "../../reviews/service.js";
import { DeveloperTokenService } from "../../developer-tokens/service.js";
import { createThemeUpgradeRouter } from "../../storefront/theme-packages/upgrade-routes.js";
import { ThemeUpgradeService } from "../../storefront/theme-packages/upgrade-service.js";
import { createLayoutUpgradeRouter } from "../../storefront/layout-upgrade/routes.js";
import { LayoutUpgradeService } from "../../storefront/layout-upgrade/service.js";
import { createSectionGroupsRouter } from "../../storefront/section-groups/routes.js";
import { SectionGroupService } from "../../storefront/section-groups/service.js";

import { previewSecret } from "../../storefront/access/preview-secret.js";

const accessServices = new WeakMap<AppContext, StorefrontAccessService | null>();

/** Password protection for storefronts; needs the database, so it is off in the local JSON mode. */
function accessService(context: AppContext): StorefrontAccessService | undefined {
  if (!accessServices.has(context)) {
    const database = context.routeDependencies.commerceDatabase;
    accessServices.set(context, database ? new StorefrontAccessService({ query: (text: string, values?: unknown[]) => database.transaction((transaction) => transaction.query(text, values)) } as never, undefined, { previewSecret: previewSecret(context) }) : null);
  }
  return accessServices.get(context) ?? undefined;
}

const libraryServices = new WeakMap<AppContext, ThemeLibraryService | null>();

/** The theme library (saved looks); needs the database, so it is off in the local JSON mode. */
function libraryService(context: AppContext): ThemeLibraryService | undefined {
  if (!libraryServices.has(context)) {
    const database = context.routeDependencies.commerceDatabase;
    libraryServices.set(context, database ? new ThemeLibraryService({ query: (text: string, values?: unknown[]) => database.transaction((transaction) => transaction.query(text, values)) } as never) : null);
  }
  return libraryServices.get(context) ?? undefined;
}

const packageServices = new WeakMap<AppContext, ThemePackageService | null>();

/** Uploaded theme packages; need the database and media storage, so they are off in the local JSON mode. */
function packageService(context: AppContext): ThemePackageService | undefined {
  if (!packageServices.has(context)) {
    const database = context.routeDependencies.commerceDatabase;
    const storage = context.mediaStorage;
    packageServices.set(context, database && storage ? new ThemePackageService({ query: (text: string, values?: unknown[]) => database.transaction((transaction) => transaction.query(text, values)), transaction: (work: Parameters<typeof database.transaction>[0]) => database.transaction(work) } as never, storage, context.storefrontStarterApi) : null);
  }
  return packageServices.get(context) ?? undefined;
}

const reviewServices = new WeakMap<AppContext, ProductReviewService | null>();

/** Product reviews; need the database, so they are off in the local JSON mode. */
function reviewService(context: AppContext): ProductReviewService | undefined {
  if (!reviewServices.has(context)) {
    const database = context.routeDependencies.commerceDatabase;
    reviewServices.set(context, database ? new ProductReviewService({ query: (text: string, values?: unknown[]) => database.transaction((transaction) => transaction.query(text, values)) } as never) : null);
  }
  return reviewServices.get(context) ?? undefined;
}

const tokenServices = new WeakMap<AppContext, DeveloperTokenService | null>();

/** Developer tokens for jelly-theme; need the database, so they are off in the local JSON mode. */
function tokenService(context: AppContext): DeveloperTokenService | undefined {
  if (!tokenServices.has(context)) {
    const database = context.routeDependencies.commerceDatabase;
    tokenServices.set(context, database ? new DeveloperTokenService({ query: (text: string, values?: unknown[]) => database.transaction((transaction) => transaction.query(text, values)) } as never) : null);
  }
  return tokenServices.get(context) ?? undefined;
}

const bindingValueServices = new WeakMap<AppContext, StorefrontBindingValueService | null>();

/**
 * Custom-field values for storefront sections. Built from the database handle the app
 * resolved at startup (`routeDependencies.commerceDatabase`), so it is off in the local
 * JSON mode, which has no database.
 */
export function bindingValueService(context: AppContext): StorefrontBindingValueService | undefined {
  if (!bindingValueServices.has(context)) {
    const { commerceDatabase: database, contentService: content } = context.routeDependencies;
    const catalog = context.catalogService;
    // One query per statement; the lookups are independent reads.
    const sql: SqlExecutor | undefined = database
      ? { query: (text, values) => database.transaction((transaction) => transaction.query(text, values)) } as SqlExecutor
      : undefined;
    const repository = sql ? new SqlCustomDataRepository(sql) : undefined;
    bindingValueServices.set(context, sql && repository && catalog && content
      ? new StorefrontBindingValueService(new DynamicValueResolver(repository, repository), {
        product: (storeId, id) => catalog.getProduct(storeId, id),
        collection: (storeId, id) => catalog.getCollection(storeId, id),
        page: (storeId, id) => content.getPage(storeId, id),
        blog: (storeId, id) => content.getBlog(storeId, id),
        article: (storeId, id) => content.getArticle(storeId, id),
        brandKit: (storeId) => readStoreBrandKit(sql, storeId),
        storeName: async (storeId) => (await sql.query<{ name: string }>(`SELECT "name" FROM "Store" WHERE "id" = $1`, [storeId])).rows[0]?.name ?? null,
        media: async (storeId, id) => {
          const row = (await sql.query<{ altText: string | null }>(`SELECT "altText" FROM "Media" WHERE "storeId" = $1 AND "id" = $2`, [storeId, id])).rows[0];
          return row ? { url: `/api/public/media/${storeId}/${id}`, ...(row.altText ? { alt: row.altText } : {}) } : null;
        },
      })
      : null);
  }
  return bindingValueServices.get(context) ?? undefined;
}

export function mountPublicStorefrontContextRoutes(app: Express, context: AppContext): void {
  const { publicStorefrontContextService } = context;
  const bindingValues = bindingValueService(context);
  if (bindingValues) {
    app.use("/api/public/stores/:storeId/storefront/binding-values", createPublicBindingValuesRouter(bindingValues));
  }
  const access = accessService(context);
  if (access) app.use("/api/public/stores/:storeId/storefront/access", createPublicAccessRouter(access, context.routeDependencies.storeBilling ? (storeId) => context.routeDependencies.storeBilling!.isPaused(storeId) : undefined));
  const reviews = reviewService(context);
  if (reviews) app.use("/api/public/stores/:storeId/reviews", createPublicReviewRouter(reviews));
  const themePackages = packageService(context);
  if (themePackages) app.use("/api/public", createPublicThemeVersionRouter(themePackages));
  const metaobjects = context.routeDependencies.metaobjectService;
  if (metaobjects) {
    app.use("/api/public/stores/:storeId/storefront/metaobjects", createPublicMetaobjectRouter(new PublicMetaobjectService(metaobjects)));
  }
  if (publicStorefrontContextService) {
    app.use(
      "/api/public/stores/:storeId/storefront/context",
      createPublicStorefrontContextRouter(publicStorefrontContextService),
    );
  }
}

export function mountStorefrontRoutes(app: Express, context: AppContext): void {
  // Uploaded themes live in the database; make the ones this store uses known before any storefront route resolves a theme.
  const themePackages = packageService(context);
  // Best effort: a store without uploaded themes must never fail because this lookup did.
  if (themePackages) app.use("/api/stores/:storeId", (request, _response, next) => { themePackages.registerStoreThemes(String(request.params.storeId)).then(() => next(), () => next()); });
  const { routeDependencies: deps, authProvider, storefrontService, publicStorefrontApi, storefrontStarterApi } = context;

  // Public + legacy explicit routes first.
  //
  // This router no longer has router-wide auth, so routes it doesn't
  // recognize safely fall through to the routers below.
  app.use(
    "/api/stores/:storeId/storefront",
    createStorefrontRouter(
      storefrontService,
      publicStorefrontApi,
      authProvider,
    ),
  );

  const access = accessService(context);
  if (access) app.use("/api/stores/:storeId/storefront", createMerchantAccessRouter(access, authProvider));
  const library = libraryService(context);
  if (library) app.use("/api/stores/:storeId/storefront", createThemeLibraryRouter(library, authProvider, new DesignService(context.routeDependencies.commerceDatabase!)));
  const tokens = tokenService(context);
  if (tokens) app.use("/api/stores/:storeId", createDeveloperTokenRouter(tokens, authProvider));
  const merchantReviews = reviewService(context);
  if (merchantReviews) app.use("/api/stores/:storeId/reviews", createMerchantReviewRouter(merchantReviews, authProvider));
  if (themePackages) app.use("/api/stores/:storeId", createThemePackageRouter(themePackages, authProvider, tokens));
  const upgradeDatabase = context.routeDependencies.commerceDatabase;
  if (themePackages && upgradeDatabase) app.use("/api/stores/:storeId", createThemeUpgradeRouter(new ThemeUpgradeService(upgradeDatabase), authProvider));
  // Moving a draft built from an earlier starter layout of a Jelly theme to the current layout.
  if (upgradeDatabase) app.use("/api/stores/:storeId", createLayoutUpgradeRouter(new LayoutUpgradeService(upgradeDatabase), authProvider));
  // The shared header, footer and overlay groups (theme plan T6).
  if (upgradeDatabase) app.use("/api/stores/:storeId", createSectionGroupsRouter(new SectionGroupService(upgradeDatabase), authProvider));
  const bindingValues = bindingValueService(context);
  if (bindingValues) {
    app.use("/api/stores/:storeId/storefront", createEditorBindingValuesRouter(bindingValues, authProvider));
  }

  if (storefrontStarterApi) {
    app.use(
      "/api/stores/:storeId/storefront/starters",
      createStorefrontStarterRouter(storefrontStarterApi, authProvider),
    );
  }

  app.use(
    "/api/stores/:storeId/storefront",
    createStorefrontWorkspaceRouter(
      deps.storefrontWorkspaceApi ??
      defaultStorefrontWorkspaceApi,
      authProvider,
    ),
  );

  if (deps.storefrontCompilerApi) {
    app.use(
      "/api/stores/:storeId/storefront",
      createStorefrontCompilerRouter(
        deps.storefrontCompilerApi,
        authProvider,
      ),
    );
  } else {
    app.post(
      "/api/stores/:storeId/storefront/validate",
      requireMerchant(authProvider),
      requireStorePermission("storefront:view"),
      (_request, response) => {
        response.status(503).json({
          error: {
            code: "STOREFRONT_COMPILER_NOT_CONFIGURED",
            message:
              "Storefront compiler is not configured.",
          },
        });
      },
    );

    app.post(
      "/api/stores/:storeId/storefront/preview/compile",
      requireMerchant(authProvider),
      requireStorePermission("storefront:view"),
      (_request, response) => {
        response.status(503).json({
          error: {
            code: "STOREFRONT_COMPILER_NOT_CONFIGURED",
            message:
              "Storefront compiler is not configured.",
          },
        });
      },
    );
  }

  if (deps.storefrontPublicationApi) {
    app.use(
      "/api/stores/:storeId/storefront",
      createStorefrontPublicationRouter(
        deps.storefrontPublicationApi,
        authProvider,
      ),
    );
  } else {
    app.post(
      "/api/stores/:storeId/storefront/publish",
      requireMerchant(authProvider),
      requireStorePermission("storefront:publish"),
      (_request, response) => {
        response.status(503).json({
          error: {
            code:
              "STOREFRONT_PUBLICATION_NOT_CONFIGURED",
            message:
              "Storefront publication service is not configured.",
          },
        });
      },
    );
  }
}
