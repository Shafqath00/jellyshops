import type { SectionNode } from "@jelly/storefront-schema";
import { blockElementProps, elementProps } from "../element-style";
import { Grid, Stack } from "../layout";
import { StorefrontContainer } from "@jelly/storefront-ui";
import { useState, type CSSProperties } from "react";
import type { RendererMode } from "../types";
import type { StorefrontRuntimeContext } from "../runtime-context";
import { resolveStorefrontHref } from "../runtime-context";
import { choice, headingHidden, imageValue, numberValue, sectionData, stringValue, visibleBlocks } from "./shared";
import { formattedSetting, inlineSetting, SettingText } from "./setting-text";
import { blockStyle } from "../block-style";
import { blockEditorData, buttonProps } from "./block-content";
import { announcementMessages, MarqueeAnnouncement, RotatingAnnouncement } from "./showcase";
import { renderBlocks, SectionGroups } from "./custom-content";
import { mediaPhoto } from "../media-photo";
import { useWords } from "../words";

function text(section: SectionNode, fallback: string): string {
  const setting = section.settings.heading ?? section.settings.text;
  if (typeof setting === "string") return setting;
  const block = section.blocks.find(({ enabled }) => enabled);
  const value = block?.settings.text ?? block?.settings.label;
  return typeof value === "string" ? value : fallback;
}

/** Heading, text and button content from a section's heading/text/button blocks, falling back to section settings. */
/** `editor` adds the data the editor preview needs to select a block when it is clicked. */
function blockCopy(section: SectionNode, fallbackHeading: string, editor = false) {
  const blocks = visibleBlocks(section);
  const heading = blocks.find((block) => block.type === "heading");
  const body = blocks.find((block) => block.type === "text");
  const buttons = blocks.filter((block) => block.type === "button");
  return {
    heading: stringValue(heading?.settings, "text", stringValue(section.settings, "heading", fallbackHeading)),
    /** The heading with its formatting (bold, italic, links, colour, size) when the heading block has it. */
    headingContent: inlineSetting(heading?.settings, "text", stringValue(heading?.settings, "text", stringValue(section.settings, "heading", fallbackHeading))),
    body: stringValue(body?.settings, "text", stringValue(section.settings, "body", stringValue(section.settings, "text"))),
    bodyDocument: stringValue(body?.settings, "text") ? formattedSetting(body?.settings, "text") : stringValue(section.settings, "body") ? null : formattedSetting(section.settings, "text"),
    // Without a heading or text block the copy comes from section settings: then it is the section's own element.
    headingProps: heading ? { ...blockStyle(heading), ...blockEditorData(heading, editor, "Heading", undefined, "text") } : elementProps(section, "heading", editor),
    bodyProps: body ? { ...blockStyle(body), ...blockEditorData(body, editor, "Text", undefined, "text") } : elementProps(section, "text", editor),
    buttons: buttons.flatMap((block) => {
      const label = stringValue(block.settings, "label");
      return label ? [{ id: block.id, label, href: block.settings.href, settings: block.settings, mobile: block.responsive?.mobile, editorData: blockEditorData(block, editor, "Button", undefined, "label") }] : [];
    }),
  };
}

function Actions({ buttons, storeSlug }: { buttons: ReturnType<typeof blockCopy>["buttons"]; storeSlug?: string }) {
  const links = buttons.flatMap((button) => {
    const href = resolveStorefrontHref(button.href, storeSlug);
    return href ? [{ ...button, href }] : [];
  });
  if (!links.length) return null;
  return <div className="jelly-section-actions">{links.map((button, index) => <a key={button.id} href={button.href} {...buttonProps(button.settings, index, button.mobile)} {...button.editorData}>{button.label}</a>)}</div>;
}

