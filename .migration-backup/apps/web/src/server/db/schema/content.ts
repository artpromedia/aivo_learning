/**
 * Content Studio — curriculum CMS (PROMPT 5).
 *
 * Built on the legacy authoring model (curriculum-authoring / content-pack / item-bank): a
 * versioned lesson model (draft → review → published), ordered activity steps, standards + IEP
 * tagging (shared with PROMPT 2), tutor/surface assignment, QTI 3.0 items, functioning-level
 * targeting (L1–L5), and a review/publish workflow with curriculum + accessibility checks.
 */
import { pgTable, text, timestamp, integer, jsonb, boolean, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const lessons = pgTable(
  "lessons",
  {
    id: pk(),
    tenantId: tenantCol(),
    title: text("title").notNull(),
    objective: text("objective").notNull().default(""),
    tutorId: text("tutor_id").notNull().default("nova"),
    subject: text("subject").notNull().default("math"),
    standardCode: text("standard_code").notNull().default(""),
    surface: text("surface").notNull().default("number_line"),
    activeLevels: integer("active_levels").array().notNull().default([]), // subset of 1..5
    status: text("status").notNull().default("draft"), // draft | review | published
    authorId: text("author_id").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("lesson_tenant_idx").on(t.tenantId, t.status)],
);

/** Immutable version snapshots — every state transition records the lesson body. */
export const lessonVersions = pgTable(
  "lesson_versions",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: text("lesson_id").notNull(),
    version: integer("version").notNull(),
    status: text("status").notNull(), // draft | review | published
    snapshot: jsonb("snapshot").notNull(),
    authorId: text("author_id").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("lesson_version_lesson_idx").on(t.lessonId)],
);

export const activitySteps = pgTable(
  "activity_steps",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: text("lesson_id").notNull(),
    n: integer("n").notNull(),
    type: text("type").notNull(), // free label e.g. "Warm-up"
    kind: text("kind").notNull().default("teach"), // warmup | teach | practice | check
    text: text("text").notNull().default(""),
  },
  (t) => [index("step_lesson_idx").on(t.lessonId)],
);

export const lessonTags = pgTable(
  "lesson_tags",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: text("lesson_id").notNull(),
    label: text("label").notNull(),
    kind: text("kind").notNull().default("standard"), // standard | iep
  },
  (t) => [index("tag_lesson_idx").on(t.lessonId)],
);

/** QTI 3.0-shaped assessment items attached to a lesson. */
export const qtiItems = pgTable(
  "qti_items",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: text("lesson_id").notNull(),
    identifier: text("identifier").notNull(),
    title: text("title").notNull().default(""),
    interactionType: text("interaction_type").notNull().default("choice"),
    qti: jsonb("qti").notNull(), // QTI 3.0 assessmentItem body
    createdAt: createdAt(),
  },
  (t) => [index("qti_lesson_idx").on(t.lessonId)],
);

/** Review/publish checks (curriculum + accessibility reviewers). */
export const lessonReviewChecks = pgTable(
  "lesson_review_checks",
  {
    id: pk(),
    tenantId: tenantCol(),
    lessonId: text("lesson_id").notNull(),
    label: text("label").notNull(),
    ok: boolean("ok").notNull().default(false),
    reviewer: text("reviewer").notNull().default(""), // curriculum | accessibility
  },
  (t) => [index("review_check_lesson_idx").on(t.lessonId)],
);

export type LessonRow = typeof lessons.$inferSelect;
export type ActivityStepRow = typeof activitySteps.$inferSelect;
