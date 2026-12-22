import type { PublicProduct } from "@jelly/storefront-renderer";
import { getStarterPack, listPresetPackIds, presetOfPack, splitPackId } from "@jelly/storefront-themes";
import { getDemoPack, type DemoPack, type DemoPackProduct } from "@jelly/storefront-themes/demo-content";
import { generatedThemePreview, previewConfigForTheme, themePreviewEntries, type ThemePreviewConfig } from "./configs";

/**
 * Previews of a theme's presets (storefront-themes/src/theme-presets.ts) at /theme-preview/<theme id>-<preset>, each
 * filled with that preset's own sample shop. Kept apart from configs.ts because the sample shops are large and the
 * admin, which uses configs.ts, does not need them.
 */
const pounds = (minor: number) => `£${(minor / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A preset's preview, by its pack id; null for anything else. */
export function presetPreviewConfig(packId: string): ThemePreviewConfig | null {
  const preset = presetOfPack(packId);
  const { themeId } = splitPackId(packId);
  const shop = getDemoPack(packId);
  const base = previewConfigForTheme(themeId);
  if (!preset || !shop || !base) return null;
  const photo = (name: string) => `/themes/${themeId}/${name}.webp`;
  const cheapest = (product: DemoPackProduct) => [...product.variants].sort((a, b) => a.priceMinor - b.priceMinor)[0];
  const products = shop.products.map((product): PublicProduct => ({
    id: product.handle, name: product.title, href: "#", vendor: product.vendor,
    price: pounds(cheapest(product).priceMinor), priceMinor: cheapest(product).priceMinor,
    ...(product.compareAtPriceMinor ? { compareAtPrice: pounds(product.compareAtPriceMinor), badge: "Sale" } : {}),
    imageUrl: photo(product.images[0]), ...(product.images[1] ? { hoverImageUrl: photo(product.images[1]) } : {}),
    available: product.variants.some((variant) => variant.stock > 0),
  }));
  const shown = shop.products.find((product) => product.options?.length && product.images.length > 1) ?? shop.products[0];
  const option = shown.options?.[0];
  const inStock = (value: string) => shown.variants.some((variant) => variant.options[option!.name] === value && variant.stock > 0);
  const collection = shop.collections[0];
  const about = shop.pages.find((page) => page.handle === "about") ?? shop.pages[0];
  const settings = getStarterPack(packId).theme.settings as Record<string, unknown>;
  return {
    ...base,
    packId, name: base.name.replace(/^Jelly /, "") + " " + preset.id.charAt(0).toUpperCase() + preset.id.slice(1), themeSettings: settings, stageColor: "#e2e4e3", useStarterMenu: true,
    articleImages: shop.collections.slice(0, 3).map((entry) => photo(entry.image)),
    guide: { ...base.guide, heading: collection.title, body: preset.description, footerText: about.body[0] },
    products,
    product: {
      id: shown.handle, title: shown.title, description: shown.description,
      media: shown.images.map((name) => ({ url: photo(name), alt: shown.title })),
      specifications: shown.specifications, shippingCopy: "Delivery options are shown at checkout.",
      price: pounds(cheapest(shown).priceMinor), ...(shown.compareAtPriceMinor ? { compareAtPrice: pounds(shown.compareAtPriceMinor) } : {}),
      galleryEnabled: true, showBuyNow: false,
      ...(option ? { option: { id: option.name.toLowerCase(), name: option.name, values: option.values.map((value) => ({ id: value.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label: value, ...(inStock(value) ? {} : { soldOut: true }) })) } } : {}),
    },
    collection: { title: collection.title, description: collection.description, imageUrl: photo(collection.image) },
    page: { title: about.title, intro: about.body[0], heading: "How we choose", body: about.body[1] ?? about.body[0], bullets: about.body.slice(2) },
    searchQuery: shown.type.toLowerCase(),
    cart: { [shop.products[0].handle]: 1, [shop.products[1].handle]: 2 },
    ratings: ratingsOf(shop),
  };
}

function ratingsOf(shop: DemoPack): NonNullable<ThemePreviewConfig["ratings"]> {
  const byProduct = new Map<string, number[]>();
  for (const review of shop.reviews) byProduct.set(review.product, [...(byProduct.get(review.product) ?? []), review.rating]);
  return Object.fromEntries([...byProduct].map(([handle, ratings]) => [handle, { average: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length, count: ratings.length }]));
}

/** The preview path of a preset's pack: `jelly-origin:home` is shown at /theme-preview/jelly-origin-home. */
const presetPath = (packId: string) => packId.replace(":", "-");

/** Every preview the quality checks look at: the themes, then every preset with its own sample shop. */
export function allPreviewEntries(): ReturnType<typeof themePreviewEntries> {
  const presets = listPresetPackIds().flatMap((packId) => { const config = presetPreviewConfig(packId); return config ? [{ path: presetPath(packId), config }] : []; });
  return [...themePreviewEntries(), ...presets];
}

/** The preview at /theme-preview/<path> for paths without a page of their own: a generated theme or a preset. */
export function previewConfigForPath(path: string): ThemePreviewConfig | null {
  const packId = listPresetPackIds().find((id) => presetPath(id) === path);
  return packId ? presetPreviewConfig(packId) : generatedThemePreview(path);
}
