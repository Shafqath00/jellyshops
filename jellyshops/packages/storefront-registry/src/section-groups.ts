// Sections with specialised children keep their own renderer. Groups use the shared page frame.
const framed = new Set([
  "announcement-bar", "header", "footer", "category-grid", "product-grid", "shop-the-look",
  "trust-strip", "featured-product", "testimonials", "image-gallery", "newsletter",
  "product-dimensions", "product-reviews", "related-products", "recently-viewed",
  "collection-header", "collection-product-grid", "cart-summary", "search-results",
  "page-content", "not-found-message",
]);
export const supportsFramedGroups = (type: string) => framed.has(type);
