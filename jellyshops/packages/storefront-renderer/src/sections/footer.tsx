import { safeRichTextHref, type BlockNode, type SectionNode } from "@jelly/storefront-schema";
import { elementProps } from "../element-style";
import type { RendererMode } from "../types";
import type { StorefrontRuntimeContext } from "../runtime-context";
import { resolveStorefrontHref } from "../runtime-context";
import { MenuList } from "./header";
import { NewsletterForm } from "./home-sections";
import { formattedSetting, SettingText } from "./setting-text";
import { blockEditorData } from "./block-content";
import { useWords } from "../words";

function stringSetting(value: unknown): string {
  return typeof value === "string" ? value : "";
}

type FooterColumn = { id: string; heading: string; block: BlockNode } & ({ kind: "menu"; handle: string } | { kind: "links"; links: Array<{ id: string; label: string; href: string; block: BlockNode }> });

/**
 * Footer link columns, in block order: each menu block is a column (its
 * label is the heading), a "link-heading" block starts a new column, and
 * "link" blocks fill the column above them.
 */
function footerColumns(section: SectionNode, context: StorefrontRuntimeContext): FooterColumn[] {
  const columns: FooterColumn[] = [];
  for (const block of section.blocks) {
    if (!block.enabled) continue;
    if (block.type === "menu") {
      const handle = stringSetting(block.settings.handle) || "main";
      columns.push({ id: block.id, heading: stringSetting(block.settings.label).trim(), kind: "menu", handle, block });
    } else if (block.type === "link-heading") {
      columns.push({ id: block.id, heading: stringSetting(block.settings.text).trim(), kind: "links", links: [], block });
    } else if (block.type === "link") {
      const label = stringSetting(block.settings.label).trim();
      const href = resolveStorefrontHref(block.settings.link, context.storeSlug);
      if (!label || !href) continue;
      let column = columns.at(-1);
      if (!column || column.kind !== "links") {
        column = { id: block.id, heading: "", kind: "links", links: [], block };
        columns.push(column);
      }
      column.links.push({ id: block.id, label, href, block });
    }
  }
  return columns.filter((column) => column.kind === "menu" ? (context.menus?.[column.handle]?.items.length ?? 0) > 0 : column.links.length > 0);
}

export function FooterSection({ section, context, subscribe, mode = "preview", selectedBlockId }: { section: SectionNode; context: StorefrontRuntimeContext; subscribe?: (email: string, source: string) => Promise<void>; mode?: RendererMode; selectedBlockId?: string }) {
  const word = useWords();
  const text = stringSetting(section.settings.text);
  const storeName = stringSetting(section.settings.storeName);
  const contactEmail = stringSetting(section.settings.contactEmail);
  const payments = stringSetting(section.settings.paymentMethods).split(",").map((method) => method.trim()).filter(Boolean).slice(0, 10);
  const copyright = stringSetting(section.settings.copyright).trim() || `© ${new Date().getFullYear()} ${storeName}`.trim();
  const showNewsletter = section.settings.showNewsletter === true;
  const newsletterHeading = stringSetting(section.settings.newsletterHeading).trim() || "Join our newsletter";
  const newsletterText = stringSetting(section.settings.newsletterText).trim();
  const blocks = section.blocks.filter((block) => block.enabled);
  const columns = footerColumns(section, context);
  // In the editor each link, column heading, contact detail and social link selects its own block.
  const editor = mode === "editor";
  const socials = blocks.filter((block) => block.type === "social-link").flatMap((block) => {
    const label = stringSetting(block.settings.label);
    const href = safeRichTextHref(stringSetting(block.settings.href));
    return label && href ? [{ id: block.id, label, href, block: block as typeof block | undefined }] : [];
  });
  // No social link blocks: use the links from theme settings (filled in by withStoreIdentity).
  if (!socials.length && Array.isArray(section.settings.themeSocialLinks)) {
    for (const item of section.settings.themeSocialLinks as Array<{ id?: unknown; label?: unknown; href?: unknown }>) {
      const href = safeRichTextHref(stringSetting(item?.href));
      const label = stringSetting(item?.label);
      if (href && label) socials.push({ id: `theme-social-${stringSetting(item?.id)}`, label, href, block: undefined });
    }
  }
  const contacts = blocks.filter((block) => block.type === "contact-item").flatMap((block) => {
    const label = stringSetting(block.settings.label);
    const value = stringSetting(block.settings.value);
    return value ? [{ id: block.id, label, value, block }] : [];
  });
  return <footer className="jelly-footer" data-section-id={section.id} data-newsletter={showNewsletter ? "true" : undefined}>
    {showNewsletter && <div className="jelly-footer-newsletter jelly-newsletter">
      <h2 {...elementProps(section, "newsletterHeading", editor)}>{newsletterHeading}</h2>
      <SettingText className="jelly-newsletter-text" text={newsletterText} document={formattedSetting(section.settings, "newsletterText")} {...elementProps(section, "newsletterText", editor)} />
      <NewsletterForm source={`${section.id}:footer`} buttonLabel={word("footer.subscribe")} subscribe={subscribe} mode={mode} />
    </div>}
    <div className="jelly-footer-inner">
      <div className="jelly-footer-brand">
        {storeName && <strong {...elementProps(section, "storeName", editor)}>{storeName}</strong>}
        <SettingText text={text} document={formattedSetting(section.settings, "text")} {...elementProps(section, "about", editor)} />
        {contactEmail && <a href={`mailto:${encodeURIComponent(contactEmail)}`} {...elementProps(section, "email", editor)}>{contactEmail}</a>}
      </div>
      {columns.length > 0 && <nav className="jelly-footer-links" aria-label={word("footer.menu")}>{columns.map((column) => <div className="jelly-footer-column" key={column.id}>
        {column.heading && <h2 {...blockEditorData(column.block, editor, column.kind === "menu" ? "Menu" : "Column heading", selectedBlockId)}>{column.heading}</h2>}
        {column.kind === "menu" ? <MenuList handle={column.handle} context={context} /> : <ul>{column.links.map((link) => <li key={link.id} {...blockEditorData(link.block, editor, "Link", selectedBlockId)}><a href={link.href}>{link.label}</a></li>)}</ul>}
      </div>)}</nav>}
      {(contacts.length > 0 || socials.length > 0) && <div className="jelly-footer-contact">
        {contacts.length > 0 && <ul>{contacts.map((item) => <li key={item.id} {...blockEditorData(item.block, editor, "Contact detail", selectedBlockId)}>{item.label && <span>{item.label}</span>}{item.value}</li>)}</ul>}
        {socials.length > 0 && <ul className="jelly-footer-social" aria-label={word("footer.social")}>{socials.map((item) => <li key={item.id} {...(item.block ? blockEditorData(item.block, editor, "Social link", selectedBlockId) : {})}><a href={item.href} rel="noopener noreferrer" target="_blank">{item.label}</a></li>)}</ul>}
      </div>}
    </div>
    {/* With payment methods the credit and the methods share one row; without, the credit stays as it always was. */}
    {payments.length > 0 ? <div className="jelly-footer-base">
      <p className="jelly-footer-credit" {...elementProps(section, "copyright", editor)}>{copyright}</p>
      <ul className="jelly-footer-payments" aria-label={word("footer.payments")}>{payments.map((method) => <li key={method}>{method}</li>)}</ul>
    </div> : <p className="jelly-footer-credit" {...elementProps(section, "copyright", editor)}>{copyright}</p>}
    {section.settings.wordmark === true && storeName && <p className="jelly-footer-wordmark" aria-hidden="true">{storeName}</p>}
  </footer>;
}
