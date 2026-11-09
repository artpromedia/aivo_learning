/**
 * Child-profile adaptive teaching loop (Oct 2026 pack — A05/A06/B3/B5/R4;
 * migration 0320).
 *
 *   learner_prerequisite_frontiers — the persisted bounded prerequisite walk
 *     for one learner + target skill: ordered probe/teach frontier, visited
 *     nodes, unresolved references and the probe/session budget already
 *     spent, so a restart or a new session continues the walk instead of
 *     resetting it. Optimistic-locked by `version`.
 *   lesson_shell_plan_revisions — every adaptive action the lesson shell
 *     took on a learner signal, idempotent per (session_id, request_id):
 *     prior/new plan version, inserted steps, return step, support class and
 *     evidence effect. Structural revisions are unique per plan version.
 *   concept_coverage_requests — reviewable coverage tasks for concept
 *     requests no reviewed mapping covers; tenant-scoped, de-duplicated and
 *     free of learner identity.
 */
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const PREREQUISITE_FRONTIER_STATUSES = [
  "clear",
  "diagnose",
  "teach_prerequisite",
  "unresolved",
  "adult_review_recommended",
] as const;
export type PrerequisiteFrontierStatus = (typeof PREREQUISITE_FRONTIER_STATUSES)[number];

export const learnerPrerequisiteFrontiers = pgTable(
  "learner_prerequisite_frontiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    targetSkillId: text("target_skill_id").notNull(),
    /** Canonical objective the target serves, when one is bound. */
    objectiveId: text("objective_id"),
    walkVersion: text("walk_version").notNull(),
    policyVersion: text("policy_version").notNull(),
    status: text("status", { enum: PREREQUISITE_FRONTIER_STATUSES }).notNull(),
    /** Ordered FrontierItem[] (probe nodes, then teach nodes with return paths). */
    frontier: jsonb("frontier").notNull().default(sql`'[]'::jsonb`),
    visited: text("visited").array().notNull().default(sql`ARRAY[]::text[]`),
    unresolvedReferences: jsonb("unresolved_references").notNull().default(sql`'[]'::jsonb`),
    cyclesDetected: jsonb("cycles_detected").notNull().default(sql`'[]'::jsonb`),
    probesUsed: integer("probes_used").notNull().default(0),
    sessionsUsed: integer("sessions_used").notNull().default(0),
    /** Optimistic lock: a writer updates WHERE version = the version it read. */
    version: integer("version").notNull().default(1),
    lastLessonSessionId: uuid("last_lesson_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_learner_prerequisite_frontiers_target").on(t.tenantId, t.learnerId, t.subjectKey, t.targetSkillId),
  ],
);

export const LESSON_PLAN_REVISION_DISPOSITIONS = ["inserted", "in_place", "refused"] as const;
export type LessonPlanRevisionDisposition = (typeof LESSON_PLAN_REVISION_DISPOSITIONS)[number];

export const lessonShellPlanRevisions = pgTable(
  "lesson_shell_plan_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    /** Client idempotency key: a retried request replays the stored revision. */
    requestId: text("request_id").notNull(),
    basePlanVersion: integer("base_plan_version").notNull(),
    newPlanVersion: integer("new_plan_version").notNull(),
    disposition: text("disposition", { enum: LESSON_PLAN_REVISION_DISPOSITIONS }).notNull(),
    /** LearnerSignal that triggered the decision. */
    signal: text("signal").notNull(),
    /** AdaptiveActionKind chosen by the deterministic policy. */
    action: text("action").notNull(),
    /** TUTOR_PLAN_REVISION_REASONS vocabulary (shared with tutor-svc replan). */
    reason: text("reason").notNull(),
    supportClass: text("support_class").notNull(),
    evidenceEffect: text("evidence_effect").notNull(),
    exposesAnswer: boolean("exposes_answer").notNull().default(false),
    targetStepId: text("target_step_id"),
    insertedStepIds: text("inserted_step_ids").array().notNull().default(sql`ARRAY[]::text[]`),
    cursorStepId: text("cursor_step_id"),
    /** The step the learner returns to after the inserted instruction. */
    returnStepId: text("return_step_id"),
    policyVersion: text("policy_version").notNull(),
    /** The full AdaptiveActionDecision (reason codes, adult explanation). */
    decision: jsonb("decision").notNull(),
    contractDigest: text("contract_digest"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lesson_shell_plan_revisions_request").on(t.sessionId, t.requestId),
    uniqueIndex("uq_lesson_shell_plan_revisions_version")
      .on(t.sessionId, t.newPlanVersion)
      .where(sql`disposition = 'inserted'`),
    index("idx_lesson_shell_plan_revisions_learner").on(t.tenantId, t.learnerId, t.createdAt),
  ],
);

export const CONCEPT_COVERAGE_STATUSES = ["open", "triaged", "covered", "declined"] as const;
export type ConceptCoverageStatus = (typeof CONCEPT_COVERAGE_STATUSES)[number];

export const conceptCoverageRequests = pgTable(
  "concept_coverage_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** Normalized request text (lowercased, punctuation stripped). */
    normalizedText: text("normalized_text").notNull(),
    reason: text("reason", { enum: ["no_mapping", "outside_tutor_domain"] }).notNull(),
    registryVersion: text("registry_version").notNull(),
    intakeVersion: text("intake_version").notNull(),
    status: text("status", { enum: CONCEPT_COVERAGE_STATUSES }).notNull().default("open"),
    requestCount: integer("request_count").notNull().default(1),
    firstRequestedAt: timestamp("first_requested_at", { withTimezone: true }).notNull().defaultNow(),
    lastRequestedAt: timestamp("last_requested_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_concept_coverage_requests_open")
      .on(t.tenantId, t.subjectKey, t.normalizedText)
      .where(sql`status = 'open'`),
  ],
);
