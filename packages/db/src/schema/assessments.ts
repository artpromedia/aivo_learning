import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  text,
  real,
  boolean,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { assessmentModeEnum, assessmentStatusEnum } from "./enums.js";
import { learners } from "./learners.js";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const assessmentAttempts = pgTable("assessment_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  mode: assessmentModeEnum("mode").notNull().default("STANDARD"),
  status: assessmentStatusEnum("status").notNull().default("NOT_STARTED"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  domainScores: jsonb("domain_scores").default({}),
  metadata: jsonb("metadata").default({}),
  // ── GEN-ED Curriculum Alignment (migration 0182): what grounded this
  // attempt. Source distinguishes published curriculum from standards-only
  // alignment or grade fallback — never claimed as "district aligned" when
  // grounding was absent.
  curriculumSource: varchar("curriculum_source", { length: 40 }),
  curriculumVersionId: uuid("curriculum_version_id"),
  curriculumObjectiveIds: jsonb("curriculum_objective_ids").default([]),
  curriculumProvenance: jsonb("curriculum_provenance").default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const assessmentResponses = pgTable("assessment_responses", {
  id: uuid("id").defaultRandom().primaryKey(),
  attemptId: uuid("attempt_id")
    .references(() => assessmentAttempts.id)
    .notNull(),
  questionId: varchar("question_id", { length: 100 }).notNull(),
  domain: varchar("domain", { length: 100 }),
  response: jsonb("response").notNull(),
  correct: integer("correct"),
  responseTimeMs: integer("response_time_ms"),
  confidence: real("confidence"),
  // ── GEN-ED Curriculum Alignment (migration 0182): per-item anchors — the
  // objective/standard/skill this item targeted, when curriculum-grounded.
  curriculumObjectiveId: uuid("curriculum_objective_id"),
  standardRef: varchar("standard_ref", { length: 64 }),
  skillId: varchar("skill_id", { length: 128 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const parentAssessments = pgTable("parent_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  // Nullable on purpose: legacy rows pre-date caregiver attribution.
  // When present, `submittedBy` lets the baseline generator distinguish
  // parent from co-parent submissions and surface BOTH perspectives to
  // the LLM rather than letting last-write-wins silently drop one.
  submittedBy: uuid("submitted_by").references(() => users.id),
  /**
   * Explicit relationship attribution (ADR 0009): parent | caregiver |
   * guardian | grandparent | other. A caregiver submission is recorded AS a
   * caregiver submission — never silently promoted to "parent".
   */
  submitterRelationship: varchar("submitter_relationship", { length: 30 }),
  /**
   * True only when the submitter is the learner's verified education
   * decision-maker (learners.parentId). Caregiver role NEVER implies this.
   */
  verifiedEducationDecisionAuthority: boolean("verified_education_decision_authority")
    .default(false)
    .notNull(),
  /** web | mobile | service — where the submission originated. */
  sourcePlatform: varchar("source_platform", { length: 30 }),
  /**
   * Client-generated idempotency key (`${localAssessmentId}:${submissionVersion}`)
   * — duplicate outbox deliveries upsert onto the same canonical row.
   */
  clientAssessmentId: varchar("client_assessment_id", { length: 160 }),
  instrumentVersion: varchar("instrument_version", { length: 60 }),
  locale: varchar("locale", { length: 20 }),
  communicationMode: varchar("communication_mode", { length: 50 }),
  deviceInteraction: varchar("device_interaction", { length: 50 }),
  responseMethod: varchar("response_method", { length: 50 }),
  attentionSpan: varchar("attention_span", { length: 50 }),
  diagnoses: jsonb("diagnoses").default([]),
  responses: jsonb("responses").default({}),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Optional teacher-led intake feeding the adaptive baseline generator.
 * Every field except the FKs is nullable so a teacher can submit
 * whatever they have (e.g., classroom observations only, or strengths
 * + challenges only). The baseline LLM prompt degrades gracefully when
 * no row exists for the learner.
 */
export const teacherAssessments = pgTable("teacher_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  submittedBy: uuid("submitted_by").references(() => users.id),
  /** Free-text role label, e.g. "Special Ed Teacher", "General Ed Teacher". */
  teacherRole: varchar("teacher_role", { length: 100 }),
  gradeLevel: varchar("grade_level", { length: 20 }),
  subjectArea: varchar("subject_area", { length: 100 }),
  /** Classroom-observed strengths (array of short strings). */
  strengths: jsonb("strengths").default([]),
  /** Classroom-observed challenges (array of short strings). */
  challenges: jsonb("challenges").default([]),
  /** Accommodations the teacher uses or recommends (array). */
  accommodations: jsonb("accommodations").default([]),
  /** Free-form classroom observations narrative. */
  observations: text("observations"),
  /** Recommended baseline focus areas (array). */
  recommendedFocusAreas: jsonb("recommended_focus_areas").default([]),
  /** Free-form additional answers — same shape as parentAssessments.responses. */
  responses: jsonb("responses").default({}),
  /** Idempotency key from the submitting client (ADR 0009). */
  clientAssessmentId: varchar("client_assessment_id", { length: 160 }),
  instrumentVersion: varchar("instrument_version", { length: 60 }),
  sourcePlatform: varchar("source_platform", { length: 30 }),
  locale: varchar("locale", { length: 20 }),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Therapist-led intake feeding the adaptive baseline generator
 * (adaptive-learning E2E Sprint 6). Mirrors teacherAssessments: every field
 * except learnerId is optional, multiple therapists (disciplines) may each
 * submit, and the prompt builder degrades gracefully when no row exists.
 */
export const therapistAssessments = pgTable("therapist_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  submittedBy: uuid("submitted_by").references(() => users.id),
  /** speech | occupational | behavioral | physical | other */
  therapyDiscipline: varchar("therapy_discipline", { length: 30 }),
  areasOfFocus: jsonb("areas_of_focus").default([]),
  strengths: jsonb("strengths").default([]),
  challenges: jsonb("challenges").default([]),
  sensoryNotes: text("sensory_notes"),
  communicationNotes: text("communication_notes"),
  regulationStrategies: jsonb("regulation_strategies").default([]),
  recommendedAccommodations: jsonb("recommended_accommodations").default([]),
  observations: text("observations"),
  responses: jsonb("responses").default({}),
  /** Idempotency key from the submitting client (ADR 0009). */
  clientAssessmentId: varchar("client_assessment_id", { length: 160 }),
  instrumentVersion: varchar("instrument_version", { length: 60 }),
  sourcePlatform: varchar("source_platform", { length: 30 }),
  locale: varchar("locale", { length: 20 }),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const observationalAssessments = pgTable("observational_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  attemptId: uuid("attempt_id")
    .references(() => assessmentAttempts.id)
    .notNull(),
  observerId: uuid("observer_id"),
  checklist: jsonb("checklist").default({}),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Per-learner *learning profile* artifact emitted by the adaptive
 * baseline. The grade-level placement (theta) is stored alongside the
 * more important fields — modality fit, processing speed, frustration
 * tolerance, attention pattern — that the tutor-runtime + parent
 * dashboard consume.
 *
 * One row per learner; the latest baseline replaces the previous one.
 */
export const learnerProfiles = pgTable("learner_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .references(() => tenants.id)
    .notNull(),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull()
    .unique(),
  /** Source attempt that produced this profile. */
  attemptId: uuid("attempt_id").references(() => assessmentAttempts.id),
  /** Final θ on the same logit scale as item difficulty. */
  thetaPlacement: real("theta_placement").notNull().default(0),
  /**
   * Per-subject θ estimates (Wave C, G1), keyed by the canonical subject
   * key (`@aivo/scoring` `canonicalSubjectKey`), e.g.
   *   { "math": -0.8, "reading": 0.5 }
   * Null/absent for profiles finalized before per-subject placement or
   * when a run carried too few items per subject to split.
   */
  subjectThetas: jsonb("subject_thetas"),
  /**
   * Per-subject measurement records (migration 0298): contracts
   * `SubjectMeasurement` keyed by canonical subject key — θ / SE, evidence
   * sufficiency, claim and lineage (server-side; never on a family wire).
   * NULL for profiles finalized before it existed; `subjectThetas` keeps its
   * raw-keyed compatibility shape.
   */
  subjectEstimates: jsonb("subject_estimates"),
  /**
   * Ordered modality fit, e.g.
   *   [{ modality: "visual",   accuracy: 0.92, n: 6 },
   *    { modality: "auditory", accuracy: 0.71, n: 5 }, ...]
   */
  modalityFit: jsonb("modality_fit").notNull().default([]),
  /** Median time-to-respond on correct items, ms. */
  processingSpeedMs: integer("processing_speed_ms").notNull().default(0),
  /** 0…1 share of items where frustration / disengagement fired. */
  frustrationRate: real("frustration_rate").notNull().default(0),
  /** Items the learner sustained before the first frustration signal. */
  attentionRunLength: integer("attention_run_length").notNull().default(0),
  /** "low" / "moderate" / "high" — derived from frustrationRate. */
  frustrationTolerance: varchar("frustration_tolerance", { length: 16 })
    .notNull()
    .default("moderate"),
  /** Items administered to produce this profile. */
  itemsAdministered: integer("items_administered").notNull().default(0),
  baselineCompletedAt: timestamp("baseline_completed_at").defaultNow().notNull(),
  /**
   * Set when a parent approves a rebaseline_request recommendation (or a
   * care-team effect requests one). The adaptive-baseline start seeds the
   * new run with the prior θ and finalization clears the marker.
   */
  rebaselineRequestedAt: timestamp("rebaseline_requested_at"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * In-flight adaptive baseline session state. One row per session; the
 * row is updated after every item until the session finalises into a
 * `learner_profiles` write. One session = one Discovery bundle; at most ONE
 * in-progress session per learner (migration 0297, enforced by the database).
 */
export const adaptiveBaselineSessions = pgTable(
  "adaptive_baseline_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /**
     * BASELINE_SESSION_STATUSES member (migration 0394):
     *   in_progress            answers are accepted
     *   awaiting_finalization  every response is saved; no revision exists yet
     *                          for THIS run (set by the last /respond)
     *   completed              finalized (`finalizedAt` set) — or a run the
     *                          retired client-authoritative route completed
     *                          (no `bankRef` in state, `finalizedAt` NULL)
     *   abandoned              superseded; its answers stay in the row
     */
    status: varchar("status", { length: 32 }).notNull().default("in_progress"),
    /** Serialized BaselineState (theta, infoSum, administered[], coveredSkills[]). */
    state: jsonb("state").notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
    /** Set only when /finalize has atomically committed every downstream write
     *  (learner profile, adaptive profile, mastery placement, delivery level,
     *  provenance, audit). A null value means the baseline is NOT finalized even
     *  if status="completed", so a crashed/never-called finalize is retryable. */
    finalizedAt: timestamp("finalized_at"),
    // ---- Care-team readiness policy pin (ADR 0014, migration 0186). Start
    // stamps the ACTIVE requirement set; finalize re-evaluates the PINNED set
    // (never whatever is active by then). Null on legacy pre-0186 sessions.
    requirementSetId: uuid("requirement_set_id"),
    requirementSetVersion: integer("requirement_set_version"),
    policyHash: varchar("policy_hash", { length: 80 }),
    readinessSnapshotId: uuid("readiness_snapshot_id"),
    // ---- Discovery bundle (migration 0297, four-area Discovery P01). NULL /
    // 0 (not tracked) on every session written before them — never inferred.
    /**
     * The bundle's four-area coverage — `DiscoveryBundleCoverage`
     * (@aivo/aivo-intelligence-contracts; area keys = exactly math, ela,
     * speech, sel in order, CHECKed by migration 0297). NULL = legacy session,
     * never `{}`.
     */
    coverage: jsonb("coverage"),
    /** The coverage blueprint the bundle is evaluated against (e.g. "discovery-coverage/1"). */
    coverageBlueprintVersion: text("coverage_blueprint_version"),
    /** The last pause (break / finish later). */
    pausedAt: timestamp("paused_at"),
    /**
     * Breaks the bundle's coverage writer counted (≥ 0). On a session written
     * before migration 0297 (`coverageBlueprintVersion` NULL) the DEFAULT 0
     * means "not tracked in this column", never "no break": /finalize kept
     * the learner's exit-ticket count in `state.exitTicket.breaksTaken`. Never
     * present a legacy row's 0 as a measured count (contract §1.6).
     */
    breaksTaken: integer("breaks_taken").notNull().default(0),
    // ---- Finalization state machine + authority (migration 0394).
    /**
     * Optimistic concurrency token: every state write (answer, pause,
     * finalize) bumps it and is refused when the row moved since it was read.
     */
    stateVersion: integer("state_version").notNull().default(0),
    /** BASELINE_FINALIZE_OUTCOMES member — the last finalize attempt for this run. */
    lastFinalizeOutcome: varchar("last_finalize_outcome", { length: 32 }),
    lastFinalizeAt: timestamp("last_finalize_at"),
    /** Sanitized support ref of the last refused/failed finalize. */
    lastFinalizeRef: varchar("last_finalize_ref", { length: 40 }),
    finalizeAttempts: integer("finalize_attempts").notNull().default(0),
    /**
     * BASELINE_COLLECTION_HOLD_REASONS member, set when a write was refused
     * because guardian consent is no longer effective. The run is PARKED:
     * responses stay, nothing more is scored. Independent of `status` —
     * collection state and the consent recheck are separate facts.
     */
    collectionHoldReason: varchar("collection_hold_reason", { length: 40 }),
    collectionHoldAt: timestamp("collection_hold_at"),
    /** Who opened the run, and under which BASELINE_ASSESSMENT_CAPABILITIES member. */
    startedByActorId: uuid("started_by_actor_id"),
    startedByCapability: varchar("started_by_capability", { length: 32 }),
    /**
     * The learner's own yes, when the client sent one, and the capability of
     * the session that sent it. Its own record — not guardian consent, not an
     * access selection, not collection state. NULL = not recorded, never
     * "declined" (a learner who says "not now" never starts a run).
     */
    learnerAssentAt: timestamp("learner_assent_at"),
    learnerAssentCapability: varchar("learner_assent_capability", { length: 32 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    /**
     * At most one UNFINISHED run per learner. Created by migration 0297 for
     * 'in_progress'; migration 0394 widened the predicate and kept the NAME,
     * so an image built before 0394 still recognises the violation.
     */
    oneInProgress: uniqueIndex("adaptive_baseline_sessions_one_in_progress_uq")
      .on(t.learnerId)
      .where(sql`"status" IN ('in_progress', 'awaiting_finalization')`),
    awaitingFinalization: index("adaptive_baseline_sessions_awaiting_finalization_idx")
      .on(t.updatedAt)
      .where(sql`"status" = 'awaiting_finalization'`),
  }),
);

/** `adaptive_baseline_sessions.status` values (migration 0394). */
export const BASELINE_SESSION_STATUSES = [
  "in_progress",
  "awaiting_finalization",
  "completed",
  "abandoned",
] as const;
export type BaselineSessionStatus = (typeof BASELINE_SESSION_STATUSES)[number];

/** Statuses that count as the learner's ONE unfinished run. */
export const BASELINE_UNFINISHED_STATUSES = ["in_progress", "awaiting_finalization"] as const;

/** `adaptive_baseline_sessions.last_finalize_outcome` values. */
export const BASELINE_FINALIZE_OUTCOMES = [
  "finalized",
  "blocked",
  "consent_required",
  "bank_integrity",
  "grade_unresolvable",
  "failed",
] as const;
export type BaselineFinalizeOutcome = (typeof BASELINE_FINALIZE_OUTCOMES)[number];

/** `adaptive_baseline_sessions.collection_hold_reason` values. */
export const BASELINE_COLLECTION_HOLD_REASONS = ["guardian_consent_not_effective"] as const;
export type BaselineCollectionHoldReason = (typeof BASELINE_COLLECTION_HOLD_REASONS)[number];

/**
 * Who may drive a discovery run, and how an answer they send is recorded.
 * Only `learner_self` is verified learner performance; the others are an
 * adult session mediating the learner's run and are recorded as such.
 * A contributor (teacher, caregiver, therapist) holds none of these: they
 * give adult evidence through their own instrument, never run writes.
 */
export const BASELINE_ASSESSMENT_CAPABILITIES = [
  "learner_self",
  "guardian_facilitator",
  "school_proctor",
  "platform_support",
] as const;
export type BaselineAssessmentCapability = (typeof BASELINE_ASSESSMENT_CAPABILITIES)[number];

/**
 * Audit ledger of every status change the finalization-state mapping made:
 * migration 0394's one-time legacy mapping, and the same deterministic rule
 * applied at run time to a row an older image wrote during a rollout. The
 * down migration exports it before dropping it (the restore path).
 */
export const adaptiveBaselineSessionStateReconciliations = pgTable(
  "adaptive_baseline_session_state_reconciliations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** The learner's run left unfinished; NULL when a finalized run superseded the row. */
    keptSessionId: uuid("kept_session_id"),
    previousStatus: varchar("previous_status", { length: 32 }).notNull(),
    previousUpdatedAt: timestamp("previous_updated_at").notNull(),
    newStatus: varchar("new_status", { length: 32 }).notNull(),
    /** responses_complete_unfinalized | older_unfinished_run | superseded_by_finalized_run */
    reason: varchar("reason", { length: 48 }).notNull(),
    /** migration_0394 | reconciliation_worker | baseline_start */
    source: varchar("source", { length: 32 }).notNull(),
    reconciledAt: timestamp("reconciled_at").defaultNow().notNull(),
  },
  (t) => ({
    bySession: index("adaptive_baseline_session_state_reconciliations_session_idx").on(t.sessionId),
    byLearner: index("adaptive_baseline_session_state_reconciliations_learner_idx").on(
      t.learnerId,
      t.reconciledAt,
    ),
  }),
);

/**
 * Audit ledger of migration 0297's one-time dedupe: every in-progress session
 * it marked `abandoned` (all but each learner's most recently active one —
 * newest updated_at, then started_at — which stays resumable), with the
 * learner's kept session and the row's pre-update
 * status / updated_at. Written only by that migration; the down migration
 * exports it before dropping it (the dedupe's restore path).
 */
export const adaptiveBaselineSessionDedupes = pgTable("adaptive_baseline_session_dedupes", {
  sessionId: uuid("session_id").primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  learnerId: uuid("learner_id").notNull(),
  keptSessionId: uuid("kept_session_id").notNull(),
  previousStatus: varchar("previous_status", { length: 16 }).notNull(),
  previousUpdatedAt: timestamp("previous_updated_at").notNull(),
  dedupedAt: timestamp("deduped_at").defaultNow().notNull(),
});

/**
 * Per-item adaptive-baseline telemetry — one row per administered item,
 * capturing the ability estimate before/after the answer so the
 * recalibration job can refine item difficulty from live data. Append-only;
 * aggregated per `itemKey` (`${skillId}|${difficulty}`) across learners.
 */
export const baselineItemResponseLogs = pgTable(
  "baseline_item_response_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Denormalized id columns (varchar, no FK): this is an append-only,
    // high-volume analytics log written from web-v2's string id space, so
    // it intentionally trades referential integrity for write simplicity.
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    learnerId: varchar("learner_id", { length: 128 }).notNull(),
    /** Source baseline run. */
    baselineId: varchar("baseline_id", { length: 128 }).notNull(),
    /** Stable calibration key: `${skillId}|${difficulty}`. */
    itemKey: varchar("item_key", { length: 160 }).notNull(),
    skillId: varchar("skill_id", { length: 128 }).notNull(),
    subjectId: varchar("subject_id", { length: 128 }).notNull(),
    questionId: varchar("question_id", { length: 128 }).notNull(),
    /** Difficulty band: foundational | approaching | grade_level | stretch. */
    difficulty: varchar("difficulty", { length: 32 }).notNull(),
    /** Seed θ (`b`) the item was served at. */
    difficultyTheta: real("difficulty_theta").notNull(),
    correct: boolean("correct").notNull(),
    skipped: boolean("skipped").notNull().default(false),
    thetaBefore: real("theta_before").notNull(),
    thetaAfter: real("theta_after").notNull(),
    latencyMs: integer("latency_ms"),
    modality: varchar("modality", { length: 16 }).notNull(),
    recordedAt: timestamp("recorded_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_bir_tenant").on(table.tenantId),
    index("idx_bir_tenant_item").on(table.tenantId, table.itemKey),
    index("idx_bir_learner").on(table.learnerId),
    index("idx_bir_baseline").on(table.baselineId),
  ],
);

/**
 * Sprint 6 — AI-drafted IEPs derived from the baseline + parent
 * assessment. The status field tracks the review lifecycle:
 *
 *   ai_draft → teacher_review → admin_approved → active → archived
 *
 * The full draft body (goals, accommodations, services, rationale)
 * lives in `draft` as a JSONB blob so we can evolve the schema without
 * a destructive migration. Pinned at one ai_draft per learner —
 * regenerations replace the existing draft via upsert.
 */
export const iepDrafts = pgTable("iep_drafts", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  /** Source attempt that fed the draft. Nullable when generated from
   *  parent assessment only (no completed baseline yet). */
  sourceAttemptId: uuid("source_attempt_id").references(() => assessmentAttempts.id),
  status: varchar("status", { length: 32 }).notNull().default("ai_draft"),
  /** Full draft body — goals[], accommodations[], services[], rationale, summary. */
  draft: jsonb("draft").notNull().default({}),
  /** LLM model that produced this draft (for audit/replay). */
  model: varchar("model", { length: 64 }),
  /** Responsible-AI verdict captured at generation time. */
  responsibleAi: jsonb("responsible_ai").default({}),
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
  reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id),
  reviewedAt: timestamp("reviewed_at"),
  approvedByUserId: uuid("approved_by_user_id").references(() => users.id),
  approvedAt: timestamp("approved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Sprint 4 — responsible-AI audit verdicts for AI-generated baseline
 * items. One row per evaluated question per generation attempt. Stored
 * so ops can dashboard the block rate, and so we can replay a baseline
 * to figure out why a learner saw or didn't see a particular item.
 *
 * Persistence is best-effort and parallel to the response shipped to
 * the client — a write failure does NOT block the baseline.
 */
export const baselineItemAudits = pgTable("baseline_item_audits", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").references(() => tenants.id),
  learnerId: uuid("learner_id")
    .references(() => learners.id)
    .notNull(),
  /** Stable id of the question evaluated (e.g. `m3`). */
  questionId: varchar("question_id", { length: 200 }).notNull(),
  /** One of math / ela / science / speech / sel / life_skills / executive_function. */
  subject: varchar("subject", { length: 32 }).notNull(),
  /** "ai" | "ai_retry" | "fallback" — which generator produced the item. */
  source: varchar("source", { length: 16 }).notNull().default("ai"),
  /** Evaluator's recommendedAction — "allow" | "revise" | "block" | "escalate". */
  recommendedAction: varchar("recommended_action", { length: 16 }).notNull(),
  /** Evaluator's severity — "none" | "low" | "medium" | "high" | "critical". */
  severity: varchar("severity", { length: 16 }).notNull().default("none"),
  /** Whether the item shipped to the parent UI (allowed) or was swapped. */
  shipped: varchar("shipped", { length: 8 }).notNull().default("yes"),
  /** Compact violation array — codes + messages. Full evidence in `metadata`. */
  violations: jsonb("violations").notNull().default([]),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
