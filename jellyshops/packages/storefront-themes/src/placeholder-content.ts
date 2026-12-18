/**
 * A design's starter shows its own photography in the template preview, so shoppers-to-be can see what the
 * design looks like. A store that installs the design starts like a fresh Shopify theme instead: every photo
 * is a neutral placeholder drawing until the owner adds their own. The placeholders are ordinary image
 * values, so every section draws them and the editor's photo control shows them, ready to be replaced.
 */
export const PLACEHOLDER_IMAGE_BASE = "/themes/placeholders";

/** Sections that can put words on top of the photo. With a darkening overlay switched on the words are light, so they get the dark drawings. */
const TEXT_OVER_PHOTO = new Set(["hero", "slideshow", "image-banner", "collection-header", "video-hero"]);
/** Hero layouts that put the words beside the photo, not on it. */
const SIDE_BY_SIDE = new Set(["split", "spotlight", "statement", "countdown"]);

/** True when a section draws light words over a darkened photo. */
export function wordsOverDarkPhoto(sectionType: string | undefined, settings: Record<string, unknown> | undefined): boolean {
  if (!sectionType || !TEXT_OVER_PHOTO.has(sectionType)) return false;
  // A hero without a saved layout is drawn as "split" (photo beside the words), like the renderer does.
  const layout = typeof settings?.layout === "string" ? settings.layout : sectionType === "hero" ? "split" : undefined;
  if (layout !== undefined && SIDE_BY_SIDE.has(layout)) return false;
  return typeof settings?.overlay === "number" && settings.overlay > 0;
}
/** Sections with one wide scene photo (a room, a story); other photos (cards, tiles, columns, menus) get object drawings. */
const SCENE_SECTIONS = new Set(["image-with-text", "custom-content", "shop-the-look", "featured-product", "image-gallery", "store-visit", "contact-store-info", "popup", "newsletter", "multicolumn-feature"]);

const PRODUCT_DRAWINGS = ["product-1", "product-2", "product-3", "product-4"];
const SCENE_DRAWINGS = ["lifestyle-1", "lifestyle-2"];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isPhoto = (value: unknown): value is { url: string } & Record<string, unknown> => isRecord(value) && typeof value.url === "string" && value.url.length > 0;

export function isPlaceholderImageUrl(url: unknown): boolean {
  return typeof url === "string" && url.startsWith(`${PLACEHOLDER_IMAGE_BASE}/`);
}

/** The drawing for the n-th photo of a section of this type. */
export function placeholderImageUrl(sectionType: string | undefined, index: number, dark = false): string {
  if (dark) return `${PLACEHOLDER_IMAGE_BASE}/${SCENE_DRAWINGS[index % SCENE_DRAWINGS.length]}-dark.svg`;
  if (sectionType && (SCENE_SECTIONS.has(sectionType) || TEXT_OVER_PHOTO.has(sectionType))) return `${PLACEHOLDER_IMAGE_BASE}/${SCENE_DRAWINGS[index % SCENE_DRAWINGS.length]}.svg`;
  return `${PLACEHOLDER_IMAGE_BASE}/${PRODUCT_DRAWINGS[index % PRODUCT_DRAWINGS.length]}.svg`;
}

/**
 * A copy of a starter pack (or any part of one) with every photo under an `image` key replaced by a placeholder
 * drawing. The photo's framing (`fit`) is kept; its focal point and alt text belonged to the old photo.
 */
export function withPlaceholderImages<T>(value: T): T {
  const counters = new Map<string, number>();
  type Section = { type: string; dark: boolean } | undefined;
  const next = (section: Section) => {
    const key = section?.type ?? "";
    const index = counters.get(key) ?? 0;
    counters.set(key, index + 1);
    return placeholderImageUrl(section?.type, index, section?.dark);
  };
  const walk = (item: unknown, section: Section): unknown => {
    if (Array.isArray(item)) return item.map((entry) => walk(entry, section));
    if (!isRecord(item)) return item;
    // The first node with a type and settings is the section; blocks inside it keep the section's type.
    const current = section ?? (typeof item.type === "string" && isRecord(item.settings)
      ? { type: item.type, dark: wordsOverDarkPhoto(item.type, item.settings) }
      : undefined);
    return Object.fromEntries(Object.entries(item).map(([key, entry]) => {
      if (key === "image" && isPhoto(entry)) {
        return [key, { url: next(current), alt: "", ...(typeof entry.fit === "string" ? { fit: entry.fit } : {}) }];
      }
      return [key, walk(entry, current)];
    }));
  };
  return walk(value, undefined) as T;
}
