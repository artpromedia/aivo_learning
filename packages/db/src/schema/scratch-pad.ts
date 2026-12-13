/**
 * Scratch pad persistence — the durable learner work surface.
 *
 * Sessions own pages; pages hold merged vector snapshots (structured
 * strokes/objects, never only a flat screenshot); the stroke ledger records
 * every applied autosave payload (seq-keyed, idempotent) so work can be
 * replayed and offline clients can retry safely. Merged page snapshots
 * (`scratch_pad_pages.strokes_json`) and the stroke ledger
 * (`scratch_pad_strokes.payload_json`) hold raw geometry in Postgres.
 * Only artifacts (vector JSON and previews) live in private object storage.
 * Recognition results always carry confidence + review flags so a failed
 * recognition can never silently mark a learner wrong.
 *
 * Tenant + learner scoped throughout (learner-work.ts conventions: text
 * ids app-generated via randomUUID, snake_case columns, composite indexes).
 */
import {
  pgTable,
  text,
  jsonb,
  integer,
  real,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const scratchPadSessions = pgTable(
  "scratch_pad_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    lessonId: text("lesson_id").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""),
    tutorKey: text("tutor_key").notNull().default(""),
    mode: text("mode").notNull(),
    template: text("template").notNull(),
    prompt: text("prompt").notNull().default(""),
    // draft | active | submitted | reviewed | abandoned
    status: text("status").notNull().default("active"),
    supportLevel: text("support_level").notNull().default("moderate"),
    recognitionPolicy: text("recognition_policy").notNull().default("none"),
    skillId: text("skill_id").notNull().default(""),
    targetStandard: text("target_standard").notNull().default(""),
    /** Learner profile version the session was adapted against. */
    profileVersion: integer("profile_version").notNull().default(0),
    accessPlanVersion: text("access_plan_version").notNull().default(""),
    /** Adaptation snapshot applied at open (guide level, tracing, etc.). */
    adaptationJson: jsonb("adaptation_json").notNull().default({}),
    pageCount: integer("page_count").notNull().default(1),
    /** Highest autosave seq applied — replays at or below are no-ops. */
    lastSeq: integer("last_seq").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("scratch_pad_session_learner_idx").on(t.tenantId, t.learnerId),
    index("scratch_pad_session_lesson_idx").on(t.tenantId, t.lessonId),
  ],
);

export const scratchPadPages = pgTable(
  "scratch_pad_pages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    pageIndex: integer("page_index").notNull().default(0),
    /** Merged vector snapshot: ScratchPadStroke[] (structured, replayable). */
    strokesJson: jsonb("strokes_json").notNull().default([]),
    /** Non-ink objects: labels, shapes, typed text blocks, sequence cards. */
    objectsJson: jsonb("objects_json").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("scratch_pad_page_session_idx").on(t.sessionId),
    uniqueIndex("scratch_pad_page_session_index_uq").on(t.sessionId, t.pageIndex),
  ],
);

/** Append-only autosave ledger; (session, page, seq) unique = idempotency. */
export const scratchPadStrokes = pgTable(
  "scratch_pad_strokes",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    pageId: text("page_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    seq: integer("seq").notNull(),
    /** The full autosave payload (delta) as applied. */
    payloadJson: jsonb("payload_json").notNull().default({}),
    payloadDigest: text("payload_digest"),
    strokeCount: integer("stroke_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("scratch_pad_stroke_session_idx").on(t.sessionId),
    uniqueIndex("scratch_pad_stroke_seq_uq").on(t.sessionId, t.pageId, t.seq),
  ],
);

export const scratchPadArtifacts = pgTable(
  "scratch_pad_artifacts",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    artifactRevision: integer("artifact_revision").notNull().default(1),
    /** Private storage key for the vector JSON artifact. */
    storageKey: text("storage_key").notNull(),
    /** Private storage key for the fast-review preview image. */
    previewStorageKey: text("preview_storage_key").notNull().default(""),
    mimeType: text("mime_type").notNull().default("application/json"),
    vectorDataVersion: integer("vector_data_version").notNull().default(1),
    width: integer("width").notNull().default(0),
    height: integer("height").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    strokeCount: integer("stroke_count").notNull().default(0),
    pageCount: integer("page_count").notNull().default(1),
    byteSize: integer("byte_size").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scratch_pad_artifact_session_idx").on(t.sessionId)],
);

/** Links a session to the lesson beat / tutor activity that requested it. */
export const scratchPadActivityLinks = pgTable(
  "scratch_pad_activity_links",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    lessonId: text("lesson_id").notNull().default(""),
    lessonSessionId: text("lesson_session_id").notNull().default(""),
    beatId: text("beat_id").notNull().default(""),
    surfaceId: text("surface_id").notNull().default(""),
    tutorKey: text("tutor_key").notNull().default(""),
    skillId: text("skill_id").notNull().default(""),
    targetStandard: text("target_standard").notNull().default(""),
    expectedEvidenceJson: jsonb("expected_evidence_json").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("scratch_pad_link_session_idx").on(t.sessionId),
    index("scratch_pad_link_lesson_idx").on(t.tenantId, t.lessonId),
  ],
);

