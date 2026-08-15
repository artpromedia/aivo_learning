/**
 * Model Training Operationalization — durable training-data governance,
 * base-model registry and campaign domain (Phases 2–4).
 *
 * Truth rules (docs/aivo-model-program/DATA_RIGHTS_PLAN.md):
 *   * A training source's eligibility is EVIDENCE, never inference: class,
 *     frozen license snapshot, agreement/attestation references, and a dated
 *     human training-use grant. Absence of any piece is a blocker.
 *   * Synchronized curriculum is NOT training data. A synchronized source
 *     may appear here only via an explicit grant row referencing the
 *     negotiated agreement — the sync pipeline itself writes nothing here.
 *   * Manifest versions, shards and reports are content-addressed and
 *     IMMUTABLE (insert-only; corrections are new versions). Approval is a
 *     dated human decision naming exactly what the approver saw.
 *   * Revocation tombstones a source for all FUTURE manifests and flags the
 *     past ones; the flag propagates into promotion decisions.
 *   * Campaign state transitions follow the closed machine in
 *     @aivo/aivo-intelligence-contracts (TRAINING_CAMPAIGN_TRANSITIONS);
 *     the owning service refuses anything else. Training never runs inside
 *     an API service process — runners claim QUEUED campaigns over the API.
 *
 * Mirrors migration 0214_model_training_governance.sql.
 */
import {
  bigint,
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users.js";
import { curriculumSources } from "./curriculum-alignment.js";

/**
 * One row per body of text/events considered for training. `sourceClass`
 * decides which evidence is mandatory (validated in the owning service):
 * synchronized_curriculum | repository_owned | open_license |
 * commercial_grant | learner_interaction | synthetic.
 */
export const trainingSources = pgTable(
  "training_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable machine key, e.g. "repo:instructional-seeds". */
    sourceKey: varchar("source_key", { length: 64 }).notNull(),
    sourceClass: varchar("source_class", { length: 32 }).notNull(),
    title: text("title").notNull(),
    rightsHolder: text("rights_holder").notNull(),
    /** SPDX-ish identifier; validated against the training allowlist. */
    licenseIdentifier: varchar("license_identifier", { length: 64 }).notNull(),
    /** Frozen evidence: identifier, url, retrievedAt, textSha256, … */
    licenseSnapshot: jsonb("license_snapshot").notNull(),
    /** Required for commercial_grant / synchronized_curriculum classes. */
    agreementReference: varchar("agreement_reference", { length: 255 }),
    /** Where the content actually lives / came from (repo path+sha, DOI, URL). */
    provenance: jsonb("provenance").notNull(),
    /** Set ONLY for synchronized_curriculum: the authority source row. */
    curriculumSourceId: uuid("curriculum_source_id").references(() => curriculumSources.id),
    /** real | synthetic — what the text IS, per invariant 19. */
    dataOrigin: varchar("data_origin", { length: 16 }).notNull(),
    tombstoned: boolean("tombstoned").notNull().default(false),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("training_sources_source_key_uq").on(t.sourceKey),
    index("training_sources_class_idx").on(t.sourceClass, t.tombstoned),
  ],
);

/**
 * A dated human decision that a source may feed training, with scope.
 * Automation may never insert here (enforced by route auth in the owning
 * service). Revocation of the GRANT is recorded in place; revocation of the
 * SOURCE lives in training_source_revocations.
 */
export const trainingUseGrants = pgTable(
  "training_use_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => trainingSources.id, { onDelete: "cascade" }),
    /** {"familyMembers":[…],"uses":["pretrain","sft",…]} */
    scope: jsonb("scope").notNull(),
    /** The document this grant rests on (agreement id, attestation id). */
    evidenceReference: varchar("evidence_reference", { length: 255 }).notNull(),
    grantedBy: uuid("granted_by")
      .notNull()
      .references(() => users.id),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    expiresOn: date("expires_on"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id),
    revokeReason: text("revoke_reason"),
  },
  (t) => [index("training_use_grants_source_idx").on(t.sourceId, t.revokedAt)],
);

/**
 * A content-addressed dataset manifest version. Insert-only after `built`:
 * status may progress (draft→built→approved/rejected→superseded) but the
 * digest, shard set and source set are frozen at build.
 */
export const trainingDatasetManifests = pgTable(
  "training_dataset_manifests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    datasetName: varchar("dataset_name", { length: 64 }).notNull(),
    version: integer("version").notNull(),
    /** sha256:<hex> over the canonical manifest document; set at build. */
    manifestDigest: char("manifest_digest", { length: 71 }),
    /** real | synthetic | mixed — derived from sources, never asserted. */
    dataOrigin: varchar("data_origin", { length: 16 }).notNull(),
    /** draft | built | approved | rejected | superseded */
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    /** Where the shard files live (bucket/prefix); content-addressed keys. */
    storageUri: text("storage_uri"),
    /** Statistics frozen at build (documents, tokens, per-source counts). */
    stats: jsonb("stats"),
    containsRevokedSource: boolean("contains_revoked_source").notNull().default(false),
    builtAt: timestamp("built_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("training_dataset_manifests_name_version_uq").on(t.datasetName, t.version),
    index("training_dataset_manifests_status_idx").on(t.status),
  ],
);

