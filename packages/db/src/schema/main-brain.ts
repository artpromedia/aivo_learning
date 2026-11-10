/**
 * Main Brain closed loop (ADR 0011) — canonical persistence for continuous
 * monitoring, durable eventing, corroboration, notifications, read models,
 * and model-calibration gates.
 *
 * Ownership map (ADR 0011 §2):
 *   - Findings (progress / plateau / regression / access-barrier / gap):
 *     `main_brain_findings` — the ONE versioned finding model. Regression
 *     rows in `causal_analyses` remain a brain-svc detail; findings are the
 *     product-facing record.
 *   - Durable domain events out of services/*: `adaptive_event_outbox` —
 *     written in the same transaction as the state change, drained by a
 *     fleet-safe worker with bounded retry + dead-letter. No state-changing
 *     hop may be fire-and-forget HTTP or bare NATS publish.
 *   - Care-team observation corroboration: `observation_corroborations` —
 *     replaces the per-replica in-process Map windows.
 *   - Observed-state versions: `learner_observed_state_checkpoints` —
 *     immutable per-learner observed-state snapshots recommendations cite.
 *   - Role-specific tasks & notifications: `notification_tasks` — durable
 *     lifecycle (pending → delivered/failed → read/completed), dedupe,
 *     digest windows, escalation. Delivery failure never erases the task.
 *   - District/school aggregates: `district_adaptive_daily` — materialized
 *     daily posture with generated_at, watermark, and freshness. Aggregate
 *     rows only; child-level drill-down goes through the learner-access
 *     resolver, never through this table.
 *   - Model promotion: `model_scorecards` — a production model flag is valid
 *     only when a passing scorecard exists for the exact artifact + config.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  date,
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

/** Classification vocabulary for learner × subject × skill monitor states. */
export const MAIN_BRAIN_FINDING_TYPES = [
  "insufficient_evidence",
  "not_assessed",
  "progressing",
  "mastered_with_support",
  "mastered_independent",
  "plateau",
  "volatile",
  "access_barrier",
  "prerequisite_gap",
  "sustained_regression",
  "stale_evidence",
  "rebaseline_due",
  /**
   * Cross-domain learning transfer (migration 0388): a learner-scoped,
   * target-verified hypothesis that a source-domain strategy helps a target
   * skill (`@aivo/pedagogy` transfer-hypothesis/v1 in current_state). Never
   * a mastery claim; source evidence ids in evidence_ids, counterevidence
   * trials in conflicts.
   */
  "transfer_hypothesis",
] as const;
export type MainBrainFindingType = (typeof MAIN_BRAIN_FINDING_TYPES)[number];

export const MAIN_BRAIN_FINDING_STATUSES = ["open", "resolved", "superseded", "expired"] as const;
export type MainBrainFindingStatus = (typeof MAIN_BRAIN_FINDING_STATUSES)[number];

export const mainBrainFindings = pgTable(
  "main_brain_findings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    districtId: text("district_id"),
    learnerId: uuid("learner_id").notNull(),
    subjectKey: text("subject_key").notNull(),
    /** Null for subject-level findings (e.g. stale_evidence). */
    skillId: text("skill_id"),
    findingType: text("finding_type").notNull(),
    status: text("status").notNull().default("open"),
    severity: text("severity").notNull().default("info"),
    confidence: real("confidence").notNull().default(0),
    /** insufficient | minimal | adequate | strong. */
    evidenceSufficiency: text("evidence_sufficiency").notNull().default("insufficient"),
    /** Posterior/mastery snapshot at detection. */
    currentState: jsonb("current_state").notNull().default({}),
    priorState: jsonb("prior_state").notNull().default({}),
    /** The full trend series used for the finding (never truncated). */
    trend: jsonb("trend").notNull().default({}),
    /** Evidence/observation ids the finding cites. */
    evidenceIds: jsonb("evidence_ids").notNull().default([]),
    /** Conflicting evidence — retained, never hidden. */
    conflicts: jsonb("conflicts").notNull().default([]),
    /**
     * Possible contributing factors. Correlation only — the explanation
     * layer must never phrase these as causes.
     */
    contributingFactors: jsonb("contributing_factors").notNull().default([]),
    /** Audience-keyed explanations: learner/parent/teacher/therapist/schoolAdmin/districtAggregate. */
    explanation: jsonb("explanation").notNull().default({}),
    proposedAction: text("proposed_action"),
    requiredAudience: jsonb("required_audience").notNull().default([]),
    iepRelevant: boolean("iep_relevant").notNull().default(false),
    modelVersion: text("model_version").notNull(),
    policyVersion: text("policy_version").notNull(),
    promptVersion: text("prompt_version"),
    dedupKey: text("dedup_key").notNull(),
    windowStart: timestamp("window_start"),
    windowEnd: timestamp("window_end"),
    resolvedAt: timestamp("resolved_at"),
    resolvedReason: text("resolved_reason"),
    supersededBy: uuid("superseded_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_mbf_open_dedup")
      .on(t.learnerId, t.dedupKey)
      .where(sql`${t.status} = 'open'`),
    index("idx_mbf_tenant_school_type").on(t.tenantId, t.schoolId, t.findingType, t.createdAt),
    index("idx_mbf_learner_subject").on(t.learnerId, t.subjectKey, t.createdAt),
    index("idx_mbf_status").on(t.status, t.createdAt),
  ],
);

