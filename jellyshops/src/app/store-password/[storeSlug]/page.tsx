import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerStorefront } from "@/features/storefront/server-storefront";
import { loadAccessStatus, loadStoreDetails } from "@/features/storefront-access/access-api";
import { StorefrontPasswordPage } from "@/features/storefront-access/password-page";
import { storeLinkSettings } from "@jelly/storefront-schema";

/** Where the shop's own people sign in: the admin host once shop subdomains are on, else this site. */
function ownerSignIn(): string {
  const settings = storeLinkSettings();
  if (settings.mode !== "subdomain") return "/admin";
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(settings.rootDomain);
  return `${local ? "http" : "https"}://admin.${settings.rootDomain}/admin`;
}

/**
 * The password page of a protected store, or "Opening soon" for a shop that has not gone live yet. Shoppers never visit this address: `src/proxy.ts` shows it in place of a
 * store page until they enter the password. It is the same for everyone, so it may be cached with the store.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };
export function generateStaticParams() { return []; }

export default async function StorePasswordPage({ params }: { params: Promise<{ storeSlug: string }> }) {
  const { storeSlug } = await params;
  // A shop that has never published has no design to load; "Opening soon" only needs its name.
  const store = (await getServerStorefront(storeSlug))?.store ?? await loadStoreDetails(storeSlug);
  if (!store) notFound();
  const status = await loadAccessStatus(store.id, undefined);
  return <StorefrontPasswordPage storeSlug={store.slug} storeName={store.name} message={status.message} opening={status.opening === true} ownerHref={ownerSignIn()} />;
}
