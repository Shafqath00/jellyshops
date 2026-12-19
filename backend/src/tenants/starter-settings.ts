/**
 * What a new shop starts with, so its owner has a working delivery charge and the right clock before touching
 * Settings (Shopify does the same: a "Standard" home rate is there on day one). Every value can be changed in
 * Settings > Shipping and delivery and Settings > General; nothing here is shown to shoppers until the shop goes live.
 */
export interface StarterSettings {
  shippingMinor: number;
  freeShippingOverMinor: number;
  shippingCopy: string;
  timezone: string | null;
}

const BY_COUNTRY: Readonly<Record<string, StarterSettings>> = {
  GB: { shippingMinor: 395, freeShippingOverMinor: 5000, shippingCopy: "Standard delivery, usually 3 to 5 working days.", timezone: "Europe/London" },
  US: { shippingMinor: 599, freeShippingOverMinor: 7500, shippingCopy: "Standard delivery, usually 3 to 7 business days.", timezone: null },
  IN: { shippingMinor: 4900, freeShippingOverMinor: 99900, shippingCopy: "Standard delivery, usually 3 to 7 working days.", timezone: "Asia/Kolkata" },
};

/** The starting delivery charge and time zone for a shop in this country, or null for a country without defaults. */
export function starterSettings(country: string): StarterSettings | null {
  return BY_COUNTRY[country.toUpperCase()] ?? null;
}