export const ADAPTIVE_OUTBOX_STATUSES = [
  "pending",
  "delivering",
  "delivered",
  "failed",
  "dead_letter",
] as const;
export type AdaptiveOutboxStatus = (typeof ADAPTIVE_OUTBOX_STATUSES)[number];

/**
 * Transactional outbox for state-changing adaptive events emitted by
 * services/*. Producers insert in the SAME transaction as the state change;
 * the fleet-safe drain worker delivers (authenticated internal HTTP and/or
 * JetStream publish) with bounded retry and dead-letters poison rows.
 */
export const adaptiveEventOutbox = pgTable(
  "adaptive_event_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id"),
    /** e.g. "learning.evidence.committed", "brain.regression.finding". */
    eventType: text("event_type").notNull(),
    aggregateType: text("aggregate_type"),
    aggregateId: text("aggregate_id"),
    payload: jsonb("payload").notNull(),
    /** Producing service ("learning-svc"). */
    sourceService: text("source_service").notNull(),
    /** Delivery target: service audience ("recommendation-svc") or subject. */
    audience: text("audience").notNull(),
    /** Relative target path for HTTP delivery (e.g. "/api/recommendations/candidates"). */
    targetPath: text("target_path"),
    correlationId: text("correlation_id"),
    causationId: text("causation_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(8),
    nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
    lastError: text("last_error"),
    deliveredAt: timestamp("delivered_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_adaptive_outbox_idem").on(t.idempotencyKey),
    index("idx_adaptive_outbox_drain").on(t.status, t.nextAttemptAt),
    index("idx_adaptive_outbox_learner").on(t.learnerId, t.createdAt),
  ],
);

/**
 * Durable care-team corroboration entries (replaces process-local Maps).
 * An observation-derived signal corroborates when >=2 distinct contributor
 * roles report within the window; rows expire by `expiresAt` and are marked
 * consumed when a recommendation cites them.
 */
export const observationCorroborations = pgTable(
  "observation_corroborations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id").notNull(),
    /** Corroboration domain (e.g. "regulation", "sensory", "engagement"). */
    domain: text("domain").notNull(),
    contributorRole: text("contributor_role").notNull(),
    contributorId: uuid("contributor_id"),
    /** Source observation id (event id) — idempotency anchor. */
    observationId: text("observation_id").notNull(),
    metric: text("metric").notNull(),
    summary: text("summary"),
    occurredAt: timestamp("occurred_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    consumedByRecommendationId: uuid("consumed_by_recommendation_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_obs_corr_observation").on(t.learnerId, t.observationId, t.metric),
    index("idx_obs_corr_window").on(t.learnerId, t.domain, t.occurredAt),
  ],
);

/**
 * Immutable observed-state versions. Automatic observed-state movement
 * (skill posteriors, rollups) checkpoints here so recommendations and
 * findings can cite the exact observed state they were computed from —
 * the governed profile remains `learner_adaptive_profiles`.
 */
export const learnerObservedStateCheckpoints = pgTable(
  "learner_observed_state_checkpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    version: integer("version").notNull(),
    /** Record<subjectKey, SubjectRollup> — documented rollup, not a bare mean. */
    subjectRollups: jsonb("subject_rollups").notNull().default({}),
    /** Compact Record<skillId, {p, n, independent, supported, trend, barrier}>. */
    skillStates: jsonb("skill_states").notNull().default({}),
    /** { from, to, evidenceCount } — the evidence range summarized. */
    evidenceWindow: jsonb("evidence_window").notNull().default({}),
    modelVersion: text("model_version").notNull(),
    calibrationVersion: text("calibration_version"),
    /** What produced the checkpoint: lesson_evidence | monitor | rebaseline | migration. */
    trigger: text("trigger").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_observed_state_version").on(t.learnerId, t.version),
    index("idx_observed_state_learner").on(t.learnerId, t.createdAt),
  ],
);

export const NOTIFICATION_TASK_STATUSES = [
  "pending",
  "delivered",
  "failed",
  "read",
  "completed",
  "suppressed",
  "expired",
] as const;
export type NotificationTaskStatus = (typeof NOTIFICATION_TASK_STATUSES)[number];

