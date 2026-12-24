import { describe, expect, it } from "vitest";
import { emptyDraft, withOptions } from "../draft";
import { cleanMoney, inPlainWords, inQuickOrder, shareField, shareWithNew, sharedFieldErrors, specLine, withSpecLine, withStarter } from "./add-product-model";
import { startChoice } from "./product-choices";

const base = { ...emptyDraft, title: "Mug", price: "12", stock: "3" };
const sized = () => shareWithNew(withOptions(base, [startChoice("size", 0, ["Small", "Large"])]).draft, new Set());

describe("add a product rules", () => {
  it("drops a currency sign but never guesses at a comma", () => {
    expect(["£12", "₹ 499", "12.50", "12,50"].map(cleanMoney)).toEqual(["12", "499", "12.50", "12,50"]);
  });

  it("gives every size the shared price, but leaves one with its own price alone", () => {
    const before = sized();
    expect(before.variants.map((variant) => [variant.name, variant.priceMinor, variant.stock])).toEqual([["Small", 1200, 3], ["Large", 1200, 3]]);
    before.variants[1].priceMinor = 1500;
    const after = shareField(before, { ...before, price: "14" }, "price");
    expect(after.variants.map((variant) => variant.priceMinor)).toEqual([1400, 1500]);
  });

  it("puts the price before, cost, weight and stock counting on every size", () => {
    const draft = sized();
    const steps = [["compareAtPrice", { compareAtPrice: "15" }], ["cost", { cost: "4" }], ["weight", { shipping: { ...draft.shipping, weight: "350", weightUnit: "g" as const } }], ["trackInventory", { trackInventory: false }]] as const;
    const done = steps.reduce((current, [field, change]) => shareField(current, { ...current, ...change }, field), draft);
    for (const variant of done.variants) expect(variant).toMatchObject({ compareAtPriceMinor: 1500, costMinor: 400, weightGrams: 350, trackInventory: false });
    const cleared = shareField(done, { ...done, compareAtPrice: "", cost: "" }, "compareAtPrice");
    expect(cleared.variants[0].compareAtPriceMinor).toBeUndefined();
  });

  it("only fills in versions that are new", () => {
    const draft = { ...sized(), cost: "4" };
    const known = new Set([draft.variants[0].id]);
    expect(shareWithNew(draft, known).variants.map((variant) => variant.costMinor)).toEqual([undefined, 400]);
  });

  it("still checks shared fields when there are sizes, in plain words", () => {
    const errors = sharedFieldErrors({ ...sized(), compareAtPrice: "10", cost: "abc" });
    expect(inPlainWords(errors)).toEqual({ compareAtPrice: "The price before should be higher than what shoppers pay now.", cost: "Use a number, like 4.50." });
    expect(sharedFieldErrors(sized())).toEqual({});
  });

  it("keeps Small, Medium, Large in order and own values after them", () => {
    const option = startChoice("size", 0, ["Large"]);
    const values = [{ ...option.values[0], position: 0 }, { ...option.values[0], id: "own", label: "350 ml", position: 1 }, { ...option.values[0], id: "s", label: "Small", position: 2 }];
    expect(inQuickOrder({ ...option, values }).values.map((value) => [value.label, value.position])).toEqual([["Small", 0], ["Large", 1], ["350 ml", 2]]);
  });

  it("reads and writes one specification line without touching the others", () => {
    const text = withSpecLine("Origin: Wales", "Material", "Steel");
    expect(text).toBe("Origin: Wales\nMaterial: Steel");
    expect(specLine(text, "material")).toBe("Steel");
    expect(withSpecLine(text, "Material", "")).toBe("Origin: Wales");
  });

  it("starts a description line on its own line", () => {
    expect(withStarter("", "Size: ")).toBe("Size: ");
    expect(withStarter("A tough mug. ", "Size: ")).toBe("A tough mug.\nSize: ");
  });
});
