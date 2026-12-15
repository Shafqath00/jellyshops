import type { CatalogAdminProduct } from "@/features/store-editor/api/types";

/** What a draft still needs before it is worth publishing. Empty for live and archived products. */
export function missingForPublish(product: Pick<CatalogAdminProduct, "status" | "title" | "description" | "media" | "variants">): string[] {
  if (product.status !== "DRAFT") return [];
  const missing: string[] = [];
  if (!(product.variants ?? []).some((variant) => variant.priceMinor > 0)) missing.push("a price");
  if ((product.media?.length ?? 0) === 0) missing.push("a photo");
  if ((product.description ?? "").trim().length < 20) missing.push("a description");
  return missing;
}
