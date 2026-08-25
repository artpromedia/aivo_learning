/**
 * Adaptive Correction Initiative — persistence for the canonical
 * adaptive-learning architecture (spec §16).
 *
 * Design note: the profile row is APPEND-ONLY VERSIONED — a revision writes
 * a new row with profileVersion+1 and the previous row keeps its evidence
 * forever (spec: adaptive_profile_revisions). Domain placements, access
 * profile, cognitive profile, accommodations and prerequisite gaps live as
 * typed jsonb on the profile row: they always travel together, are read
 * together on every lesson prepare, and their shapes are owned by
 * @aivo/pedagogy (LearnerAdaptiveProfile) — a table per sub-object would
 * add joins without adding integrity.
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * One versioned snapshot of a learner's multidimensional adaptive profile.
 * Latest version wins; history is the revision log.
 */
export const learnerAdaptiveProfiles = pgTable(
  "learner_adaptive_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    profileVersion: integer("profile_version").notNull().default(1),
    enrolledGrade: text("enrolled_grade").notNull(),
    targetCurriculumGrade: text("target_curriculum_grade").notNull(),
    curriculumFramework: text("curriculum_framework").notNull().default("AIVO"),
    schoolingMode: text("schooling_mode").notNull().default("in_school"),
    /** Record<canonicalSubjectKey, DomainPlacement> (@aivo/pedagogy). */
    academicPlacements: jsonb("academic_placements").notNull().default({}),
    /** AccessProfile (@aivo/pedagogy). */
    accessProfile: jsonb("access_profile").notNull().default({}),
    /** CognitiveLearningProfile (@aivo/pedagogy). */
    cognitiveProfile: jsonb("cognitive_profile").notNull().default({}),
    /** AccommodationEntry[] — required entries are never auto-faded. */
    accommodations: jsonb("accommodations").notNull().default([]),
    /** PrerequisiteGap[]. */
    prerequisiteGaps: jsonb("prerequisite_gaps").notNull().default([]),
    /** EvidenceSource[] — where this version's facts came from. */
    evidenceProvenance: jsonb("evidence_provenance").notNull().default([]),
    /** What produced this revision: baseline | lesson_evidence | adult_edit | rebuild | evidence_synthesis. */
    revisionReason: text("revision_reason").notNull().default("baseline"),
    /**
     * ADR 0009 — evidence-synthesis extensions. Baseline-only revisions leave
     * these at their defaults; synthesized revisions pin their inputs and
     * carry field-level provenance + the review gate.
     */
    bundleSnapshotId: uuid("bundle_snapshot_id"),
    /** profile-synthesizer version that produced this revision (replayable). */
    synthesisVersion: text("synthesis_version"),
    /**
     * Field-path → { evidenceIds, evidenceKinds, sourceRoles, settings,
     * confidence, contradiction, verification } (FieldProvenance in
     * @aivo/pedagogy). Every synthesized assertion cites evidence ids here.
     */
    fieldProvenance: jsonb("field_provenance").notNull().default({}),
    /**
     * SynthesizedProfileExtras (@aivo/pedagogy): communicationProfile,
     * strengths, interests, regulation supports, learner voice,
     * contradictions, missing evidence, evidence sufficiency, limitations.
     */
    synthesisProfile: jsonb("synthesis_profile").notNull().default({}),
    /** pending_review | approved | superseded. Baseline-only rows default approved (legacy behavior). */
    reviewStatus: text("review_status").notNull().default("approved"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    reviewNote: text("review_note"),
    /**
     * GUARDIAN acknowledgement axis (migration 0232) — deliberately separate
     * from `reviewStatus` (which serves professional/SPED review). pending |
     * acknowledged | changes_requested. The append-only receipt lives in
     * learner_profile_acknowledgements; this column is the fast-read
     * denormalization the family projection serves.
     */
    guardianReviewStatus: text("guardian_review_status").notNull().default("pending"),
    guardianReviewedBy: varchar("guardian_reviewed_by", { length: 160 }),
    guardianReviewedAt: timestamp("guardian_reviewed_at"),
    guardianReviewNote: text("guardian_review_note"),
    /** How the placements were measured (e.g. "adaptive-baseline-2pl"). */
    assessmentMethod: text("assessment_method"),
    /** Calibration provenance of the measuring bank (e.g. "bank v12.4"). */
    calibrationVersion: text("calibration_version"),
    /** When this revision began governing instruction (created_at for legacy rows). */
    effectiveAt: timestamp("effective_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerVersionIdx: index("learner_adaptive_profiles_learner_idx").on(
      t.learnerId,
      t.profileVersion,
    ),
    tenantIdx: index("learner_adaptive_profiles_tenant_idx").on(t.tenantId, t.createdAt),
  }),
);

