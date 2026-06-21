/**
 * Marketing blog — a small CMS for the public /blog.
 *
 * Posts are authored in the admin panel (draft → published) and rendered on the marketing
 * site. Tenant-scoped like every table; marketing posts live under the platform tenant.
 * Body is Markdown (rendered with the shared legal-markdown renderer).
 */
import { pgTable, text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const blogPosts = pgTable(
  "blog_posts",
  {
    id: pk(),
    tenantId: tenantCol(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    body: text("body").notNull().default(""), // Markdown
    tag: text("tag").notNull().default("Updates"),
    emoji: text("emoji").notNull().default("📝"),
    authorName: text("author_name").notNull().default("AIVO Team"),
    status: text("status").notNull().default("draft"), // draft | published
    readMinutes: integer("read_minutes").notNull().default(4),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("blog_tenant_status_idx").on(t.tenantId, t.status),
    index("blog_slug_idx").on(t.slug),
  ],
);

export type BlogPostRow = typeof blogPosts.$inferSelect;