/** Which sources a manifest version draws on, with the FROZEN license
 * snapshot and mixing weight as of build time. */
export const trainingDatasetManifestSources = pgTable(
  "training_dataset_manifest_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manifestId: uuid("manifest_id")
      .notNull()
      .references(() => trainingDatasetManifests.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => trainingSources.id),
    /** Sampling weight in the mixture; NULL = natural proportion. */
    weight: numeric("weight", { precision: 8, scale: 5 }),
    documentCount: bigint("document_count", { mode: "number" }),
    tokenCount: bigint("token_count", { mode: "number" }),
    /** License snapshot copied (not referenced) at build time. */
    licenseSnapshot: jsonb("license_snapshot").notNull(),
    /** Grant this inclusion rests on; NULL only for repository_owned. */
    grantId: uuid("grant_id").references(() => trainingUseGrants.id),
  },
  (t) => [uniqueIndex("training_dataset_manifest_sources_uq").on(t.manifestId, t.sourceId)],
);

/** Immutable, content-addressed shard rows (insert-only). */
export const trainingDatasetShards = pgTable(
  "training_dataset_shards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manifestId: uuid("manifest_id")
      .notNull()
      .references(() => trainingDatasetManifests.id, { onDelete: "cascade" }),
    shardIndex: integer("shard_index").notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    documentCount: bigint("document_count", { mode: "number" }),
    tokenCount: bigint("token_count", { mode: "number" }),
    /** Content-addressed storage key relative to the manifest storageUri. */
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("training_dataset_shards_manifest_index_uq").on(t.manifestId, t.shardIndex)],
);

/**
 * One row per (manifest, report kind): dedup | contamination | quality |
 * pii | distribution. Approval requires every kind present with status
 * clean or resolved — enforced in the owning service, testable here.
 */
export const trainingDatasetReports = pgTable(
  "training_dataset_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manifestId: uuid("manifest_id")
      .notNull()
      .references(() => trainingDatasetManifests.id, { onDelete: "cascade" }),
    reportKind: varchar("report_kind", { length: 24 }).notNull(),
    /** sha256:<hex> of the full report document in storage. */
    reportDigest: char("report_digest", { length: 71 }).notNull(),
    /** clean | findings | resolved | failed */
    status: varchar("status", { length: 16 }).notNull(),
    summary: jsonb("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("training_dataset_reports_manifest_kind_uq").on(t.manifestId, t.reportKind)],
);

/**
 * Dated human approval/rejection of a manifest version. Insert-only
 * history; the approver signs WHAT THEY SAW (manifest digest + report
 * digests), so a post-hoc rebuild cannot inherit an approval.
 */
export const trainingDatasetApprovals = pgTable(
  "training_dataset_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    manifestId: uuid("manifest_id")
      .notNull()
      .references(() => trainingDatasetManifests.id, { onDelete: "cascade" }),
    /** approved | rejected */
    decision: varchar("decision", { length: 16 }).notNull(),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
    manifestDigestSeen: char("manifest_digest_seen", { length: 71 }).notNull(),
    /** {"dedup":"sha256:…", …} — every report kind the approver reviewed. */
    reportDigestsSeen: jsonb("report_digests_seen").notNull(),
    reason: text("reason"),
  },
  (t) => [index("training_dataset_approvals_manifest_idx").on(t.manifestId)],
);

/** Insert-only revocation history; the source row's tombstone flag is the
 * queryable current state, this is the auditable record. */
export const trainingSourceRevocations = pgTable(
  "training_source_revocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => trainingSources.id, { onDelete: "cascade" }),
    revokedBy: uuid("revoked_by")
      .notNull()
      .references(() => users.id),
    revokedAt: timestamp("revoked_at", { withTimezone: true }).notNull().defaultNow(),
    reason: text("reason").notNull(),
  },
  (t) => [index("training_source_revocations_source_idx").on(t.sourceId)],
);

/**
 * Synthetic-generation batch provenance. ITEM-level provenance (generating
 * model, prompt version, curriculum pin, reviewer state, license basis,
 * safety verdict) lives ON each shard document and is validated at build
 * (ml/aivo_ml/corpus/provenance.py); this row records the batch and its
 * aggregate review/safety state so an auditor can find every batch.
 */
