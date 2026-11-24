/**
 * `aivo.lesson.v1` studio format (content discriminator LESSON_STUDIO_V1):
 * the authorized assignment, the accepted generation, the review record and
 * the learner's saved step work (migration 0428, order LS-3).
 *
 *  - `lesson_studio_assignments` is the assignment record: the objective,
 *    the rubric reference with its learner-safe criteria, the host-held
 *    scoring key, the plan the generation is asked for, the ordered child
 *    occurrence pins and, once a generation is accepted, its id. The
 *    generation id and the child pins are written in the publication
 *    transaction, before prepare is acknowledged.
 *  - `lesson_studio_generations` is the store behind the studio runtime's
 *    `lookup` and `publishOnce` ports: one row per full scope string, the
 *    whole `StoredGeneratedLesson` with its prompt, content, model and
 *    review provenance. A row is inserted once and never updated.
 *  - `lesson_studio_reviews` holds one row per host review decision. The
 *    receipt the runtime stores is this row's `receipt`.
 *  - `lesson_studio_step_work` holds the screens' `Session` for one step of
 *    one lesson session, whole and bounded. The revision, digest, receipt and
 *    attempt of that work live where learner-work/v1 already keeps them (the
 *    session row's task ledger and `lesson_shell_events`).
 *
 * All four hold learner-facing generated content or a learner's own work.
 * They carry `tenant_id` and `learner_id`, are tenant-isolated by row-level
 * security in the migration, and are exported and erased with the learner's
 * learning data (learning-svc `learning-data-lifecycle.ts`).
 */
import { pgTable, text, uuid, integer, jsonb, timestamp, varchar, index, uniqueIndex } from "drizzle-orm/pg-core";

export const lessonStudioAssignments = pgTable(
  "lesson_studio_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The assignment pin, as the host named it. Opaque. */
    assignmentId: text("assignment_id").notNull(),
    /** The assignment occurrence, as the host named it (a Today occurrence id, or the host's own). */
    occurrenceId: text("occurrence_id").notNull(),
    /** The Today task occurrence the assignment was launched from, when it has one. */
    taskOccurrenceId: uuid("task_occurrence_id"),
    tutorSlug: text("tutor_slug").notNull(),
    /** active | withdrawn */
    status: text("status").notNull().default("active"),
    /** Incremented by a re-authorization; a fresh generation needs a new one. */
    approvalVersion: integer("approval_version").notNull().default(1),
    /** `{ id, version, text, graphSkillId, standardCodes[] }`. */
    objective: jsonb("objective").notNull(),
    /** `{ id, version, source, criteria: [{ id, text }], allowedModes[] }`: learner-safe wording only. */
    rubric: jsonb("rubric").notNull(),
    /** Server-held scoring key (`aivo.studio-host-key.v1`) or a registered definition reference. Never served. */
    scoring: jsonb("scoring"),
    /** What the generation is asked for: grade, subject, tools, step count, source excerpts, resource maps. */
    plan: jsonb("plan").notNull(),
    /** Ordered child occurrence pins, minted at authorization. */
    stepOccurrences: jsonb("step_occurrences").notNull(),
    /** The opaque profile-revision pin the accepted generation was published under. */
    profileRevisionPin: text("profile_revision_pin"),
    /** The accepted generation of this approval version; null until one is published. */
    authorizedGenerationId: text("authorized_generation_id"),
    /** Generations earlier approval versions served: `[{ generationId, approvalVersion, lessonSessionId, supersededAt }]`. */
    supersededGenerations: jsonb("superseded_generations").notNull().default([]),
    /** The lesson session that holds the learner's work on the accepted generation. */
    lessonSessionId: uuid("lesson_session_id"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    occurrenceUq: uniqueIndex("uq_lesson_studio_assignment_occurrence").on(t.tenantId, t.learnerId, t.assignmentId, t.occurrenceId),
    learnerIdx: index("lesson_studio_assignments_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
    taskOccurrenceIdx: index("lesson_studio_assignments_task_occurrence_idx").on(t.taskOccurrenceId),
  }),
);

