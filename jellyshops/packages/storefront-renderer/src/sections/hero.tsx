import type { CSSProperties } from "react";
import { elementProps } from "../element-style";
import { inlineSetting } from "./setting-text";
import type { SectionNode } from "@jelly/storefront-schema";
import { StorefrontContainer } from "@jelly/storefront-ui";
import type { StorefrontRuntimeContext } from "../runtime-context";
import { resolveStorefrontHref } from "../runtime-context";
import { blockStyle } from "../block-style";
import { buttonProps } from "./block-content";
import { countdownTarget, HeroCountdown } from "./hero-countdown";
import { blockLabel } from "@jelly/storefront-registry/runtime";
import { choice, editorBlockData, imageValue, numberValue, sectionData, stringValue, visibleBlocks } from "./shared";
import { mediaPhoto } from "../media-photo";
import type { CommerceDataProvider } from "../types";
import { renderBlocks } from "./custom-content";
import { FloatingCard, HeroPromises } from "./showroom";

/** Hero layouts: split (R2), overlay, text, spotlight (R4), statement (R9) and countdown (R6). */
export const HERO_LAYOUTS = ["split", "overlay", "text", "spotlight", "statement", "countdown"] as const;

function setting(block: SectionNode["blocks"][number], key: string): string | undefined {
  const value = block.settings[key];
  return typeof value === "string" ? value : undefined;
}

