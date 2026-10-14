/**
 * Certified authored-variant matrix (migration 0232).
 *
 * In the default authored-only lesson mode, the composer may serve a passage
 * to a learner ONLY when a certification row proves the variant's reading
 * demand matches the learner's profile: the matrix is keyed by tutor, skill,
 * target grade, reading-demand band, locale, response mode and content
 * version, and every row carries the MEASURED readability of the authored
 * text, the expected band, answer-key preservation, accessibility metadata
 * and the human review decision. A missing or uncertified variant is a typed
 * `content_variant_unavailable` refusal — never a silently-served
 * high-reading-demand passage — and lands one open row in
 * `content_variant_requests` so authoring/review can close the gap.
 */
import {
  boolean,
  index,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** Review lifecycle for an authored variant certification. */
export const VARIANT_CERTIFICATION_STATUSES = [
  "pending_review",
  "certified",
  "rejected",
  "retired",
] as const;

export const authoredVariantCertifications = pgTable(
  "authored_variant_certifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorSlug: text("tutor_slug").notNull(),
    skillCode: text("skill_code").notNull(),
    subjectId: text("subject_id"),
    targetStandardCode: text("target_standard_code"),
    /** Enrolled-grade curriculum target this variant teaches (never lowered). */
    targetGrade: text("target_grade").notNull(),
    /** Reading-demand band the text is written at (e.g. "4" or "3-5"). */
    readingDemandBand: text("reading_demand_band").notNull(),
    locale: varchar("locale", { length: 20 }).notNull().default("en"),
    /** Response/access mode the variant supports; 'any' when not mode-specific. */
    responseMode: text("response_mode").notNull().default("any"),
    contentVersion: text("content_version").notNull(),
    /** The lesson template this certification covers. */
    templateId: text("template_id").notNull(),
    instructionKey: varchar("instruction_key", { length: 80 }),
    artifactHash: varchar("artifact_hash", { length: 80 }),
    sourceBundleHash: varchar("source_bundle_hash", { length: 80 }),
    /** MEASURED Flesch-Kincaid grade of the variant's prose (server-computed). */
    actualReadability: real("actual_readability"),
    expectedReadabilityMin: real("expected_readability_min"),
    expectedReadabilityMax: real("expected_readability_max"),
    /** The variant preserves the source answer key / mastery evidence plan. */
    answerKeyPreserved: boolean("answer_key_preserved").notNull().default(false),
    accessibilityMetadata: jsonb("accessibility_metadata").notNull().default({}),
    /** VARIANT_CERTIFICATION_STATUSES member. */
    certificationStatus: text("certification_status").notNull().default("pending_review"),
    reviewedBy: varchar("reviewed_by", { length: 160 }),
    reviewedAt: timestamp("reviewed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    matrixKeyUq: uniqueIndex("uq_authored_variant_matrix_key").on(
      t.tutorSlug,
      t.skillCode,
      t.targetGrade,
      t.readingDemandBand,
      t.locale,
      t.responseMode,
      t.contentVersion,
    ),
    lookupIdx: index("authored_variant_lookup_idx").on(
      t.tutorSlug,
      t.skillCode,
      t.certificationStatus,
    ),
  }),
);

/** Open-request lifecycle for a missing variant. */
export const VARIANT_REQUEST_STATUSES = [
  "queued",
  "generating",
  "review",
  "resolved",
  "dismissed",
] as const;

/**
 * Typed queue behind `content_variant_preparing`: one open row per missing
 * (tutor, skill, grade, band, locale, mode) combination. The partial unique
 * index makes enqueueing idempotent while a request is open.
 */
export const contentVariantRequests = pgTable(
  "content_variant_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id"),
    tutorSlug: text("tutor_slug").notNull(),
    skillCode: text("skill_code").notNull(),
    targetGrade: text("target_grade").notNull(),
    readingDemandBand: text("reading_demand_band").notNull(),
    locale: varchar("locale", { length: 20 }).notNull().default("en"),
    responseMode: text("response_mode").notNull().default("any"),
    /** VARIANT_REQUEST_STATUSES member. */
    status: text("status").notNull().default("queued"),
    reason: text("reason"),
    requestedBy: varchar("requested_by", { length: 160 }),
    lessonSessionId: uuid("lesson_session_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    openUq: uniqueIndex("uq_content_variant_request_open")
      .on(t.tutorSlug, t.skillCode, t.targetGrade, t.readingDemandBand, t.locale, t.responseMode)
      .where(sql`"status" IN ('queued', 'generating', 'review')`),
  }),
);

export type AuthoredVariantCertificationRow = typeof authoredVariantCertifications.$inferSelect;
export type ContentVariantRequestRow = typeof contentVariantRequests.$inferSelect;