/**
 * One persisted plan per adaptive lesson session: the curriculum target,
 * the access plan, the scaffold journey and the explanations — the
 * spec's adaptive_lesson_plans + adaptive_explainability link.
 */
export const adaptiveLessonPlans = pgTable(
  "adaptive_lesson_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    subjectId: text("subject_id").notNull(),
    tutorKey: text("tutor_key").notNull(),
    profileVersion: integer("profile_version").notNull().default(1),
    /** AIVO-P1-11 (migration 0178): the UUID revision id alongside the integer
     * version — versions restart per learner; ids do not. Nullable = legacy. */
    profileRevisionId: uuid("profile_revision_id"),
    plannerVersion: text("planner_version").notNull(),
    /** CurriculumTarget (@aivo/pedagogy) — the never-lowered anchor. */
    targetStandard: jsonb("target_standard").notNull(),
    /** AccessPlan (@aivo/pedagogy). */
    accessPlan: jsonb("access_plan").notNull(),
    /** Prerequisite bridge skills injected before the grade-level concept. */
    prerequisiteBridge: jsonb("prerequisite_bridge").notNull().default([]),
    scaffoldStart: integer("scaffold_start").notNull(),
    scaffoldEnd: integer("scaffold_end"),
    /** Which steps count as mastery evidence against the standard. */
    masteryEvidencePlan: jsonb("mastery_evidence_plan").notNull().default([]),
    adaptationsApplied: jsonb("adaptations_applied").notNull().default([]),
    /**
     * Content provenance (migration 0232) — first-class columns, not jsonb:
     * the reading demand the composer selected, the MEASURED readability of
     * the text actually served, and where that content came from. Nullable =
     * honestly unknown (legacy plans), never fabricated.
     */
    readingDemand: text("reading_demand"),
    /** Flesch-Kincaid grade of the served text, measured server-side. */
    actualReadability: real("actual_readability"),
    /** Band label for the measured readability (e.g. "3-5"). */
    readabilityBand: text("readability_band"),
    /** authored | authored_variant | generated | authored_fallback. */
    contentSource: text("content_source"),
    contentVersion: text("content_version"),
    contentLocale: text("content_locale"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (t) => ({
    sessionIdx: index("adaptive_lesson_plans_session_idx").on(t.lessonSessionId),
    learnerIdx: index("adaptive_lesson_plans_learner_idx").on(t.learnerId, t.createdAt),
  }),
);

/** Guardian acknowledgement decisions (closed vocabulary). */
export const PROFILE_ACKNOWLEDGEMENT_DECISIONS = [
  "approved",
  "changes_requested",
  "context_added",
] as const;

/**
 * Append-only guardian acknowledgement receipts (migration 0232). One row
 * per guardian decision about one EXACT profile revision (uuid — versions
 * restart per learner, ids never do). The guardian reviews the revision that
 * will govern instruction; they can approve it, request support changes, or
 * add context — they can never edit a measured placement. The teach gate
 * reads the latest 'approved' row for the pinned revision.
 */
export const learnerProfileAcknowledgements = pgTable(
  "learner_profile_acknowledgements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    profileRevisionId: uuid("profile_revision_id").notNull(),
    profileVersion: integer("profile_version").notNull(),
    actorUserId: varchar("actor_user_id", { length: 160 }).notNull(),
    /** parent | guardian — the seat, from the verified session, never the body. */
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    /** learner_parents.id of the acknowledging seat, when resolvable. */
    relationshipId: uuid("relationship_id"),
    /** PROFILE_ACKNOWLEDGEMENT_DECISIONS member. */
    decision: varchar("decision", { length: 30 }).notNull(),
    note: text("note"),
    /** Client/server-derived idempotency key; retries never duplicate. */
    idempotencyKey: varchar("idempotency_key", { length: 80 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    revisionIdx: index("learner_profile_ack_revision_idx").on(
      t.learnerId,
      t.profileRevisionId,
      t.createdAt,
    ),
    idempotencyUq: uniqueIndex("uq_learner_profile_ack_idempotency")
      .on(t.idempotencyKey)
      .where(sql`"idempotency_key" IS NOT NULL`),
  }),
);

export type LearnerProfileAcknowledgementRow = typeof learnerProfileAcknowledgements.$inferSelect;

/**
 * Honest mastery evidence per (session, skill): outcome distinguishes
 * independent mastery from supported mastery from access barriers — a
 * grade-4 skill is never "mastered" via a grade-2 prerequisite, and an
 * access barrier is never recorded as low ability.
 */
export const adaptiveMasteryEvidence = pgTable(
  "adaptive_mastery_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    skillId: text("skill_id").notNull(),
    standardCode: text("standard_code"),
    targetGrade: text("target_grade"),
    /** Scaffold rung in force when the evidence was produced (0..3). */
    supportLevel: integer("support_level").notNull(),
    modality: text("modality"),
    /** Client input mode (tap/type/voice/aac/switch) when known. */
    inputMode: text("input_mode"),
    attempted: integer("attempted").notNull(),
    correct: integer("correct").notNull(),
    hintsUsed: integer("hints_used").notNull().default(0),
    /** Prompt-hierarchy level delivered, when known. */
    promptLevel: integer("prompt_level"),
    /** Mean client response latency for the counted steps, when captured. */
    responseLatencyMs: integer("response_latency_ms"),
    /** MasteryEvidenceOutcome (@aivo/pedagogy). */
    outcome: text("outcome").notNull(),
    confidence: real("confidence").notNull().default(0.5),
    /**
     * Governed profile version that shaped the lesson producing this
     * evidence (Phase 4: every lesson persists the exact versions used).
     */
    profileVersion: integer("profile_version"),
    /** AIVO-P1-11 (migration 0178): UUID revision id (see adaptive_lesson_plans). */
    profileRevisionId: uuid("profile_revision_id"),
    /** Observed-state checkpoint version in force at lesson time. */
    observedStateVersion: integer("observed_state_version"),
    /** Producing surface: web_lesson_shell | mobile_lesson_shell | tutor | homework | problem_session | baseline. */
    sourceSurface: text("source_surface"),
    /** Producing service (evidence provenance). */
    sourceService: text("source_service"),
    modelVersion: text("model_version"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerSkillIdx: index("adaptive_mastery_evidence_learner_skill_idx").on(
      t.learnerId,
      t.skillId,
      t.createdAt,
    ),
    sessionIdx: index("adaptive_mastery_evidence_session_idx").on(t.lessonSessionId),
  }),
);

