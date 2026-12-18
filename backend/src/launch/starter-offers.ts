/**
 * Offers and promises a design's starter text makes ("Free UK delivery over £40", "2-year warranty") that an owner
 * may not be able to keep. While the draft still holds the starter's exact words, Go live lists them so the owner
 * confirms each one is true for their shop or changes it.
 */
const OFFER = /\bfree\b[^.]{0,24}\b(delivery|shipping|returns?|samples?|gift)\b|\b\d+[- ]?(day|days|year|years|month|months)\b[^.]{0,20}\b(returns?|guarantee|warranty|trial|refund)\b|\b\d+[- ]?year\b|\b(warranty|guarantee|money[- ]back)\b|\b(next|same)[- ]day\b|\d+\s?% off\b|\bsave \d+/i;
/** Keys whose text is a link, address, id or picture, never words shoppers read. */
const NOT_WORDS = new Set(["url", "href", "link", "target", "id", "handle", "image", "alt", "type", "kind", "layout", "icon", "color", "colour"]);

function strings(value: unknown, out: Set<string> = new Set(), key = ""): Set<string> {
  if (typeof value === "string") { if (!NOT_WORDS.has(key) && value.length > 3 && value.length < 160) out.add(value.trim()); }
  else if (Array.isArray(value)) for (const item of value) strings(item, out, key);
  else if (value && typeof value === "object") for (const [name, item] of Object.entries(value)) strings(item, out, name);
  return out;
}

/** Offer lines in the starter that appear word for word in the shop's current design, in the order the starter has them. */
export function unchangedStarterOffers(starter: unknown, draft: unknown): string[] {
  const now = strings(draft);
  return [...strings(starter)].filter((line) => OFFER.test(line) && now.has(line));
}
