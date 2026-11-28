import type { StoreBillingBadge } from "../billing/store-badges.js";

export type StoreRole = "OWNER" | "ADMIN" | "DESIGNER" | "DEVELOPER" | "ORDER_MANAGER" | "STAFF";

export interface VerifiedMerchantIdentity {
  uid: string;
  email: string;
  name: string;
}

export interface StoreSummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  country: string;
  role: StoreRole;
  /** Plan status for the store switcher (absent where billing is not set up). */
  billing?: StoreBillingBadge;
}

export interface MerchantAccount {
  id: string;
  stores: StoreSummary[];
}

export interface CreateStoreInput {
  name: string;
  slug: string;
  currency: string;
  country: string;
}
