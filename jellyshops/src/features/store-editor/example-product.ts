import type { Product } from "@/lib/domain";

/** Shown on the product page preview while the shop has no products, so the layout can still be edited (as in Shopify). */
export const EXAMPLE_PRODUCT_ID = "example-product";

const sizes = [["small", "Small", 1999], ["medium", "Medium", 2499], ["large", "Large", 2999]] as const;

export function exampleProduct(storeId: string): Product {
  return {
    id: EXAMPLE_PRODUCT_ID,
    storeId,
    name: "Example product",
    slug: EXAMPLE_PRODUCT_ID,
    description: "Your product description goes here. Add your first product to see it on this page.",
    category: "",
    imageUrl: "/themes/placeholders/product-1.svg",
    media: [1, 2, 3].map((index) => ({ id: `example-photo-${index}`, url: `/themes/placeholders/product-${index}.svg`, altText: "", position: index - 1 })),
    published: true,
    archived: false,
    featured: false,
    specifications: { Material: "Your material", Care: "Your care instructions" },
    options: [{ id: "size", name: "Size", type: "variant", display: "buttons", required: true, position: 0,
      values: sizes.map(([id, label], position) => ({ id, label, priceAdjustmentMinor: 0, position })) }],
    inventoryOptionIds: ["size"],
    variants: sizes.map(([id, label, priceMinor]) => ({ id: `example-${id}`, name: label, sku: "", priceMinor, stock: 10, available: true, options: { size: id } })),
  };
}