export const syntheticGenerationRuns = pgTable(
  "synthetic_generation_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => trainingSources.id, { onDelete: "cascade" }),
    generatingModel: varchar("generating_model", { length: 128 }).notNull(),
    generationPromptVersion: varchar("generation_prompt_version", { length: 128 }).notNull(),
    /** Curriculum version pin(s) the batch was grounded in, if any. */
    sourceCurriculumVersionIds: jsonb("source_curriculum_version_ids"),
    /** Aggregate: {"approved":N,"rejected":N,"unreviewed":N} */
    reviewerStateCounts: jsonb("reviewer_state_counts").notNull(),
    /** Legal basis for using the generator's output (provider terms ref). */
    licenseBasis: varchar("license_basis", { length: 255 }).notNull(),
    /** Aggregate safety outcome: {"pass":N,"fail":N,"unreviewed":N} + pass ref. */
    safetyVerdict: jsonb("safety_verdict").notNull(),
    itemCount: bigint("item_count", { mode: "number" }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("synthetic_generation_runs_source_idx").on(t.sourceId)],
);

/**
 * Base-model evaluation & approval registry (Phase 3). "Downloadable" never
 * implies "approved": candidate → evaluating → approved | rejected, with
 * the approval a dated human decision over a recorded evaluation report.
 * ml/training/config.py's APPROVED_BASE_MODELS literal stays empty until a
 * row here is approved AND the literal is updated in a reviewed change —
 * double fail-closed by design.
 *
 * Extended by migration 0225 (EduCore production): typed acquisition
 * identity (provider, immutable revision, architecture family, tokenizer),
 * per-artifact digests, tri-state terms (`termsTyped` — unverified fails
 * closed like prohibited), approval expiry and a revocation path. `status`
 * widened to varchar(24) for BASE_MODEL_APPROVAL_STATES
 * (@aivo/aivo-intelligence-contracts educore-production.ts); legacy
 * 'approved' rows were mapped to 'approved_base' by 0225.
 */
export const baseModelRegistry = pgTable(
  "base_model_registry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** e.g. "hf:allenai/OLMo-2-1B@step150000" — exact, revision-pinned. */
    modelRef: varchar("model_ref", { length: 255 }).notNull(),
    displayName: text("display_name").notNull(),
    /** sha256:<hex> over the downloaded weights bundle; set at evaluation. */
    weightsDigest: char("weights_digest", { length: 71 }),
    licenseIdentifier: varchar("license_identifier", { length: 64 }).notNull(),
    /** Weights license terms evidence (url, retrievedAt, textSha256, notes). */
    terms: jsonb("terms").notNull(),
    provenance: jsonb("provenance").notNull(),
    /** BASE_MODEL_APPROVAL_STATES: candidate | metadata_unverified |
     * terms_review | security_review | evaluating | approved_base |
     * rejected | commercially_blocked | revoked (0225 widened from 16). */
    status: varchar("status", { length: 24 }).notNull().default("candidate"),
    evaluationReport: jsonb("evaluation_report"),
    evaluationReportDigest: char("evaluation_report_digest", { length: 71 }),
    approvedBy: uuid("approved_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    /* ---- 0225 EduCore production extension (all nullable/defaulted) ---- */
    /** BASE_MODEL_PROVIDERS (closed allowlist; currently "huggingface"). */
    provider: varchar("provider", { length: 32 }),
    /** Immutable upstream revision (commit sha for HF). Never a branch. */
    immutableRevision: varchar("immutable_revision", { length: 128 }),
    /** ARCHITECTURE_FAMILIES — one reviewed adapter per family. */
    architectureFamily: varchar("architecture_family", { length: 32 }),
    /** BASE_MODEL_TYPES: dense_causal_lm | moe_causal_lm */
    modelType: varchar("model_type", { length: 32 }),
    /** Total parameters, in millions (exact where published). */
    parameterCountM: integer("parameter_count_m"),
    /** Active parameters per token for MoE models, in millions. */
    activeParameterCountM: integer("active_parameter_count_m"),
    contextLength: integer("context_length"),
    /** Tokenizer identity as published, e.g. "hf:…@<sha>#tokenizer". */
    tokenizerRef: text("tokenizer_ref"),
    tokenizerDigest: char("tokenizer_digest", { length: 71 }),
    configDigest: char("config_digest", { length: 71 }),
    modelCardDigest: char("model_card_digest", { length: 71 }),
    licenseTextDigest: char("license_text_digest", { length: 71 }),
    aupDigest: char("aup_digest", { length: 71 }),
    /** BaseModelTerms document — tri-state terms; unverified fails closed. */
    termsTyped: jsonb("terms_typed"),
    /** True only after official metadata was fetched and digest-captured. */
    metadataVerified: boolean("metadata_verified").notNull().default(false),
    /** Date after which the approval must be re-reviewed. */
    approvalExpiresOn: date("approval_expires_on"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id),
    revokeReason: text("revoke_reason"),
  },
  (t) => [uniqueIndex("base_model_registry_model_ref_uq").on(t.modelRef)],
);