export function AnnouncementBarSection({ section, editor = false, storeSlug, selectedBlockId }: { section: SectionNode; editor?: boolean; storeSlug?: string; selectedBlockId?: string }) {
  const message = text(section, "Welcome to our store");
  const href = typeof section.settings.link === "string" && section.settings.link ? resolveStorefrontHref(section.settings.link, storeSlug) : null;
  // The message is the section's own part when it comes from its settings (not from a block).
  const own = typeof section.settings.text === "string" ? elementProps(section, "message", editor) : {};
  // Message blocks take turns with the section's own message (RotatingAnnouncement).
  const blocks = announcementMessages(section, storeSlug);
  if (blocks.length) {
    const first = typeof section.settings.text === "string" && section.settings.text.trim() ? [{ id: "message", text: section.settings.text, href }] : [];
    const messages = [...first, ...blocks];
    if (messages.length > 1) return section.settings.style === "marquee" ? <MarqueeAnnouncement messages={messages} /> : <RotatingAnnouncement section={section} messages={messages} editor={editor} selectedBlockId={selectedBlockId} />;
  }
  return <aside className="jelly-announcement">{href ? <a href={href} {...own}>{message}</a> : <span {...own}>{message}</span>}</aside>;
}

export function ImageWithTextSection({ section, context }: { section: SectionNode; context: StorefrontRuntimeContext }) {
  const phoneImage = imageValue(section.settings, "mobileImage");
  const image = imageValue(section.settings) ?? phoneImage;
  const rows: SectionNode["blocks"][] = [];
  for (const block of visibleBlocks(section)) {
    const last = rows.at(-1);
    if (last && (block.type === "button" || block.type === "group") && last[0].type === block.type) last.push(block);
    else rows.push([block]);
  }
  const gapVars: Record<string, string> = {};
  for (const [device, value] of [["base", section.settings.splitGap], ["mobile", section.responsive?.mobile?.splitGap], ["tablet", section.responsive?.tablet?.splitGap]] as const) {
    if (typeof value === "number" && value >= 0 && value <= 120) gapVars[`--split-gap-${device}`] = `${value}px`;
  }
  const content = blockCopy(section, "Image with text", context.mode === "editor");
  const alignment = choice(section.settings, "contentAlignment", ["left", "center", "right"] as const, "left");
  const imagePosition = choice(section.settings, "imagePosition", ["left", "right"] as const, "left");
  const eyebrow = stringValue(section.settings, "eyebrow");
  return <section className={`jelly-section jelly-image-text${image ? " has-image" : ""}`} {...sectionData(section, { "data-image-position": imagePosition })}>
    <StorefrontContainer>
      <div className={`jelly-image-text-layout align-${alignment}`} data-phone-order={section.settings.phoneOrder === "copy" ? "copy" : "photo"} style={gapVars as CSSProperties}>
        {image && <div className="jelly-image-text-media" {...elementProps(section, "image", context.mode === "editor")}>
          <picture style={phoneImage ? { "--split-phone-position": `${phoneImage.focalPoint?.x ?? 50}% ${phoneImage.focalPoint?.y ?? 50}%`, "--split-phone-fit": phoneImage.fit ?? "cover" } as CSSProperties : undefined}>
            {phoneImage && <source media="(max-width: 767px)" srcSet={phoneImage.url} {...mediaPhoto(phoneImage.url, "100vw")} />}
            <img src={image.url} {...mediaPhoto(image.url, "(min-width: 768px) 50vw, 100vw")} alt={image.alt ?? ""} loading="lazy" style={{ objectPosition: `${image.focalPoint?.x ?? 50}% ${image.focalPoint?.y ?? 50}%`, objectFit: image.fit === "contain" ? "contain" : "cover" }} />
          </picture>
        </div>}
        <div className="jelly-image-text-content">
          {eyebrow && <p className="jelly-eyebrow" {...elementProps(section, "eyebrow", context.mode === "editor")}>{eyebrow}</p>}
          {section.blocks.length ? rows.map(row => {
            const first = row[0];
            const children = renderBlocks(row, { context, editor: context.mode === "editor" });
            if (first.type === "group") return <div key={first.id} className="jelly-section-groups">{children}</div>;
            if (first.type === "button") return <div key={first.id} className="jelly-section-actions">{children}</div>;
            return children;
          }) : <>
            <h2 {...content.headingProps}>{content.headingContent}</h2>
            <SettingText text={content.body} document={content.bodyDocument} {...content.bodyProps} />
            <Actions buttons={content.buttons} storeSlug={context.storeSlug} />
          </>}
        </div>
      </div>
    </StorefrontContainer>
  </section>;
}

