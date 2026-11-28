import type { NewStoreTerms } from "../billing/store-badges.js";
import type {
  CreateStoreInput,
  MerchantAccount,
  StoreSummary,
  VerifiedMerchantIdentity,
} from "./types.js";

export interface TenantRepository {
  resolveMerchant(identity: VerifiedMerchantIdentity): Promise<MerchantAccount>;
  listStores(userId: string): Promise<StoreSummary[]>;
  createStore(userId: string, input: CreateStoreInput): Promise<StoreSummary>;
  /** What a new store would cost this person (trial left, price, store count); optional for test doubles. */
  newStoreTerms?(userId: string): Promise<NewStoreTerms>;
}