export const scratchPadRecognitionResults = pgTable(
  "scratch_pad_recognition_results",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    artifactId: text("artifact_id"),
    artifactRevision: integer("artifact_revision").notNull().default(1),
    lessonSessionId: text("lesson_session_id"),
    lessonStepId: text("lesson_step_id"),
    operationId: text("operation_id"),
    scoringConstruct: text("scoring_construct"),
    resolutionMode: text("resolution_mode"),
    receiptDigest: text("receipt_digest"),
    recognitionType: text("recognition_type").notNull(),
    resultJson: jsonb("result_json").notNull().default({}),
    confidence: real("confidence").notNull().default(0),
    /** recognized | uncertain | not_recognized | human_review_recommended */
    confidenceBand: text("confidence_band").notNull().default("not_recognized"),
    modelVersion: text("model_version").notNull().default(""),
    scoringRule: text("scoring_rule").notNull().default(""),
    requiresHumanReview: boolean("requires_human_review").notNull().default(false),
    learnerConfirmed: boolean("learner_confirmed").notNull().default(false),
    adultConfirmed: boolean("adult_confirmed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scratch_pad_recognition_session_idx").on(t.sessionId)],
);

export const scratchPadFeedback = pgTable(
  "scratch_pad_feedback",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    /** tutor | teacher | parent | therapist | caregiver | service */
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull().default(""),
    feedbackText: text("feedback_text").notNull().default(""),
    rubricJson: jsonb("rubric_json").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scratch_pad_feedback_session_idx").on(t.sessionId)],
);

export const scratchPadExports = pgTable(
  "scratch_pad_exports",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    /** svg | pdf | json */
    format: text("format").notNull().default("svg"),
    storageKey: text("storage_key").notNull().default(""),
    requestedBy: text("requested_by").notNull().default(""),
    requestedByRole: text("requested_by_role").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scratch_pad_export_session_idx").on(t.sessionId)],
);

/** Audit-friendly ledger of adult/staff review access to learner artifacts. */
export const scratchPadReviewEvents = pgTable(
  "scratch_pad_review_events",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull().default(""),
    /** viewed | previewed | exported | feedback_given */
    action: text("action").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("scratch_pad_review_session_idx").on(t.sessionId),
    index("scratch_pad_review_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type ScratchPadSessionRow = typeof scratchPadSessions.$inferSelect;
export type ScratchPadPageRow = typeof scratchPadPages.$inferSelect;
export type ScratchPadStrokeLedgerRow = typeof scratchPadStrokes.$inferSelect;
export type ScratchPadArtifactRow = typeof scratchPadArtifacts.$inferSelect;
export type ScratchPadActivityLinkRow = typeof scratchPadActivityLinks.$inferSelect;
export type ScratchPadRecognitionResultRow = typeof scratchPadRecognitionResults.$inferSelect;
export type ScratchPadFeedbackRow = typeof scratchPadFeedback.$inferSelect;
export type ScratchPadExportRow = typeof scratchPadExports.$inferSelect;
export type ScratchPadReviewEventRow = typeof scratchPadReviewEvents.$inferSelect;