/**
 * Durable role-specific tasks and notifications. One row per audience
 * member per event; delivery attempts update status but a failure NEVER
 * deletes the row. Dedupe/digest/cooldown are DB-level, not in-process.
 */
export const notificationTasks = pgTable(
  "notification_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    learnerId: uuid("learner_id"),
    audienceUserId: uuid("audience_user_id"),
    audienceRole: text("audience_role").notNull(),
    /** e.g. "recommendation_ready_for_review", "sustained_regression". */
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** { learnerId, subjectKey, findingId, recommendationId, path } deep link. */
    deepLink: jsonb("deep_link").notNull().default({}),
    findingId: uuid("finding_id"),
    recommendationId: uuid("recommendation_id"),
    priority: text("priority").notNull().default("normal"),
    status: text("status").notNull().default("pending"),
    dedupeKey: text("dedupe_key"),
    deliverAfter: timestamp("deliver_after"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    deliveredAt: timestamp("delivered_at"),
    readAt: timestamp("read_at"),
    completedAt: timestamp("completed_at"),
    escalatedAt: timestamp("escalated_at"),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_notification_tasks_dedupe")
      .on(t.dedupeKey)
      .where(sql`${t.dedupeKey} IS NOT NULL AND ${t.status} IN ('pending', 'delivered')`),
    index("idx_notification_tasks_audience").on(t.audienceUserId, t.status, t.createdAt),
    index("idx_notification_tasks_learner").on(t.tenantId, t.learnerId, t.createdAt),
    index("idx_notification_tasks_pending").on(t.status, t.deliverAfter),
  ],
);

/**
 * Materialized daily adaptive-learning posture per tenant × school ×
 * subject. `schoolId` NULL rows are the district-level rollup; district
 * figures MUST reconcile to the school rows for the same window. Counts
 * only — never child-level fields. Unavailable metrics are NULL (rendered
 * "unavailable"), never zero.
 */
export const districtAdaptiveDaily = pgTable(
  "district_adaptive_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    schoolId: uuid("school_id"),
    day: date("day").notNull(),
    subjectKey: text("subject_key").notNull().default("all"),
    learnersTotal: integer("learners_total"),
    learnersWithEvidence: integer("learners_with_evidence"),
    evidenceFresh: integer("evidence_fresh"),
    evidenceStale: integer("evidence_stale"),
    progressing: integer("progressing"),
    plateau: integer("plateau"),
    sustainedRegression: integer("sustained_regression"),
    accessBarrier: integer("access_barrier"),
    prerequisiteGap: integer("prerequisite_gap"),
    independentMastery: integer("independent_mastery"),
    supportedMastery: integer("supported_mastery"),
    supportFading: integer("support_fading"),
    supportRestored: integer("support_restored"),
    recommendationsPending: integer("recommendations_pending"),
    recommendationsApplied: integer("recommendations_applied"),
    recommendationsFailed: integer("recommendations_failed"),
    recommendationsDeclined: integer("recommendations_declined"),
    rebaselineRequests: integer("rebaseline_requests"),
    /** Learners covered by the production KT model. */
    modelCoverage: integer("model_coverage"),
    modelVersion: text("model_version"),
    calibrationVersion: text("calibration_version"),
    policyVersion: text("policy_version"),
    /** Cells suppressed below the privacy threshold render as suppressed. */
    suppressedCells: jsonb("suppressed_cells").notNull().default([]),
    generatedAt: timestamp("generated_at").notNull(),
    sourceWatermark: timestamp("source_watermark"),
    /** fresh | delayed | incomplete. */
    freshness: text("freshness").notNull().default("fresh"),
    incompleteSources: jsonb("incomplete_sources").notNull().default([]),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_dad_school_day")
      .on(t.tenantId, t.schoolId, t.day, t.subjectKey)
      .where(sql`${t.schoolId} IS NOT NULL`),
    uniqueIndex("uq_dad_district_day")
      .on(t.tenantId, t.day, t.subjectKey)
      .where(sql`${t.schoolId} IS NULL`),
    index("idx_dad_tenant_day").on(t.tenantId, t.day),
  ],
);

export const MODEL_SCORECARD_STAGES = [
  "offline",
  "shadow",
  "staging",
  "canary",
  "production",
] as const;
export type ModelScorecardStage = (typeof MODEL_SCORECARD_STAGES)[number];

/**
 * Migration 0249 (CC-10) vocabularies — mirrors of the database CHECKs
 * `model_scorecards_verification_state_ck` / `model_scorecards_data_origin_ck`.
 * `verified` rows are written ONLY by the promotion authority
 * (model-serving-svc binding registration) with every evidence pin filled;
 * every row that predates the authority is `unverified_legacy` — named,
 * visible, and refused by every decision reader.
 */
