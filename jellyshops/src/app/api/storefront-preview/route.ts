import { NextResponse } from "next/server";
import { storeUrl } from "@jelly/storefront-schema";
import { accessCookieName, exchangePreviewToken, loadStoreDetails, PREVIEW_COOKIE_SECONDS } from "@/features/storefront-access/access-api";

/**
 * `GET /api/storefront-preview?store=<slug>&token=<link>&next=/path`: the admin's "View your shop" for a shop that has
 * not gone live. The short-lived link token (made by the admin for a signed-in member of the shop) is swapped for a
 * 12-hour preview token in an httpOnly cookie, then the browser goes to the shop page with the token gone from the
 * address. A wrong or old link shows the shop's "Opening soon" page, as for any visitor.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("store") ?? "";
  const link = url.searchParams.get("token") ?? "";
  const next = url.searchParams.get("next") ?? "/";
  const page = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
  // Details only: a shop that has never published still has a name and an address.
  const store = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? await loadStoreDetails(slug) : null;
  if (!store) return NextResponse.json({ error: "This store isn't here." }, { status: 404 });
  const response = NextResponse.redirect(new URL(storeUrl(store.slug, page), url), 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  const token = link.length > 0 && link.length <= 200 ? await exchangePreviewToken(store.id, link) : null;
  if (token) response.cookies.set(accessCookieName(store.id), token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: PREVIEW_COOKIE_SECONDS });
  return response;
}
