/**
 * Storefront password protection, as the frontend sees it. Shoppers keep an
 * access token in a cookie (set by `/api/storefront-access`); the backend checks
 * it, so no secret lives in the frontend.
 */
/** `opening`: the shop has not gone live yet; visitors see "Opening soon" and its owner previews it from the admin. */
export interface AccessStatus { protected: boolean; unlocked: boolean; message: string; opening?: boolean }
export interface AccessSettings { enabled: boolean; hasPassword: boolean; message: string }

import { storeCacheTag, storefrontCacheTag, storefrontFetchInit } from "@/features/storefront/storefront-cache";

const origin = () => (process.env.STOREFRONT_API_URL ?? process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

/**
 * The cookie that keeps a shopper past a store's password page. In production it carries the `__Host-` prefix, so
 * browsers only accept it when it is Secure, for the whole site and tied to this exact host: one shop's site can't plant
 * or overwrite it for another (shops share jellyshop.io). Renaming it asks visitors for the password once more.
 */
export const accessCookieName = (storeId: string, production = process.env.NODE_ENV === "production") =>
  `${production ? "__Host-" : ""}jelly-access-${storeId.replace(/[^\w-]/g, "")}`;

/**
 * Whether the store asks for a password and whether this token unlocks it.
 * If the status can't be read (backend without this feature, network error) the
 * store stays open: the pages come from the same backend and would not load anyway.
 * Without a token the answer is the same for every shopper, so it is cached with the store (and refreshed when the
 * merchant changes the password settings); a shopper's own token is always checked live.
 */
export async function loadAccessStatus(storeId: string, token: string | undefined, fetcher: typeof fetch = fetch): Promise<AccessStatus> {
  try {
    const response = await fetcher(`${origin()}/api/public/stores/${encodeURIComponent(storeId)}/storefront/access/status`, {
      ...(token ? { cache: "no-store" as const } : storefrontFetchInit([storeCacheTag(storeId)])),
      headers: { Accept: "application/json", ...(token ? { "x-storefront-access": token } : {}) },
    });
    if (!response.ok) return { protected: false, unlocked: true, message: "" };
    const body = await response.json() as Partial<AccessStatus>;
    return { protected: body.protected === true, unlocked: body.unlocked !== false, message: typeof body.message === "string" ? body.message : "", ...(body.opening === true ? { opening: true } : {}) };
  } catch {
    return { protected: false, unlocked: true, message: "" };
  }
}

/** The token for a correct password; throws a plain message otherwise. */
export async function requestAccessToken(storeId: string, password: string, fetcher: typeof fetch = fetch): Promise<string> {
  const response = await fetcher(`${origin()}/api/public/stores/${encodeURIComponent(storeId)}/storefront/access/unlock`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ password }),
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({})) as { token?: string; error?: { message?: string } };
  if (!response.ok || typeof body.token !== "string") throw new Error(response.status === 429 ? "Too many tries. Wait a minute and try again." : body.error?.message ?? "That password isn't right.");
  return body.token;
}

/** Swaps a short-lived owner preview link (from the admin) for a 12-hour preview token; null when it is wrong or old. */
export async function exchangePreviewToken(storeId: string, link: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const response = await fetcher(`${origin()}/api/public/stores/${encodeURIComponent(storeId)}/storefront/access/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ token: link }),
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({})) as { token?: unknown };
    return response.ok && typeof body.token === "string" ? body.token : null;
  } catch {
    return null;
  }
}

/** How long an owner's preview lasts on this device, matching the backend's session token. */
export const PREVIEW_COOKIE_SECONDS = 12 * 60 * 60;

/** A shop's id, name and address from its public details, cached with the shop; null when there is no such shop. */
export async function loadStoreDetails(slug: string, fetcher: typeof fetch = fetch): Promise<{ id: string; name: string; slug: string } | null> {
  try {
    const response = await fetcher(`${origin()}/api/public/storefronts/${encodeURIComponent(slug)}`, { ...storefrontFetchInit([storefrontCacheTag(slug)], undefined, "server"), headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const store = (await response.json() as { store?: { id?: unknown; name?: unknown; slug?: unknown } }).store;
    return store && typeof store.id === "string" && typeof store.name === "string" && typeof store.slug === "string" ? { id: store.id, name: store.name, slug: store.slug } : null;
  } catch {
    return null;
  }
}
