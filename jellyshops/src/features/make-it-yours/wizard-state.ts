import { slotFilled, type BrandSlotValue, type KitSlot } from "@jelly/storefront-schema";

/** What the merchant has typed, by slot id. Lists hold one entry per box, empty ones included while typing. */
export type Draft = Record<string, BrandSlotValue>;

export const TEXT_LIMIT = 2000;

/** The number of boxes a list slot shows. */
export function listBoxes(slot: KitSlot): number {
  return slot.count ?? Math.max(slot.example && Array.isArray(slot.example) ? slot.example.length : 4, 1);
}

/** A plain-words problem with one answer, or "" when it is fine. Empty answers are never a problem here: see `requiredLeft`. */
export function slotProblem(slot: KitSlot, value: BrandSlotValue | undefined): string {
  if (typeof value === "string") {
    const limit = slot.max ?? TEXT_LIMIT;
    if (value.length > limit) return `This is ${value.length - limit} character${value.length - limit === 1 ? "" : "s"} too long. Try to keep it under ${limit}.`;
  }
  if (Array.isArray(value)) {
    const long = value.find((item) => item.length > 200);
    if (long !== undefined) return "Each one should be a short line, under 200 characters.";
  }
  return "";
}

/** Answers ready to save: empty text and empty list boxes are left out (the shop then keeps the design's own words). */
export function answersToSave(draft: Draft): Record<string, BrandSlotValue> {
  const out: Record<string, BrandSlotValue> = {};
  for (const [id, value] of Object.entries(draft)) {
    if (typeof value === "string") { if (value.trim()) out[id] = value; continue; }
    if (Array.isArray(value)) {
      // A gap in the middle would move later promises up, so keep the boxes' places until the last filled one.
      const last = value.map((item) => item.trim().length > 0).lastIndexOf(true);
      if (last >= 0) out[id] = value.slice(0, last + 1);
      continue;
    }
    if (value.mediaId) out[id] = value;
  }
  return out;
}

/** Required slots that are still empty, in the template's order. */
export function requiredLeft(slots: KitSlot[], draft: Draft): KitSlot[] {
  return slots.filter((slot) => slot.required && !slotFilled(draft[slot.id]));
}

/** Whether two drafts would save the same content. */
export function sameAnswers(a: Draft, b: Draft): boolean {
  return JSON.stringify(sortKeys(answersToSave(a))) === JSON.stringify(sortKeys(answersToSave(b)));
}

function sortKeys<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).sort(([x], [y]) => x.localeCompare(y))) as T;
}

/** What the preview frame draws: words as typed, photos as { url, alt } using the store's file list. */
export function previewValues(slots: KitSlot[], draft: Draft, photoUrl: (mediaId: string) => string | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const slot of slots) {
    const value = draft[slot.id];
    if (value === undefined) continue;
    if (typeof value === "string") { if (value.trim()) out[slot.id] = value; continue; }
    if (Array.isArray(value)) { if (value.some((item) => item.trim())) out[slot.id] = value.map((item) => item.trim()); continue; }
    const url = photoUrl(value.mediaId);
    if (url) out[slot.id] = { url, alt: value.alt ?? "" };
  }
  return out;
}

/** "Step 2 of 7". */
export function stepLabel(index: number, total: number): string {
  return `Step ${index + 1} of ${total}`;
}

/** Advice for the photo's shape, in words. */
export function shapeAdvice(shape: KitSlot["shape"]): string {
  switch (shape) {
    case "landscape": return "A wide photo works best, for example 1600 × 900 pixels.";
    case "portrait": return "A tall photo works best, for example 900 × 1200 pixels.";
    case "square": return "A square photo works best, for example 1200 × 1200 pixels.";
    default: return "Any clear photo of at least 1200 pixels across will do.";
  }
}
