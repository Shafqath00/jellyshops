/**
 * Delivery charges, the one rule checkout (backend) and the storefront (estimates) share. Plain functions, no zod.
 *
 * A shop delivers in its own country at `domesticMinor`, free once the items come to `freeOverMinor` or more (before
 * discount codes). It may also deliver to a list of other countries at one international charge. Anywhere else it
 * does not deliver.
 */
export interface DeliveryRates {
  /** The shop's own country (ISO code, e.g. "GB"). */
  country: string;
  domesticMinor: number;
  /** Free delivery in the shop's own country from this item total; null = never free. */
  freeOverMinor: number | null;
  /** The charge for the other countries; null = the shop only delivers at home. */
  internationalMinor: number | null;
  /** Other countries delivered to (ISO codes). Ignored while `internationalMinor` is null. */
  countries: readonly string[];
}

/** Most other countries a shop can list, so the list stays a short, readable choice at checkout. */
export const MAX_DELIVERY_COUNTRIES = 60;

const CODE = /^[A-Z]{2}$/;

/** Cleans a typed or saved list: upper-case two-letter codes, no repeats, never the shop's own country. */
export function normaliseDeliveryCountries(countries: readonly unknown[], homeCountry: string): string[] {
  const home = homeCountry.toUpperCase();
  const seen = new Set<string>();
  for (const value of countries) {
    const code = typeof value === "string" ? value.trim().toUpperCase() : "";
    if (CODE.test(code) && code !== home) seen.add(code);
  }
  return [...seen].slice(0, MAX_DELIVERY_COUNTRIES);
}

/** Countries a shopper may choose at checkout: the shop's own first, then the others in the order the shop listed them. */
export function deliveryCountries(rates: DeliveryRates): string[] {
  const home = rates.country.toUpperCase();
  return rates.internationalMinor === null ? [home] : [home, ...normaliseDeliveryCountries(rates.countries, home)];
}

/** The delivery charge to `country` for items worth `subtotalMinor`, or null when the shop does not deliver there. */
export function deliveryChargeFor(rates: DeliveryRates, country: string, subtotalMinor: number): number | null {
  const code = country.trim().toUpperCase();
  if (code === rates.country.toUpperCase()) {
    if (rates.freeOverMinor !== null && subtotalMinor >= rates.freeOverMinor) return 0;
    return rates.domesticMinor;
  }
  if (rates.internationalMinor !== null && deliveryCountries(rates).includes(code)) return rates.internationalMinor;
  return null;
}

/** How much more to spend for free delivery at home, or null when free delivery is off or already reached. */
export function freeDeliveryShortfall(rates: DeliveryRates, subtotalMinor: number): number | null {
  if (rates.freeOverMinor === null || rates.domesticMinor === 0) return null;
  const left = rates.freeOverMinor - subtotalMinor;
  return left > 0 ? left : null;
}
