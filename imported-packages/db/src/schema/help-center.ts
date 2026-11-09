import {
  pgTable, uuid, varchar, text, timestamp, boolean, integer, jsonb, index, uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Help Center content store (help.aivolearning.com). Canonical schema for the
 * help-center application's production data: categories, versioned articles,
 * localizations, relations, redirects, feedback, search telemetry, media, and
 * durable support requests.
 *
 * The public site can render from a file-backed seed catalog with no DB, but the
 * admin workflow, localization, and analytics use these tables. PostgreSQL
 * full-text search columns/indexes are added in the accompanying SQL migration
 * (apps/help-center/src/server/db/migrations/0001_help_center.sql), kept there so
 * the help-center image is self-contained.
 */

export const helpCategories = pgTable(
  "help_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 128 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull().default(""),
    icon: varchar("icon", { length: 64 }),
    emoji: varchar("emoji", { length: 16 }),
    accent: varchar("accent", { length: 64 }),
    audiences: jsonb("audiences").$type<string[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    featured: boolean("featured").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("help_categories_slug_uidx").on(t.slug)],
);

export const helpArticles = pgTable(
  "help_articles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull(),
    title: varchar("title", { length: 256 }).notNull(),
    summary: text("summary").notNull().default(""),
    /** Serialized body (markdown/blocks JSON). The search_vector is derived from this + title/summary. */
    body: text("body").notNull().default(""),
    categoryId: uuid("category_id").references(() => helpCategories.id),
    subcategoryId: varchar("subcategory_id", { length: 128 }),
    audiences: jsonb("audiences").$type<string[]>().notNull().default([]),
    productAreas: jsonb("product_areas").$type<string[]>().notNull().default([]),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    locale: varchar("locale", { length: 10 }).notNull().default("en"),
    status: varchar("status", { length: 16 }).notNull().default("draft"), // draft|in_review|published|archived
    visibility: varchar("visibility", { length: 16 }).notNull().default("public"), // public|authenticated|internal
    ownerUserId: uuid("owner_user_id"),
    reviewerUserId: uuid("reviewer_user_id"),
    version: integer("version").notNull().default(1),
    productVersion: varchar("product_version", { length: 32 }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    expiresReviewAt: timestamp("expires_review_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("help_articles_slug_locale_uidx").on(t.slug, t.locale),
    index("help_articles_category_idx").on(t.categoryId),
    index("help_articles_status_idx").on(t.status),
    index("help_articles_visibility_idx").on(t.visibility),
    index("help_articles_locale_idx").on(t.locale),
  ],
);

export const helpArticleVersions = pgTable(
  "help_article_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id").notNull(),
    version: integer("version").notNull(),
    status: varchar("status", { length: 16 }).notNull(),
    /** Full content snapshot at this version (for diff + restore). */
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    action: varchar("action", { length: 48 }).notNull(),
    actorUserId: uuid("actor_user_id"),
    actorRole: varchar("actor_role", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("help_article_versions_article_idx").on(t.articleId, t.version)],
);

export const helpArticleLocalizations = pgTable(
  "help_article_localizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id").notNull(),
    locale: varchar("locale", { length: 10 }).notNull(),
    title: varchar("title", { length: 256 }).notNull(),
    summary: text("summary").notNull().default(""),
    body: text("body").notNull().default(""),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    translatedBy: varchar("translated_by", { length: 32 }), // human|machine; machine requires review for legal/billing
    reviewedBy: uuid("reviewed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("help_article_localizations_uidx").on(t.articleId, t.locale)],
);

export const helpArticleRelations = pgTable(
  "help_article_relations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fromArticleId: uuid("from_article_id").notNull(),
    toArticleId: uuid("to_article_id").notNull(),
    kind: varchar("kind", { length: 24 }).notNull().default("related"),
  },
  (t) => [index("help_article_relations_from_idx").on(t.fromArticleId)],
);

