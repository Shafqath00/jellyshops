import { describe, expect, it } from "vitest";
import { getKit, kitProblems, listKitThemeIds } from "./kit";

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

});
