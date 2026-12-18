import { checkStoreAddress, normaliseStoreAddress } from "@jelly/storefront-schema";
import { markets, type SetupMarket } from "@/features/auth/api/onboarding-api";

/** What the "Create new store" flow sends. The design is not asked: every new store starts with DEFAULT_STORE_DESIGN. */
export interface NewStoreInput { name: string; slug: string; country: SetupMarket; design: string }

/** The design a new store starts with (Jelly Minimal, which has "Make it yours"). Changed later in Online Store. */
export const DEFAULT_STORE_DESIGN = "jelly-signature";

/** A failed create, with the server code (STORE_SLUG_TAKEN means someone took the address since it was checked). */
export class CreateStoreError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

/** Other addresses to offer when one is taken: the same words with a shop word or the country added. All valid. */
export function addressAlternatives(slug: string, country: SetupMarket): string[] {
  const base = slug.replace(/-+$/, "").slice(0, 30);
  if (!base) return [];
  const words = [`${base}-shop`, `${base}-store`, `shop-${base}`, `${base}-${country.toLowerCase()}`, `the-${base}`, `${base}-co`];
  return [...new Set(words)].filter((candidate) => candidate !== slug && checkStoreAddress(candidate).ok);
}
export interface CreatedStore { id: string; slug: string; name: string }

/** A web address made from the store name (same rule as onboarding). */
export function slugFromName(value: string) {
  return normaliseStoreAddress(value);
}

/** Problems that stop the form, in plain words, by field. */
export function newStoreProblems(input: NewStoreInput): Partial<Record<keyof NewStoreInput, string>> {
  const problems: Partial<Record<keyof NewStoreInput, string>> = {};
  if (!input.name.trim()) problems.name = "Enter a store name.";
  const address = checkStoreAddress(input.slug);
  if (!address.ok) problems.slug = address.message;
  if (!markets[input.country]) problems.country = "Choose where the business is based.";
  return problems;
}

async function readFailure(response: Response, fallback: string): Promise<{ message: string; code?: string }> {
  const body = await response.json().catch(() => null) as { error?: { message?: string; code?: string } } | null;
  return { message: body?.error?.message ?? fallback, code: body?.error?.code };
}
async function readError(response: Response, fallback: string): Promise<string> {
  return (await readFailure(response, fallback)).message;
}

/** Is this web address free? Uses the same check as onboarding. */
export async function isAddressFree(apiOrigin: string, token: string, slug: string, signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`${apiOrigin}/api/onboarding/availability?slug=${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${token}` }, signal, cache: "no-store" });
  if (!response.ok) throw new Error(await readError(response, "Could not check the web address."));
  return Boolean((await response.json() as { available?: boolean }).available);
}

/**
 * Creates the store under the signed-in merchant, then installs the chosen design (when one is chosen).
 * A failed design install leaves the store in place; `designInstalled` says whether it worked.
 */
export async function createStore(apiOrigin: string, token: string, input: NewStoreInput): Promise<{ store: CreatedStore; designInstalled: boolean }> {
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const response = await fetch(`${apiOrigin}/api/stores`, {
    method: "POST", headers,
    body: JSON.stringify({ name: input.name.trim(), slug: input.slug, country: input.country, currency: markets[input.country].currency }),
  });
  if (!response.ok) {
    const failure = await readFailure(response, "Could not create the store. Try again.");
    throw new CreateStoreError(failure.message, failure.code);
  }
  const { store } = await response.json() as { store: CreatedStore };
  if (!input.design) return { store, designInstalled: false };
  const installed = await fetch(`${apiOrigin}/api/stores/${encodeURIComponent(store.id)}/storefront/starters/${encodeURIComponent(input.design)}/install`, { method: "POST", headers })
    .then((result) => result.ok).catch(() => false);
  return { store, designInstalled: installed };
}
