import type { PublicProduct } from "./types";

/**
 * Example product cards (like a fresh Shopify theme): drawn by product lists while the store has no products, in
 * the editor and on the live store, so a new store shows its layout instead of an empty gap. They link to the shop.
 */
export const PLACEHOLDER_PRODUCT_PREFIX = "placeholder-product-";

export function isPlaceholderProduct(product: Pick<PublicProduct, "id">): boolean {
  return product.id.startsWith(PLACEHOLDER_PRODUCT_PREFIX);
}

export function placeholderProducts(count: number, href: string): PublicProduct[] {
  return Array.from({ length: Math.max(0, count) }, (_, index) => ({
    id: `${PLACEHOLDER_PRODUCT_PREFIX}${index + 1}`,
    name: "Example product",
    href,
    imageUrl: `/themes/placeholders/product-${(index % 4) + 1}.svg`,
    imageAlt: "",
    price: "",
  }));
}
