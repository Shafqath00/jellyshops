import type { RichTextDocument } from "@jelly/storefront-schema";
import { majorToMinor, minorToMajor, type ProductVariant } from "@/lib/domain";
import { hasVariantAxes, isUnlimitedStock, type DraftErrors, type ProductDraft } from "../draft";
import { weightToDraft } from "../shipping";

/** The rules for opening a saved product on the simple page, so nothing it already holds is lost or flattened. */

/** The words of a description without any formatting, or null when it has some (bold, a list, a heading, a photo…). */
export function plainWords(document: RichTextDocument | null | undefined): string | null {
  if (!document) return "";
  const paragraphs: string[] = [];
  for (const block of document.content as Array<{ type: string; attrs?: Record<string, unknown>; content?: Array<{ type: string; text?: string; marks?: unknown[] }> }>) {
    const align = block.attrs?.textAlign;
    if (block.type !== "paragraph" || (align && align !== "left")) return null;
    let text = "";
    for (const part of block.content ?? []) {
      if (part.type === "hardBreak") text += "\n";
      else if (part.type === "text" && !part.marks?.length) text += part.text ?? "";
      else return null;
    }
    paragraphs.push(text);
  }
  return paragraphs.join("\n\n").trim();
}

export const isCounted = (variant: ProductVariant) => variant.trackInventory !== false && !isUnlimitedStock(variant.stock);

export type OwnFields = { price: boolean; compareAtPrice: boolean; cost: boolean; weight: boolean };
const differs = (variants: ProductVariant[], read: (variant: ProductVariant) => number | undefined | null) => new Set(variants.map((variant) => read(variant) ?? null)).size > 1;

/** Which of the once-asked fields are different from one size or colour to the next. Those are changed per version instead. */
export function ownFields(draft: ProductDraft): OwnFields {
  const variants = hasVariantAxes(draft) ? draft.variants : [];
  return {
    price: differs(variants, (variant) => variant.priceMinor),
    compareAtPrice: differs(variants, (variant) => variant.compareAtPriceMinor),
    cost: differs(variants, (variant) => variant.costMinor),
    weight: differs(variants, (variant) => variant.weightGrams),
  };
}

/** Fills the once-asked fields from the versions: the value they all share, or empty when they differ. */
export function readShared(draft: ProductDraft): ProductDraft {
  if (!hasVariantAxes(draft) || !draft.variants.length) return draft;
  const own = ownFields(draft), first = draft.variants[0];
  const money = (minor: number | undefined | null) => minor == null ? "" : minorToMajor(minor);
  return {
    ...draft,
    // The price at the top always belongs to at least one version.
    price: draft.variants.some((variant) => variant.priceMinor === majorToMinor(draft.price)) ? draft.price : money(first.priceMinor),
    compareAtPrice: own.compareAtPrice ? "" : money(first.compareAtPriceMinor),
    cost: own.cost ? "" : money(first.costMinor),
    shipping: { ...draft.shipping, ...weightToDraft(own.weight ? undefined : first.weightGrams) },
    trackInventory: draft.variants.some(isCounted),
  };
}

/** A saved product as this page shows it. Used once, when it opens. */
export function openSaved(draft: ProductDraft): ProductDraft {
  const words = draft.descriptionDoc ? plainWords(draft.descriptionDoc) : null;
  return readShared(words === null ? draft : { ...draft, description: words });
}

/** The side panels that hold the rarer settings. */
export type PanelId = "photos" | "choices" | "category" | "organise" | "details" | "codes" | "unit" | "parcel" | "limits" | "questions" | "google" | "custom" | "downloads";

/** The panel a field lives in, for the ones that are not on the page itself. */
export const PANEL_OF: Partial<Record<keyof DraftErrors, PanelId>> = {
  categoryId: "category", unitPricing: "unit", barcode: "codes", lowStockThreshold: "codes", dimensions: "parcel", hsCode: "parcel", handle: "google", personalisation: "questions", quantityRule: "limits",
};