/**
 * Every adaptation decision, answerable forever (spec §17): why this
 * target, why this access level, why read-aloud, why the bridge, why the
 * fade — with audience-appropriate summaries.
 */
export const adaptiveExplainabilityEvents = pgTable(
  "adaptive_explainability_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id"),
    decision: text("decision").notNull(),
    reason: text("reason").notNull(),
    /** EvidenceSource[]. */
    evidenceSources: jsonb("evidence_sources").notNull().default([]),
    confidence: real("confidence").notNull().default(0.5),
    learnerFacingSummary: text("learner_facing_summary").notNull().default(""),
    parentFacingSummary: text("parent_facing_summary").notNull().default(""),
    teacherFacingSummary: text("teacher_facing_summary").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerIdx: index("adaptive_explainability_learner_idx").on(t.learnerId, t.createdAt),
    sessionIdx: index("adaptive_explainability_session_idx").on(t.lessonSessionId),
  }),
);

/**
 * Workstream A7 — decisions are data. One row per next-best-action decision:
 * the COMPLETE evaluated candidate set (detail-capped with an explicit
 * truncation flag; exclusion tallies are never truncated), the selection
 * method and reason codes, and the exact version pins the decision rested
 * on. Pins are never fabricated: NULL means "truthfully unknown", exactly
 * like the plan table's profileRevisionId.
 *
 * The row is the durable state an AppliedDecisionReceipt points at — a
 * decision without this row never happened, and this row without a
 * consequence is auditable as such.
 */
