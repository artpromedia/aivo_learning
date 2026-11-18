/**
 * Scratch pad (web BFF fallback store) — mirrors the canonical
 * learning-svc scratch_pad_* tables (packages/db/src/schema/scratch-pad.ts)
 * so the in-app backend serves the identical contract when learning-svc is
 * not deployed (dev, PGlite e2e). Divergence by design: artifacts persist
 * the vector JSON + preview SVG inline (no object storage in the BFF);
 * production traffic goes to learning-svc which stores artifacts in the
 * private bucket. Sessions are tenant + learner scoped; adult access is
 * ledgered in scratch_pad_review_events.
 */
import { pgTable, text, jsonb, integer, real, boolean, index, uniqueIndex, timestamp } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const scratchPadSessions = pgTable(
  "scratch_pad_sessions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    lessonId: text("lesson_id").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""),
    tutorKey: text("tutor_key").notNull().default(""),
    mode: text("mode").notNull(),
    template: text("template").notNull(),
    prompt: text("prompt").notNull().default(""),
    status: text("status").notNull().default("active"), // draft|active|submitted|reviewed|abandoned
    supportLevel: text("support_level").notNull().default("moderate"),
    recognitionPolicy: text("recognition_policy").notNull().default("none"),
    skillId: text("skill_id").notNull().default(""),
    targetStandard: text("target_standard").notNull().default(""),
    profileVersion: integer("profile_version").notNull().default(0),
    adaptationJson: jsonb("adaptation_json").notNull().default({}),
    beatId: text("beat_id").notNull().default(""),
    surfaceId: text("surface_id").notNull().default(""),
    expectedEvidenceJson: jsonb("expected_evidence_json").notNull().default([]),
    pageCount: integer("page_count").notNull().default(1),
    lastSeq: integer("last_seq").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("web_scratch_pad_session_learner_idx").on(t.tenantId, t.learnerId),
    index("web_scratch_pad_session_lesson_idx").on(t.tenantId, t.lessonId),
  ],
);

export const scratchPadPages = pgTable(
  "scratch_pad_pages",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    tenantId: tenantCol(),
    pageIndex: integer("page_index").notNull().default(0),
    strokesJson: jsonb("strokes_json").notNull().default([]),
    objectsJson: jsonb("objects_json").notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("web_scratch_pad_page_session_idx").on(t.sessionId),
    uniqueIndex("web_scratch_pad_page_session_index_uq").on(t.sessionId, t.pageIndex),
  ],
);

/** Append-only autosave ledger; (session, page, seq) unique = idempotency. */
export const scratchPadStrokes = pgTable(
  "scratch_pad_strokes",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    pageId: text("page_id").notNull(),
    tenantId: tenantCol(),
    seq: integer("seq").notNull(),
    payloadJson: jsonb("payload_json").notNull().default({}),
    payloadDigest: text("payload_digest"),
    strokeCount: integer("stroke_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("web_scratch_pad_stroke_session_idx").on(t.sessionId),
    uniqueIndex("web_scratch_pad_stroke_seq_uq").on(t.sessionId, t.pageId, t.seq),
  ],
);

export const scratchPadArtifacts = pgTable(
  "scratch_pad_artifacts",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    tenantId: tenantCol(),
    artifactRevision: integer("artifact_revision").notNull().default(1),
    vectorJson: jsonb("vector_json").notNull().default({}),
    previewSvg: text("preview_svg").notNull().default(""),
    mimeType: text("mime_type").notNull().default("application/json"),
    width: integer("width").notNull().default(0),
    height: integer("height").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    strokeCount: integer("stroke_count").notNull().default(0),
    pageCount: integer("page_count").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index("web_scratch_pad_artifact_session_idx").on(t.sessionId)],
);

export const scratchPadRecognitionResults = pgTable(
  "scratch_pad_recognition_results",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    tenantId: tenantCol(),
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
    confidenceBand: text("confidence_band").notNull().default("not_recognized"),
    modelVersion: text("model_version").notNull().default(""),
    scoringRule: text("scoring_rule").notNull().default(""),
    requiresHumanReview: boolean("requires_human_review").notNull().default(false),
    learnerConfirmed: boolean("learner_confirmed").notNull().default(false),
    adultConfirmed: boolean("adult_confirmed").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("web_scratch_pad_recognition_session_idx").on(t.sessionId)],
);

export const scratchPadFeedback = pgTable(
  "scratch_pad_feedback",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    tenantId: tenantCol(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull().default(""),
    feedbackText: text("feedback_text").notNull().default(""),
    rubricJson: jsonb("rubric_json").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("web_scratch_pad_feedback_session_idx").on(t.sessionId)],
);

/** Ledger of adult/staff access to learner scratch pad artifacts. */
export const scratchPadReviewEvents = pgTable(
  "scratch_pad_review_events",
  {
    id: pk(),
    sessionId: text("session_id").notNull(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull().default(""),
    action: text("action").notNull(), // viewed | previewed | exported | feedback_given
    createdAt: createdAt(),
  },
  (t) => [
    index("web_scratch_pad_review_session_idx").on(t.sessionId),
    index("web_scratch_pad_review_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type ScratchPadSessionRow = typeof scratchPadSessions.$inferSelect;
export type ScratchPadPageRow = typeof scratchPadPages.$inferSelect;
export type ScratchPadArtifactRow = typeof scratchPadArtifacts.$inferSelect;
export type ScratchPadRecognitionResultRow = typeof scratchPadRecognitionResults.$inferSelect;
export type ScratchPadFeedbackRow = typeof scratchPadFeedback.$inferSelect;
export type ScratchPadReviewEventRow = typeof scratchPadReviewEvents.$inferSelect;
