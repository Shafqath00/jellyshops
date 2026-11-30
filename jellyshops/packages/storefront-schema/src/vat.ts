/**
 * VAT basics, shared by checkout (backend), the storefront and the admin. Plain functions, no zod.
 *
 * Prices on Jellyshop are VAT-inclusive (what UK shoppers expect), so VAT never changes what a shopper pays: it is the
 * part of the total that is VAT, shown as "Includes £x VAT". Delivery counts too, as it follows the goods' rate.
 * One rate per store; zero-rated or exempt products are not handled yet.
 */
export interface VatDetails {
  /** VAT rate in percent, e.g. 20. */
  rate: number;
  /** The store's VAT number, shown on receipts and the storefront; may be empty while registration is pending. */
  number: string;
}

export const DEFAULT_VAT_RATE = 20;
export const MAX_VAT_RATE = 50;

/** The VAT inside a VAT-inclusive amount, rounded to the nearest minor unit. */
export function includedVat(totalMinor: number, ratePercent: number): number {
  if (!Number.isFinite(totalMinor) || totalMinor <= 0 || !Number.isFinite(ratePercent) || ratePercent <= 0) return 0;
  return Math.round(totalMinor * ratePercent / (100 + ratePercent));
}

/** "gb 123 4567 89" -> "GB123456789". */
export function normaliseVatNumber(value: string): string {
  return value.replace(/[\s.-]/g, "").toUpperCase();
}

/**
 * A plain-language problem with a VAT number, or null when it looks right. UK numbers are GB + 9 or 12 digits (or GBGD/GBHA
 * + 3 for government bodies); other countries are two letters + 2 to 13 letters or digits. The shape is checked, not
 * whether HMRC knows the number.
 */
export function vatNumberProblem(value: string): string | null {
  const number = normaliseVatNumber(value);
  if (!number) return null;
  if (number.startsWith("GB")) {
    return /^GB(\d{9}|\d{12}|GD\d{3}|HA\d{3})$/.test(number) ? null : "A UK VAT number is GB followed by 9 digits, for example GB123456789.";
  }
  return /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(number) ? null : "Start with the two-letter country code, for example GB123456789.";
}

/** Reads a VAT copy saved on an order (or null when the order was sold without VAT). */
export function readVatSnapshot(value: unknown): VatDetails | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const rate = Number(raw.rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > MAX_VAT_RATE) return null;
  return { rate, number: typeof raw.number === "string" ? raw.number : "" };
}

/** "20%" or "5.5%". */
export function vatRateLabel(ratePercent: number): string {
  return `${Number.isInteger(ratePercent) ? ratePercent : Number(ratePercent.toFixed(2))}%`;
}