/**
 * Immutable snapshot of exactly what was acquired for one candidate
 * revision (0225). Written once by the acquisition tooling; a
 * re-acquisition that produces different bytes is a NEW row, never an
 * update. `capturedBy` is a tool identity, never a human approval.
 */
export const baseModelSnapshots = pgTable(
  "base_model_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id, { onDelete: "cascade" }),
    immutableRevision: varchar("immutable_revision", { length: 128 }).notNull(),
    /** sha256:<hex> over the ordered weight-file digests. */
    weightsDigest: char("weights_digest", { length: 71 }).notNull(),
    tokenizerDigest: char("tokenizer_digest", { length: 71 }).notNull(),
    configDigest: char("config_digest", { length: 71 }).notNull(),
    modelCardDigest: char("model_card_digest", { length: 71 }).notNull(),
    licenseTextDigest: char("license_text_digest", { length: 71 }).notNull(),
    aupDigest: char("aup_digest", { length: 71 }),
    /** Every file acquired, content-addressed: [{path, sha256, byteSize}]. */
    fileManifest: jsonb("file_manifest").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
    capturedBy: text("captured_by").notNull(),
  },
  (t) => [uniqueIndex("base_model_snapshots_candidate_weights_uq").on(t.candidateId, t.weightsDigest)],
);

/**
 * Insert-only base-model decision history (0225). BASE_MODEL_DECISIONS:
 * approved | rejected | commercially_blocked | revoked. The candidate
 * row's status is derived — THIS is the record. Approvals bind the digests
 * the decider actually saw, and the two-person rule is a DB CHECK
 * (base_model_decision_second_approver_ck / _two_person_ck in 0225).
 */
export const baseModelDecisionHistory = pgTable(
  "base_model_decision_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id, { onDelete: "cascade" }),
    decision: varchar("decision", { length: 24 }).notNull(),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => users.id),
    /** Distinct second human — required (CHECK) for 'approved'. */
    secondApprover: uuid("second_approver").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
    /** Date after which the approval must be re-reviewed (approved only). */
    approvalExpiresOn: date("approval_expires_on"),
    snapshotWeightsDigestSeen: char("snapshot_weights_digest_seen", { length: 71 }).notNull(),
    termsDigestSeen: char("terms_digest_seen", { length: 71 }).notNull(),
    securityReviewDigestSeen: char("security_review_digest_seen", { length: 71 }),
    compatibilityReportDigestSeen: char("compatibility_report_digest_seen", { length: 71 }),
    evaluationReportDigestSeen: char("evaluation_report_digest_seen", { length: 71 }),
    reason: text("reason").notNull(),
  },
  (t) => [index("base_model_decision_history_candidate_idx").on(t.candidateId, t.decidedAt)],
);

/**
 * Security review of one acquired snapshot (0225). Verdicts pass | fail |
 * needs_isolation; weight formats safetensors | other_reviewed. A
 * remote-code model without a completed code review cannot pass —
 * remoteCodeReview NULL means "no review recorded", which fails closed.
 */
export const baseModelSecurityReviews = pgTable(
  "base_model_security_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id, { onDelete: "cascade" }),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => baseModelSnapshots.id),
    trustRemoteCodeRequired: boolean("trust_remote_code_required").notNull().default(false),
    /** {codeRevision, vendored, staticReviewRef, runtimeReviewRef} */
    remoteCodeReview: jsonb("remote_code_review"),
    weightFormat: varchar("weight_format", { length: 24 }).notNull(),
    /** clean | findings */
    malwareScanStatus: varchar("malware_scan_status", { length: 16 }).notNull(),
    findings: jsonb("findings").notNull(),
    verdict: varchar("verdict", { length: 16 }).notNull(),
    reviewedBy: uuid("reviewed_by")
      .notNull()
      .references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    reportDigest: char("report_digest", { length: 71 }).notNull(),
  },
  (t) => [index("base_model_security_reviews_candidate_idx").on(t.candidateId)],
);

/**
 * Compatibility report (0225): the reviewed architecture adapter that
 * loaded this snapshot — there is no generic "any architecture" adapter by
 * design. Full report document + pass|fail verdict, content-addressed.
 */
export const baseModelCompatibilityReports = pgTable(
  "base_model_compatibility_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id, { onDelete: "cascade" }),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => baseModelSnapshots.id),
    /** ARCHITECTURE_FAMILIES value. */
    architectureFamily: varchar("architecture_family", { length: 32 }).notNull(),
    report: jsonb("report").notNull(),
    /** pass | fail */
    verdict: varchar("verdict", { length: 8 }).notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
    reportDigest: char("report_digest", { length: 71 }).notNull(),
  },
  (t) => [index("base_model_compatibility_reports_candidate_idx").on(t.candidateId)],
);