export function HeroSection({ section, editor = false, context, selectedBlockId, commerce }: { section: SectionNode; editor?: boolean; context: StorefrontRuntimeContext; selectedBlockId?: string; commerce?: CommerceDataProvider }) {
  const settings = section.settings;
  const mobile = imageValue(settings, "mobileImage");
  const second = imageValue(settings, "secondImage");
  const image = imageValue(settings) ?? mobile ?? second;
  const paired = second && second !== image;
  const override = mobile && mobile !== image;
  const position = choice(settings, "verticalPosition", ["top", "middle", "bottom"] as const, "bottom");
  const contentStyle: CSSProperties = {
    maxWidth: typeof settings.copyWidth === "number" ? `min(100%, ${settings.copyWidth}px)` : undefined,
    ...typeof settings.phoneGap === "number" ? { "--hero-phone-gap": `${settings.phoneGap}px` } : {},
    gap: typeof settings.contentGap === "number" ? settings.contentGap : undefined,
    alignSelf: layoutPosition(),
  };
  function layoutPosition() {
    if (settings.layout !== "overlay" || !settings.verticalPosition) return undefined;
    return position === "middle" ? "center" : position === "top" ? "start" : "end";
  }
  const focalPoint = image?.focalPoint && Number.isFinite(image.focalPoint.x) && Number.isFinite(image.focalPoint.y) ? image.focalPoint : { x: 50, y: 50 };
  const alignment = choice(settings, "contentAlignment", ["left", "center", "right"] as const, "left");
  const requested = choice(settings, "layout", HERO_LAYOUTS, "split");
  // Statement and countdown work without a photo; the photo layouts fall back to text only.
  const layout = image || requested === "statement" || requested === "countdown" ? requested : "text";
  const callouts = layout === "spotlight" ? (stringValue(settings, "callouts") ?? "").split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 4) : [];
  const countdown = layout === "countdown" ? countdownTarget(settings.countdownTo) : null;
  const countdownEnd = stringValue(settings, "countdownEndText");
  // A spotlight shows the whole product unless the photo is set to fill (a styled shot with its own background).
  const fit = image?.fit === "contain" || (layout === "spotlight" && image?.fit !== "cover") ? "contain" : "cover";
  const style: CSSProperties = {
    backgroundColor: typeof settings.background === "string" ? settings.background : undefined,
    paddingTop: typeof settings.paddingTop === "number" ? settings.paddingTop : undefined,
    textAlign: alignment,
    fontFamily: typeof settings.headingFont === "string" ? settings.headingFont : undefined,
  };
  const overlay = numberValue(settings, "overlay", layout === "overlay" ? 30 : 0, 0, 100) / 100;
  const blocks = visibleBlocks(section);
  const editorProps = (block: SectionNode["blocks"][number]) => editor ? editorBlockData(block.id, blockLabel(block.type), selectedBlockId, block.type === "button" ? "label" : "text") : {};
  const buttons = blocks.filter((block) => block.type === "button").flatMap((block) => {
    const label = setting(block, "label");
    return label ? [{ block, label, href: resolveStorefrontHref(setting(block, "href") ?? "#", context.storeSlug) }] : [];
  });
  // Only neighbouring buttons share a row. Keep separate rows in reading and tab order.
  const rows: Array<{ item: typeof blocks[number] } | { actions: typeof buttons }> = [];
  for (const item of blocks) {
    if (item.type === "heading" || item.type === "text" || item.type === "group") rows.push({ item });
    if (item.type !== "button") continue;
    const button = buttons.find(entry => entry.block === item);
    if (!button) continue;
    const previous = rows.at(-1);
    if (previous && "actions" in previous) previous.actions.push(button);
    else rows.push({ actions: [button] });
  }
  const eyebrow = stringValue(settings, "eyebrow");
  const floating = commerce ? blocks.filter((block) => block.type === "floating-card") : [];
  const floatingCards = floating.map((block) => <FloatingCard key={block.id} block={block} commerce={commerce!} context={context} editor={editor} selectedBlockId={selectedBlockId} />);
  const summary = stringValue(settings, "summary");
  return <section
    className={`jelly-section jelly-hero${image ? " has-image" : ""}`}
    style={style}
    {...sectionData(section, { "data-layout": layout, "data-height": choice(settings, "height", ["medium", "large"] as const, "medium"), "data-align": alignment, "data-position": layout === "overlay" ? position : undefined })}
  >
    <StorefrontContainer className={settings.fullBleed === true ? "is-full-bleed" : undefined}>
      <div className="jelly-hero-content" style={contentStyle} data-phone-gap={typeof settings.phoneGap === "number" || undefined} data-custom-gap={contentStyle.gap !== undefined || undefined}>
        {eyebrow && <p className="jelly-eyebrow" {...elementProps(section, "eyebrow", editor)}>{eyebrow}</p>}
        {rows.map((row) => {
          if ("actions" in row) return <div key={row.actions[0].block.id} className="jelly-hero-actions">{row.actions.map(action => {
            const { block, label, href } = action;
            return href
              ? <a href={href} key={block.id} {...buttonProps(block.settings, buttons.indexOf(action), block.responsive?.mobile)} {...editorProps(block)}>{label}</a>
              : <span key={block.id} {...editorProps(block)}>{label}</span>;
          })}</div>;
          const block = row.item;
          if (block.type === "group") return renderBlocks([block], { context, editor, selectedBlockId });
          const text = setting(block, "text");
          if (!text) return null;
          return block.type === "heading" ? <h1 key={block.id} {...blockStyle(block)} {...editorProps(block)}>{inlineSetting(block.settings, "text", text)}</h1> : <p key={block.id} {...blockStyle(block)} {...editorProps(block)}>{text}</p>;
        })}
        {countdown !== null && <HeroCountdown target={countdown} endText={countdownEnd} />}
        {summary && <p className="jelly-hero-summary">{summary}</p>}
        {typeof settings.body === "string" && settings.body && <div className="jelly-hero-body">{settings.body}</div>}
      </div>
      {image && layout !== "text" && <div className="jelly-hero-media" data-pair={paired ? settings.stackImages ? "stack" : "row" : undefined} data-fit={fit} {...elementProps(section, "image", editor)}>
        <picture className="jelly-hero-primary" style={override ? { "--hero-mobile-position": `${mobile.focalPoint?.x ?? 50}% ${mobile.focalPoint?.y ?? 50}%`, "--hero-mobile-fit": mobile.fit ?? fit } as CSSProperties : undefined}>
          {override && <source media="(max-width: 767px)" srcSet={mobile.url} {...mediaPhoto(mobile.url, paired && !settings.stackImages ? "50vw" : "100vw")} />}
          <img src={image.url} {...mediaPhoto(image.url, paired ? "50vw" : "100vw")} alt={image.alt ?? ""} style={{ objectPosition: `${focalPoint.x}% ${focalPoint.y}%`, objectFit: fit }} fetchPriority="high" />
        </picture>
        {paired && <picture className="jelly-hero-secondary" {...elementProps(section, "secondImage", editor)}>
          <img src={second.url} {...mediaPhoto(second.url, settings.stackImages ? "(max-width: 767px) 100vw, 50vw" : "50vw")} alt={second.alt ?? ""} style={{ objectPosition: `${second.focalPoint?.x ?? 50}% ${second.focalPoint?.y ?? 50}%`, objectFit: second.fit ?? "cover" }} />
        </picture>}
        {overlay > 0 && <span className="jelly-hero-overlay" aria-hidden="true" style={{ background: `rgba(0, 0, 0, ${overlay})` }} />}
        {floatingCards}
        {callouts.length > 0 && <ul className="jelly-hero-callouts" {...elementProps(section, "callouts", editor)}>{callouts.map((callout, index) => <li key={`${index}-${callout}`} data-side={index % 2 === 0 ? "start" : "end"}>{callout}</li>)}</ul>}
      </div>}
      {!(image && layout !== "text") && floatingCards}
    </StorefrontContainer>
    <HeroPromises value={settings.promises} />
  </section>;
}
