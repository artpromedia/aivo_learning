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
  bigint,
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
import { curriculumMisconceptions } from "./curriculum.js";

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
     * PRESENTATION-FIELD approval (migration 0386; BD-2 / owner decision
     * H-3): the primary parent may approve a revision's presentation fields
     * (read-aloud, AAC, response method, pacing, sensory) so homeschool
     * families without a school reviewer still get accommodations. A separate
     * axis from `reviewStatus`: it NEVER makes the revision govern placements.
     */
    presentationApprovedBy: uuid("presentation_approved_by"),
    presentationApprovedAt: timestamp("presentation_approved_at"),
    presentationApprovalNote: text("presentation_approval_note"),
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
    // ---- Measurement provenance (migration 0296, four-area Discovery P03).
    // All nullable: NULL = unknown (legacy row) — never inferred from
    // created_at or the placements (the contracts' legacy rule decides).
    /** When the measured evidence was collected; never refreshed by a synthesis, recommendation or acknowledgement. */
    assessedAt: timestamp("assessed_at"),
    /** When the measuring baseline run started. */
    assessmentStartedAt: timestamp("assessment_started_at"),
    /** Baseline revisions: the adaptive_baseline_sessions row this revision was finalized from (unique). */
    sourceBaselineSessionId: uuid("source_baseline_session_id"),
    /** Synthesis / recommendation revisions: the baseline revision whose placements they carry. */
    measuredFromRevisionId: uuid("measured_from_revision_id"),
    /**
     * Four-area coverage the baseline measured — `DiscoveryBundleCoverage`
     * (@aivo/aivo-intelligence-contracts; area keys = exactly math, ela, speech,
     * sel in order, CHECKed by migration 0296).
     * NULL = legacy row, never `{}`.
     */
    discoveryCoverage: jsonb("discovery_coverage"),
    /** Measurement kernel / estimator that produced the placements. */
    estimatorVersion: text("estimator_version"),
    /**
     * Kernel, estimator, sufficiency and bank lineage of the measurement
     * (server-side only: on no wire — the raw review surfaces, which send the
     * rest of the row, drop it through assessment-svc `rawRevisionWire`).
     */
    measurementLineage: jsonb("measurement_lineage"),
    // ---- Governed Speech / SEL sections (migration 0300, four-area Discovery
    // Speech/SEL producer). Both nullable: NULL = no governed section produced
    // (no completed speech assessment / no SEL evidence) — never a fabricated
    // strength, skill, level, score, grade or diagnosis (contract §1.6, §2.3).
    // The 1.0 adult-reported synthesis stays on `synthesisProfile` and is never
    // relabelled as a Speech/SEL result (contract §9 Q16).
    /**
     * Governed MEASURED Speech section — the contracts `CommunicationProfile`
     * (measure kind external_assessment; descriptive dimension levels; NO
     * academic key). Built from the learner's latest completed governed speech
     * therapist_assessment. Object shape CHECKed by migration 0300; the full
     * shape is the writer's contracts zod schema.
     */
    speechProfile: jsonb("speech_profile"),
    /**
     * Governed SEL section — the contracts `SelProfile`: strengths / skills
     * from STRUCTURED adult observations (therapist behavioral), supports from
     * regulation strategies / recommended accommodations, and the UNSCORED
     * per-skill learner task counts (never a score). Object shape CHECKed by
     * migration 0300; the full shape is the writer's contracts zod schema.
     */
    selProfile: jsonb("sel_profile"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerVersionIdx: index("learner_adaptive_profiles_learner_idx").on(
      t.learnerId,
      t.profileVersion,
    ),
    tenantIdx: index("learner_adaptive_profiles_tenant_idx").on(t.tenantId, t.createdAt),
    /** Created by migration 0176, declared here since 0296: one row per (learner, version). */
    uqLearnerVersion: uniqueIndex("uq_learner_adaptive_profiles_version").on(
      t.learnerId,
      t.profileVersion,
    ),
    /** One revision per baseline session (replay idempotency, migration 0296). */
    uqBaselineSession: uniqueIndex("uq_lap_baseline_session")
      .on(t.sourceBaselineSessionId)
      .where(sql`"source_baseline_session_id" IS NOT NULL`),
    /** The governing-revision read: newest APPROVED revision per learner (migration 0296). */
    governingIdx: index("learner_adaptive_profiles_governing_idx")
      .on(t.learnerId, t.profileVersion.desc())
      .where(sql`"review_status" = 'approved'`),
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
    /** Governing profile version that shaped the plan. NULL = no approved
     * revision existed (migration 0380 — previously a fabricated default 1). */
    profileVersion: integer("profile_version"),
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
    /**
     * Devin mission WS1 (migration 0306): the LessonInstructionContract
     * (@aivo/pedagogy) built BEFORE content selection, its digest, and the
     * conformance verdicts of the content actually served against it.
     * Nullable = legacy plan written before the contract existed.
     */
    instructionContract: jsonb("instruction_contract"),
    contractDigest: varchar("contract_digest", { length: 80 }),
    contractConformance: jsonb("contract_conformance"),
    /** abc-design §C (migration 0318): the `foundation-plan@v1` rule output —
     *  per-prerequisite session estimates + mastery exit criteria, district
     *  policy version pinned. Nullable = plan written before the rule ran. */
    foundationPlan: jsonb("foundation_plan"),
    /** Profile Visibility & Recap pack (migration 0332): `support-requirements/1`
     *  and `support-readiness/1` for this serve. Nullable = not evaluated. */
    supportRequirements: jsonb("support_requirements"),
    supportReadiness: jsonb("support_readiness"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (t) => ({
    sessionIdx: index("adaptive_lesson_plans_session_idx").on(t.lessonSessionId),
    learnerIdx: index("adaptive_lesson_plans_learner_idx").on(t.learnerId, t.createdAt),
  }),
);

/**
 * Decision record of every required-support readiness evaluation at a safe
 * boundary (migration 0335). A `support_unavailable` refusal at prepare has
 * no lesson session, so this row is the only durable trace that the learner
 * was turned away for an access reason. Access/system facts only — never
 * learning evidence.
 */
export const lessonSupportDecisions = pgTable(
  "lesson_support_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** Null for a prepare refusal (no session was created). */
    lessonSessionId: uuid("lesson_session_id"),
    tutorSlug: varchar("tutor_slug", { length: 40 }).notNull(),
    subjectKey: varchar("subject_key", { length: 60 }),
    /** prepare | resume | reconcile */
    boundary: text("boundary").notNull(),
    /** support-readiness/1 status. */
    status: text("status").notNull(),
    requiredKeys: jsonb("required_keys").notNull().default([]),
    unavailableKeys: jsonb("unavailable_keys").notNull().default([]),
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    recoveryActions: jsonb("recovery_actions").notNull().default([]),
    profileStatus: varchar("profile_status", { length: 40 }).notNull(),
    profileRevisionId: uuid("profile_revision_id"),
    supportsRevision: integer("supports_revision"),
    readinessVersion: varchar("readiness_version", { length: 40 }).notNull(),
    policyVersion: varchar("policy_version", { length: 60 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    learnerIdx: index("lesson_support_decisions_learner_idx").on(t.learnerId, t.tenantId, t.tutorSlug, t.createdAt),
    sessionIdx: index("lesson_support_decisions_session_idx").on(t.lessonSessionId),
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
    /**
     * brain_states.state_seq read with the brain row (migration 0380). The
     * reviewed `brain_version` does not move when brain-svc's inbox applies a
     * command (scaffold/mastery folds, approved effects, grade changes);
     * state_seq does, so this pin shows which applied commands the plan saw.
     */
    brainStateSeq: bigint("brain_state_seq", { mode: "number" }),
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

/**
 * Day-One Workstream 4 — the learner-specific misconception hypothesis
 * lifecycle (subject-brain-svc). Curriculum vocabulary
 * (`curriculum_misconceptions`) names what a misconception LOOKS like;
 * this table is the per-learner, evidence-bound HYPOTHESIS lifecycle around
 * one of those ids — never a diagnosis. Mirrors the shape of
 * `LearnerMisconceptionHypothesis` in `@aivo/aivo-intelligence-contracts`
 * (V1.4 additive), snake_case, house conventions:
 *   - mutable current-state row (like `learner_skill_mastery`), NOT an
 *     append-only log — the unique identity tuple is reused across the
 *     whole lifecycle (including resolved -> recurring) so history lives in
 *     the companion event/evidence tables, not in duplicate identity rows.
 *   - evidence is referenced by jsonb array of ids (mainBrainFindings /
 *     adaptiveExplainabilityEvents convention), not a link table; the raw
 *     evidence points themselves are the append-only
 *     `learner_misconception_evidence` log below.
 *   - AIVO-P1-11: version pins (`observedStateVersion`) are nullable and
 *     never fabricated.
 *   - `confidence` is honest: null until a real calibration model exists
 *     (no calibrationVersion is registered by this workstream), never a
 *     fabricated number.
 */
export const LEARNER_MISCONCEPTION_HYPOTHESIS_STATUSES = [
  "considered",
  "suspected",
  "supported-by-evidence",
  "refuted",
  "remediation-active",
  "resolved",
  "recurring",
] as const;
export type LearnerMisconceptionHypothesisStatus =
  (typeof LEARNER_MISCONCEPTION_HYPOTHESIS_STATUSES)[number];

/** Independence/strength signal a detector attaches to one evidence point. */
export const MISCONCEPTION_EVIDENCE_SPECIFICITIES = ["low", "medium", "high"] as const;
export type MisconceptionEvidenceSpecificity =
  (typeof MISCONCEPTION_EVIDENCE_SPECIFICITIES)[number];

export const learnerMisconceptionHypotheses = pgTable(
  "learner_misconception_hypotheses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    subjectId: text("subject_id").notNull(),
    skillId: text("skill_id").notNull(),
    /** StandardRef[] ({framework, code}) — @aivo/aivo-intelligence-contracts shape. */
    standardRefs: jsonb("standard_refs").notNull().default([]),
    /** Canonical id from curriculum_misconceptions — never invented. */
    misconceptionId: varchar("misconception_id", { length: 128 })
      .notNull()
      .references(() => curriculumMisconceptions.id),
    /** LEARNER_MISCONCEPTION_HYPOTHESIS_STATUSES member. */
    status: varchar("status", { length: 30 }).notNull().default("considered"),
    /** Calibrated P(learner holds this misconception). NULL = honestly uncalibrated. */
    confidence: real("confidence"),
    calibrationVersion: text("calibration_version"),
    /** Evidence record ids FOR the hypothesis (barrier events never qualify). */
    supportingEvidenceIds: jsonb("supporting_evidence_ids").notNull().default([]),
    /** Evidence record ids AGAINST the hypothesis. */
    contradictingEvidenceIds: jsonb("contradicting_evidence_ids").notNull().default([]),
    firstObservedAt: timestamp("first_observed_at").notNull().defaultNow(),
    lastObservedAt: timestamp("last_observed_at").notNull().defaultNow(),
    /** Distinct detector versions that contributed, e.g. "distractor-pattern/1". */
    detectorVersions: jsonb("detector_versions").notNull().default([]),
    /** Stable machine reason codes from the detectors; human copy is derived. */
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    /** Recipe pinned for (or running as) remediation; null before selection. */
    remediationRecipeId: text("remediation_recipe_id"),
    remediationVersion: text("remediation_version"),
    /** Delayed-verification due date; resolution is structurally impossible before this. */
    verificationDueAt: timestamp("verification_due_at"),
    /** Evidence ids of the delayed verification that resolved the hypothesis. */
    resolutionEvidenceIds: jsonb("resolution_evidence_ids").notNull().default([]),
    resolvedAt: timestamp("resolved_at"),
    /** AIVO-P1-11: nullable, never fabricated observed-state checkpoint pin. */
    observedStateVersion: integer("observed_state_version"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    /** Active-hypothesis identity: one row per (tenant, learner, misconception, skill). */
    identityUq: uniqueIndex("uq_learner_misconception_hypothesis_identity").on(
      t.tenantId,
      t.learnerId,
      t.misconceptionId,
      t.skillId,
    ),
    learnerStatusIdx: index("idx_learner_misconception_hypotheses_learner").on(
      t.tenantId,
      t.learnerId,
      t.status,
    ),
    misconceptionIdx: index("idx_learner_misconception_hypotheses_misconception").on(
      t.misconceptionId,
    ),
  }),
);

/**
 * Append-only raw evidence log feeding the hypothesis lifecycle. Every
 * detector report is recorded here — including access-barrier-flagged and
 * contradicting reports — so the full audit trail survives even though
 * barrier evidence is structurally excluded from ever supporting a
 * hypothesis (`acceptedAsEvidence = false`, never added to the hypothesis's
 * evidence-id arrays).
 */
export const learnerMisconceptionEvidence = pgTable(
  "learner_misconception_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    hypothesisId: uuid("hypothesis_id")
      .notNull()
      .references(() => learnerMisconceptionHypotheses.id, { onDelete: "cascade" }),
    misconceptionId: varchar("misconception_id", { length: 128 }).notNull(),
    skillId: text("skill_id").notNull(),
    /** Caller/detector-supplied correlation id (idempotency + evidence chain). */
    evidenceId: text("evidence_id").notNull(),
    /** Session/source grouping key — independence is measured across these. */
    sessionId: text("session_id"),
    sourceService: text("source_service"),
    reasonCode: text("reason_code"),
    detectorVersion: text("detector_version"),
    /** MISCONCEPTION_EVIDENCE_SPECIFICITIES member. */
    specificity: varchar("specificity", { length: 16 }).notNull().default("low"),
    isContradiction: boolean("is_contradiction").notNull().default(false),
    isAccessBarrier: boolean("is_access_barrier").notNull().default(false),
    /** False for access-barrier rows: recorded for audit, never influential. */
    acceptedAsEvidence: boolean("accepted_as_evidence").notNull().default(true),
    observedAt: timestamp("observed_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    /** Idempotency: the same detector evidence id reported twice is a no-op. */
    dedupUq: uniqueIndex("uq_learner_misconception_evidence_dedup").on(
      t.hypothesisId,
      t.evidenceId,
    ),
    hypothesisIdx: index("idx_learner_misconception_evidence_hypothesis").on(
      t.hypothesisId,
      t.observedAt,
    ),
    learnerIdx: index("idx_learner_misconception_evidence_learner").on(
      t.tenantId,
      t.learnerId,
      t.createdAt,
    ),
  }),
);

/**
 * Append-only transition audit log — one row per status change the
 * lifecycle engine makes (including the initial `considered` creation,
 * `fromStatus` null). This is the "audit/event record" the transition
 * engine appends per house convention for the adaptive schema family; it is
 * a dedicated audit log rather than a new entry in `adaptive_event_outbox`
 * because no cross-service delivery consumer is defined yet for this event
 * type (the outbox's job is authenticated delivery to a named audience —
 * inventing one here would be a fabricated destination, not a real
 * integration). Extend into `adaptive_event_outbox` when a real consumer
 * (e.g. recommendation-svc, a care-team queue) is wired.
 */
export const learnerMisconceptionHypothesisEvents = pgTable(
  "learner_misconception_hypothesis_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    hypothesisId: uuid("hypothesis_id")
      .notNull()
      .references(() => learnerMisconceptionHypotheses.id, { onDelete: "cascade" }),
    /** Null for the creation event. */
    fromStatus: varchar("from_status", { length: 30 }),
    toStatus: varchar("to_status", { length: 30 }).notNull(),
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    /** Evidence id(s) that drove this specific transition. */
    evidenceIds: jsonb("evidence_ids").notNull().default([]),
    detectorVersion: text("detector_version"),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    hypothesisIdx: index("idx_learner_misconception_hyp_events_hypothesis").on(
      t.hypothesisId,
      t.occurredAt,
    ),
    learnerIdx: index("idx_learner_misconception_hyp_events_learner").on(
      t.tenantId,
      t.learnerId,
      t.occurredAt,
    ),
  }),
);