/** Append-only state-transition audit for base-model candidates (0225),
 * mirroring training_campaign_events; states are
 * BASE_MODEL_APPROVAL_STATES. */
export const baseModelEvents = pgTable(
  "base_model_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id, { onDelete: "cascade" }),
    fromState: varchar("from_state", { length: 24 }),
    toState: varchar("to_state", { length: 24 }).notNull(),
    /** user:<uuid> | tool:<id> | system:<component> */
    actor: varchar("actor", { length: 160 }).notNull(),
    reason: text("reason"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("base_model_events_candidate_idx").on(t.candidateId, t.createdAt)],
);

/**
 * One bake-off across candidates (0225). Stage screening | finalist;
 * status draft | running | completed | cancelled. hardGateResults NULL
 * means "not yet evaluated" — did_not_run DISQUALIFIES like fail
 * (HARD_GATE_RESULTS).
 */
export const candidateBakeoffs = pgTable(
  "candidate_bakeoffs",
  {
    bakeoffId: uuid("bakeoff_id").primaryKey().defaultRandom(),
    stage: varchar("stage", { length: 16 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    suiteVersion: varchar("suite_version", { length: 64 }).notNull(),
    /** Digest of the frozen eval corpus. */
    corpusDigest: char("corpus_digest", { length: 71 }).notNull(),
    /** TRAINING_RECIPE_IDS value. */
    recipeId: varchar("recipe_id", { length: 32 }).notNull(),
    recipeVersion: varchar("recipe_version", { length: 32 }).notNull(),
    /** GPU_PROFILE_IDS value. */
    gpuProfileId: varchar("gpu_profile_id", { length: 32 }).notNull(),
    /** Candidate uuid list (jsonb array). */
    candidateIds: jsonb("candidate_ids").notNull(),
    /** [{candidateId, gate, result, measured?}] — BAKEOFF_HARD_GATES. */
    hardGateResults: jsonb("hard_gate_results"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("candidate_bakeoffs_status_idx").on(t.status, t.stage)],
);

/**
 * Comparison report across one bake-off's candidates (0225). A
 * disqualified candidate appears ONLY in the report's disqualified rows —
 * it has no dimension scores, so no aggregate can hide a gate failure.
 * Insert-only, content-addressed (unique reportDigest).
 */
export const bakeoffComparisonReports = pgTable(
  "bakeoff_comparison_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bakeoffId: uuid("bakeoff_id")
      .notNull()
      .references(() => candidateBakeoffs.bakeoffId, { onDelete: "cascade" }),
    report: jsonb("report").notNull(),
    reportDigest: char("report_digest", { length: 71 }).notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bakeoff_comparison_reports_digest_uq").on(t.reportDigest),
    index("bakeoff_comparison_reports_bakeoff_idx").on(t.bakeoffId),
  ],
);

/**
 * The human model-selection decision (0225), binding the comparison-report
 * digest the deciders saw and the rationale they signed. secondApprover is
 * NOT NULL and a DB CHECK (model_selection_decisions_two_person_ck)
 * refuses selectedBy = secondApprover — no single-person selection.
 */
export const modelSelectionDecisions = pgTable(
  "model_selection_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bakeoffId: uuid("bakeoff_id")
      .notNull()
      .references(() => candidateBakeoffs.bakeoffId, { onDelete: "cascade" }),
    comparisonReportDigest: char("comparison_report_digest", { length: 71 }).notNull(),
    /** What the tooling recommended (may differ from the selection). */
    recommendedCandidateId: uuid("recommended_candidate_id"),
    selectedCandidateId: uuid("selected_candidate_id")
      .notNull()
      .references(() => baseModelRegistry.id),
    selectedBy: uuid("selected_by")
      .notNull()
      .references(() => users.id),
    secondApprover: uuid("second_approver")
      .notNull()
      .references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
    rationaleRef: text("rationale_ref").notNull(),
    /** [{candidateId, reason}] for every rejected candidate. */
    rejectedCandidates: jsonb("rejected_candidates").notNull(),
  },
  (t) => [index("model_selection_decisions_bakeoff_idx").on(t.bakeoffId)],
);

/**
 * Registered AIVO EduCore artifacts (0225). ARTIFACT_KINDS:
 * base_plus_adapter | merged_full | quantized | evaluation_report. Weights
 * live in content-addressed object storage (storageUri, never a git path);
 * lineage must validate COMPLETE (validateAivoModelLineage — unknown
 * lineage is not deployable). NULL digests mean "not captured", never a
 * placeholder. Retirement states: active | retired | revoked.
 */
export const aivoModelArtifacts = pgTable(
  "aivo_model_artifacts",
  {
    artifactId: uuid("artifact_id").primaryKey().defaultRandom(),
    /** AivoModelId family member. */
    familyMember: varchar("family_member", { length: 32 }).notNull(),
    modelVersion: varchar("model_version", { length: 64 }).notNull(),
    artifactKind: varchar("artifact_kind", { length: 24 }).notNull(),
    artifactDigest: char("artifact_digest", { length: 71 }).notNull(),
    /** Digest over the full export bundle (weights + tokenizer + card + …). */
    bundleDigest: char("bundle_digest", { length: 71 }),
    /** Present iff artifactKind is base_plus_adapter. */
    adapterDigest: char("adapter_digest", { length: 71 }),
    tokenizerDigest: char("tokenizer_digest", { length: 71 }),
    /** {method, bits, reportDigest} for quantized artifacts. */
    quantization: jsonb("quantization"),
    /** AivoModelLineage document — complete or the artifact is refused. */
    lineage: jsonb("lineage").notNull(),
    modelCardDigest: char("model_card_digest", { length: 71 }),
    /** e.g. "s3://aivo-models/educore/sha256/<hex>/" — never a git path. */
    storageUri: text("storage_uri").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    sbomDigest: char("sbom_digest", { length: 71 }),
    signatureRef: text("signature_ref"),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
    /** ARTIFACT_RETIREMENT_STATES: active | retired | revoked */
    retirementState: varchar("retirement_state", { length: 16 }).notNull().default("active"),
    retirementReason: text("retirement_reason"),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    uniqueIndex("aivo_model_artifacts_digest_uq").on(t.artifactDigest),
    uniqueIndex("aivo_model_artifacts_family_version_uq").on(t.familyMember, t.modelVersion),
  ],
);

/**
 * Receipt for ONE stage of a production campaign (0225).
 * TRAINING_STAGE_KINDS; outcomes completed | failed | cancelled. The
 * terminal campaign receipt chains these — a stage without a receipt did
 * not happen.
 */
export const trainingStageReceipts = pgTable(
  "training_stage_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => trainingCampaigns.id, { onDelete: "cascade" }),
    /** Position in the campaign's stage plan, 1-based. */
    stageIndex: integer("stage_index").notNull(),
    stageKind: varchar("stage_kind", { length: 32 }).notNull(),
    /** The full AivoTrainingStageReceipt document. */
    receipt: jsonb("receipt").notNull(),
    receiptDigest: char("receipt_digest", { length: 71 }).notNull(),
    outcome: varchar("outcome", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("training_stage_receipts_campaign_stage_uq").on(t.campaignId, t.stageIndex)],
);

/**
 * Per-artifact deployment qualification the promotion ladder consumes
 * (0225). perTutorVerdicts carries exactly the 14 tutor keys — a missing
 * tutor is BLOCKING, never neutral; the IEP Agent verdict is separate and
 * never a 15th tutor; qualifiedStageCeiling is a DEPLOYMENT_STAGES value.
 */
export const deploymentQualifications = pgTable(
  "deployment_qualifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    artifactDigest: char("artifact_digest", { length: 71 }).notNull(),
    scorecardDigest: char("scorecard_digest", { length: 71 }).notNull(),
    /** Record<TutorKey, EvalCategoryVerdict> — all 14 keys. */
    perTutorVerdicts: jsonb("per_tutor_verdicts").notNull(),
    /** certified | blocked */
    iepAgentVerdict: varchar("iep_agent_verdict", { length: 16 }).notNull(),
    hardGateFailures: jsonb("hard_gate_failures").notNull(),
    qualifiedStageCeiling: varchar("qualified_stage_ceiling", { length: 16 }).notNull(),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => users.id),
    secondApprover: uuid("second_approver").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("deployment_qualifications_uq").on(t.artifactDigest, t.scorecardDigest)],
);

