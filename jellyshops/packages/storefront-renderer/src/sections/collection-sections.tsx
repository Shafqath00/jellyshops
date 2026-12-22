import { titleLength } from "./shared";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { elementProps } from "../element-style";
import { StorefrontContainer } from "@jelly/storefront-ui";
import type { StorefrontRuntimeContext } from "../runtime-context";
import type { CollectionPresentationContext, PublicProduct } from "../types";
import { choice } from "./shared";
import { normalizeRichTextDocument, safeRichTextHref, type CatalogQuery, type SectionNode } from "@jelly/storefront-schema";
import { renderBlocks } from "./rich-text";
import { PRODUCT_LIST_LAYOUTS, ProductListBrowser, type ProductListLayout, type StoryTile } from "./product-list-browser";
import { resolveStorefrontHref } from "../runtime-context";
import { mediaPhoto } from "../media-photo";
import { useWords } from "../words";

/** The merchant's formatted description when there is one, otherwise the plain text. */
function CollectionDescriptionText({ collection }: { collection: CollectionPresentationContext["collection"] }) {
  const document = collection.descriptionDoc ? normalizeRichTextDocument(collection.descriptionDoc) : null;
  if (document?.content.length) return <div className="jelly-rich-description">{renderBlocks(document.content)}</div>;
  return collection.description ? <p>{collection.description}</p> : null;
}

/**
 * A description cut to `lines` lines with a Read more / Read less button. The button only appears
 * when the text is actually longer than that, and the full text stays in the page for search engines.
 */
