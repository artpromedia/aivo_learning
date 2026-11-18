/**
 * Day-One Adaptive Intelligence — web-local Today Plan + retention checks.
 *
 * The self-contained-topology counterpart of the platform plan/retention
 * services (design_handoff_aivo_day_one_intelligence, backend dependencies
 * 1–2). Same pattern as web_lesson_shell_sessions: a REAL local store, never
 * a fixture. When the platform services own these planes, these tables stay
 * the web-local fallback exactly like the lesson-shell store does.
 *
 * Invariants (Day-One acceptance):
 *   · one plan per (tenant, learner, plan_date) — deterministic regeneration;
 *   · plan mutations are events with client-op idempotency + receipts;
 *   · retention checks reuse REAL check steps from completed lessons — the
 *     correctness key lives server-side only (step_json), never on the wire;
 *   · unknown stays unknown: no zeroed scores, no fabricated outcomes.
 */
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, pk, tenantCol, updatedAt } from "./_shared";

/**
 * One learner-day plan. Items are composed deterministically from real local
 * sources (in-progress lesson session, due retention checks, next-step tutors)
 * and pinned here so start/choose mutations validate against the exact plan
 * the learner saw. Completion state is DERIVED at read time from the
 * underlying sources — never stored, so it cannot drift.
 */
export const webAdaptiveDailyPlans = pgTable(
  "web_adaptive_daily_plans",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** Server-local calendar date (YYYY-MM-DD) the plan was composed for. */
    planDate: text("plan_date").notNull(),
    /** Composed items (kind, source binding, tutor, title, minutes, why-this). */
    itemsJson: jsonb("items_json").notNull().default([]),
    /** Deterministic composer version — replay/debug provenance. */
    policyVersion: text("policy_version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("web_adaptive_plan_day_uq").on(t.tenantId, t.learnerId, t.planDate),
  ],
);

/**
 * Immutable planned task occurrences for Today (G2 & G8).
 * Binds each task slot to its selected objective/content/assignment version,
 * launched session, and canonical completion receipt so two tasks with the same
 * tutor never collide and free practice never credits planned work.
 */
export const webAdaptiveTaskOccurrences = pgTable(
  "web_adaptive_task_occurrences",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    planId: text("plan_id").notNull(),
    civilDay: text("civil_day").notNull(),
    timeZone: text("time_zone").notNull().default("UTC"),
    slotKey: text("slot_key").notNull(),
    itemId: text("item_id").notNull(),
    category: text("category").notNull().default("selected"),
    targetKind: text("target_kind").notNull(),
    tutorSlug: text("tutor_slug"),
    objectiveId: text("objective_id"),
    graphSkillId: text("graph_skill_id"),
    contentVersion: text("content_version"),
    assignmentId: text("assignment_id"),
    assignmentVersion: integer("assignment_version"),
    evidenceMode: text("evidence_mode").notNull().default("scored"),
    state: text("state").notNull().default("ready"),
    launchedSessionId: text("launched_session_id"),
    completionId: text("completion_id"),
    offlineGrantId: text("offline_grant_id"),
    durationMinutes: integer("duration_minutes").notNull().default(10),
    metadata: jsonb("metadata").notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("web_adaptive_task_occ_slot_uq").on(t.tenantId, t.learnerId, t.planId, t.slotKey),
    index("web_adaptive_task_occ_day_idx").on(t.tenantId, t.learnerId, t.civilDay),
    index("web_adaptive_task_occ_session_idx").on(t.launchedSessionId),
  ],
);

/**
 * Append-only plan interaction ledger. Every start/choose/skip is one row;
 * the row id doubles as the operation-receipt id the learner UI renders.
 * (tenant_id, client_op_id) is unique so a retried mutation lands once.
 */
export const webAdaptivePlanEvents = pgTable(
  "web_adaptive_plan_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    planId: text("plan_id").notNull(),
    learnerId: text("learner_id").notNull(),
    itemId: text("item_id").notNull(),
    /** started | chosen | skipped */
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    /** Client idempotency key; NULL for server-originated entries. */
    clientOpId: text("client_op_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("web_adaptive_plan_event_plan_idx").on(t.planId),
    uniqueIndex("web_adaptive_plan_event_op_uq").on(t.tenantId, t.clientOpId),
  ],
);