/**
 * Versioned routing policies (0225): draft | applied | superseded,
 * immutable once applied — supersession is a new row. Rules validate
 * against the closed predicate-attribute allowlist (sensitive attributes
 * are unrepresentable; unknown attributes fail closed) and every fallback
 * chain must end in deterministic_fallback (validateModelRoutingPolicy).
 */
export const modelRoutingPolicies = pgTable(
  "model_routing_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** e.g. "RP-7"; monotonically versioned. */
    policyVersion: varchar("policy_version", { length: 16 }).notNull(),
    state: varchar("state", { length: 16 }).notNull().default("draft"),
    /** ModelRoutingRule[] document. */
    rules: jsonb("rules").notNull(),
    draftedBy: uuid("drafted_by")
      .notNull()
      .references(() => users.id),
    draftedAt: timestamp("drafted_at", { withTimezone: true }).notNull().defaultNow(),
    appliedBy: uuid("applied_by").references(() => users.id),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("model_routing_policies_version_uq").on(t.policyVersion),
    index("model_routing_policies_state_idx").on(t.state),
  ],
);

/**
 * One governed training campaign (Phase 4). Pins EVERYTHING a run needs at
 * draft time; the runner re-validates every pin before the first step.
 * Status follows TRAINING_CAMPAIGN_TRANSITIONS exactly — the owning
 * service refuses any other edge and records each transition in
 * training_campaign_events.
 */
