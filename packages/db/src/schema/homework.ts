import {
  pgTable,
  text,
  uuid,
  varchar,
  integer,
  numeric,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { learners } from "./learners.js";
import { homeworkModeEnum, homeworkStatusEnum } from "./enums.js";

export const homeworkAssignments = pgTable(
  "homework_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    subject: varchar("subject", { length: 128 }).notNull(),
    originalFileType: varchar("original_file_type", { length: 64 }),
    extractedText: varchar("extracted_text", { length: 65535 }),
    extractedProblems: jsonb("extracted_problems").notNull().default([]),
    adaptedProblems: jsonb("adapted_problems").notNull().default([]),
    homeworkMode: homeworkModeEnum("homework_mode").notNull(),
    status: homeworkStatusEnum("status").notNull().default("PROCESSING"),
    detectedSubject: varchar("detected_subject", { length: 64 }),
    subjectConfidence: numeric("subject_confidence", { precision: 3, scale: 2 }),
    // ── Four-area Discovery P04 (migration 0299): the instructional context the
    // adaptation was produced under, so a later homework session can tell
    // whether it is still current. NULL = unrecorded (legacy). No tenant_id
    // column here; the loader scopes by learners.tenant_id via the learner join.
    profileRevisionId: uuid("profile_revision_id"),
    /** The resolved SubjectInstructionalContext (closed-key CHECK, migration 0299). */
    instructionalContext: jsonb("instructional_context"),
    /** That context's fingerprint (sha256:<hex>) — the cheap staleness check. */
    instructionalContextFingerprint: varchar("instructional_context_fingerprint", { length: 80 }),
    // ── B03 (frontend audit F04, migration 0356): correction/version contract.
    /** The current (highest) immutable version; 1 = the original upload. */
    currentVersion: integer("current_version").notNull().default(1),
    /** The original upload artifact — kept across corrections AND cancel. */
    artifactId: uuid("artifact_id"),
    teacherReviewSharedAt: timestamp("teacher_review_shared_at", { withTimezone: true }),
    /** Recoverable cancel: the artifact and versions stay. */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("homework_assignments_learner_id_idx").on(t.learnerId),
    index("homework_assignments_status_idx").on(t.status),
  ],
);

/**
 * B03 (frontend audit F04): the uploaded homework page itself, stored once
 * and referenced by every version of the assignment. Corrections NEVER edit
 * or re-upload it; cancel keeps it. Inline storage (base64) is the v1
 * transport — `storage` names it so an object-store backend can take over
 * without a shape change.
 */
export const homeworkArtifacts = pgTable(
  "homework_artifacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    mimeType: varchar("mime_type", { length: 64 }),
    sha256: varchar("sha256", { length: 80 }),
    byteSize: integer("byte_size"),
    storage: varchar("storage", { length: 16 }).notNull().default("inline"),
    contentBase64: text("content_base64"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("homework_artifacts_learner_idx").on(t.learnerId)],
);

/**
 * B03: one immutable row per assignment version. Version 1 is written at
 * upload; each correction appends the next version carrying the SAME
 * artifact reference, the recognized questions, the selected problem and
 * the capture/recognition provenance (who changed what and when, plus the
 * OCR engine + version). Rows are never updated or deleted by corrections.
 */
export const homeworkAssignmentVersions = pgTable(
  "homework_assignment_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => homeworkAssignments.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    subject: varchar("subject", { length: 64 }),
    tutorSku: varchar("tutor_sku", { length: 100 }),
    artifactId: uuid("artifact_id").references(() => homeworkArtifacts.id, { onDelete: "set null" }),
    pageIndex: integer("page_index").notNull().default(0),
    /** { pages: [{ index, status }], questions: [...] } — never re-OCRed on read. */
    recognition: jsonb("recognition").notNull().default({}),
    selectedProblem: jsonb("selected_problem"),
    provenance: jsonb("provenance").notNull().default({}),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("homework_assignment_versions_uidx").on(t.assignmentId, t.version),
    index("homework_assignment_versions_assignment_idx").on(t.assignmentId),
  ],
);

export const homeworkSessions = pgTable(
  "homework_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    homeworkAssignmentId: uuid("homework_assignment_id")
      .notNull()
      .references(() => homeworkAssignments.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    tutorSku: varchar("tutor_sku", { length: 100 }),
    messages: jsonb("messages").notNull().default([]),
    runtimeState: jsonb("runtime_state").notNull().default({}),
    completionQuality: numeric("completion_quality", { precision: 3, scale: 2 }),
    problemsAttempted: integer("problems_attempted").default(0),
    problemsCompleted: integer("problems_completed").default(0),
    hintsUsed: integer("hints_used").default(0),
    durationSeconds: integer("duration_seconds").default(0),
    // ── C1 (migration 0427): the completion summary the service counted from
    // its own work/review records, written once in the completion
    // transaction. NULL = completed before C1 ("legacy self-report": the
    // counters above are the client's numbers and are left as written).
    completionEvidence: jsonb("completion_evidence"),
    // ── AIVO-P1-11: revision provenance (migration 0178). See lesson_sessions.
    brainStateId: text("brain_state_id"),
    brainVersion: integer("brain_version"),
    brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
    profileRevisionId: uuid("profile_revision_id"),
    // ── Four-area Discovery P04 (migration 0299): the instructional-context
    // fingerprint stamped at session start; a later turn re-resolves and
    // compares it to detect a mid-session profile change.
    instructionalContextFingerprint: varchar("instructional_context_fingerprint", { length: 80 }),
    // ── GEN-ED Curriculum Alignment (migration 0182): the resolved source +
    // exact published curriculum this homework session was supported against.
    curriculumSource: varchar("curriculum_source", { length: 40 }),
    curriculumProvenance: jsonb("curriculum_provenance").default({}),
    curriculumVersionId: uuid("curriculum_version_id"),
    curriculumUnitId: uuid("curriculum_unit_id"),
    curriculumObjectiveIds: jsonb("curriculum_objective_ids").default([]),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    index("homework_sessions_assignment_id_idx").on(t.homeworkAssignmentId),
    index("homework_sessions_learner_id_idx").on(t.learnerId),
  ],
);

export const homeworkAssignmentsRelations = relations(homeworkAssignments, ({ one, many }) => ({
  learner: one(learners, { fields: [homeworkAssignments.learnerId], references: [learners.id] }),
  sessions: many(homeworkSessions),
}));

export const homeworkSessionsRelations = relations(homeworkSessions, ({ one }) => ({
  assignment: one(homeworkAssignments, {
    fields: [homeworkSessions.homeworkAssignmentId],
    references: [homeworkAssignments.id],
  }),
  learner: one(learners, { fields: [homeworkSessions.learnerId], references: [learners.id] }),
}));
