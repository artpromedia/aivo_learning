/**
 * Shadow model estimates — the provenance ledger shared by `aivo-kt` (CC-32)
 * and `aivo-policy` (CC-33).
 *
 * Truth rules (docs/aivo-model-program/KT_RUNBOOK.md,
 * KT_POLICY_DATA_CONTRACT.md):
 *   * Shadow-only models PROPOSE. mastery-svc (BKT/DKT) remains the only
 *     writer of `learner_skill_mastery`; brain-svc the only writer of
 *     `brain_states`. A row here is a VERSIONED PROVENANCE RECORD the
 *     deterministic owner received and may ignore — never mastery, never a
 *     decision.
 *   * Every row pins the model (id, version, kind), the artifact + bundle
 *     digests, the feature-schema and skill-graph versions, the training
 *     release (id, manifest digest, receipt digest), the content-addressed
 *     input window hash and the prediction timestamp (`windowUntil` — every
 *     window event is strictly before it), the stage (`offline | shadow`;
 *     a traffic stage is unrepresentable), `servedBy` (always
 *     `deterministic`) and the OWNER's disposition.
 *   * The replay key (learner, skill, artifact digest, window hash) is
 *     UNIQUE: the same window under the same artifact is one row.
 *   * Facts are immutable in place: the migration's append-only trigger
 *     admits only `withdrawnAt` / `withdrawnReason` (rollback / retraining
 *     lineage); DELETE is admitted for deletion lineage (learner erasure).
 *   * The migration's `shadow_model_version_guard` trigger refuses, at the
 *     database, any canonical mastery row attributed to a shadow model.
 *
 * Mirrors migration 0257_shadow_model_estimates.sql (CC-32 section).
 */
import {
  char,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/** Closed model ids a shadow estimate may name. */
export const SHADOW_MODEL_IDS = ["aivo-kt", "aivo-policy"] as const;
export type ShadowModelId = (typeof SHADOW_MODEL_IDS)[number];

/** Closed estimate kinds (aivo-kt → mastery_estimate; aivo-policy → action_ranking). */
export const SHADOW_ESTIMATE_KINDS = ["mastery_estimate", "action_ranking"] as const;
export type ShadowEstimateKind = (typeof SHADOW_ESTIMATE_KINDS)[number];

/** offline | shadow — a traffic stage is structurally absent. */
export const SHADOW_MODEL_STAGES = ["offline", "shadow"] as const;
export type ShadowModelStage = (typeof SHADOW_MODEL_STAGES)[number];

/** The owner's decision about a record; `ignored` is the only value today. */
export const SHADOW_OWNER_DISPOSITIONS = ["ignored", "compared", "recorded"] as const;
export type ShadowOwnerDisposition = (typeof SHADOW_OWNER_DISPOSITIONS)[number];

/** estimated | abstained | error — mirrored from aivo_ml.kt.shadow.OUTCOMES. */
export const SHADOW_ESTIMATE_OUTCOMES = ["estimated", "abstained", "error"] as const;
export type ShadowEstimateOutcome = (typeof SHADOW_ESTIMATE_OUTCOMES)[number];

/** What the learner actually receives: always the deterministic owner. */
export const SHADOW_SERVED_BY = "deterministic" as const;

/**
 * One row per shadow-model estimate the deterministic owner adjudicated.
 * No column here feeds `learner_skill_mastery` or `brain_states`.
 */
export const shadowModelEstimates = pgTable(
  "shadow_model_estimates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    skillId: text("skill_id").notNull(),
    subject: text("subject"),
    /** aivo-kt | aivo-policy (CHECK in the migration). */
    modelId: varchar("model_id", { length: 32 }).notNull(),
    modelVersion: varchar("model_version", { length: 64 }).notNull(),
    modelKind: varchar("model_kind", { length: 32 }),
    /** sha256:<hex> over the weights (CHECK in the migration). */
    artifactDigest: char("artifact_digest", { length: 71 }).notNull(),
    bundleDigest: char("bundle_digest", { length: 71 }),
    featureSchemaVersion: varchar("feature_schema_version", { length: 64 }).notNull(),
    skillGraphVersion: text("skill_graph_version").notNull(),
    trainingReleaseId: varchar("training_release_id", { length: 200 }),
    trainingReleaseManifestDigest: char("training_release_manifest_digest", { length: 71 }),
    trainingReceiptDigest: char("training_receipt_digest", { length: 71 }),
    /** mastery_estimate | action_ranking (CHECK in the migration). */
    estimateKind: varchar("estimate_kind", { length: 32 }).notNull().default("mastery_estimate"),
    /** Opaque reference the owner minted for the window — never a learner id. */
    windowRef: varchar("window_ref", { length: 80 }),
    /** sha256:<hex> over the owner-built, minimized input window. */
    inputWindowHash: char("input_window_hash", { length: 71 }).notNull(),
    windowEventCount: integer("window_event_count").notNull().default(0),
    querySkillHistoryCount: integer("query_skill_history_count"),
    predictionIndex: integer("prediction_index"),
    /** The prediction timestamp: every window event is strictly before it. */
    windowUntil: timestamp("window_until").notNull(),
    estimateP: doublePrecision("estimate_p"),
    uncertainty: doublePrecision("uncertainty"),
    /** Numbers, codes and digests only (content guard in the migration). */
    estimate: jsonb("estimate").notNull().default({}),
    /** offline | shadow (CHECK in the migration). */
    stage: varchar("stage", { length: 16 }).notNull(),
    /** Always 'deterministic' (CHECK in the migration). */
    servedBy: varchar("served_by", { length: 16 }).notNull().default(SHADOW_SERVED_BY),
    /** ignored | compared | recorded — the owner's decision. */
    ownerDisposition: varchar("owner_disposition", { length: 16 }).notNull(),
    /** The owner's current posterior next to the estimate (numbers only). */
    comparison: jsonb("comparison").notNull().default({}),
    provenance: jsonb("provenance").notNull().default({}),
    /** Closed reason codes (aivo_ml.kt.shadow.REASON_CODES). */
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    /** estimated | abstained | error (CHECK in the migration). */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    producedAt: timestamp("produced_at").notNull(),
    recordedAt: timestamp("recorded_at").notNull().defaultNow(),
    /** Rollback / retraining lineage: set together, never cleared. */
    withdrawnAt: timestamp("withdrawn_at"),
    withdrawnReason: varchar("withdrawn_reason", { length: 64 }),
  },
  (t) => [
    uniqueIndex("uq_shadow_model_estimate_replay").on(
      t.learnerId,
      t.skillId,
      t.artifactDigest,
      t.inputWindowHash,
    ),
    index("shadow_model_estimates_learner_idx").on(t.learnerId, t.recordedAt),
    index("shadow_model_estimates_tenant_idx").on(t.tenantId, t.recordedAt),
    index("shadow_model_estimates_artifact_idx").on(t.modelId, t.artifactDigest, t.withdrawnAt),
  ],
);

export type ShadowModelEstimate = typeof shadowModelEstimates.$inferSelect;
export type NewShadowModelEstimate = typeof shadowModelEstimates.$inferInsert;