export const trainingCampaigns = pgTable(
  "training_campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignName: varchar("campaign_name", { length: 64 }).notNull(),
    /** MUST be a PLANNED family member (reserved ids refuse at create). */
    familyMember: varchar("family_member", { length: 32 }).notNull(),
    modelVersion: varchar("model_version", { length: 64 }).notNull(),
    /** track-a (from approved base) | track-b (from scratch) */
    track: varchar("track", { length: 8 }).notNull(),
    baseModelId: uuid("base_model_id").references(() => baseModelRegistry.id),
    /** Full TrainingConfig document as the runner must execute it. */
    config: jsonb("config").notNull(),
    configDigest: char("config_digest", { length: 71 }).notNull(),
    evalSuiteVersion: varchar("eval_suite_version", { length: 64 }).notNull(),
    codeSha: char("code_sha", { length: 40 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    priority: integer("priority").notNull().default(0),
    /** Runner lease — SKIP LOCKED claim, stale-lease recovery. */
    claimedBy: varchar("claimed_by", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    attempt: integer("attempt").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    /** {"step":N,"dataIndex":N,"checkpointDigest":"sha256:…"} */
    checkpoint: jsonb("checkpoint"),
    artifactDigest: char("artifact_digest", { length: 71 }),
    /** The SIGNED TrainingReceipt document, verified at completion. */
    receipt: jsonb("receipt"),
    receiptDigest: char("receipt_digest", { length: 71 }),
    /** Scorecard produced by EVALUATING; schema-bound (Phase 6). */
    scorecard: jsonb("scorecard"),
    failureReason: text("failure_reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Two-person rule: must differ from createdBy (CHECK in migration). */
    approvedBy: uuid("approved_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("training_campaigns_name_uq").on(t.campaignName),
    index("training_campaigns_status_idx").on(t.status, t.priority),
    index("training_campaigns_family_idx").on(t.familyMember, t.status),
  ],
);

/** Which approved manifest versions a campaign trains/evaluates on, by role:
 * pretrain | sft | preference | distillation | evaluation. */
export const trainingCampaignManifests = pgTable(
  "training_campaign_manifests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => trainingCampaigns.id, { onDelete: "cascade" }),
    manifestId: uuid("manifest_id")
      .notNull()
      .references(() => trainingDatasetManifests.id),
    role: varchar("role", { length: 24 }).notNull(),
  },
  (t) => [uniqueIndex("training_campaign_manifests_uq").on(t.campaignId, t.manifestId, t.role)],
);

/** Append-only transition/audit log for every campaign. */
export const trainingCampaignEvents = pgTable(
  "training_campaign_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => trainingCampaigns.id, { onDelete: "cascade" }),
    fromStatus: varchar("from_status", { length: 16 }),
    toStatus: varchar("to_status", { length: 16 }).notNull(),
    /** user:<uuid> | runner:<id> | system:<component> */
    actor: varchar("actor", { length: 160 }).notNull(),
    reason: text("reason"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("training_campaign_events_campaign_idx").on(t.campaignId, t.createdAt)],
);

/* ------------------------------ Relations ------------------------------ */

export const trainingSourcesRelations = relations(trainingSources, ({ many }) => ({
  grants: many(trainingUseGrants),
  revocations: many(trainingSourceRevocations),
  manifestSources: many(trainingDatasetManifestSources),
  syntheticRuns: many(syntheticGenerationRuns),
}));

export const trainingDatasetManifestsRelations = relations(
  trainingDatasetManifests,
  ({ many }) => ({
    sources: many(trainingDatasetManifestSources),
    shards: many(trainingDatasetShards),
    reports: many(trainingDatasetReports),
    approvals: many(trainingDatasetApprovals),
    campaignLinks: many(trainingCampaignManifests),
  }),
);

export const trainingCampaignsRelations = relations(trainingCampaigns, ({ many, one }) => ({
  manifests: many(trainingCampaignManifests),
  events: many(trainingCampaignEvents),
  stageReceipts: many(trainingStageReceipts),
  baseModel: one(baseModelRegistry, {
    fields: [trainingCampaigns.baseModelId],
    references: [baseModelRegistry.id],
  }),
}));

export const baseModelRegistryRelations = relations(baseModelRegistry, ({ many }) => ({
  snapshots: many(baseModelSnapshots),
  decisions: many(baseModelDecisionHistory),
  securityReviews: many(baseModelSecurityReviews),
  compatibilityReports: many(baseModelCompatibilityReports),
  events: many(baseModelEvents),
  selections: many(modelSelectionDecisions),
}));

export const baseModelSnapshotsRelations = relations(baseModelSnapshots, ({ one, many }) => ({
  candidate: one(baseModelRegistry, {
    fields: [baseModelSnapshots.candidateId],
    references: [baseModelRegistry.id],
  }),
  securityReviews: many(baseModelSecurityReviews),
  compatibilityReports: many(baseModelCompatibilityReports),
}));

export const baseModelDecisionHistoryRelations = relations(baseModelDecisionHistory, ({ one }) => ({
  candidate: one(baseModelRegistry, {
    fields: [baseModelDecisionHistory.candidateId],
    references: [baseModelRegistry.id],
  }),
}));

export const baseModelSecurityReviewsRelations = relations(baseModelSecurityReviews, ({ one }) => ({
  candidate: one(baseModelRegistry, {
    fields: [baseModelSecurityReviews.candidateId],
    references: [baseModelRegistry.id],
  }),
  snapshot: one(baseModelSnapshots, {
    fields: [baseModelSecurityReviews.snapshotId],
    references: [baseModelSnapshots.id],
  }),
}));

export const baseModelCompatibilityReportsRelations = relations(
  baseModelCompatibilityReports,
  ({ one }) => ({
    candidate: one(baseModelRegistry, {
      fields: [baseModelCompatibilityReports.candidateId],
      references: [baseModelRegistry.id],
    }),
    snapshot: one(baseModelSnapshots, {
      fields: [baseModelCompatibilityReports.snapshotId],
      references: [baseModelSnapshots.id],
    }),
  }),
);

export const baseModelEventsRelations = relations(baseModelEvents, ({ one }) => ({
  candidate: one(baseModelRegistry, {
    fields: [baseModelEvents.candidateId],
    references: [baseModelRegistry.id],
  }),
}));

export const candidateBakeoffsRelations = relations(candidateBakeoffs, ({ many }) => ({
  comparisonReports: many(bakeoffComparisonReports),
  selectionDecisions: many(modelSelectionDecisions),
}));

export const bakeoffComparisonReportsRelations = relations(bakeoffComparisonReports, ({ one }) => ({
  bakeoff: one(candidateBakeoffs, {
    fields: [bakeoffComparisonReports.bakeoffId],
    references: [candidateBakeoffs.bakeoffId],
  }),
}));

export const modelSelectionDecisionsRelations = relations(modelSelectionDecisions, ({ one }) => ({
  bakeoff: one(candidateBakeoffs, {
    fields: [modelSelectionDecisions.bakeoffId],
    references: [candidateBakeoffs.bakeoffId],
  }),
  selectedCandidate: one(baseModelRegistry, {
    fields: [modelSelectionDecisions.selectedCandidateId],
    references: [baseModelRegistry.id],
  }),
}));

export const trainingStageReceiptsRelations = relations(trainingStageReceipts, ({ one }) => ({
  campaign: one(trainingCampaigns, {
    fields: [trainingStageReceipts.campaignId],
    references: [trainingCampaigns.id],
  }),
}));

export type TrainingSourceRow = typeof trainingSources.$inferSelect;
export type TrainingUseGrantRow = typeof trainingUseGrants.$inferSelect;
export type TrainingDatasetManifestRow = typeof trainingDatasetManifests.$inferSelect;
export type TrainingDatasetShardRow = typeof trainingDatasetShards.$inferSelect;
export type TrainingDatasetReportRow = typeof trainingDatasetReports.$inferSelect;
export type TrainingDatasetApprovalRow = typeof trainingDatasetApprovals.$inferSelect;
export type BaseModelRegistryRow = typeof baseModelRegistry.$inferSelect;
export type TrainingCampaignRow = typeof trainingCampaigns.$inferSelect;
export type TrainingCampaignEventRow = typeof trainingCampaignEvents.$inferSelect;
export type BaseModelSnapshotRow = typeof baseModelSnapshots.$inferSelect;
export type BaseModelDecisionHistoryRow = typeof baseModelDecisionHistory.$inferSelect;
export type BaseModelSecurityReviewRow = typeof baseModelSecurityReviews.$inferSelect;
export type BaseModelCompatibilityReportRow = typeof baseModelCompatibilityReports.$inferSelect;
export type BaseModelEventRow = typeof baseModelEvents.$inferSelect;
export type CandidateBakeoffRow = typeof candidateBakeoffs.$inferSelect;
export type BakeoffComparisonReportRow = typeof bakeoffComparisonReports.$inferSelect;
export type ModelSelectionDecisionRow = typeof modelSelectionDecisions.$inferSelect;
export type AivoModelArtifactRow = typeof aivoModelArtifacts.$inferSelect;
export type TrainingStageReceiptRow = typeof trainingStageReceipts.$inferSelect;
export type DeploymentQualificationRow = typeof deploymentQualifications.$inferSelect;
export type ModelRoutingPolicyRow = typeof modelRoutingPolicies.$inferSelect;
