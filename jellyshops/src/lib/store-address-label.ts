import { storeLinkSettings, type StoreLinkSettings } from "@jelly/storefront-schema";

/**
 * A shop's address as owners read it, without "https://": "jellyshop.io/your-shop" today,
 * "your-shop.jellyshop.io" once shop subdomains are switched on.
 */
export function storeAddressLabel(slug: string, settings: StoreLinkSettings = storeLinkSettings()): string {
  const name = slug || "your-store";
  return settings.mode === "subdomain" ? `${name}.${settings.rootDomain}` : `${settings.rootDomain}/${name}`;
}

/** The part shown before the address box: "jellyshop.io/" (or ".jellyshop.io" after it, for subdomains). */
export function storeAddressPrefix(settings: StoreLinkSettings = storeLinkSettings()): { before: string; after: string } {
  return settings.mode === "subdomain" ? { before: "", after: `.${settings.rootDomain}` } : { before: `${settings.rootDomain}/`, after: "" };
}
