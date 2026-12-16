import { describe, expect, it } from "vitest";
import { dynamicBindingSchema } from "./dynamic-sources.js";
import { kitDefinitionSchema, missingRequiredSlots, readBrandKit, slotFilled, validateBrandKit, valueSuitsSlot, type KitDefinition } from "./brand-kit.js";

const kit: KitDefinition = {
  slots: [
    { id: "tagline", kind: "text", label: "Your shop in one line", max: 20, required: true },
    { id: "heroPhoto", kind: "photo", label: "Main photo", required: true },
    { id: "promise", kind: "list", label: "Reasons", count: 2 },
  ],
};

describe("brand kit document", () => {
  it("accepts text, lists and photos", () => {
    const result = validateBrandKit({ version: 1, slots: { tagline: "Beds for sleep", promise: ["a", "b"], heroPhoto: { mediaId: "m1", alt: "Room" } } });
    expect(result.ok).toBe(true);
  });

  it("refuses unknown shapes and bad slot ids with a plain problem", () => {
    expect(validateBrandKit({ version: 1, slots: { "Bad Id": "x" } }).ok).toBe(false);
    expect(validateBrandKit({ version: 1, slots: { tagline: 12 } }).ok).toBe(false);
    expect(validateBrandKit({ version: 2, slots: {} }).ok).toBe(false);
  });

  it("reads leniently: unreadable entries are dropped, never thrown", () => {
    expect(readBrandKit(null).slots).toEqual({});
    expect(readBrandKit({ slots: { tagline: "ok", promise: [1, 2], "bad id": "x" } }).slots).toEqual({ tagline: "ok" });
  });

  it("knows when a slot is filled and which required ones are missing", () => {
    expect(slotFilled("  ")).toBe(false);
    expect(slotFilled(["", " "])).toBe(false);
    expect(slotFilled({ mediaId: "m" })).toBe(true);
    expect(missingRequiredSlots(kit, readBrandKit({ slots: { tagline: "Hi" } })).map((slot) => slot.id)).toEqual(["heroPhoto"]);
  });

  it("checks a value against the kind of slot it fills", () => {
    const [tagline, photo, promise] = kit.slots;
    expect(valueSuitsSlot(tagline, "x".repeat(21))).toBe(false);
    expect(valueSuitsSlot(tagline, ["a"])).toBe(false);
    expect(valueSuitsSlot(photo, { mediaId: "m" })).toBe(true);
    expect(valueSuitsSlot(promise, ["a", "b", "c"])).toBe(false);
  });
});

describe("kit definition", () => {
  it("refuses a slot listed twice", () => {
    const twice = { slots: [{ id: "a", kind: "text", label: "A" }, { id: "a", kind: "text", label: "B" }] };
    expect(kitDefinitionSchema.safeParse(twice).success).toBe(false);
  });
});

describe("brand binding", () => {
  it("is a valid dynamic binding, with an optional list position", () => {
    expect(dynamicBindingSchema.safeParse({ kind: "brand", slot: "tagline" }).success).toBe(true);
    expect(dynamicBindingSchema.safeParse({ kind: "brand", slot: "promise", index: 3 }).success).toBe(true);
    expect(dynamicBindingSchema.safeParse({ kind: "brand", slot: "promise", index: 40 }).success).toBe(false);
    expect(dynamicBindingSchema.safeParse({ kind: "brand", slot: "Not valid" }).success).toBe(false);
  });
});
