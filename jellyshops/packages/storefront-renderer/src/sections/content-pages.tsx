import { titleLength } from "./shared";
import { richTextFromStoredContent, type SectionNode, storePath } from "@jelly/storefront-schema";
import { elementProps } from "../element-style";
import { useContext, type ReactNode } from "react";
import { StorefrontContainer } from "@jelly/storefront-ui";
import { renderBlocks } from "./rich-text";
import type { StorefrontRuntimeContext } from "../runtime-context";
import { choice, numberValue, sectionData, stringValue } from "./shared";
import { formattedSetting, SettingText } from "./setting-text";
import { mediaPhoto } from "../media-photo";
import { StorefrontLanguage, useWords } from "../words";

/** Saved page/article content: rich text keeps its formatting (unknown parts left out); older plain text becomes paragraphs. */
function renderContent(value: unknown): ReactNode[] {
  // Empty paragraphs are the editor's blank lines; the page's own spacing replaces them.
  const blocks = richTextFromStoredContent(value).content.filter((block) => !(block.type === "paragraph" && !block.content.length));
  return renderBlocks(blocks);
}

export function PageContentSection({ context }: { context: StorefrontRuntimeContext }) {
  if (context.page?.pageType !== "page") return null;
  const resourceData = context.page.resource.data;
  // The live store hands the page over as { page: { title, content } } (the public page context); the editor and the
  // previews give { title, content } directly. Both draw the same page.
  const nested = resourceData.page;
  const data = nested && typeof nested === "object" && !Array.isArray(nested) ? nested as Record<string, unknown> : resourceData;
  const title = typeof data.title === "string" ? data.title : "Page";
  const content = renderContent(data.content);
  return <section className="jelly-section jelly-page-content"><StorefrontContainer><article className="jelly-prose"><h1 {...titleLength(title)}>{title}</h1>{content}</article></StorefrontContainer></section>;
}

function blogData(context: StorefrontRuntimeContext): { storeSlug: string; title: string; handle: string; articles: Array<{ id: string; title: string; handle: string; excerpt: string; publishedAt?: string; imageUrl?: string }> } | null {
  if (context.page?.pageType !== "blog") return null;
  const data = context.page.resource.data;
  const blog = data.blog;
  if (!blog || typeof blog !== "object" || Array.isArray(blog)) return null;
  const record = blog as Record<string, unknown>;
  if (typeof record.title !== "string" || typeof record.handle !== "string") return null;
  const articles = Array.isArray(data.articles) ? data.articles.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const article = entry as Record<string, unknown>;
    return typeof article.id === "string" && typeof article.title === "string" && typeof article.handle === "string"
      ? [{ id: article.id, title: article.title, handle: article.handle, excerpt: typeof article.excerpt === "string" ? article.excerpt : "", ...(validDate(article.publishedAt) ? { publishedAt: article.publishedAt } : {}), ...photo(article) }]
      : [];
  }) : [];
  return { storeSlug: typeof data.storeSlug === "string" ? data.storeSlug : "", title: record.title, handle: record.handle, articles };
}

/** The post's featured image (the public page context sends its address as `imageUrl`). */
const photo = (record: Record<string, unknown>) => typeof record.imageUrl === "string" && record.imageUrl ? { imageUrl: record.imageUrl } : {};

function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/** "12 March 2026" in the shopper's language; dates are stored in UTC so the label never shifts by a day. */
function useDateLabel(): (value: string) => string {
  const language = useContext(StorefrontLanguage);
  const locale = !language || language === "en" ? "en-GB" : language;
  return (value) => new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(value));
}

const alignment = (section: SectionNode) => choice(section.settings, "contentAlignment", ["left", "center"] as const, "left");

export function BlogHeaderSection({ context, section }: { context: StorefrontRuntimeContext; section?: SectionNode }) {
  const blog = blogData(context);
  if (!blog) return null;
  return <section className="jelly-section jelly-blog-header" {...(section ? sectionData(section, { "data-align": alignment(section) }) : {})}><StorefrontContainer>
    <h1 {...titleLength(blog.title)}>{blog.title}</h1>
    {section && <SettingText className="jelly-blog-header-text" text={stringValue(section.settings, "text")} document={formattedSetting(section.settings, "text")} {...elementProps(section, "text", context.mode === "editor")} />}
  </StorefrontContainer></section>;
}

/**
 * The blog's articles as a list or a grid. Sections saved before these
 * settings existed keep their look: summaries on, dates and "Read more" off.
 */