export const lessonStudioGenerations = pgTable(
  "lesson_studio_generations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    assignmentRowId: uuid("assignment_row_id").notNull(),
    /** The runtime's full scope string. Unique: the cross-worker publication authority. */
    scope: text("scope").notNull(),
    /** sha256 over tenant, assignment, objective and rubric pins: the presentations that must be equivalent. */
    scopeFamily: varchar("scope_family", { length: 64 }).notNull(),
    generationId: text("generation_id").notNull(),
    /** The whole `StoredGeneratedLesson`, as the runtime handed it to `publishOnce`. */
    record: jsonb("record").notNull(),
    /** SHA-256 of the exact outbound system text. */
    promptSha256: varchar("prompt_sha256", { length: 64 }).notNull(),
    /** SHA-256 of the canonically serialized accepted lesson. */
    contentSha256: varchar("content_sha256", { length: 64 }).notNull(),
    schemaVersion: text("schema_version").notNull(),
    modelVersion: text("model_version").notNull(),
    providerRequestId: text("provider_request_id").notNull(),
    reviewReceipt: text("review_receipt").notNull(),
    /** Candidates rejected before the accepted one (0 or 1). */
    repairCount: integer("repair_count").notNull().default(0),
    /** ai-svc's serving receipt of the accepted call. */
    servingReceiptId: text("serving_receipt_id"),
    /** Content-free: ai-svc's outcome and issue codes per call, the evidence coverage of the accepted lesson. */
    provenance: jsonb("provenance").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    scopeUq: uniqueIndex("uq_lesson_studio_generation_scope").on(t.scope),
    generationUq: uniqueIndex("uq_lesson_studio_generation_id").on(t.generationId),
    familyIdx: index("lesson_studio_generations_family_idx").on(t.tenantId, t.scopeFamily, t.createdAt),
    learnerIdx: index("lesson_studio_generations_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
  }),
);

export const lessonStudioReviews = pgTable(
  "lesson_studio_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    assignmentRowId: uuid("assignment_row_id").notNull(),
    /** The receipt the runtime stores on an accepted generation. */
    receipt: text("receipt").notNull(),
    /** Who decided. `automated_policy` is the deterministic reviewer; never a person. */
    reviewer: text("reviewer").notNull(),
    policyVersion: text("policy_version").notNull(),
    /** accepted | rejected */
    decision: text("decision").notNull(),
    /** `[{ id, outcome: passed | failed | not_run, steps?, code? }]`: codes and step indexes, never lesson text. */
    checks: jsonb("checks").notNull(),
    /** SHA-256 of the canonical candidate the decision is about. */
    contentSha256: varchar("content_sha256", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    receiptUq: uniqueIndex("uq_lesson_studio_review_receipt").on(t.receipt),
    assignmentIdx: index("lesson_studio_reviews_assignment_idx").on(t.assignmentRowId, t.createdAt),
    learnerIdx: index("lesson_studio_reviews_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
  }),
);

export const lessonStudioStepWork = pgTable(
  "lesson_studio_step_work",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    /** The step's own (child) occurrence. */
    stepOccurrenceId: text("step_occurrence_id").notNull(),
    /** The saved revision this `session` is (the learner-work/v1 revision of the step's record). */
    revision: integer("revision").notNull(),
    /** The screens' `Session` for the step, whole: work, strokes, the fresh task. At most 512 KiB. */
    session: jsonb("session").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    stepUq: uniqueIndex("uq_lesson_studio_step_work").on(t.lessonSessionId, t.stepOccurrenceId),
    learnerIdx: index("lesson_studio_step_work_learner_idx").on(t.learnerId, t.tenantId, t.updatedAt),
  }),
);
