import type { StoreBillingBadge } from "@/features/admin/store-status";

export interface MerchantStore {
  id: string; name: string; slug: string; currency: string; country: string; role: string;
  /** Plan status for the store switcher; absent where billing is not set up. */
  billing?: StoreBillingBadge;
}

/** What a new store would cost the signed-in person (`newStore` in GET /api/me). */
export interface NewStoreTerms {
  trialAvailable: boolean;
  trialDays: number;
  prices: { currency: string; monthMinor: number; yearMinor: number };
  storeCount: number;
  storeLimit: number;
}

/** Reads the new-store terms; null when the server does not send them (older backend). */
export async function loadNewStoreTerms(apiOrigin: string, accessToken: string, signal?: AbortSignal): Promise<NewStoreTerms | null> {
  const response = await fetch(`${apiOrigin}/api/me`, { signal, headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  if (!response.ok) return null;
  const body = await response.json().catch(() => null) as { newStore?: NewStoreTerms } | null;
  return body?.newStore ?? null;
}

const fallbackMessage = "Could not load your stores. Check your connection and retry.";

export async function loadMerchant(apiOrigin: string, accessToken: string, signal?: AbortSignal): Promise<MerchantStore[]> {
  const response = await fetch(`${apiOrigin}/api/me`, {
    signal,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "error" in body
      && typeof body.error === "object" && body.error !== null && "message" in body.error
      && typeof body.error.message === "string"
      ? body.error.message
      : fallbackMessage;
    throw new Error(message);
  }

  const stores = typeof body === "object" && body !== null && "stores" in body ? body.stores : null;
  if (!Array.isArray(stores)) throw new Error("The server returned an invalid store list. Retry loading.");
  return stores as MerchantStore[];
}
