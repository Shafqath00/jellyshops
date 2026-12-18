import { describe, expect, it } from "vitest";
import { categories, landingPath, recommendedByCategory, recommendedThemes, suggestedTheme, themes } from "@/app/onboarding/steps";

describe("onboarding design recommendations", () => {
  it("offers three different, known designs for every kind of shop, suggested one first", () => {
    const known = new Set<string>(themes.map((theme) => theme.id));
    for (const category of categories) {
      const picks = recommendedByCategory[category.id];
      expect(picks, category.id).toHaveLength(3);
      expect(new Set(picks).size).toBe(3);
      expect(picks.every((id) => known.has(id))).toBe(true);
      expect(suggestedTheme(category.id)).toBe(category.theme);
    }
  });

  it("falls back to the 'Other' picks for an unknown or missing kind of shop", () => {
    expect(recommendedThemes(undefined)).toEqual(recommendedByCategory.Other);
    expect(recommendedThemes("Something new")).toEqual(recommendedByCategory.Other);
  });

  it("lands every new shop on the guided dashboard", () => {
    expect(landingPath()).toBe("/admin?welcome=1");
  });
});
