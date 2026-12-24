import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { SectionNode } from "@jelly/storefront-schema";
import type { StorefrontRuntimeContext } from "./runtime-context";
import { ArticleContentSection, ArticleHeaderSection, ArticleListSection, BlogHeaderSection } from "./sections/content-pages";
import { StorefrontLanguage } from "./words";

const blogWith = (articles: Array<Record<string, unknown>>): StorefrontRuntimeContext => ({
  mode: "published",
  commerce: { getProducts: async () => [] },
  page: { pageType: "blog", resource: { id: "news", handle: "news", data: { storeSlug: "demo", blog: { title: "Journal", handle: "news" }, articles } } },
});
const blogContext = blogWith([{ id: "a1", title: "Spring edit", handle: "spring", excerpt: "New colours.", publishedAt: "2026-03-12T00:00:00Z" }]);
const articleContext: StorefrontRuntimeContext = {
  mode: "published",
  commerce: { getProducts: async () => [] },
  page: { pageType: "article", resource: { id: "a1", handle: "spring", data: { article: { title: "Spring edit", excerpt: "New colours.", content: { text: "Body" }, publishedAt: "2026-03-12T00:00:00Z" } } } },
};
const section = (type: string, settings: Record<string, unknown> = {}): SectionNode => ({ id: type, type, enabled: true, settings, blocks: [] });

it("keeps the original article list when the section has no settings", () => {
  const { container } = render(<ArticleListSection context={blogContext} section={section("article-list")} />);
  expect(screen.getByRole("link", { name: "Spring edit" })).toHaveAttribute("href", "/demo/blogs/news/spring");
  expect(screen.getByText("New colours.")).toBeInTheDocument();
  expect(container.querySelector("time")).toBeNull();
  expect(container.querySelector(".jelly-article-list")).toHaveAttribute("data-layout", "list");
});

it("shows the article list as a grid with dates, without summaries and with a Read more link", () => {
  const { container } = render(<ArticleListSection context={blogContext} section={section("article-list", { layout: "grid", columns: 2, showDate: true, showExcerpt: false, readMoreLabel: "Read more" })} />);
  const list = container.querySelector(".jelly-article-list");
  expect(list).toHaveAttribute("data-layout", "grid");
  expect(list).toHaveAttribute("data-columns", "2");
  expect(screen.getByText("12 March 2026")).toHaveAttribute("datetime", "2026-03-12T00:00:00Z");
  expect(screen.queryByText("New colours.")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Read more: Spring edit" })).toHaveAttribute("href", "/demo/blogs/news/spring");
});

it("uses the merchant's message when a blog has no articles", () => {
  render(<ArticleListSection context={blogWith([])} section={section("article-list", { emptyMessage: "Stories coming soon." })} />);
  expect(screen.getByText("Stories coming soon.")).toBeInTheDocument();
});

it("adds text and alignment to the blog title", () => {
  const { container } = render(<BlogHeaderSection context={blogContext} section={section("blog-header", { text: "Notes from the studio.", contentAlignment: "center" })} />);
  expect(screen.getByRole("heading", { name: "Journal" })).toBeInTheDocument();
  expect(screen.getByText("Notes from the studio.")).toBeInTheDocument();
  expect(container.querySelector(".jelly-blog-header")).toHaveAttribute("data-align", "center");
});

it("lets the article header hide the date and summary, and the body change width", () => {
  render(<ArticleHeaderSection context={articleContext} section={section("article-header", { showDate: false, showExcerpt: false })} />);
  expect(screen.queryByText(/Published/)).not.toBeInTheDocument();
  expect(screen.queryByText("New colours.")).not.toBeInTheDocument();
  const { container } = render(<ArticleContentSection context={articleContext} section={section("article-content", { textWidth: "wide" })} />);
  expect(container.querySelector(".jelly-article-content")).toHaveAttribute("data-width", "wide");
});

it("shows the date and summary by default in the article header", () => {
  render(<ArticleHeaderSection context={articleContext} section={section("article-header")} />);
  expect(screen.getByText("Published 12 March 2026")).toBeInTheDocument();
  expect(screen.getByText("New colours.")).toBeInTheDocument();
});

it("shows each post's featured image in the list and above the post, and lets the merchant hide it", () => {
  const withPhoto = blogWith([{ id: "a1", title: "Spring edit", handle: "spring", excerpt: "", imageUrl: "/api/public/media/s/m1" }, { id: "a2", title: "No photo", handle: "none", excerpt: "" }]);
  const list = render(<ArticleListSection context={withPhoto} section={section("article-list")} />);
  expect(list.container.querySelectorAll(".jelly-article-list-photo img")).toHaveLength(1);
  // The title is the one link screen readers meet; the photo link is for the mouse only.
  expect(screen.getAllByRole("link", { name: "Spring edit" })).toHaveLength(1);
  list.unmount();
  expect(render(<ArticleListSection context={withPhoto} section={section("article-list", { showImage: false })} />).container.querySelector("img")).toBeNull();
  const article = { ...articleContext, page: { pageType: "article", resource: { id: "a1", handle: "spring", data: { article: { title: "Spring edit", excerpt: "", content: { text: "Body" }, imageUrl: "/api/public/media/s/m1" } } } } } as StorefrontRuntimeContext;
  expect(render(<ArticleHeaderSection context={article} section={section("article-header")} />).container.querySelector(".jelly-article-header-photo img")).not.toBeNull();
  expect(render(<ArticleHeaderSection context={article} section={section("article-header", { showImage: false })} />).container.querySelector("img")).toBeNull();
});

it("writes dates in the shopper's language", () => {
  render(<StorefrontLanguage.Provider value="fr"><ArticleListSection context={blogContext} section={section("article-list", { showDate: true })} /></StorefrontLanguage.Provider>);
  expect(screen.getByText("12 mars 2026")).toBeInTheDocument();
});