/**
 * Delayed-retrieval checks ("Keep it fresh"). Each row selects an equivalent
 * reviewed form for the skill (or marks practice_only when no equivalent form
 * exists), scheduled for later independent retrieval. step_json holds the
 * authored step including its correctness key and support — server-side only.
 *
 * Outcome vocabulary (learner-safe, never pass/fail):
 *   remembered — first-attempt independent correct at delay;
 *   almost     — correct on the supported second attempt;
 *   restored   — not yet back; support restored, shorter spacing.
 * Absent outcome = not yet attempted; it is never defaulted.
 */
export const webRetentionChecks = pgTable(
  "web_retention_checks",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /** Source lesson session (web_lesson_shell_sessions.id). */
    sessionId: text("session_id").notNull(),
    tutorSlug: text("tutor_slug").notNull(),
    subject: text("subject").notNull().default(""),
    stepId: text("step_id").notNull(),
    skillCode: text("skill_code").notNull().default(""),
    formId: text("form_id").notNull().default(""),
    contentVersion: text("content_version").notNull().default("v1"),
    evidenceMode: text("evidence_mode").notNull().default("scored"),
    /** Authored step snapshot (prompt, choices w/ correctness, hints, anotherWay). */
    stepJson: jsonb("step_json").notNull(),
    /** Review cycle (1 = first delayed check after the lesson). */
    cycle: integer("cycle").notNull().default(1),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    initialChoiceId: text("initial_choice_id"),
    assistanceUsed: boolean("assistance_used").notNull().default(false),
    retryChoiceId: text("retry_choice_id"),
    spawnedNextCycle: boolean("spawned_next_cycle").notNull().default(false),
    /** remembered | almost | restored — set by the server scorer only. */
    outcome: text("outcome"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }),
    /** Deterministic scheduler/scorer version. */
    policyVersion: text("policy_version").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("web_retention_check_cycle_uq").on(t.tenantId, t.sessionId, t.stepId, t.cycle),
    index("web_retention_check_due_idx").on(t.tenantId, t.learnerId, t.scheduledFor),
  ],
);

/**
 * Append-only retention-response ledger. One row per accepted response,
 * written inside the same DB transaction as scoring, schedule update, and
 * audit. Scoped to (tenant_id, learner_id, check_id, client_op_id) with
 * payload_digest verification so conflicting payloads reject with 409 while
 * exact retries replay the immutable result_json receipt.
 */
export const webRetentionEvents = pgTable(
  "web_retention_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    checkId: text("check_id").notNull(),
    learnerId: text("learner_id").notNull(),
    /** responded */
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    payloadDigest: text("payload_digest"),
    resultJson: jsonb("result_json").notNull().default({}),
    clientOpId: text("client_op_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("web_retention_event_check_idx").on(t.checkId),
    uniqueIndex("web_retention_event_actor_check_op_uq").on(
      t.tenantId,
      t.learnerId,
      t.checkId,
      t.clientOpId,
    ),
  ],
);

/**
 * Post-completion optional enrichment progress & saved position (G9).
 * Strictly isolated from academic mastery and daily completion requirements.
 */
export const webLearnerEnrichmentProgress = pgTable(
  "web_learner_enrichment_progress",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    offerId: text("offer_id").notNull(),
    activityKind: text("activity_kind").notNull(),
    subjectKey: text("subject_key").notNull(),
    tutorSlug: text("tutor_slug"),
    contentId: text("content_id").notNull(),
    contentVersion: text("content_version").notNull(),
    status: text("status").notNull().default("in_progress"),
    narrationEnabled: boolean("narration_enabled").notNull().default(false),
    positionUnit: text("position_unit").notNull().default("step"),
    positionIndex: integer("position_index").notNull().default(0),
    civilDay: text("civil_day"),
    metadata: jsonb("metadata").notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("web_learner_enrichment_content_uq").on(t.tenantId, t.learnerId, t.contentId),
    index("web_learner_enrichment_learner_idx").on(t.tenantId, t.learnerId, t.updatedAt),
  ],
);

export type WebAdaptiveDailyPlan = typeof webAdaptiveDailyPlans.$inferSelect;
export type WebAdaptiveTaskOccurrence = typeof webAdaptiveTaskOccurrences.$inferSelect;
export type WebAdaptivePlanEvent = typeof webAdaptivePlanEvents.$inferSelect;
export type WebRetentionCheck = typeof webRetentionChecks.$inferSelect;
export type WebRetentionEvent = typeof webRetentionEvents.$inferSelect;
export type WebLearnerEnrichmentProgress = typeof webLearnerEnrichmentProgress.$inferSelect;

