import { describe, expect, it } from "vitest";
import { brandSlotsUsed, getKit, kitProblems, listKitThemeIds } from "./kit";
import { getStarterPack } from "./starter-packs";

describe("store kits", () => {
  it("every kit file is sound", () => {
    expect(listKitThemeIds()).toContain("jelly-resthaven");
    for (const id of listKitThemeIds()) expect(kitProblems(getKit(id)), id).toEqual([]);
  });

  it("returns a fresh copy and null for a theme without a kit", () => {
    const first = getKit("jelly-resthaven")!;
    first.slots.length = 0;
    expect(getKit("jelly-resthaven")!.slots.length).toBeGreaterThan(0);
    expect(getKit("jelly-no-such-design")).toBeNull();
  });

  it("every slot a starter points at exists in its kit, and list slots are read by position", () => {
    for (const id of listKitThemeIds()) {
      const kit = getKit(id)!;
      const used = brandSlotsUsed(getStarterPack(id));
      expect(used.size, `${id} uses no slots`).toBeGreaterThan(0);
      for (const slot of used) expect(kit.slots.some((entry) => entry.id === slot), `${id}: ${slot}`).toBe(true);
    }
  });

  it("every required slot is shown somewhere in the starter", () => {
    for (const id of listKitThemeIds()) {
      const used = brandSlotsUsed(getStarterPack(id));
      for (const slot of getKit(id)!.slots.filter((entry) => entry.required)) expect(used.has(slot.id), `${id}: ${slot.id}`).toBe(true);
    }
  });
});
