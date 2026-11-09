/**
 * Shared learner assessment store.
 *
 * One row per (learner, respondent): the parent fills it out during onboarding,
 * and an invited teacher / caregiver / therapist fills out the SAME instrument
 * for the same child. `respondentRole` discriminates who answered, so AIVO can
 * build the child's brain from consistent, comparable multi-rater input. This is
 * the in-process (web BFF/PGlite) home for the role-agnostic instrument.
 */
import { pgTable, text, jsonb, boolean, integer, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

export const learnerAssessments = pgTable(
  "learner_assessments",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    respondentId: text("respondent_id").notNull(),
    // parent | caregiver | teacher | therapist — who provided this assessment.
    respondentRole: text("respondent_role").notNull(),
    /**
     * Relationship to the learner as the respondent stated it ("mother",
     * "grandparent", "after-school caregiver"). Attribution only — NEVER a
     * basis for education-decision authority (ADR 0009 §3).
     */
    respondentRelationship: text("respondent_relationship"),
    // Answers keyed by `${sectionId}.${field}` (matches the ParentAssessment contract).
    responses: jsonb("responses").notNull().default({}),
    completedSections: jsonb("completed_sections").notNull().default([]),
    submitted: boolean("submitted").notNull().default(false),
    /** Set by POST /api/assessments/:learnerId/submit — the explicit final transition. */
    submittedAt: timestamp("submitted_at"),
    /**
     * Monotonic submission counter: re-submitting after edits bumps it, and
     * `${id}:${submissionVersion}` is the idempotency key the canonical
     * service dedupes on.
     */
    submissionVersion: integer("submission_version").notNull().default(0),
    /** draft | submitted | sync_pending | synced | sync_failed (visible status). */
    syncStatus: text("sync_status").notNull().default("draft"),
    syncError: text("sync_error"),
    syncedAt: timestamp("synced_at"),
    instrumentVersion: text("instrument_version"),
    locale: text("locale"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("learner_assessment_respondent_idx").on(t.learnerId, t.respondentId)],
);

export type LearnerAssessment = typeof learnerAssessments.$inferSelect;

/**
 * Transactional outbox for canonical assessment sync (ADR 0009 §3). The
 * submit route writes an outbox row IN THE SAME TRANSACTION as
 * `submitted = true`; the worker delivers it to the role-correct
 * assessment-svc endpoint with retry/backoff. Local save never depends on the
 * service being reachable, and failures are durable + auditable instead of
 * swallowed.
 */
export const assessmentSyncOutbox = pgTable(
  "assessment_sync_outbox",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    assessmentId: text("assessment_id").notNull(),
    respondentId: text("respondent_id").notNull(),
    respondentRole: text("respondent_role").notNull(),
    /** `${assessmentId}:${submissionVersion}` — the cross-system idempotency key. */
    clientAssessmentId: text("client_assessment_id").notNull(),
    /** pending | delivered | failed (failed = attempts exhausted; repairable). */
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at"),
    lastError: text("last_error"),
    deliveredAt: timestamp("delivered_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("assessment_outbox_client_idx").on(t.clientAssessmentId),
    index("assessment_outbox_status_idx").on(t.status, t.nextAttemptAt),
  ],
);

export type AssessmentSyncOutboxRow = typeof assessmentSyncOutbox.$inferSelect;

/**
 * Learner-performed baseline ("discovery") quiz results. Stored so the child's
 * first-session signal isn't discarded — one row per learner, upserted on each
 * completion. Feeds onboarding's progress + the learner's starting plan.
 */
export const learnerBaselines = pgTable(
  "learner_baselines",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    score: integer("score").notNull().default(0),
    total: integer("total").notNull().default(0),
    responses: jsonb("responses").notNull().default([]),
    completedAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("learner_baseline_idx").on(t.learnerId)],
);

export type LearnerBaseline = typeof learnerBaselines.$inferSelect;
