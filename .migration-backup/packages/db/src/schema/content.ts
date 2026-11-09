import { pgTable, uuid, varchar, timestamp, jsonb, index, text, uniqueIndex } from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Content CMS pack registry (Sprint 5 — durable storage).
 *
 * Replaces admin-svc's process-local Map so validate/publish state survives a
 * restart and is shared across replicas. `pack_key` is the logical pack id the
 * API addresses (e.g. "k-math-fall-2026"); `pack` holds the full authored
 * ContentPack JSON. `tenant_id` is nullable for platform-global packs.
 */
/**
 * P6 (D05): content workflow state (migration 0364) — tasks, INDEPENDENT
 * review decisions, immutable publication bindings and withdrawal records,
 * keyed by the CMS pack key. Every id column names an operator; serving
 * invalidation rides the existing content_serving_quarantines register.
 */
export const contentPackTasks = pgTable(
  "content_pack_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packKey: varchar("pack_key", { length: 200 }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    cell: jsonb("cell"),
    assigneeId: uuid("assignee_id"),
    status: varchar("status", { length: 16 }).default("open").notNull(),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ packIdx: index("content_pack_tasks_pack_idx").on(t.packKey, t.createdAt) }),
);

export const contentPackReviews = pgTable(
  "content_pack_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packKey: varchar("pack_key", { length: 200 }).notNull(),
    reviewerId: uuid("reviewer_id").notNull(),
    contentDigest: varchar("content_digest", { length: 80 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    decision: varchar("decision", { length: 24 }).notNull(),
    note: text("note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ packIdx: index("content_pack_reviews_pack_idx").on(t.packKey, t.decidedAt) }),
);

export const contentPackPublications = pgTable(
  "content_pack_publications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packKey: varchar("pack_key", { length: 200 }).notNull(),
    publisherId: uuid("publisher_id").notNull(),
    reviewerId: uuid("reviewer_id").notNull(),
    reviewId: uuid("review_id")
      .references(() => contentPackReviews.id)
      .notNull(),
    contentDigest: varchar("content_digest", { length: 80 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    versionUq: uniqueIndex("content_pack_publications_version_uq").on(t.packKey, t.version),
  }),
);

export const contentPackWithdrawals = pgTable(
  "content_pack_withdrawals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packKey: varchar("pack_key", { length: 200 }).notNull(),
    actorId: uuid("actor_id").notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    contentDigest: varchar("content_digest", { length: 80 }).notNull(),
    mode: varchar("mode", { length: 16 }).notNull(),
    reason: text("reason").notNull(),
    incidentId: uuid("incident_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ packIdx: index("content_pack_withdrawals_pack_idx").on(t.packKey, t.createdAt) }),
);

export const contentPacks = pgTable(
  "content_packs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    packKey: varchar("pack_key", { length: 200 }).notNull().unique(),
    tenantId: uuid("tenant_id").references(() => tenants.id),
    title: varchar("title", { length: 255 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    subject: varchar("subject", { length: 100 }).notNull(),
    gradeBand: varchar("grade_band", { length: 40 }).notNull(),
    status: varchar("status", { length: 20 }).default("draft").notNull(),
    /** Full authored ContentPack payload. */
    pack: jsonb("pack").notNull(),
    /** Last validator run summary: { ok, issueCount, ranAt }. */
    lastValidation: jsonb("last_validation"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    statusIdx: index("content_packs_status_idx").on(t.status),
  }),
);
