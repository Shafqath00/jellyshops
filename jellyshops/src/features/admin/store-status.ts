import type { StatusTone } from "@/components/admin/status";

/** A store's plan as the store list reports it (backend/src/billing/store-badges.ts). */
export interface StoreBillingBadge {
  status: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
}

export interface StoreStatus {
  label: string;
  tone: StatusTone;
  /** Worth showing on the switcher button itself (needs the owner's attention or is time-limited). */
  prominent: boolean;
}

const DAY = 24 * 60 * 60 * 1000;

function daysLeft(until: string | null, now: number): number | null {
  if (!until) return null;
  const end = Date.parse(until);
  return Number.isNaN(end) ? null : Math.max(0, Math.ceil((end - now) / DAY));
}

/**
 * Plain words for a store's plan in the store switcher. Stores without billing (set up before plans, or exempt)
 * get no badge at all.
 */
export function storeStatus(billing: StoreBillingBadge | undefined, now = Date.now()): StoreStatus | null {
  if (!billing) return null;
  switch (billing.status) {
    case "trialing": {
      const days = daysLeft(billing.trialEndsAt, now);
      if (days === 0) return { label: "Trial ends today", tone: "warning", prominent: true };
      return { label: days === null ? "Free trial" : `Trial · ${days} ${days === 1 ? "day" : "days"} left`, tone: days !== null && days <= 3 ? "warning" : "info", prominent: true };
    }
    case "active": return { label: "Active", tone: "success", prominent: false };
    case "past_due": return { label: "Payment due", tone: "critical", prominent: true };
    case "expired": return { label: billing.trialEndsAt ? "Trial ended" : "Needs a plan", tone: "warning", prominent: true };
    case "paused": return { label: "Paused", tone: "critical", prominent: true };
    case "canceled": return { label: "Plan cancelled", tone: "critical", prominent: true };
    default: return null;
  }
}