export function ImageBannerSection({ section, context }: { section: SectionNode; context: StorefrontRuntimeContext }) {
  const image = imageValue(section.settings);
  const content = blockCopy(section, "", context.mode === "editor");
  const overlay = numberValue(section.settings, "overlay", 30, 0, 100) / 100;
  return <section className="jelly-image-banner" {...sectionData(section, {
    "data-height": choice(section.settings, "height", ["medium", "large"] as const, "medium"),
    "data-align": choice(section.settings, "contentAlignment", ["left", "center", "right"] as const, "center"),
    "data-has-image": image ? "true" : "false",
  })}>
    {image && <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="jelly-image-banner-media" src={image.url} {...mediaPhoto(image.url, "100vw")} alt={image.alt ?? ""} loading="lazy" {...elementProps(section, "image", context.mode === "editor", { objectPosition: `${image.focalPoint?.x ?? 50}% ${image.focalPoint?.y ?? 50}%` })} />
      {overlay > 0 && <span className="jelly-image-banner-overlay" aria-hidden="true" style={{ background: `rgba(0, 0, 0, ${overlay})` }} />}
    </>}
    <StorefrontContainer className="jelly-image-banner-content">
      {content.heading && <h2 {...content.headingProps}>{content.headingContent}</h2>}
      <SettingText text={content.body} document={content.bodyDocument} {...content.bodyProps} />
      <Actions buttons={content.buttons} storeSlug={context.storeSlug} />
      <SectionGroups section={section} context={context} />
    </StorefrontContainer>
  </section>;
}

export function MulticolumnSection({ section, context }: { section: SectionNode; context?: StorefrontRuntimeContext }) {
  const columns = visibleBlocks(section, "column").flatMap((block) => {
    const heading = stringValue(block.settings, "heading");
    return heading ? [{ id: block.id, block, heading, text: stringValue(block.settings, "text"), document: formattedSetting(block.settings, "text") }] : [];
  });
  const editor = context?.mode === "editor";
  const content = blockCopy(section, "Why shop with us", editor);
  const count = numberValue(section.settings, "columns", 3, 2, 4);
  return <section className="jelly-section jelly-multicolumn" {...sectionData(section, { "data-align": choice(section.settings, "contentAlignment", ["left", "center", "right"] as const, "left") })}>
    <StorefrontContainer>
      {!headingHidden(section) && <div className="jelly-section-intro"><h2 {...content.headingProps}>{content.headingContent}</h2><SettingText text={content.body} document={content.bodyDocument} {...content.bodyProps} /></div>}
      {columns.length > 0 && <Grid className="jelly-multicolumn-grid" columns={count} gap="xl" rowGap="3xl" style={{ "--jelly-columns": count } as CSSProperties}>
        {columns.map((column) => <Stack as="article" key={column.id} gap="xs" {...blockEditorData(column.block, editor, "Column")}><h3 {...blockElementProps(column.block, "heading", editor)}>{column.heading}</h3><SettingText text={column.text} document={column.document} {...blockElementProps(column.block, "text", editor)} /></Stack>)}
      </Grid>}
      <Actions buttons={content.buttons} storeSlug={context?.storeSlug} />
    </StorefrontContainer>
  </section>;
}

export function FaqSection({ section, editor = false }: { section: SectionNode; editor?: boolean }) {
  const items = visibleBlocks(section, "faq-item").flatMap((block) => {
    const question = stringValue(block.settings, "question");
    return question ? [{ id: block.id, block, question, answer: stringValue(block.settings, "answer"), document: formattedSetting(block.settings, "answer") }] : [];
  });
  const heading = stringValue(section.settings, "heading", "Frequently asked questions");
  const intro = stringValue(section.settings, "text");
  return <section className="jelly-section jelly-faq" {...sectionData(section)}>
    <StorefrontContainer>
      <div className="jelly-faq-layout">
        <div className="jelly-section-intro"><h2 {...elementProps(section, "heading", editor)}>{inlineSetting(section.settings, "heading", heading)}</h2><SettingText text={intro} document={formattedSetting(section.settings, "text")} {...elementProps(section, "text", editor)} /></div>
        <div className="jelly-faq-list">
          {items.map((item) => <details key={item.id} {...blockEditorData(item.block, editor, "Question")}><summary>{item.question}</summary><SettingText text={item.answer} document={item.document} /></details>)}
        </div>
      </div>
    </StorefrontContainer>
  </section>;
}