export function ArticleListSection({ context, section }: { context: StorefrontRuntimeContext; section?: SectionNode }) {
  const dateLabel = useDateLabel();
  const blog = blogData(context);
  if (!blog) return null;
  const settings = section?.settings;
  const layout = choice(settings, "layout", ["list", "grid"] as const, "list");
  const showExcerpt = settings?.showExcerpt !== false;
  const showDate = settings?.showDate === true;
  const showImage = settings?.showImage !== false;
  const readMore = stringValue(settings, "readMoreLabel").trim();
  const empty = stringValue(settings, "emptyMessage").trim() || "No articles have been published yet.";
  const columns = layout === "grid" ? String(numberValue(settings, "columns", 3, 2, 3)) : undefined;
  return <section className="jelly-section jelly-article-list" {...(section ? sectionData(section, { "data-layout": layout, "data-columns": columns }) : {})}><StorefrontContainer>
    {blog.articles.length ? <div className="jelly-article-list-items">{blog.articles.map((article) => {
      const href = storePath(blog.storeSlug, `/blogs/${blog.handle}/${article.handle}`);
      return <article key={article.id}>
        {/* The title is the link readers hear; the photo repeats it for the mouse. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showImage && article.imageUrl && <a className="jelly-article-list-photo" href={href} tabIndex={-1} aria-hidden="true"><img src={article.imageUrl} {...mediaPhoto(article.imageUrl, "(min-width: 768px) 33vw, 100vw")} alt="" loading="lazy" /></a>}
        {showDate && article.publishedAt && <time className="jelly-article-published-at" dateTime={article.publishedAt}>{dateLabel(article.publishedAt)}</time>}
        <h2><a href={href}>{article.title}</a></h2>
        {showExcerpt && article.excerpt && <p>{article.excerpt}</p>}
        {readMore && <a className="jelly-article-read-more" href={href} aria-label={`${readMore}: ${article.title}`}>{readMore}</a>}
      </article>;
    })}</div> : <p>{empty}</p>}
  </StorefrontContainer></section>;
}

function articleData(context: StorefrontRuntimeContext): { title: string; excerpt: string; content: unknown; publishedAt?: string; author?: string; imageUrl?: string } | null {
  if (context.page?.pageType !== "article") return null;
  const article = context.page.resource.data.article;
  if (!article || typeof article !== "object" || Array.isArray(article)) return null;
  const record = article as Record<string, unknown>;
  if (typeof record.title !== "string") return null;
  return {
    title: record.title,
    excerpt: typeof record.excerpt === "string" ? record.excerpt : "",
    content: record.content,
    ...(validDate(record.publishedAt) ? { publishedAt: record.publishedAt } : {}),
    ...(typeof record.authorName === "string" && record.authorName.trim() ? { author: record.authorName.trim() } : {}),
    ...photo(record),
  };
}

export function ArticleHeaderSection({ context, section }: { context: StorefrontRuntimeContext; section?: SectionNode }) {
  const word = useWords();
  const dateLabel = useDateLabel();
  const article = articleData(context);
  if (!article) return null;
  const showDate = section?.settings.showDate !== false;
  const showExcerpt = section?.settings.showExcerpt !== false;
  const date = showDate && article.publishedAt;
  const author = section?.settings.showAuthor !== false && article.author;
  return <section className="jelly-section jelly-article-header" {...(section ? sectionData(section, { "data-align": alignment(section) }) : {})}><StorefrontContainer>
    <h1 {...titleLength(article.title)}>{article.title}</h1>
    {showExcerpt && article.excerpt && <p className="jelly-article-header-summary">{article.excerpt}</p>}
    {(date || author) && <div className="jelly-article-header-meta">
      {date && <time className="jelly-article-published-at" dateTime={date}>{word("blog.published", { date: dateLabel(date) })}</time>}
      {author && <p className="jelly-article-author">{word("blog.by", { name: author })}</p>}
    </div>}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {section?.settings.showImage !== false && article.imageUrl && <div className="jelly-article-header-photo"><img src={article.imageUrl} {...mediaPhoto(article.imageUrl, "(min-width: 1144px) 1080px, 100vw")} alt="" fetchPriority="high" /></div>}
  </StorefrontContainer></section>;
}

export function ArticleContentSection({ context, section }: { context: StorefrontRuntimeContext; section?: SectionNode }) {
  const article = articleData(context);
  if (!article) return null;
  const width = choice(section?.settings, "textWidth", ["narrow", "medium", "wide"] as const, "medium");
  return <section className="jelly-section jelly-article-content" {...(section ? sectionData(section, { "data-width": width === "medium" ? undefined : width }) : {})}><StorefrontContainer><article className="jelly-prose">{renderContent(article.content)}</article></StorefrontContainer></section>;
}
