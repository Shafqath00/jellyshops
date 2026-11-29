/** Countries a shop can add to its delivery list (Settings > Shipping and delivery), nearest markets first. */
export const DELIVERY_COUNTRY_CHOICES = [
  "GB", "IE", "FR", "DE", "NL", "BE", "LU", "ES", "PT", "IT", "AT", "CH", "DK", "SE", "NO", "FI", "PL", "CZ", "GR",
  "US", "CA", "AU", "NZ", "AE", "SG", "JP", "IN",
] as const;

/** "FR" -> "France". */
export function countryName(code: string): string {
  try { return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code.toUpperCase()) ?? code; } catch { return code; }
}