export const adaptiveNextActionDecisions = pgTable(
  "adaptive_next_action_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    subjectId: text("subject_id").notNull(),
    tutorKey: text("tutor_key").notNull(),
    /** @aivo/aivo-intelligence-contracts ACTION_KINDS literal. */
    actionKind: text("action_kind").notNull().default("lesson"),
    /** @aivo/aivo-intelligence-contracts SELECTION_METHODS literal. */
    selectionMethod: text("selection_method").notNull().default("deterministic-scorer"),
    sequencerVersion: text("sequencer_version").notNull(),
    plannerVersion: text("planner_version").notNull(),
    /** NULL = no eligible skill (authored-reinforcement path), visibly. */
    selectedSkillId: text("selected_skill_id"),
    /** string[] machine reason codes. */
    selectionReasonCodes: jsonb("selection_reason_codes").notNull().default([]),
    /** SkillCandidateEvaluation[] (learning-svc skill-sequencer). */
    candidates: jsonb("candidates").notNull().default([]),
    /** Record<reasonCode, count> over every excluded skill — complete. */
    excludedCounts: jsonb("excluded_counts").notNull().default({}),
    totalConsidered: integer("total_considered").notNull().default(0),
    candidateDetailTruncated: boolean("candidate_detail_truncated").notNull().default(false),
    usedNearestBandFallback: boolean("used_nearest_band_fallback").notNull().default(false),
    /** Window the walk ran over. */
    deliveryLevel: text("delivery_level").notNull(),
    gradeTarget: text("grade_target").notNull(),
    /** Version pins (AIVO-P1-11 house convention: nullable, never invented). */
    profileVersion: integer("profile_version"),
    profileRevisionId: uuid("profile_revision_id"),
    brainStateId: text("brain_state_id"),
    brainVersion: integer("brain_version"),
    brainApprovalStatus: varchar("brain_approval_status", { length: 40 }),
    observedStateVersion: integer("observed_state_version"),
    accessPlanVersion: text("access_plan_version"),
    decidedAt: timestamp("decided_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerIdx: index("adaptive_next_action_decisions_learner_idx").on(t.learnerId, t.decidedAt),
    sessionIdx: index("adaptive_next_action_decisions_session_idx").on(t.lessonSessionId),
  }),
);

/**
 * Workstream A7 — the closed loop. One row per measured consequence of a
 * next-best-action decision: outcome kind, evidence-derived reward signals
 * (closed REWARD_SIGNAL_KINDS vocabulary from the contracts package — the
 * banned proxies are unrepresentable there), and the policy identity that
 * made the selection. decision_id is nullable for sessions predating
 * decision rows — truthfully unknown, never fabricated.
 */
export const adaptivePolicyOutcomes = pgTable(
  "adaptive_policy_outcomes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    decisionId: uuid("decision_id"),
    observedAt: timestamp("observed_at").notNull().defaultNow(),
    /** OUTCOME_KINDS literal (contracts package). */
    outcomeKind: text("outcome_kind").notNull(),
    /** RewardSignal[] — kind from REWARD_SIGNAL_KINDS, value in [-1, 1]. */
    rewardSignals: jsonb("reward_signals").notNull().default([]),
    /** Evidence summary substantiating the signals (graded counts, skills). */
    evidence: jsonb("evidence").notNull().default({}),
    policyVersion: text("policy_version").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerIdx: index("adaptive_policy_outcomes_learner_idx").on(t.learnerId, t.observedAt),
    decisionIdx: index("adaptive_policy_outcomes_decision_idx").on(t.decisionId),
    sessionIdx: index("adaptive_policy_outcomes_session_idx").on(t.lessonSessionId),
  }),
);
