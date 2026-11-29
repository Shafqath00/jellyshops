import type { AdminSummary } from "@/features/admin/api/admin-api";
import type { StoreBillingBadge } from "@/features/admin/store-status";

/** One thing a store should have before shoppers see it, in the owner's words. */
export interface LaunchItem {
  id: "payments" | "plan" | "products" | "policies" | "business" | "shipping";
  label: string;
  /** Why it matters, one sentence. */
  why: string;
  href: string;
  action: string;
  done: boolean;
}

/** Plan states in which a shop can trade; no billing at all means the shop was set up before plans (exempt). */
const TRADING_PLANS = new Set(["trialing", "active", "exempt"]);

/**
 * What to check before publishing, worst first: a shop without payments or a plan cannot take an order at all;
 * the others are about trust and the law. Built from the admin summary's setup flags (backend/src/admin/service.ts)
 * and the store's plan badge from /api/me.
 */
export function launchChecklist(setup: AdminSummary["setup"], billing: StoreBillingBadge | undefined): LaunchItem[] {
  return [
    { id: "payments", label: "Connect payments", why: "Without it, shoppers can fill their bag but cannot pay.", href: "/admin/payments", action: "Set up payments", done: Boolean(setup?.payments) },
    { id: "plan", label: "Choose a plan", why: "Your free trial has ended or this shop has no plan, so it cannot take orders.", href: "/admin/settings/billing", action: "Choose a plan", done: !billing || TRADING_PLANS.has(billing.status) },
    { id: "products", label: "Put at least one product on sale", why: "Shoppers will find an empty shop.", href: "/admin/products/new", action: "Add a product", done: Boolean(setup?.products) },
    { id: "policies", label: "Publish your shop policies", why: "Shoppers expect to read your refund, privacy, terms and delivery policies before they buy.", href: "/admin/settings/preferences/policies", action: "Review policies", done: Boolean(setup?.policies) },
    { id: "business", label: "Add your business address and email", why: "UK rules expect shoppers to be able to see who they are buying from.", href: "/admin/settings/general", action: "Add business details", done: Boolean(setup?.business) },
    { id: "shipping", label: "Set your delivery charge", why: "Shoppers see the delivery charge and details at checkout.", href: "/admin/settings/shipping", action: "Set delivery", done: Boolean(setup?.shipping) },
  ];
}

/** True when anything on the list is still to do. */
export function launchItemsMissing(items: LaunchItem[]): boolean {
  return items.some((item) => !item.done);
}