export const MODEL_SCORECARD_VERIFICATION_STATES = ["verified", "unverified_legacy"] as const;
export type ModelScorecardVerificationState =
  (typeof MODEL_SCORECARD_VERIFICATION_STATES)[number];
export const MODEL_SCORECARD_DATA_ORIGINS = ["real", "synthetic", "mixed"] as const;
export type ModelScorecardDataOrigin = (typeof MODEL_SCORECARD_DATA_ORIGINS)[number];

/**
 * Versioned evaluation scorecards. A model/rule flag may be enabled in a
 * stage only when a `passed` scorecard exists for the EXACT model version +
 * artifact digest + config hash in that stage (Phase 13 promotion gates).
 * Since migration 0249 a decision reader must ALSO require
 * `verificationState = 'verified'` and `dataOrigin = 'real'`: the table is
 * the verified-scorecard ledger of the promotion authority, never a second
 * authority, and a `passed` row alone proves nothing.
 */
export const modelScorecards = pgTable(
  "model_scorecards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** e.g. "mastery-bkt", "mastery-dkt", "regression-rules", "monitor-agent". */
    modelId: text("model_id").notNull(),
    modelVersion: text("model_version").notNull(),
    artifactDigest: text("artifact_digest"),
    configHash: text("config_hash"),
    stage: text("stage").notNull(),
    environment: text("environment"),
    /** Brier, ECE, log loss, AUC, precision/recall, subgroup calibration… */
    metrics: jsonb("metrics").notNull(),
    thresholds: jsonb("thresholds").notNull(),
    passed: boolean("passed").notNull(),
    datasetVersion: text("dataset_version"),
    gitSha: text("git_sha"),
    migrationVersion: text("migration_version"),
    policyVersion: text("policy_version"),
    evaluatedAt: timestamp("evaluated_at").notNull(),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    // ── Migration 0249 (CC-10): evaluation data origin, evidence pins and an
    // explicit verification state. Column names, types and defaults mirror
    // drizzle/0249_model_scorecards_data_origin.sql exactly.
    /** 'real' | 'synthetic' | 'mixed' | null (model_scorecards_data_origin_ck). */
    dataOrigin: text("data_origin"),
    /** Unique per stage (model_scorecards_scorecard_id_stage_uq). */
    scorecardId: text("scorecard_id"),
    scorecardDigest: char("scorecard_digest", { length: 71 }),
    /** Non-empty JSON array of `sha256:<hex>` manifest digests. */
    datasetManifestDigests: jsonb("dataset_manifest_digests"),
    evalSuiteVersion: text("eval_suite_version"),
    evalSuiteDigest: char("eval_suite_digest", { length: 71 }),
    receiptDigest: char("receipt_digest", { length: 71 }),
    codeSha: char("code_sha", { length: 40 }),
    runtimeImageDigest: char("runtime_image_digest", { length: 71 }),
    /** 'verified' | 'unverified_legacy'; a verified row carries every pin. */
    verificationState: varchar("verification_state", { length: 20 })
      .notNull()
      .default("unverified_legacy"),
    verifiedAt: timestamp("verified_at"),
    verifiedBy: text("verified_by"),
  },
  (t) => [
    index("idx_model_scorecards_lookup").on(t.modelId, t.modelVersion, t.stage, t.evaluatedAt),
    index("idx_model_scorecards_verification").on(t.verificationState, t.stage, t.passed),
    uniqueIndex("model_scorecards_scorecard_id_stage_uq")
      .on(t.scorecardId, t.stage)
      .where(sql`${t.scorecardId} IS NOT NULL`),
  ],
);

/** Subject-level rollup shape stored in checkpoints (documented contract). */
export interface SubjectRollup {
  /** Curriculum-weighted mastered fraction over covered standards. */
  weightedMastery: number | null;
  /** Fraction of target standards with any evidence. */
  standardCoverage: number | null;
  /** Count of skills mastered independently. */
  independentMastered: number;
  /** Count of skills mastered with support only. */
  supportedMastered: number;
  /** Count of skills with open prerequisite gaps. */
  prerequisiteGaps: number;
  /** Mean posterior uncertainty across observed skills. */
  meanUncertainty: number | null;
  /** Days since the newest evidence for the subject. */
  evidenceAgeDays: number | null;
  /** Total observations in the window. */
  observations: number;
  /**
   * PUBLISHED curriculum version the standards-weighted fields were
   * computed against (provenance pin). Null when no assigned published
   * version could anchor a standards frame — in which case
   * `weightedMastery`/`standardCoverage` are null too, never invented.
   */
  curriculumVersionId?: string | null;
}

export type MasteryTrend = "rising" | "stable" | "declining" | "volatile";

export interface SkillStateSnapshot {
  p: number;
  n: number;
  independent: number;
  supported: number;
  trend: MasteryTrend;
  barrier: number;
  uncertainty?: number | null;
}
