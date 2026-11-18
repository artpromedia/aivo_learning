import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  text,
  real,
  date,
  pgEnum,
  boolean,
  numeric,
  primaryKey,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const sessionStatusEnum = pgEnum("session_status", [
  "STARTED",
  "CONTENT_GENERATING",
  "CONTENT_READY",
  "IN_PROGRESS",
  "COMPLETED",
  "ABANDONED",
]);

export const contentTypeEnum = pgEnum("content_type", [
  "LESSON",
  "PRACTICE",
  "REVIEW",
  "ASSESSMENT",
  "HOMEWORK",
]);

export const lessonSessions = pgTable(
  "lesson_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tutorSku: varchar("tutor_sku", { length: 100 }).notNull(),
    subject: varchar("subject", { length: 100 }).notNull(),
    status: sessionStatusEnum("status").default("STARTED"),
    contentType: contentTypeEnum("content_type").default("LESSON"),
    functioningLevel: varchar("functioning_level", { length: 30 }),
    deliveryLevel: varchar("delivery_level", { length: 30 }),
    brainContextSnapshot: jsonb("brain_context_snapshot").default({}),
    // ---- Curriculum-Mode E2E (migration 0132): curriculum provenance ----
    // Resolved from the shared curriculum resolver at generation time so this
    // run records WHY it was selected and WHICH authority supplied it. Typed
    // columns for the high-value query dimensions + a full provenance blob.
    schoolingMode: varchar("schooling_mode", { length: 20 }),
    deliveryMode: varchar("delivery_mode", { length: 30 }), // school_sync | holiday_prep | summer_bridge | homeschool_adaptive | independent_adaptive | hybrid_school | hybrid_home | degraded_fallback
    curriculumSource: varchar("curriculum_source", { length: 40 }),
    curriculumProvenance: jsonb("curriculum_provenance").default({}),
    pacingPlanId: uuid("pacing_plan_id"),
    pacingWeekId: uuid("pacing_week_id"),
    effectiveDate: date("effective_date"),
    // ---- GEN-ED Curriculum Alignment (migration 0182): exact published ----
    // curriculum consumed. Immutable history: supersede/republish never
    // rewrites these; they always name the version the learner actually saw.
    curriculumVersionId: uuid("curriculum_version_id"),
    curriculumUnitId: uuid("curriculum_unit_id"),
    curriculumObjectiveIds: jsonb("curriculum_objective_ids").default([]),
    // ---- Brain revision provenance (migration 0178). These columns exist in
    // SQL since 0178 but were never declared here, so learning-svc's insert
    // spread was silently dropped by drizzle — lesson runs recorded NULL brain
    // provenance. Declaring them makes the existing write land.
    brainStateId: text("brain_state_id"),
    brainVersion: integer("brain_version"),
    brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
    profileRevisionId: uuid("profile_revision_id"),
    // ---- Lesson source provenance (ADR 0014, migration 0188). Every lesson
    // serve records WHERE its script came from and WHICH gates it passed —
    // "generated" is a persisted claim, never a template-id prefix heuristic,
    // and a fallback always carries its reason (no silent authored fallback).
    /** generated | generated_reviewed | authored | authored_fallback | observational */
    contentSource: varchar("content_source", { length: 30 }),
    /** AIVO_LESSON_SCRIPT_MODE in force at serve: llm_required | llm_preferred | authored_only */
    generationMode: varchar("generation_mode", { length: 20 }),
    generatedScriptId: uuid("generated_script_id"),
    contentModel: varchar("content_model", { length: 100 }),
    promptVersion: varchar("prompt_version", { length: 60 }),
    modelPolicyVersion: varchar("model_policy_version", { length: 60 }),
    skillId: varchar("skill_id", { length: 128 }),
    accessPlanVersion: varchar("access_plan_version", { length: 60 }),
    qualityGateResult: jsonb("quality_gate_result"),
    safetyGateResult: jsonb("safety_gate_result"),
    /** Set iff contentSource = authored_fallback (llm_preferred) — never silent. */
    fallbackReason: varchar("fallback_reason", { length: 120 }),
    contentGeneratedAt: timestamp("content_generated_at"),
    /** sha256:<hex> over the served script payload. */
    contentHash: varchar("content_hash", { length: 80 }),
    sessionData: jsonb("session_data").default({}),
    masteryBefore: jsonb("mastery_before").default({}),
    masteryAfter: jsonb("mastery_after").default({}),
    xpEarned: integer("xp_earned").default(0),
    durationSeconds: integer("duration_seconds").default(0),
    taskOccurrenceId: uuid("task_occurrence_id"),
    assignmentId: text("assignment_id"),
    assignmentVersion: integer("assignment_version"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (t) => [
    // Migration 0409: learner history reads (learning-svc) filter learner_id.
    index("lesson_sessions_learner_started_idx").on(
      t.learnerId,
      t.startedAt.desc(),
    ),
    // Migration 0410: the family sessions page (family-svc reports-recs.ts,
    // lib/session-page.ts) orders by the millisecond-truncated start, then
    // id. started_at is timestamp WITHOUT time zone, so date_trunc on it is
    // IMMUTABLE and indexable.
    index("lesson_sessions_learner_started_ms_id_idx").on(
      t.learnerId,
      sql`date_trunc('milliseconds', ${t.startedAt}) DESC`,
      t.id.desc(),
    ),
  ],
);

export const lessonContent = pgTable("lesson_content", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id")
    .references(() => lessonSessions.id)
    .notNull(),
  contentType: contentTypeEnum("content_type").default("LESSON"),
  subject: varchar("subject", { length: 100 }).notNull(),
  topic: varchar("topic", { length: 255 }),
  gradeTarget: varchar("grade_target", { length: 20 }),
  deliveryLevel: varchar("delivery_level", { length: 20 }),
  generatedContent: jsonb("generated_content").default({}),
  qualityScore: real("quality_score"),
  qualityGateLog: jsonb("quality_gate_log").default({}),
  sensoryAdjustments: jsonb("sensory_adjustments").default({}),
  accommodations: jsonb("accommodations").default({}),
  promptTokens: integer("prompt_tokens").default(0),
  completionTokens: integer("completion_tokens").default(0),
  modelUsed: varchar("model_used", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const learningPaths = pgTable("learning_paths", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  currentTopic: varchar("current_topic", { length: 255 }),
  topicSequence: jsonb("topic_sequence").default([]),
  completedTopics: jsonb("completed_topics").default([]),
  masteryMap: jsonb("mastery_map").default({}),
  curriculumAlignment: jsonb("curriculum_alignment").default({}),
  // ── AIVO-P1-11: revision provenance (migration 0178). See lesson_sessions.
  brainStateId: text("brain_state_id"),
  brainVersion: integer("brain_version"),
  brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
  profileRevisionId: uuid("profile_revision_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gradebookEntries = pgTable("gradebook_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  skill: varchar("skill", { length: 255 }).notNull(),
  masteryScore: real("mastery_score").default(0),
  attemptsCount: integer("attempts_count").default(0),
  lastAssessedAt: timestamp("last_assessed_at"),
  trend: varchar("trend", { length: 20 }).default("stable"),
  metadata: jsonb("metadata").default({}),
  // ── AIVO-P1-11: revision provenance (migration 0178). The exact brain/
  // profile revision this instruction consumed, recorded AT CONSUMPTION TIME.
  // Nullable: a NULL reads as "provenance unrecorded" (historical rows),
  // never fabricated.
  brainStateId: text("brain_state_id"),
  brainVersion: integer("brain_version"),
  brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
  profileRevisionId: uuid("profile_revision_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const tutorSessions = pgTable(
  "tutor_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tutorSku: varchar("tutor_sku", { length: 100 }).notNull(),
    tutorName: varchar("tutor_name", { length: 50 }).notNull(),
    sessionType: varchar("session_type", { length: 30 }).default("standard"),
    functioningLevel: varchar("functioning_level", { length: 30 }),
    messages: jsonb("messages").default([]),
    brainContext: jsonb("brain_context").default({}),
    skillsFocused: jsonb("skills_focused").default([]),
    masteryUpdates: jsonb("mastery_updates").default({}),
    xpEarned: integer("xp_earned").default(0),
    durationSeconds: integer("duration_seconds").default(0),
    completionQuality: real("completion_quality"),
    /** Wave E (S9): agent loop state between turns — token envelope, ladder
     *  rung + counters, turn seq. NULL for non-agent sessions. */
    agentState: jsonb("agent_state"),
    // ── AIVO-P1-11: revision provenance (migration 0178). The exact brain/
    // profile revision this instruction consumed, recorded AT CONSUMPTION TIME.
    // Nullable: a NULL reads as "provenance unrecorded" (historical rows),
    // never fabricated.
    brainStateId: text("brain_state_id"),
    brainVersion: integer("brain_version"),
    brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
    profileRevisionId: uuid("profile_revision_id"),
    // ── Four-area Discovery P04 (migration 0299): the instructional-context
    // fingerprint stamped at session start; a later turn re-resolves and
    // compares it to detect a mid-session profile change.
    instructionalContextFingerprint: varchar("instructional_context_fingerprint", { length: 80 }),
    // ---- GEN-ED Curriculum Alignment (migration 0182): the resolved source
    // + exact published curriculum this tutoring session taught from.
    curriculumSource: varchar("curriculum_source", { length: 40 }),
    curriculumProvenance: jsonb("curriculum_provenance").default({}),
    curriculumVersionId: uuid("curriculum_version_id"),
    curriculumUnitId: uuid("curriculum_unit_id"),
    curriculumObjectiveIds: jsonb("curriculum_objective_ids").default([]),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (t) => [
    // Migration 0409: GET /api/tutor/sessions/:learnerId (tutor-svc chat.ts)
    // filters learner_id only, ORDER BY started_at DESC LIMIT 20.
    index("tutor_sessions_learner_started_idx").on(
      t.learnerId,
      t.startedAt.desc(),
    ),
  ],
);

/**
 * Wave E (S9): one row per agent decision — the audit trail for every
 * tutor-agent turn (accepted actions, guard rejections, ladder fallbacks).
 * `seq` is monotonic per session so a session's reasoning can be replayed
 * in order; `observationDigest` ties the row to the ai-svc decision log
 * without storing raw learner responses here.
 */
export const tutorDecisionTraces = pgTable("tutor_decision_traces", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  sessionId: uuid("session_id")
    .references(() => tutorSessions.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
  seq: integer("seq").notNull(),
  observationDigest: varchar("observation_digest", { length: 32 }).notNull(),
  /** The validated agent action (null when the turn fell back). */
  action: jsonb("action"),
  rationale: text("rationale").default(""),
  /** Decision outcome: accepted | rejected:<reason> | fallback:<reason> | skipped:<reason>. */
  decision: varchar("decision", { length: 120 }).notNull(),
  rung: varchar("rung", { length: 16 }).default("full").notNull(),
  latencyMs: integer("latency_ms").default(0).notNull(),
  /** All-Tutors program: exact version/serving bindings (TutorAgentTurnEnvelope).
   *  Nullable for pre-program rows; new writes always populate them. */
  profileVersion: varchar("profile_version", { length: 32 }),
  policyVersion: varchar("policy_version", { length: 64 }),
  promptVersion: varchar("prompt_version", { length: 64 }),
  modelId: varchar("model_id", { length: 128 }),
  /** aivo_self_hosted | hosted_fallback | deterministic_fallback | unavailable. */
  servingMode: varchar("serving_mode", { length: 32 }),
  fallbackReason: varchar("fallback_reason", { length: 160 }),
  deploymentId: varchar("deployment_id", { length: 128 }),
  artifactDigest: varchar("artifact_digest", { length: 80 }),
  correlationId: varchar("correlation_id", { length: 128 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * All-Tutors program: per-tutor operational controls. `paused` is the
 * operator's resumable soft stop; `killSwitch` is the hard per-tutor
 * withdrawal. Both are consulted on every agent-session open — the global
 * agentic gate is not a substitute for per-tutor control. Absent row =
 * not paused, not killed.
 */
export const tutorAgentControls = pgTable("tutor_agent_controls", {
  tutorKey: varchar("tutor_key", { length: 32 }).primaryKey(),
  paused: boolean("paused").default(false).notNull(),
  killSwitch: boolean("kill_switch").default(false).notNull(),
  reason: text("reason").default("").notNull(),
  updatedBy: varchar("updated_by", { length: 128 }).default("").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Spec 5 (Tutor Agent Operations console): the persisted per-tutor
 * lifecycle store the runtime actually consumes (migration 0217). `stage`
 * uses the CONTRACT vocabulary (TUTOR_AGENT_READINESS_STATES) — never a
 * renamed copy; the console legend maps Spec-5 display names onto it.
 * `rolloutPercent` gates agent-session admission deterministically
 * (stable learner hash mod 100 < percent). `recertRequired` blocks
 * stage-advance actions server-side until cleared with a second approver.
 * Absent row = the profile registry's compile-time state governs.
 */
export const tutorAgentLifecycle = pgTable("tutor_agent_lifecycle", {
  tutorKey: varchar("tutor_key", { length: 32 }).primaryKey(),
  stage: varchar("stage", { length: 32 }).default("trained").notNull(),
  rolloutPercent: integer("rollout_percent").default(0).notNull(),
  recertRequired: boolean("recert_required").default(false).notNull(),
  reason: text("reason").default("").notNull(),
  updatedBy: varchar("updated_by", { length: 128 }).default("").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Spec 5: per-(tutor, domain tool) operator kill switch (migration 0217).
 * A disabled tool is skipped by the orchestrator's tool dispatch exactly
 * as if it had errored — the honest alternate path serves; no fabricated
 * tool result ever exists.
 */
export const tutorAgentToolControls = pgTable(
  "tutor_agent_tool_controls",
  {
    tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
    toolId: varchar("tool_id", { length: 64 }).notNull(),
    disabled: boolean("disabled").default(false).notNull(),
    reason: text("reason").default("").notNull(),
    updatedBy: varchar("updated_by", { length: 128 }).default("").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ name: "tutor_agent_tool_controls_pk", columns: [t.tutorKey, t.toolId] })],
);

/**
 * Spec 5: operator incident records per tutor (migration 0217). Open or
 * resolved, with reasons and optionally pinned decision-trace ids.
 * Incidents never gate serving by themselves — they are the record read
 * next to the switches that do.
 */
export const tutorAgentIncidents = pgTable(
  "tutor_agent_incidents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    status: varchar("status", { length: 16 }).default("open").notNull(),
    openedBy: varchar("opened_by", { length: 128 }).default("").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedBy: varchar("resolved_by", { length: 128 }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    reason: text("reason").default("").notNull(),
    traceIds: jsonb("trace_ids").default([]).notNull(),
  },
  (t) => [index("tutor_agent_incidents_tutor_status_idx").on(t.tutorKey, t.status)],
);

/**
 * All-Tutors program: the tutor-agent outcome loop (TutorAgentOutcome
 * contract). Measured results linked back to decision traces. Outcomes
 * never trigger a weight update; they feed the offline dataset pipeline
 * only after de-identification and governance approval.
 */
export const tutorAgentOutcomes = pgTable("tutor_agent_outcomes", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  learnerId: uuid("learner_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  traceId: uuid("trace_id"),
  tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
  profileVersion: varchar("profile_version", { length: 32 }),
  outcomeKind: varchar("outcome_kind", { length: 32 }).notNull(),
  evidenceChannel: varchar("evidence_channel", { length: 16 })
    .default("independent")
    .notNull(),
  evidenceIds: jsonb("evidence_ids").default([]).notNull(),
  masteryMovement: jsonb("mastery_movement"),
  goalProgressMovement: jsonb("goal_progress_movement"),
  sessionCompleted: boolean("session_completed"),
  fallbackReason: varchar("fallback_reason", { length: 160 }),
  latencyMs: integer("latency_ms"),
  costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
  humanFlag: jsonb("human_flag"),
  recommendationResolution: varchar("recommendation_resolution", { length: 16 }),
  observedAt: timestamp("observed_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Wave E (S11): the agent's evidence ledger — one row per `file_evidence`
 * tool call. `masteryDelta` is SUPPLEMENTAL and hard-clamped to ±0.05 by
 * the adapter before insert; the gradebook nudge happens in the same
 * transaction-shaped flow so the ledger always explains the movement.
 */
export const tutorSessionEvidence = pgTable("tutor_session_evidence", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  sessionId: uuid("session_id")
    .references(() => tutorSessions.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  skillId: varchar("skill_id", { length: 200 }),
  kind: varchar("kind", { length: 30 }).notNull(),
  note: text("note").notNull(),
  masteryDelta: real("mastery_delta").default(0).notNull(),
  /** C05 (migration 0287): the server-issued effect identity of the
   *  file_evidence call that filed this row (tutor_agent_effects.effect_key).
   *  UNIQUE where set — the writer inserts ON CONFLICT DO NOTHING so a
   *  retried turn can never file the same evidence twice. NULL on rows
   *  filed before the identity existed. */
  effectKey: varchar("effect_key", { length: 64 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * 14-Tutor Agentic Completeness (migration 0248): versioned, immutable
 * learning plans. One row per (planId, planVersion) — a revision INSERTS
 * the next version, it never updates a prior one, so every version the
 * learner ever ran under replays byte-for-byte. `document` is the full
 * contract-validated `TutorLearningPlanV2`; the promoted columns exist for
 * lookup and audit only — the document is the truth.
 */
export const tutorLearningPlans = pgTable(
  "tutor_learning_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id").notNull(),
    planVersion: integer("plan_version").notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    sessionId: uuid("session_id").references(() => tutorSessions.id),
    tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
    /** active | superseded | completed | abandoned | duplicate_root (0321). */
    status: varchar("status", { length: 16 }).default("active").notNull(),
    /** The full TutorLearningPlanV2 document (contract-validated). */
    document: jsonb("document").notNull(),
    /** The TutorPlanRevision that produced this version (null for v1). */
    revision: jsonb("revision"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("tutor_learning_plans_plan_version_uq").on(t.planId, t.planVersion),
    // Migration 0321 (PF06): one canonical ROOT plan per agent session —
    // concurrent first creation resolves in the database. Pre-existing
    // duplicate roots are kept as history with status 'duplicate_root'.
    uniqueIndex("tutor_learning_plans_session_root_uq")
      .on(t.sessionId)
      .where(sql`"plan_version" = 1 AND "session_id" IS NOT NULL AND "status" <> 'duplicate_root'`),
    index("tutor_learning_plans_session_idx").on(t.sessionId),
    index("tutor_learning_plans_learner_idx").on(t.learnerId, t.tutorKey),
  ],
);

/**
 * 14-Tutor Agentic Completeness (migration 0248): post-session outcome
 * records — the `TutorOutcomeRecordV1` bundle the outcome updater
 * composes at close (skill/misconception/transfer evidence with supported
 * vs independent channels separated, modality effectiveness, anchored
 * retention schedule, human-gated adult recommendations). Complements —
 * never replaces — `tutor_agent_outcomes`: that row is the per-decision
 * telemetry loop; this one is the instructional evidence ledger.
 */
export const tutorOutcomeRecords = pgTable(
  "tutor_outcome_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    sessionId: uuid("session_id")
      .references(() => tutorSessions.id)
      .notNull(),
    tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
    planId: uuid("plan_id").notNull(),
    planVersion: integer("plan_version").notNull(),
    /** The full TutorOutcomeRecordV1 document (contract-validated). */
    document: jsonb("document").notNull(),
    /** Next scheduled retrieval checkpoint, denormalized for the scheduler. */
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }),
    /**
     * Migration 0321 (PF06): `provisional` = written at session close with
     * no per-segment evidence (enrichable by verified evidence); `final` =
     * the explicit outcome boundary. Pre-0321 rows are `final`.
     */
    completeness: varchar("completeness", { length: 16 }).default("final").notNull(),
    /** Compare-and-swap counter for enrichment of a provisional record. */
    summaryRevision: integer("summary_revision").default(1).notNull(),
    /** Documents this record replaced on enrichment (history, never lost). */
    priorDocuments: jsonb("prior_documents").default([]).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Migration 0280: the one-record-per-session invariant is enforced by
    // the DATABASE (both writers race-safely insert with ON CONFLICT DO
    // NOTHING and defer to the surviving row), not by check-then-insert.
    uniqueIndex("tutor_outcome_records_session_uq")
      .on(t.sessionId)
      .where(sql`"session_id" IS NOT NULL`),
    index("tutor_outcome_records_learner_idx").on(t.learnerId, t.tutorKey),
    index("tutor_outcome_records_review_idx").on(t.nextReviewAt),
    check("tutor_outcome_records_completeness_ck", sql`${t.completeness} IN ('provisional', 'final')`),
  ],
);

/**
 * Migration 0321 (PF04/PF05): the canonical consumption identity of a
 * scoring receipt or lesson-shell verdict. A receipt backs at most ONE
 * outcome record per tenant — across requests, retries, close/outcome
 * ordering and sessions — so a replay can never create a second learning
 * effect. Written in the same transaction as the outcome record.
 */
export const tutorOutcomeReceiptClaims = pgTable(
  "tutor_outcome_receipt_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** `surface_submit:<receiptId>` or `lesson_shell_step:<eventId>`. */
    receiptKey: text("receipt_key").notNull(),
    outcomeRecordId: uuid("outcome_record_id")
      .references(() => tutorOutcomeRecords.id)
      .notNull(),
    sessionId: uuid("session_id")
      .references(() => tutorSessions.id)
      .notNull(),
    segmentId: varchar("segment_id", { length: 96 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("tutor_outcome_receipt_claims_key_uq").on(t.tenantId, t.receiptKey),
    index("tutor_outcome_receipt_claims_record_idx").on(t.outcomeRecordId),
  ],
);

/**
 * F13 (migration 0276): server-side scoring receipts. One row per
 * deterministic surface-scoring verdict tutor-svc itself produced
 * (`POST /api/tutor/surface-submit` → @aivo/scoring). The outcome route
 * accepts only REFERENCES to these rows (or lesson-shell step events) —
 * never client-asserted correctness — so every `deterministic_scorer`
 * signal in a TutorOutcomeRecord resolves to an immutable server verdict.
 */
export const tutorScoringReceipts = pgTable(
  "tutor_scoring_receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    sessionId: uuid("session_id").references(() => tutorSessions.id),
    tutorKey: varchar("tutor_key", { length: 32 }),
    surfaceId: text("surface_id").notNull(),
    segmentId: varchar("segment_id", { length: 64 }),
    /** exact | rubric | process | hybrid — the scoring spec mode that ran. */
    scoringMode: varchar("scoring_mode", { length: 16 }),
    correct: boolean("correct").notNull(),
    /**
     * Migration 0359 (B05/BR06): 'confirmed' — the deterministic verdict in
     * `correct` stands; 'needs_confirmation' — recognition was uncertain, so
     * `correct` holds the raw deterministic outcome but the receipt is not an
     * assessment verdict in either direction (never mastery evidence, never a
     * recorded miss).
     */
    verdict: varchar("verdict", { length: 20 }).notNull().default("confirmed"),
    score: real("score"),
    /** sha256 hex over the scored response body — ties verdict to submission. */
    responseDigest: varchar("response_digest", { length: 64 }).notNull(),
    /**
     * Migration 0321 (PF04): the reviewed activity and exact pack version
     * the served surface came from, copied from tutor_served_surfaces at
     * verdict time. NULL on legacy receipts = unverified link.
     */
    activityId: text("activity_id"),
    contentPackId: text("content_pack_id"),
    contentPackVersion: text("content_pack_version"),
    /**
     * Migration 0362 (D02 decisions): the exact serve this verdict ran
     * against (durable pin for confirmations); and, on a CONFIRMATION
     * receipt, the original needs_confirmation receipt it amends plus the
     * attributed human confirmer. The original is never mutated.
     */
    servedSurfaceId: uuid("served_surface_id"),
    confirmsReceiptId: uuid("confirms_receipt_id"),
    confirmedBy: varchar("confirmed_by", { length: 128 }),
    confirmedByRole: varchar("confirmed_by_role", { length: 32 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("tutor_scoring_receipts_session_idx").on(t.sessionId),
    index("tutor_scoring_receipts_learner_idx").on(t.learnerId, t.createdAt),
  ],
);

/**
 * Mirrors migration 0361 (D02/B05 contract decisions): idempotent
 * surface-submit operations. One row per (tenant, learner, operationId)
 * stores the request's body hash and the exact response served, so a client
 * retry replays the same receipt instead of minting a second one, and the
 * same key with a different body is a typed 409 conflict.
 */
export const tutorSurfaceOperations = pgTable(
  "tutor_surface_operations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id, { onDelete: "cascade" })
      .notNull(),
    operationId: varchar("operation_id", { length: 128 }).notNull(),
    /** sha256 hex over the exact request body — replay must match it. */
    bodyHash: varchar("body_hash", { length: 64 }).notNull(),
    receiptId: uuid("receipt_id").references(() => tutorScoringReceipts.id),
    /** The exact response body the first delivery returned. */
    response: jsonb("response").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("tutor_surface_operations_op_uq").on(t.tenantId, t.learnerId, t.operationId),
  ],
);

/**
 * F13 follow-up (migration 0281): the server-held scoring truth for every
 * scorable surface tutor-svc itself served. The surface-beats route records
 * one row per scorable surface at generation time — the spec is derived from
 * the reviewed content pack, never from a request body — and
 * `POST /api/tutor/surface-submit` resolves the spec by served surface id:
 * a `tutor_scoring_receipts` row is only ever minted from a spec found here.
 * A submission whose surface was never served (or was served from a
 * caller-supplied pack) is scored for UX but mints NO receipt.
 */
export const tutorServedSurfaces = pgTable(
  "tutor_served_surfaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    tutorKey: varchar("tutor_key", { length: 32 }),
    surfaceId: text("surface_id").notNull(),
    /** The SurfaceScoringSpec derived from the server-held content pack. */
    scoring: jsonb("scoring").notNull(),
    /** Migration 0321 (PF04): served activity + exact pack version. */
    activityId: text("activity_id"),
    contentPackId: text("content_pack_id"),
    contentPackVersion: text("content_pack_version"),
    /**
     * Migration 0363 (D02 P2): canonical scope the serve was bound to, where
     * the serving route exposes one. A pinned submit whose sessionId or
     * segmentId disagrees with a stated binding is refused
     * (409 stale_surface_revision); null keeps the legacy
     * tenant/learner/surface check.
     */
    sessionId: text("session_id"),
    segmentId: text("segment_id"),
    /** Tutor plan version at serve time (not a lesson-shell version). */
    planVersion: text("plan_version"),
    /** Quarantine-probed served-content digest for learning-stage serves. */
    contentVersion: text("content_version"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("tutor_served_surfaces_learner_surface_idx").on(
      t.learnerId,
      t.surfaceId,
      t.createdAt,
    ),
    index("tutor_served_surfaces_session_idx")
      .on(t.sessionId)
      .where(sql`"session_id" IS NOT NULL`),
  ],
);

/**
 * Wave E (S12): consent-gated episodic tutor memory. Every row is
 * parent-visible (and parent-deletable), written only behind
 * ai_personalization consent with <=2 writes/session, kinds restricted by
 * the tutor's memoryPolicy, expires after 180 days (admin-svc purge), and
 * is erased with the learner via the ADR-0034 governance subscriber.
 */
export const tutorMemories = pgTable("tutor_memories", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  tutorKey: varchar("tutor_key", { length: 32 }).notNull(),
  kind: varchar("kind", { length: 30 }).notNull(),
  content: text("content").notNull(),
  sourceSessionId: uuid("source_session_id").references(() => tutorSessions.id),
  /** C05 (migration 0287): the server-issued effect identity of the
   *  `remember` call that wrote this row; UNIQUE where set (see
   *  tutor_session_evidence.effect_key). */
  effectKey: varchar("effect_key", { length: 64 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const tokenUsage = pgTable("token_usage", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  service: varchar("service", { length: 50 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  promptTokens: integer("prompt_tokens").default(0),
  completionTokens: integer("completion_tokens").default(0),
  totalTokens: integer("total_tokens").default(0),
  costCents: integer("cost_cents").default(0),
  requestType: varchar("request_type", { length: 50 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Teacher-authored assignments. Read/created by the mobile + web
 * teacher assignment screens. `learnerIds` is the assigned cohort;
 * `status` is active | archived.
 */
export const teacherLessonAssignments = pgTable("teacher_lesson_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  teacherId: uuid("teacher_id")
    .references(() => users.id)
    .notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  subject: varchar("subject", { length: 100 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | withdrawn | archived
  dueDate: varchar("due_date", { length: 32 }),
  learnerIds: jsonb("learner_ids").default([]),
  metadata: jsonb("metadata").default({}),
  // D05 (migration 0308): the served objective is versioned — a start under a
  // stale version is refused (409 assignment_changed), never silently bound.
  version: integer("version").notNull().default(1),
  objectiveSnapshot: jsonb("objective_snapshot"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  dueTz: text("due_tz"),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** Admin 3 (migration 0309): the durable teacher pin on a learner's current
 *  target objective — one active pin per learner+domain. */
export const teacherObjectivePins = pgTable(
  "teacher_objective_pins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
    learnerId: uuid("learner_id").references(() => learners.id).notNull(),
    tutorSlug: varchar("tutor_slug", { length: 40 }).notNull(),
    objectiveId: text("objective_id").notNull(),
    objectiveSnapshot: jsonb("objective_snapshot"),
    pinnedBy: uuid("pinned_by").references(() => users.id).notNull(),
    pinnedAt: timestamp("pinned_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("teacher_objective_pins_learner_tutor_uq").on(t.learnerId, t.tutorSlug),
    index("teacher_objective_pins_tenant_idx").on(t.tenantId, t.learnerId),
  ],
);

/** D05: immutable assignment versions — insert-only, v1 written at create. */
export const teacherAssignmentVersions = pgTable(
  "teacher_assignment_versions",
  {
    assignmentId: uuid("assignment_id").references(() => teacherLessonAssignments.id).notNull(),
    version: integer("version").notNull(),
    objectiveSnapshot: jsonb("objective_snapshot").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    dueTz: text("due_tz"),
    changeReason: text("change_reason"),
    changedBy: uuid("changed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.assignmentId, t.version] }) }),
);

/** D05: durable completion evidence — one row per learner+version+session. */
export const assignmentCompletionLedger = pgTable("assignment_completion_ledger", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  assignmentId: uuid("assignment_id").references(() => teacherLessonAssignments.id).notNull(),
  assignmentVersion: integer("assignment_version").notNull(),
  learnerId: uuid("learner_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  answered: integer("answered").notNull(),
  total: integer("total").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull(),
});

/** D05: homework upload intake — pending until the learner confirms the objective. */
export const homeworkIntakes = pgTable("homework_intakes", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  learnerId: uuid("learner_id").notNull(),
  detectedSubject: text("detected_subject"),
  tutorSlug: text("tutor_slug"),
  /** HW-01: the learner's actual typed question — untrusted task CONTENT,
   *  kept apart from the routing/policy fields (detectedSubject/tutorSlug/
   *  objectiveGuess). Migration 0339. */
  taskText: text("task_text"),
  objectiveGuess: jsonb("objective_guess"),
  confidence: numeric("confidence"),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending|confirmed|rejected
  confirmedObjective: jsonb("confirmed_objective"),
  confirmedBy: uuid("confirmed_by"),
  /** B03 (F04, migration 0356): the tutor-svc homework assignment this intake
   *  is BOUND to, with the exact version. A subject correction rebinds this
   *  same intake instead of creating a new generic one. */
  assignmentId: uuid("assignment_id"),
  assignmentVersion: integer("assignment_version"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});
