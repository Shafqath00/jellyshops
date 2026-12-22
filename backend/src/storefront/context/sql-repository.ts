import type { QueryResultRow } from "pg";
import type { SqlExecutor } from "../../commerce/repository.js";
import type {
  ArticlePageContext,
  PublicSeoFields,
  PublicArticleRecord,
  PublicArticleSummary,
  PublicBlogRecord,
  PublicPageRecord,
  PublicStorefrontContextRepository,
} from "./types.js";

type Row = QueryResultRow & Record<string, unknown>;
const date = (value: unknown): Date | null => value == null ? null : value instanceof Date ? value : new Date(String(value));
const text = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const mediaUrl = (storeId: string, id: unknown) => text(id) ? `/api/public/media/${encodeURIComponent(storeId)}/${encodeURIComponent(String(id))}` : null;
const seo = (row: Row, storeId: string): PublicSeoFields => ({
  title: text(row.seoTitle), description: text(row.seoDescription), noindex: row.noindex === true,
  canonical: text(row.canonicalOverride), imageUrl: mediaUrl(storeId, row.socialMediaId),
});
const page = (row: Row, storeId?: string): PublicPageRecord => ({ id: String(row.id), handle: String(row.handle), title: String(row.title), content: structuredClone(row.content as Record<string, unknown>), publishedAt: date(row.publishedAt), ...(storeId ? { seo: seo(row, storeId) } : {}) });
const blog = (row: Row): PublicBlogRecord => ({ id: String(row.id), handle: String(row.handle), title: String(row.title) });
const summary = (row: Row, storeId?: string): PublicArticleSummary => ({ id: String(row.id), handle: String(row.handle), title: String(row.title), excerpt: String(row.excerpt), publishedAt: date(row.publishedAt), ...(storeId ? { imageUrl: mediaUrl(storeId, row.featuredMediaId) } : {}) });
const article = (row: Row, storeId?: string): PublicArticleRecord => ({
  ...summary(row, storeId),
  ...(storeId ? { seo: seo(row, storeId) } : {}),
  content: structuredClone(row.content as Record<string, unknown>),
  authorName: row.authorName == null ? null : String(row.authorName),
  tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
});

export class SqlPublicStorefrontContextRepository implements PublicStorefrontContextRepository {
  constructor(private readonly sql: SqlExecutor) {}

  async listNavigationResources(storeId: string): Promise<Array<{ kind: "page" | "blog" | "article"; id: string; handle: string; blogHandle: string | null; noindex: boolean; updatedAt: string | null }>> {
    const result = await this.sql.query<Row>(`
      SELECT 'page' AS kind, "id", "handle", NULL::text AS "blogHandle", "noindex", "publishedAt" AS "updatedAt" FROM "StorePage" WHERE "storeId" = $1 AND "status" = 'PUBLISHED'
      UNION ALL SELECT 'blog', "id", "handle", NULL::text, false, NULL::timestamp FROM "Blog" WHERE "storeId" = $1
      UNION ALL SELECT 'article', a."id", a."handle", b."handle", a."noindex", a."publishedAt" FROM "Article" a JOIN "Blog" b ON b."id" = a."blogId" AND b."storeId" = a."storeId" WHERE a."storeId" = $1 AND a."status" = 'PUBLISHED'
    `, [storeId]);
    return result.rows.map(row => ({
      kind: row.kind as "page" | "blog" | "article", id: String(row.id), handle: String(row.handle), blogHandle: row.blogHandle == null ? null : String(row.blogHandle),
      noindex: row.noindex === true, updatedAt: row.updatedAt == null ? null : date(row.updatedAt)!.toISOString(),
    }));
  }

  async findPublishedPageByHandle(storeId: string, handle: string): Promise<PublicPageRecord | null> {
    const result = await this.sql.query<Row>(`SELECT "id", "handle", "title", "content", "publishedAt", "seoTitle", "seoDescription", "noindex", "canonicalOverride", "socialMediaId" FROM "StorePage" WHERE "storeId" = $1 AND "handle" = $2 AND "status" = 'PUBLISHED'`, [storeId, handle]);
    return result.rows[0] ? page(result.rows[0], storeId) : null;
  }

  async findBlogByHandle(storeId: string, handle: string): Promise<PublicBlogRecord | null> {
    const result = await this.sql.query<Row>('SELECT "id", "handle", "title" FROM "Blog" WHERE "storeId" = $1 AND "handle" = $2', [storeId, handle]);
    return result.rows[0] ? blog(result.rows[0]) : null;
  }

  async listPublishedArticles(storeId: string, blogId: string): Promise<PublicArticleSummary[]> {
    const result = await this.sql.query<Row>(`SELECT "id", "handle", "title", "excerpt", "publishedAt", "featuredMediaId" FROM "Article" WHERE "storeId" = $1 AND "blogId" = $2 AND "status" = 'PUBLISHED' ORDER BY "publishedAt" DESC NULLS LAST, "id" ASC`, [storeId, blogId]);
    return result.rows.map((row) => summary(row, storeId));
  }

  async findPublishedArticleByHandles(storeId: string, blogHandle: string, articleHandle: string): Promise<ArticlePageContext | null> {
    const result = await this.sql.query<Row>(
      `SELECT blog."id" AS "blogId", blog."handle" AS "blogHandle", blog."title" AS "blogTitle", article."id", article."handle", article."title", article."excerpt", article."content", article."publishedAt", article."authorName", article."tags", article."seoTitle", article."seoDescription", article."noindex", article."canonicalOverride", article."socialMediaId", article."featuredMediaId"
       FROM "Article" article JOIN "Blog" blog ON blog."storeId" = article."storeId" AND blog."id" = article."blogId"
       WHERE article."storeId" = $1 AND blog."handle" = $2 AND article."handle" = $3 AND article."status" = 'PUBLISHED'`,
      [storeId, blogHandle, articleHandle],
    );
    const row = result.rows[0];
    return row ? { type: "article", blog: { id: String(row.blogId), handle: String(row.blogHandle), title: String(row.blogTitle) }, article: article(row, storeId) } : null;
  }
}
