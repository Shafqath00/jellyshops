import { describe, expect, it } from "vitest";
import type { KitSlot } from "@jelly/storefront-schema";
import { answersToSave, previewValues, requiredLeft, sameAnswers, slotProblem } from "./wizard-state";

const slots: KitSlot[] = [
  { id: "tagline", kind: "text", label: "Line", max: 10, required: true },
  { id: "promise", kind: "list", label: "Promises", count: 4 },
  { id: "heroPhoto", kind: "photo", label: "Photo", required: true },
];

describe("wizard answers", () => {
  it("leaves empty text and trailing empty list boxes out of what is saved", () => {
    expect(answersToSave({ tagline: "  ", promise: ["Free delivery", "", "Easy returns", "", ""], heroPhoto: { mediaId: "" } }))
      .toEqual({ promise: ["Free delivery", "", "Easy returns"] });
  });

  it("lists what is still needed", () => {
    expect(requiredLeft(slots, { tagline: "Hi" }).map((slot) => slot.id)).toEqual(["heroPhoto"]);
    expect(requiredLeft(slots, {}).map((slot) => slot.id)).toEqual(["tagline", "heroPhoto"]);
  });

  it("explains a long answer in plain words", () => {
    expect(slotProblem(slots[0], "twelve chars!")).toMatch(/3 characters too long/);
    expect(slotProblem(slots[0], "short")).toBe("");
  });

  it("treats a draft with only spaces added as unchanged", () => {
    expect(sameAnswers({ tagline: "Hi" }, { tagline: "Hi", promise: ["", ""] })).toBe(true);
    expect(sameAnswers({ tagline: "Hi" }, { tagline: "Hello" })).toBe(false);
  });

  it("builds preview values, using the store's file list for photos", () => {
    const values = previewValues(slots, { tagline: "Hi", promise: [" A ", ""], heroPhoto: { mediaId: "m1", alt: "Room" } }, (id) => id === "m1" ? "https://x/m1.webp" : undefined);
    expect(values).toEqual({ tagline: "Hi", promise: ["A", ""], heroPhoto: { url: "https://x/m1.webp", alt: "Room" } });
    expect(previewValues(slots, { heroPhoto: { mediaId: "gone" } }, () => undefined)).toEqual({});
  });
});
