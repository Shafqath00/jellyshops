import { storeUrl } from "@jelly/storefront-schema";

/**
 * Where "View your shop" goes. A shop that has not gone live shows visitors "Opening soon"; its own people get a
 * short-lived preview link from the backend, which the shop's `/api/storefront-preview` route swaps for a preview
 * cookie before showing the page. If the link can't be made (older backend, no preview secret) the plain address is
 * used, which is what a live shop needs anyway.
 */
export interface ShopPreview { address: string; /** False when the shop has never published a design: there is nothing to show yet. */ published: boolean }

export async function shopPreviewAddress(input: { apiOrigin: string; storeId: string; slug: string; token: string; here: string; path?: string }, fetcher: typeof fetch = fetch): Promise<ShopPreview> {
  const page = input.path ?? "/";
  const plain = new URL(storeUrl(input.slug, page), input.here).toString();
  try {
    const response = await fetcher(`${input.apiOrigin}/api/stores/${encodeURIComponent(input.storeId)}/storefront/access/preview`, {
      method: "POST", headers: { Authorization: `Bearer ${input.token}` },
    });
    const body = await response.json().catch(() => ({})) as { token?: unknown; published?: unknown };
    const published = body.published !== false;
    if (!response.ok || typeof body.token !== "string") return { address: plain, published };
    const target = new URL("/api/storefront-preview", new URL(plain).origin);
    target.search = new URLSearchParams({ store: input.slug, token: body.token, next: page }).toString();
    return { address: target.toString(), published };
  } catch {
    return { address: plain, published: true };
  }
}
