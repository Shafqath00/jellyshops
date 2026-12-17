import type { Express } from "express";
import { createMerchantBackInStockRouter, createPublicBackInStockRouter } from "../../back-in-stock/routes.js";
import { createMerchantOrderRouter } from "../../commerce/merchant-order-routes.js";
import { createDiscountRouter } from "../../discounts/routes.js";
import { DiscountService } from "../../discounts/service.js";
import { createOrderAlertRouter } from "../../order-alerts/routes.js";
import {
  createDigitalProductRouter,
  createNotificationRouter,
  createOrderNotificationRouter,
  createPublicDigitalRouter,
} from "../../commerce/notification-routes.js";
import { createOrderWorkerRouter } from "../../commerce/order-runtime.js";
import { createCommerceRouter, createPublicOrderRouter } from "../../commerce/routes.js";
import { createStripeConnectRouter } from "../../stripe/accounts/routes.js";
import { createAccountsV2WebhookRouter } from "../../stripe/webhooks/accounts-v2-route.js";
import { createConnectPaymentsWebhookRouter } from "../../stripe/webhooks/connect-payments-route.js";
import type { AppContext } from "../types.js";
import { pausedShopCheckoutGuard } from "../../billing/store-billing.js";

export function mountStripeWebhooks(app: Express, context: AppContext): void {
  const { routeDependencies: deps } = context;

  if (
    deps.stripeGateway &&
    deps.stripeAccountService &&
    deps.webhookSql
  ) {
    app.use(
      "/webhooks/stripe/accounts-v2",
      createAccountsV2WebhookRouter(
        deps.stripeGateway,
        deps.stripeAccountService,
        deps.webhookSql,
      ),
    );
  }

  if (
    deps.stripeGateway &&
    deps.webhookSql
  ) {
    app.use(
      "/webhooks/stripe/connect-payments",
      createConnectPaymentsWebhookRouter(
        deps.stripeGateway,
        deps.webhookSql,
        { database: deps.commerceDatabase, hooks: deps.orderRuntime?.hooks, onPaymentEvent: async (storeId, type) => {
          await Promise.all([
            context.storefrontRefresher?.storeChanged(storeId),
            type === "payment_intent.succeeded" ? context.storeActivity?.orderPaid(storeId) : undefined,
          ]);
        } },
      ),
    );
  }
}

export function mountOrderRuntimeRoutes(app: Express, context: AppContext): void {
  const { config, authProvider } = context;
  const { orderRuntime, merchantOrderService, checkoutService } = context.routeDependencies;
  if (orderRuntime) {
    if (orderRuntime.notifications) {
      const notifications = orderRuntime.notifications;
      app.use("/api/stores/:storeId/order-notifications", createNotificationRouter(orderRuntime.notifications, authProvider));
      app.use("/api/stores/:storeId/orders", createOrderNotificationRouter(orderRuntime.notifications, authProvider));
      if (config.stripe?.schedulerSecret) app.use("/internal/commerce/notifications/work", createOrderWorkerRouter(
        () => notifications.runWorker(1), config.stripe.schedulerSecret, () => notifications.queueStatus(),
      ));
    }
    app.use("/api/public/stores/:storeId/back-in-stock", createPublicBackInStockRouter(orderRuntime.backInStock));
    app.use("/api/stores/:storeId/back-in-stock", createMerchantBackInStockRouter(orderRuntime.backInStock, authProvider));
    if (orderRuntime.digital) {
      app.use("/api/stores/:storeId/digital-products", createDigitalProductRouter(orderRuntime.digital, authProvider));
      app.use("/api/public/stores/:storeId/digital", createPublicDigitalRouter(orderRuntime.digital));
    }
    if (config.stripe?.schedulerSecret) app.use("/internal/commerce/orders/work", createOrderWorkerRouter(orderRuntime.runWorkers, config.stripe.schedulerSecret));
    if (merchantOrderService && checkoutService) app.get("/api/public/stores/:storeId/orders/:publicToken/balance", async (req, res, next) => {
      try {
        res.setHeader("Cache-Control", "no-store");
        await checkoutService.assertPublicOrderAccess(String(req.params.storeId), req.ip || "unknown");
        res.json(await merchantOrderService.management.getPublicBalance(String(req.params.storeId), String(req.params.publicToken)));
      } catch (error) { next(error); }
    });
  }
}

export function mountCommerceRoutes(app: Express, context: AppContext): void {
  const { routeDependencies: deps, authProvider } = context;

  // Discount codes need the database; the public check runs through the checkout router.
  const discountDatabase = deps.commerceDatabase;
  if (discountDatabase) app.use("/api/stores/:storeId/discounts", createDiscountRouter(new DiscountService({ transaction: (work) => discountDatabase.transaction((transaction) => work(transaction as never)) }, deps.planLimits), authProvider));

  // New-order alerts (the admin bell and who gets the owner email).
  if (deps.ownerOrderAlerts) app.use("/api/stores/:storeId/order-alerts", createOrderAlertRouter(deps.ownerOrderAlerts, authProvider));

  if (deps.stripeAccountService) {
    app.use(
      "/api/stores/:storeId/stripe-connect",
      createStripeConnectRouter(
        deps.stripeAccountService,
        authProvider,
      ),
    );
  }

  // Can this shop take card payments? Storefronts ask before a shopper types their details (database only, no Stripe call).
  const accounts = deps.stripeAccountService;
  app.get("/api/public/stores/:storeId/payments-ready", (request, response, next) => {
    const ready = accounts && deps.stripeGateway ? accounts.getStoredPaymentReadiness(String(request.params.storeId)) : Promise.resolve(false);
    ready.then((value) => { response.set("Cache-Control", "public, max-age=60").json({ ready: value }); }).catch(next);
  });

  if (deps.checkoutService) {
    // A paused shop (trial ended or payment stopped, with BILLING_ENFORCED on) takes no new orders.
    if (deps.storeBilling) app.use("/api/public/stores/:storeId/checkout", pausedShopCheckoutGuard(deps.storeBilling));
    app.use(
      "/api/public/stores/:storeId/checkout",
      createCommerceRouter(
        deps.checkoutService,
        deps.resolveCheckoutCustomer,
      ),
    );

    app.use(
      "/api/public/stores/:storeId/orders",
      createPublicOrderRouter(
        deps.checkoutService,
      ),
    );
  } else {
    // Keep the public checkout contract visible even when the server has not
    // been configured with Stripe/commerce dependencies. Returning an
    // explicit 503 is substantially more useful than Express' generic 404:
    // the route exists, but payment infrastructure is not available.
    app.use(
      "/api/public/stores/:storeId/checkout",
      (_request, response) => {
        response.status(503).json({
          error: {
            code: "CHECKOUT_NOT_CONFIGURED",
            message:
              "Checkout is not configured. Set the server Stripe and database environment variables.",
          },
        });
      },
    );

    app.use(
      "/api/public/stores/:storeId/orders",
      (_request, response) => {
        response.status(503).json({
          error: {
            code: "ORDERS_NOT_CONFIGURED",
            message:
              "Order lookup is not configured. Set the server Stripe and database environment variables.",
          },
        });
      },
    );
  }

  if (deps.merchantOrderService) {
    app.use(
      "/api/stores/:storeId/orders",
      createMerchantOrderRouter(
        deps.merchantOrderService,
        authProvider,
      ),
    );
  }
}