/** Email sign-up with consent, shared by the newsletter section and the footer. `source` records where the customer subscribed. */
export function NewsletterForm({ source, buttonLabel, subscribe, mode = "preview" }: { source: string; buttonLabel: string; subscribe?: (email: string, source: string) => Promise<void>; mode?: RendererMode }) {
  const word = useWords();
  const [status, setStatus] = useState<"idle" | "pending" | "success">("idle"); const [error, setError] = useState<string>();
  return <form onSubmit={(event) => {
    event.preventDefault(); if (mode !== "published" || !subscribe || status === "pending") return;
    const data = new FormData(event.currentTarget); if (data.get("consent") !== "yes") { setError(word("form.consentNeeded")); return; }
    setStatus("pending"); setError(undefined);
    void subscribe(String(data.get("email")), source).then(() => setStatus("success")).catch((caught: unknown) => { setStatus("idle"); setError(caught instanceof Error ? caught.message : word("form.subscribeFailed")); });
  }}><label>{word("form.email")}<input type="email" name="email" autoComplete="email" required maxLength={254} placeholder={word("form.emailExample")} /></label><label><input type="checkbox" name="consent" value="yes" required />{word("form.consent")}</label><button type="submit" disabled={status === "pending" || (mode === "published" && !subscribe)}>{status === "pending" ? word("form.subscribing") : buttonLabel}</button>{mode === "preview" && <p className="jelly-newsletter-note">Subscriptions are disabled in preview.</p>}{status === "success" && <p role="status">{word("form.subscribed")}</p>}{error && <p role="alert">{error}</p>}</form>;
}

export function NewsletterSection({ section, subscribe, mode = "preview" }: { section: SectionNode; subscribe?: (email: string, source: string) => Promise<void>; mode?: RendererMode }) {
  const content = blockCopy(section, "Join our newsletter", mode === "editor");
  const buttonLabel = stringValue(section.settings, "buttonLabel", "Subscribe");
  return <section className="jelly-section jelly-newsletter" {...sectionData(section, { "data-align": choice(section.settings, "contentAlignment", ["left", "center", "right"] as const, "left"), "data-placement": section.settings.contentAlignment === "left" ? "start" : undefined })}><StorefrontContainer>
    <h2 {...content.headingProps}>{content.headingContent}</h2>
    <SettingText {...content.bodyProps} className="jelly-newsletter-text" text={content.body} document={content.bodyDocument} />
    <NewsletterForm source={section.id} buttonLabel={buttonLabel} subscribe={subscribe} mode={mode} />
  </StorefrontContainer></section>;
}

/** Space of a spacer's size names, in px. */
const SPACER_SIZES: Record<string, number> = { small: 24, standard: 48, large: 96 };
/** A spacer size from a size name or a px number (0-160), or the fallback. */
export function spacerSize(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.min(160, value));
  return typeof value === "string" && value in SPACER_SIZES ? SPACER_SIZES[value] : fallback;
}

/**
 * Spacer (empty space: Small/Standard/Large, own phone size), Divider (a line within the page width) and Spacer and
 * divider (a line with "Spacing" px shared above and below). They all drew the same line before and ignored their
 * settings; the settings fuzz found it.
 */
export function SpacerDividerSection({ section, kind }: { section: SectionNode; kind: "spacer" | "divider" | "spacer-divider" }) {
  if (kind === "spacer") {
    const size = spacerSize(section.settings.size, 48);
    const phone = spacerSize(section.responsive?.mobile?.size, size);
    return <div className="jelly-spacer" aria-hidden="true" style={{ "--jelly-spacer": `${size}px`, "--jelly-spacer-m": `${phone}px` } as CSSProperties} />;
  }
  const space = kind === "spacer-divider" ? spacerSize(section.settings.size, 48) : 32;
  return <div className="jelly-spacer-divider" aria-hidden="true" style={{ "--jelly-spacer": `${space}px` } as CSSProperties}><StorefrontContainer><hr /></StorefrontContainer></div>;
}
