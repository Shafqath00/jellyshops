import { describe, expect, it } from "vitest";
import { isPlaceholderImageUrl, withPlaceholderImages } from "./placeholder-content";
import { listStarterPacks } from "./starter-packs";

/** Every image value in a pack, with the type of the section it sits in. */
function photos(value: unknown, section?: string, found: Array<{ url: string; section?: string }> = []) {
  if (Array.isArray(value)) value.forEach((item) => photos(item, section, found));
  else if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const type = section ?? (typeof record.type === "string" && record.settings && typeof record.settings === "object" ? record.type : undefined);
    for (const [key, item] of Object.entries(record)) {
      if (key === "image" && item && typeof item === "object" && typeof (item as { url?: unknown }).url === "string") found.push({ url: (item as { url: string }).url, section: type });
      else photos(item, type, found);
    }
  }
  return found;
}

describe("placeholder pictures for a freshly installed design", () => {
  it("replaces every photo of every design, keeps the preview's own photos untouched", () => {
    for (const pack of listStarterPacks()) {
      const before = photos(pack);
      const after = photos(withPlaceholderImages(pack));
      expect(after.length, pack.id).toBe(before.length);
      expect(after.every((photo) => isPlaceholderImageUrl(photo.url)), pack.id).toBe(true);
      expect(photos(pack).some((photo) => !isPlaceholderImageUrl(photo.url)), pack.id).toBe(before.length > 0);
    }
  });

  it("uses light drawings for heroes with words beside the photo or on a pale wash", () => {
    const hero = (settings: Record<string, unknown>) => photos(withPlaceholderImages({ section: { id: "h", type: "hero", settings: { ...settings, image: { url: "/a.webp" } }, blocks: [] } }))[0].url;
    expect(hero({ layout: "split", overlay: 40 })).not.toMatch(/-dark/);
    expect(hero({ layout: "overlay", overlay: 0 })).not.toMatch(/-dark/);
    expect(hero({ layout: "overlay", overlay: 45 })).toMatch(/-dark\.svg$/);
    // No saved layout: the renderer draws a split hero, so the words are beside the photo.
    expect(hero({ overlay: 8 })).not.toMatch(/-dark/);
  });

  it("uses dark drawings where light words sit on a darkened photo and varies the drawings", () => {
    const pack = { templates: [{ type: "home", layout: { sections: [
      { kind: "inline", section: { id: "h", type: "hero", settings: { layout: "overlay", overlay: 30, image: { url: "/a.webp", alt: "Bed", fit: "cover", focalPoint: { x: 1, y: 1 } } }, blocks: [] } },
      { kind: "inline", section: { id: "g", type: "category-grid", settings: {}, blocks: [
        { id: "1", type: "collection-card", settings: { image: { url: "/b.webp" } } },
        { id: "2", type: "collection-card", settings: { image: { url: "/c.webp" } } },
      ] } },
    ] } }] };
    const [hero, first, second] = photos(withPlaceholderImages(pack));
    expect(hero.url).toMatch(/-dark\.svg$/);
    expect(first.url).not.toBe(second.url);
    const heroImage = (withPlaceholderImages(pack).templates[0].layout.sections[0].section.settings as { image: unknown }).image;
    expect(heroImage).toEqual({ url: hero.url, alt: "", fit: "cover" });
  });
});
