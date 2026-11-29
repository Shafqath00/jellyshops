import { describe, expect, it } from "vitest";
import type { ProductOption, ProductVariant } from "@/lib/domain";
import { inOptionOrder } from "./draft";

const size: ProductOption = {
  id: "size", name: "Size", type: "variant", display: "buttons", required: true, position: 0,
  values: [{ id: "s", label: "S" }, { id: "m", label: "M" }, { id: "l", label: "L" }],
} as ProductOption;
const variant = (id: string, value: string) => ({ id, name: value.toUpperCase(), sku: "", priceMinor: 100, stock: 1, options: { size: value } }) as unknown as ProductVariant;

describe("inOptionOrder", () => {
  it("lists saved combinations in the order of the choices, not the order the database returned", () => {
    const saved = [variant("v1", "s"), variant("v2", "l"), variant("v3", "m")];
    expect(inOptionOrder(saved, [size]).map((item) => item.name)).toEqual(["S", "M", "L"]);
  });

  it("keeps combinations it cannot place at the end, in their original order", () => {
    const saved = [variant("v1", "gone"), variant("v2", "l"), variant("v3", "s")];
    expect(inOptionOrder(saved, [size]).map((item) => item.id)).toEqual(["v3", "v2", "v1"]);
  });
});
