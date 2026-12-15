import { describe, expect, it } from "vitest";
import { missingForPublish } from "./unfinished";

const base = { status: "DRAFT" as const, title: "Mug", description: "A sturdy stoneware mug for daily use.", media: [{ id: "m", url: "u", altText: null, position: 0 }], variants: [{ priceMinor: 900 }] } as never;
describe("missingForPublish", () => {
  it("is empty for a complete draft and for live or archived products", () => {
    expect(missingForPublish(base)).toEqual([]);
    expect(missingForPublish({ ...(base as object), status: "ACTIVE", media: [], description: "" } as never)).toEqual([]);
  });
  it("lists what a draft lacks", () => {
    expect(missingForPublish({ ...(base as object), media: [], description: "", variants: [{ priceMinor: 0 }] } as never)).toEqual(["a price", "a photo", "a description"]);
  });
});