function ClampedText({ lines, children }: { lines: number; children: ReactNode }) {
  const word = useWords();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setLong(element.scrollHeight > element.clientHeight + 1);
    measure();
    const view = element.ownerDocument.defaultView;
    if (!view || typeof view.ResizeObserver !== "function") return;
    const observer = new view.ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className="jelly-clamped-text" data-open={open ? "true" : undefined}>
    <div ref={ref} id={id} className="jelly-clamped-text-body" style={open ? undefined : { "--jelly-clamp-lines": lines } as CSSProperties}>{children}</div>
    {(long || open) && <button type="button" className="jelly-read-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>{word(open ? "list.readLess" : "list.readMore")}</button>}
  </div>;
}

function collectionContext(context: StorefrontRuntimeContext): CollectionPresentationContext | null {
  if (context.page?.pageType !== "collection") return null;
  const data = context.page.resource.data;
  const presentation = data.collectionPresentation as CollectionPresentationContext | undefined;
  if (presentation?.collection && Array.isArray(presentation.products)) return presentation;

  // Existing V4 snapshots may still supply the original loose Collection context.
  const legacy = data.collection as { id?: string; name?: string; description?: string; imageUrl?: string } | undefined;
  if (!legacy || typeof legacy.name !== "string") return null;
  const products = Array.isArray(data.products) ? data.products as PublicProduct[] : [];
  return { collection: { id: legacy.id ?? context.page.resource.id, title: legacy.name, description: legacy.description ?? "", imageUrl: legacy.imageUrl }, products, totalProducts: products.length };
}

export function CollectionHeaderSection({ context, section }: { context: StorefrontRuntimeContext; section: { settings: Record<string, unknown> } }) {
  const word = useWords();
  const presentation = collectionContext(context);
  if (!presentation) return null;
  const { collection } = presentation;
  const showImage = section.settings.showImage !== false && Boolean(collection.imageUrl);
  const layout = showImage ? choice(section.settings, "layout", ["simple", "banner"] as const, "simple") : "simple";
  const part = (id: string) => elementProps({ type: "collection-header", settings: section.settings }, id, context.mode === "editor");
  return <section className="jelly-section jelly-collection-header" data-layout={layout} data-align={choice(section.settings, "contentAlignment", ["left", "center"] as const, "left")}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {showImage && layout === "banner" && <img className="jelly-collection-header-media" src={collection.imageUrl} {...mediaPhoto(collection.imageUrl, "100vw")} fetchPriority="high" alt="" {...part("image")} />}
    <StorefrontContainer>
      {section.settings.showBreadcrumb === true && <nav className="jelly-breadcrumb" aria-label={word("common.breadcrumb")}><ol><li><a href={resolveStorefrontHref("/", context.storeSlug) ?? "/"}>{word("common.home")}</a></li><li aria-current="page">{collection.title}</li></ol></nav>}
      <div className="jelly-collection-header-copy">
        {section.settings.showTitle !== false && <h1 {...part("title")} {...titleLength(collection.title)}>{collection.title}</h1>}
        {section.settings.showDescription === true && (["2", "3", "4"].includes(String(section.settings.descriptionLines))
          ? <ClampedText lines={Number(section.settings.descriptionLines)}><CollectionDescriptionText collection={collection} /></ClampedText>
          : <CollectionDescriptionText collection={collection} />)}
        {quickLinks(section.settings.quickLinks, context.storeSlug).length > 0 && <ul className="jelly-quick-links" role="list">{quickLinks(section.settings.quickLinks, context.storeSlug).map((link) => <li key={link.label}><a href={link.href}>{link.label}</a></li>)}</ul>}
        <p className="jelly-collection-count">{word(presentation.totalProducts === 1 ? "list.oneProduct" : "list.products", { count: presentation.totalProducts })}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {showImage && layout === "simple" && <img className="jelly-collection-header-image" src={collection.imageUrl} {...mediaPhoto(collection.imageUrl, "100vw")} fetchPriority="high" alt={collection.title} {...part("image")} />}
    </StorefrontContainer>
  </section>;
}

/** "Ottoman beds | /collections/beds?f.type=Ottoman" lines as small links (at most 8). */
export function quickLinks(value: unknown, storeSlug?: string): Array<{ label: string; href: string }> {
  if (typeof value !== "string") return [];
  return value.split("\n").flatMap((line) => {
    const [label, link] = line.split("|").map((part) => part.trim());
    const href = label && link ? resolveStorefrontHref(link, storeSlug) : null;
    return label && href ? [{ label, href }] : [];
  }).slice(0, 8);
}

/** The section's Story tile blocks, ready for the editorial layout. */
export function storyTiles(blocks: SectionNode["blocks"] | undefined, storeSlug?: string): StoryTile[] {
  return (blocks ?? []).filter((block) => block.enabled && block.type === "story-tile").flatMap((block) => {
    const heading = typeof block.settings.heading === "string" ? block.settings.heading.trim() : "";
    if (!heading) return [];
    const image = block.settings.image && typeof block.settings.image === "object" ? block.settings.image as { url?: unknown; alt?: unknown } : undefined;
    const imageUrl = typeof image?.url === "string" ? safeRichTextHref(image.url) ?? undefined : undefined;
    const link = typeof block.settings.link === "string" && block.settings.link.trim() ? resolveStorefrontHref(block.settings.link, storeSlug) : null;
    return [{
      id: block.id, heading,
      text: typeof block.settings.text === "string" ? block.settings.text : undefined,
      imageUrl: imageUrl && !imageUrl.startsWith("#") ? imageUrl : undefined,
      imageAlt: typeof image?.alt === "string" ? image.alt : undefined,
      href: link,
      linkLabel: typeof block.settings.linkLabel === "string" ? block.settings.linkLabel : undefined,
      position: typeof block.settings.position === "number" ? block.settings.position : 4,
    }];
  });
}

/** The collection id of the Shop all page (every product in the store). */
export const SHOP_ALL_COLLECTION_ID = "all-products";

/** "Filters to show": names separated by commas, in order. */
export function filterNamesSetting(value: unknown): string[] {
  return typeof value === "string" ? value.split(",").map((name) => name.trim()).filter(Boolean).slice(0, 10) : [];
}

export function CollectionProductGridSection({ context, section }: { context: StorefrontRuntimeContext; section: { settings: Record<string, unknown>; blocks?: SectionNode["blocks"] } }) {
  const word = useWords();
  const presentation = collectionContext(context);
  // On the live store the backend filters and pages the collection (Shop all asks for the whole store).
  const browse = context.mode === "published" ? context.commerce?.browseProducts : undefined;
  const collectionId = presentation?.collection.id;
  const remote = useMemo(() => browse ? (query: CatalogQuery) => browse({ ...query, ...(collectionId && collectionId !== SHOP_ALL_COLLECTION_ID ? { collectionId } : {}) }) : undefined, [browse, collectionId]);
  if (!presentation) return null;
  const layout = (PRODUCT_LIST_LAYOUTS as readonly unknown[]).includes(section.settings.listLayout) ? section.settings.listLayout as ProductListLayout : "grid";
  // Sorting and filters are on unless the merchant turned them off (registry defaultValue: true).
  const showSort = section.settings.showSort !== false;
  // The sidebar and chip layouts are filter layouts, so they always show the filters.
  const showFilters = section.settings.showFilters !== false || layout === "sidebar" || layout === "chips";
  const columns = typeof section.settings.columns === "number" && Number.isInteger(section.settings.columns) ? Math.max(2, Math.min(4, section.settings.columns)) : 3;
  const limit = typeof section.settings.limit === "number" && Number.isInteger(section.settings.limit) ? Math.max(1, Math.min(24, section.settings.limit)) : 12;
  const emptyMessage = typeof section.settings.emptyMessage === "string" ? section.settings.emptyMessage : "No products are available in this collection yet.";
  // One product list for every collection page, in the preview, the editor and the live store ("Products per page"
  // is the page size; "Show more" adds the next page).
  return <section className="jelly-section jelly-collection-product-grid"><StorefrontContainer><h2 className="jelly-visually-hidden">{word("list.heading")}</h2>
    <ProductListBrowser products={presentation.products} columns={columns} pageSize={limit} showSort={showSort} showFilters={showFilters} emptyMessage={emptyMessage} layout={layout} stories={layout === "editorial" ? storyTiles(section.blocks, context.storeSlug) : []} filterNames={filterNamesSetting(section.settings.filterNames)} remote={remote} address={context.mode === "published" ? context.commerce?.listAddress : undefined} />
  </StorefrontContainer></section>;
}

export function CollectionDescriptionSection({ context, section }: { context: StorefrontRuntimeContext; section: { settings: Record<string, unknown> } }) {
  const collection = collectionContext(context)?.collection;
  if (!collection || (!collection.description && !collection.descriptionDoc)) return null;
  const spacing = ["compact", "standard", "spacious"].includes(String(section.settings.spacing)) ? String(section.settings.spacing) : "standard";
  return <section className="jelly-section jelly-collection-description" data-spacing={spacing}><StorefrontContainer><CollectionDescriptionText collection={collection} /></StorefrontContainer></section>;
}
