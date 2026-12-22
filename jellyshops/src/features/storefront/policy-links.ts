import { POLICY_KINDS, SOCIAL_PLATFORMS, storePath, type PolicyKind, type StorePreferences } from "@jelly/storefront-schema";
import type { NavigationResource } from "@/features/navigation/resource-links";
import { englishWord, type WordLookup } from "@jelly/storefront-schema";

const POLICY_WORDS = { refund: "footer.refundPolicy", privacy: "footer.privacyPolicy", terms: "footer.terms", shipping: "footer.shippingPolicy" } as const satisfies Record<PolicyKind, string>;

type MenuItemLike = { target: { kind: string; resourceId?: string; url?: string }; children?: MenuItemLike[] };
type MenuLike = { items?: MenuItemLike[] };

/**
 * The store's published policy pages (Settings > Store preferences > Policies), in a fixed order. A policy whose page
 * is missing or not published is left out, so shoppers never land on a "page not found". With `menus`, policies
 * already linked from one of the store's menus are left out too (the footer menu usually lists them).
 */
export function policyLinks(storeSlug: string, preferences: Pick<StorePreferences, "policies">, navigation: NavigationResource[] | null | undefined, menus?: Record<string, MenuLike> | null, word: WordLookup = englishWord): Array<{ kind: PolicyKind; label: string; href: string }> {
  if (!navigation) return [];
  const pages = navigation.filter((item) => item.kind === "page");
  const linked = new Set<string>();
  const visit = (items: MenuItemLike[] | undefined) => {
    for (const item of items ?? []) {
      if (item.target.kind === "page" && item.target.resourceId) linked.add(item.target.resourceId);
      if (item.target.kind === "external" && item.target.url) {
        const handle = /\/(?:pages\/)?([a-z0-9-]+)\/?$/.exec(item.target.url)?.[1];
        const page = handle ? pages.find((entry) => entry.handle === handle) : undefined;
        if (page) linked.add(page.id);
      }
      visit(item.children);
    }
  };
  for (const menu of Object.values(menus ?? {})) visit(menu.items);
  return POLICY_KINDS.flatMap((kind) => {
    const handle = preferences.policies[kind];
    const page = handle ? pages.find((entry) => entry.handle === handle) : undefined;
    if (!page || linked.has(page.id)) return [];
    return [{ kind, label: word(POLICY_WORDS[kind]), href: storePath(storeSlug, `/pages/${encodeURIComponent(page.handle)}`) }];
  });
}

/** Every published policy page, menus or not (checkout footer, cookie banner). */
export function allPolicyLinks(storeSlug: string, preferences: Pick<StorePreferences, "policies">, navigation: NavigationResource[] | null | undefined, word: WordLookup = englishWord) {
  return policyLinks(storeSlug, preferences, navigation, null, word);
}

/** "GB" -> "United Kingdom"; anything that isn't a two-letter code is shown as typed. */
function countryName(value: string): string {
  const code = value.trim();
  if (!/^[A-Za-z]{2}$/.test(code)) return code;
  try { return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code.toUpperCase()) ?? code; } catch { return code; }
}

export interface BusinessDetails { name: string; address: string; email: string; phone: string; /** Shown when the store is VAT registered and has entered its number. */ vatNumber: string }

/**
 * Who runs the store, for the line under the footer: the legal name (else the store name), the business address,
 * the contact email and the phone, from Settings > General. UK e-commerce rules expect shoppers to be able to find the
 * seller's name, address and email easily. Null when the store has given no address or email to show.
 */
export function businessDetails(preferences: Pick<StorePreferences, "business">, store: { name: string; contactEmail?: string | null; vatRegistered?: boolean; vatNumber?: string | null }): BusinessDetails | null {
  const { legalName, phone, address } = preferences.business;
  const place = [address.line1, address.line2, address.city, address.region, address.postalCode, countryName(address.country)].map((part) => part.trim()).filter(Boolean).join(", ");
  const email = store.contactEmail?.trim() ?? "";
  if (!place && !email) return null;
  return { name: legalName.trim() || store.name, address: place, email, phone: phone.trim(), vatNumber: store.vatRegistered ? store.vatNumber?.trim() ?? "" : "" };
}

const SOCIAL_LABELS: Record<string, string> ={ instagram: "Instagram", facebook: "Facebook", x: "X", youtube: "YouTube", tiktok: "TikTok", pinterest: "Pinterest", linkedin: "LinkedIn", threads: "Threads" };

/**
 * Social links for the footer: the store's own (Settings > Store preferences > Social media) first, then any the
 * theme settings still hold for platforms the store hasn't filled in.
 */
export function storeSocialLinks(preferences: Pick<StorePreferences, "social">, themeLinks: Array<{ id: string; label: string; href: string }>): Array<{ id: string; label: string; href: string }> {
  const own = SOCIAL_PLATFORMS.flatMap((id) => preferences.social[id] ? [{ id, label: SOCIAL_LABELS[id] ?? id, href: preferences.social[id] }] : []);
  const ownIds = new Set<string>(own.map((link) => link.id));
  return [...own, ...themeLinks.filter((link) => !ownIds.has(link.id))];
}
