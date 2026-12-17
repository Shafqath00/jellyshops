import { listKitThemeIds } from "@jelly/storefront-themes/kit";
import { describe, expect, it } from "vitest";
import { categories, KIT_THEMES, landingPath, recommendedByCategory, recommendedThemes, suggestedTheme, themes } from "@/app/onboarding/steps";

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

  it("lists exactly the designs that have a brand kit, and lands those shops in Make it yours", () => {
    expect([...KIT_THEMES].sort()).toEqual([...listKitThemeIds()].sort());
    expect(landingPath("jelly-resthaven")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("jelly-avenue")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("jelly-forma")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("jelly-diode")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("jelly-harbour")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("fresh-market")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("artisan-boutique")).toBe("/admin/online-store/make-it-yours?welcome=1");
    expect(landingPath("some-unknown-design")).toBe("/admin?welcome=1");
  });
});
