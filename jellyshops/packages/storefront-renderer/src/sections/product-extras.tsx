import { StorefrontContainer } from "@jelly/storefront-ui";
import { elementProps } from "../element-style";
import { isMeasurement } from "./product-dimensions";
import type { SectionNode } from "@jelly/storefront-schema";
import type { StorefrontRuntimeContext } from "../runtime-context";
import { choice, headingHidden, numberValue, sectionData, stringValue, visibleBlocks } from "./shared";
import { formattedSetting, SettingText } from "./setting-text";
import { blockEditorData } from "./block-content";
import { useWords } from "../words";

type Availability = { state?: string; message?: string; maxQuantity?: number };

/** The availability the product page already computed for the chosen options, or undefined outside a product page. */
function productAvailability(context: StorefrontRuntimeContext): Availability | undefined {
  if (context.page?.pageType !== "product") return undefined;
  const presentation = context.page.resource.data.productPresentation as { availability?: Availability } | undefined;
  return presentation?.availability;
}

/** The specifications entered on the product being shown, in the order the merchant typed them. */
function productSpecifications(context: StorefrontRuntimeContext): Array<[string, string]> {
  if (context.page?.pageType !== "product") return [];
  const presentation = context.page.resource.data.productPresentation as { product?: { specifications?: unknown } } | undefined;
  const value = presentation?.product?.specifications;
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([label, text]) => typeof text === "string" && label.trim() && text.trim() ? [[label.trim(), text.trim()] as [string, string]] : []);
}

/**
 * A product's specifications (size, firmness, materials…) as a table, followed by
 * fixed rows the merchant adds for every product on this template (warranty,
 * trial period). A product row wins over a fixed row with the same name.
 */
export function ProductSpecificationsSection({ section, context }: { section: SectionNode; context: StorefrontRuntimeContext }) {
  const all = section.settings.showProductSpecifications === false ? [] : productSpecifications(context);
  // With a Dimensions section on the page the merchant can leave the measurements to it.
  const own = section.settings.hideMeasurements === true ? all.filter(([, value]) => !isMeasurement(value)) : all;
  const taken = new Set(own.map(([label]) => label.toLowerCase()));
  const fixed = visibleBlocks(section, "spec-row").flatMap((block) => {
    const label = stringValue(block.settings, "label").trim();
    const value = stringValue(block.settings, "value").trim();
    return label && value && !taken.has(label.toLowerCase()) ? [{ label, value, block }] : [];
  });
  const rows = [...own.map(([label, value]) => ({ label, value, block: undefined })), ...fixed];
  const editor = context.mode === "editor";
  if (!rows.length) return null;
  const heading = stringValue(section.settings, "heading", "Specifications");
  const table = <dl className="jelly-specifications-list">{rows.map(({ label, value, block }) => <div key={label} {...(block ? blockEditorData(block, editor, "Specification") : {})}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
  const layout = choice(section.settings, "layout", ["table", "expandable"] as const, "table");
  return <section className="jelly-section jelly-specifications" {...sectionData(section, { "data-layout": layout })}><StorefrontContainer>
    {layout === "expandable"
      ? <details><summary>{heading}</summary>{table}</details>
      : <>{!headingHidden(section) && <h2 {...elementProps(section, "heading", editor)}>{heading}</h2>}{table}</>}
  </StorefrontContainer></section>;
}

/**
 * Merchant-written information tabs (materials, shipping, returns), shown as
 * an accordion. Uses native <details> so it works without JavaScript and is
 * keyboard and screen-reader accessible by default.
 */
export function ProductTabsSection({ section, editor = false }: { section: SectionNode; editor?: boolean }) {
  const tabs = visibleBlocks(section, "info-tab").flatMap((block) => {
    const title = stringValue(block.settings, "title");
    return title ? [{ id: block.id, block, title, paragraphs: stringValue(block.settings, "text").split(/\n{2,}/).map((part) => part.trim()).filter(Boolean), document: formattedSetting(block.settings, "text") }] : [];
  });
  if (!tabs.length) return null;
  const firstOpen = section.settings.firstOpen === true;
  const body = (tab: (typeof tabs)[number]) => tab.document ? <SettingText text="" document={tab.document} /> : <div>{tab.paragraphs.map((paragraph, position) => <p key={position}>{paragraph}</p>)}</div>;
  // Chapters: every tab open, side by side on wide screens (a product story such as "What it does / How to use").
  if (section.settings.layout === "chapters") {
    return <section className="jelly-section jelly-product-tabs-section" {...sectionData(section, { "data-layout": "chapters" })}><StorefrontContainer>
      <div className="jelly-product-chapters">
        {tabs.map((tab, index) => <article key={tab.id} className="jelly-product-chapter" {...blockEditorData(tab.block, editor, "Tab")}>
          <p className="jelly-product-chapter-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</p>
          <h2>{tab.title}</h2>
          {body(tab)}
        </article>)}
      </div>
    </StorefrontContainer></section>;
  }
  return <section className="jelly-section jelly-product-tabs-section" {...sectionData(section)}><StorefrontContainer>
    {tabs.map((tab, index) => <details key={tab.id} open={firstOpen && index === 0 ? true : undefined} {...blockEditorData(tab.block, editor, "Tab")}>
      <summary>{tab.title}</summary>
      {body(tab)}
    </details>)}
  </StorefrontContainer></section>;
}

/**
 * "72 items in stock" under the buy button, switching to "Only 3 left" at or
 * below a threshold. Shows nothing until a purchasable variant is chosen, or
 * when stock is not tracked.
 */
export function ProductStockCounterSection({ section, context }: { section: SectionNode; context: StorefrontRuntimeContext }) {
  const word = useWords();
  const availability = productAvailability(context);
  if (!availability || availability.state !== "available" || typeof availability.maxQuantity !== "number" || availability.maxQuantity < 1) return null;
  const left = availability.maxQuantity;
  const threshold = numberValue(section.settings, "lowStockThreshold", 5, 1, 50);
  const low = left <= threshold;
  if (!low && section.settings.showWhenPlentiful === false) return null;
  return <section className="jelly-section jelly-stock-counter" {...sectionData(section, { "data-low": low ? "true" : undefined })}><StorefrontContainer>
    <p role="status">{word(low ? (left === 1 ? "product.oneLeft" : "product.fewLeft") : left === 1 ? "product.oneInStock" : "product.inStock", { count: left })}</p>
  </StorefrontContainer></section>;
}
