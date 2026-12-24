import { describe, expect, it } from "vitest";
import { plainTextToRichTextDocument, type RichTextDocument } from "@jelly/storefront-schema";
import type { ProductVariant } from "@/lib/domain";
import { emptyDraft, type ProductDraft } from "../draft";
import { priceFollowers, shareField } from "./add-product-model";
import { openSaved, ownFields, plainWords, readShared } from "./saved-product";

const size = { id: "o1", name: "Size", type: "variant" as const, display: "buttons" as const, required: true, position: 0, values: ["s", "m", "l"].map((id, position) => ({ id, label: id.toUpperCase(), priceAdjustmentMinor: 0, position })) };
const version = (id: string, change: Partial<ProductVariant>): ProductVariant => ({ id: `v-${id}`, name: id, sku: "", priceMinor: 1000, stock: 2, trackInventory: true, options: { o1: id }, ...change });
const draft = (variants: ProductVariant[]): ProductDraft => ({ ...emptyDraft, title: "Mug", price: "10.00", options: [size], variants });

describe("opening a saved product", () => {
  it("tells plain words from a formatted description", () => {
    expect(plainWords(plainTextToRichTextDocument("One line\nand two.\n\nAnother."))).toBe("One line\nand two.\n\nAnother.");
    expect(plainWords(null)).toBe("");
    const bold = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }] }] }] } as unknown as RichTextDocument;
    const list = { type: "doc", content: [{ type: "bulletList", content: [] }] } as unknown as RichTextDocument;
    expect(plainWords(bold)).toBeNull();
    expect(plainWords(list)).toBeNull();
  });

  it("shows what every version shares, and leaves out what differs", () => {
    const opened = openSaved(draft([version("s", { compareAtPriceMinor: 1500, costMinor: 300, weightGrams: 350 }), version("m", { compareAtPriceMinor: 1500, costMinor: 400, weightGrams: 350 })]));
    expect(opened).toMatchObject({ compareAtPrice: "15.00", cost: "", shipping: { weight: "350", weightUnit: "g" }, trackInventory: true });
    expect(ownFields(opened)).toEqual({ price: false, compareAtPrice: false, cost: true, weight: false });
  });

  it("keeps the top price on a price some version really has", () => {
    expect(readShared(draft([version("s", { priceMinor: 1200 }), version("m", { priceMinor: 1400 })])).price).toBe("12.00");
    expect(readShared(draft([version("s", {}), version("m", { priceMinor: 1400 })])).price).toBe("10.00");
  });

  it("never catches a version with its own price while a new one is typed", () => {
    let now = draft([version("s", {}), version("m", { priceMinor: 100 }), version("l", { priceMinor: 1200 })]);
    const followers = priceFollowers(now);
    for (const price of ["1", "12", "12.5"]) now = shareField(now, { ...now, price }, "price", followers);
    expect(now.variants.map((variant) => variant.priceMinor)).toEqual([1250, 100, 1200]);
  });

  it("starts counting at none for versions that were never counted", () => {
    const before = draft([version("s", { trackInventory: false, stock: Number.MAX_SAFE_INTEGER }), version("m", {})]);
    expect(shareField(before, { ...before, trackInventory: true }, "trackInventory").variants.map((variant) => [variant.trackInventory, variant.stock])).toEqual([[true, 0], [true, 2]]);
  });
});
