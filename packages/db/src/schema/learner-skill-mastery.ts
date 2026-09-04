import { pgTable, uuid, text, doublePrecision, integer, jsonb, boolean, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * Per-skill knowledge-tracing state, owned by mastery-svc (the local BKT/DKT model).
 *
 * Replaces the per-subject float dict on `brain_states.mastery_levels` as the system of
 * record for "what the learner knows": one row per (learner, skill) with the model's
 * mastery probability `p`, its logit `theta` (which feeds @aivo/scoring deliveryLevelFromTheta),
 * a rolling trend, and the model version that produced it. The brain-state subject dict is kept
 * as a derived read-through aggregate for back-compat.
 */
export const learnerSkillMastery = pgTable(
  "learner_skill_mastery",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id").notNull(),
    // Nullable: mastery-svc may observe before a tenant is resolved; callers pass it when known.
    tenantId: uuid("tenant_id"),
    skillId: text("skill_id").notNull(),
    subject: text("subject").notNull(),
    /** P(skill mastered), 0..1 — the BKT posterior. */
    pMastery: doublePrecision("p_mastery").notNull().default(0),
    /** logit(pMastery) — the ability estimate placement consumes. */
    theta: doublePrecision("theta").notNull().default(0),
    /** Cold-start prior used when the skill was first seen (for explainability). */
    pInit: doublePrecision("p_init").notNull().default(0),
    nObs: integer("n_obs").notNull().default(0),
    /** Observations produced without scaffolds/supports (Phase 4). */
    independentObs: integer("independent_obs").notNull().default(0),
    /** Observations produced with supports in force. */
    supportedObs: integer("supported_obs").notNull().default(0),
    /** Access-barrier-classified observations — never counted as ability. */
    accessBarrierCount: integer("access_barrier_count").notNull().default(0),
    lastIndependentAt: timestamp("last_independent_at"),
    lastSupportedAt: timestamp("last_supported_at"),
    // GL-A6-4: when ANY evidence (graded answer or barrier) last arrived —
    // the staleness anchor; updatedAt also moves on non-evidence writes.
    lastEvidenceAt: timestamp("last_evidence_at"),
    /** Posterior credible-interval width (0..1); null = model doesn't report it. */
    uncertainty: doublePrecision("uncertainty"),
    /** Derived: sustained independent success at mastery threshold. */
    masteredIndependently: boolean("mastered_independently").notNull().default(false),
    /** Derived: mastery demonstrated only with supports in force. */
    masteredWithSupport: boolean("mastered_with_support").notNull().default(false),
    /** rising | stable | declining over the last-N posteriors. */
    lastTrend: text("last_trend").notNull().default("stable"),
    recentP: jsonb("recent_p").notNull().default([]),
    modelVersion: text("model_version").notNull().default("bkt-v1"),
    calibrationVersion: text("calibration_version"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_learner_skill_mastery").on(t.learnerId, t.skillId),
    index("idx_lsm_learner").on(t.learnerId),
  ],
);

/**
 * Forgetting-aware memory state (Day-One Workstream 3) — a 1:1 MEMORY
 * companion of `learner_skill_mastery`, NOT a second mastery store: ability
 * (p_mastery/theta) and evidence tallies stay on the mastery row; this row
 * carries only the retention constructs (stability, spacing, retention
 * status, probe ledger counters). Honest nulls: a NULL estimate means "no
 * defensible estimate", never a default. Written exclusively by mastery-svc
 * (SQLAlchemy twin: services/mastery-svc/src/mastery_svc/models/tables.py
 * LearnerSkillMemory); delayed-probe idempotency rides the existing
 * `mastery_observations.event_id` unique key.
 */
export const learnerSkillMemory = pgTable(
  "learner_skill_memory",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id").notNull(),
    tenantId: uuid("tenant_id"),
    skillId: text("skill_id").notNull(),
    subject: text("subject").notNull(),
    /** unverified | fragile | scheduled | retained | lapsed | insufficient-evidence */
    retentionStatus: text("retention_status").notNull().default("unverified"),
    memoryStabilityDays: doublePrecision("memory_stability_days"),
    forgettingRate: doublePrecision("forgetting_rate"),
    reviewIntervalDays: doublePrecision("review_interval_days"),
    nextReviewAt: timestamp("next_review_at"),
    reviewPriority: doublePrecision("review_priority"),
    lastIndependentRetrievalAt: timestamp("last_independent_retrieval_at"),
    lastSupportedRetrievalAt: timestamp("last_supported_retrieval_at"),
    lastDelayedProbeAt: timestamp("last_delayed_probe_at"),
    lastExposureAt: timestamp("last_exposure_at"),
    probeVerifiedCount: integer("probe_verified_count").notNull().default(0),
    probeLapseCount: integer("probe_lapse_count").notNull().default(0),
    verifiedSinceLapse: integer("verified_since_lapse").notNull().default(0),
    modelVersion: text("model_version").notNull().default("deterministic-curve-v1"),
    calibrationVersion: text("calibration_version"),
    policyVersion: text("policy_version").notNull().default("mastery-retention-v1"),
    observedStateVersion: integer("observed_state_version").notNull().default(0),
    computedAt: timestamp("computed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_learner_skill_memory").on(t.learnerId, t.skillId),
    index("idx_lsmem_learner").on(t.learnerId),
    index("idx_lsmem_tenant_review").on(t.tenantId, t.nextReviewAt),
  ],
);

/**
 * Append-only graded-answer log. Two jobs: (1) idempotency — `eventId` is unique so an
 * at-least-once sender replaying an observation is a no-op; (2) the interaction history a
 * future DKT model trains on (skill + correctness + coarse latency, no PII).
 */
export const masteryObservations = pgTable(
  "mastery_observations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    learnerId: uuid("learner_id").notNull(),
    tenantId: uuid("tenant_id"),
    skillId: text("skill_id").notNull(),
    subject: text("subject"),
    correct: boolean("correct").notNull(),
    difficulty: text("difficulty"),
    latencyMs: integer("latency_ms"),
    source: text("source"),
    /** True when supports/scaffolds were in force for this answer. */
    supported: boolean("supported").notNull().default(false),
    /** Scaffold rung (0..3) in force when the answer was produced. */
    supportLevel: integer("support_level"),
    /** Prompt-hierarchy level actually delivered, when known. */
    promptLevel: integer("prompt_level"),
    hintsUsed: integer("hints_used"),
    modality: text("modality"),
    inputMode: text("input_mode"),
    /** Access-barrier classification — this answer must not lower ability. */
    accessBarrier: boolean("access_barrier").notNull().default(false),
    eventId: text("event_id").unique(),
    modelVersion: text("model_version"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("idx_mobs_learner").on(t.learnerId)],
);