export const helpRedirects = pgTable(
  "help_redirects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fromPath: varchar("from_path", { length: 512 }).notNull(),
    toPath: varchar("to_path", { length: 512 }).notNull(),
    permanent: boolean("permanent").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("help_redirects_from_uidx").on(t.fromPath)],
);

export const helpFeedback = pgTable(
  "help_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleSlug: varchar("article_slug", { length: 160 }).notNull(),
    helpful: boolean("helpful").notNull(),
    reason: varchar("reason", { length: 32 }),
    /** Non-sensitive, length-capped free text. No learner data. */
    note: text("note"),
    locale: varchar("locale", { length: 10 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("help_feedback_slug_idx").on(t.articleSlug)],
);

export const helpSearchQueries = pgTable(
  "help_search_queries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    query: varchar("query", { length: 256 }).notNull(),
    resultsCount: integer("results_count").notNull().default(0),
    locale: varchar("locale", { length: 10 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("help_search_queries_created_idx").on(t.createdAt)],
);

export const helpSearchFailures = pgTable(
  "help_search_failures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    query: varchar("query", { length: 256 }).notNull(),
    locale: varchar("locale", { length: 10 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("help_search_failures_created_idx").on(t.createdAt)],
);

export const helpMedia = pgTable(
  "help_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    contentType: varchar("content_type", { length: 64 }),
    bytes: integer("bytes"),
    /** Asserted free of real learner data before publish. */
    redacted: boolean("redacted").notNull().default(false),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
);

export const helpSupportRequests = pgTable(
  "help_support_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: varchar("request_id", { length: 32 }).notNull(),
    dedupeKey: varchar("dedupe_key", { length: 256 }),
    status: varchar("status", { length: 24 }).notNull().default("received"),
    ticketId: varchar("ticket_id", { length: 64 }),
    name: varchar("name", { length: 200 }).notNull(),
    email: varchar("email", { length: 256 }).notNull(),
    role: varchar("role", { length: 32 }).notNull(),
    topic: varchar("topic", { length: 48 }).notNull(),
    subject: varchar("subject", { length: 256 }).notNull(),
    description: text("description").notNull(),
    orgId: varchar("org_id", { length: 128 }),
    attachment: jsonb("attachment").$type<{ name: string; size: number; type: string } | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("help_support_requests_request_id_uidx").on(t.requestId),
    index("help_support_requests_email_idx").on(t.email),
    index("help_support_requests_dedupe_idx").on(t.dedupeKey),
  ],
);

/**
 * Support-request attachments (Finding B / D-06; scan lifecycle hardened by
 * WS8). Bytes live in object storage under `storage_key` — never in this row.
 * `request_id` is null until the owning support request is created
 * (association happens transactionally with the request insert); unassociated
 * rows expire at `expires_at` (24h orphan TTL), and association swaps that for
 * the 90-day retention expiry — expired rows of either kind are swept together
 * with their stored object. `scan_status` is the quarantine lifecycle:
 * pending_scan (no verdict yet — bytes stored but NEVER downloadable) | clean
 * | infected (rescan verdict; object destroyed) | scan_failed (rescan attempt
 * cap reached). Legacy rows may carry 'unscanned' — read as pending_scan.
 * Infected uploads at upload time are rejected before any row exists;
 * `scan_attempts`/`last_scan_at` drive the async rescan retry.
 */
export const helpSupportAttachments = pgTable(
  "help_support_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 256 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    contentType: varchar("content_type", { length: 128 }).notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    scanStatus: varchar("scan_status", { length: 16 }).notNull().default("unscanned"),
    scanAttempts: integer("scan_attempts").notNull().default(0),
    lastScanAt: timestamp("last_scan_at", { withTimezone: true }),
    requestId: varchar("request_id", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [
    index("help_support_attachments_request_idx").on(t.requestId),
    index("help_support_attachments_expires_idx").on(t.expiresAt),
    index("help_support_attachments_scan_status_idx").on(t.scanStatus),
  ],
);
