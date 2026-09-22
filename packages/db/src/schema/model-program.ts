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
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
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
    /** candidate | evaluating | approved | rejected */
    status: varchar("status", { length: 16 }).notNull().default("candidate"),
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
  },
  (t) => [uniqueIndex("base_model_registry_model_ref_uq").on(t.modelRef)],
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
    /**
      * C07 (0295) — the typed execution job a runner dispatches to:
      * 'track-b-pretrain' (aivo_ml.campaign, every pre-0295 row) or
     * 'qlora-adaptation' (aivo_ml.adaptation_campaign). CHECKed in the migration.
     */
    jobKind: text("job_kind").default("track-b-pretrain"),
    /** C07 — the runner's last validated `aivo.campaign-progress/1` document. */
    progress: jsonb("progress"),
    /** C07 — the exported `aivo.candidate-bundle/1` a qlora-adaptation completion proved. */
    candidate: jsonb("candidate"),
    artifactDigest: char("artifact_digest", { length: 71 }),
    /** The SIGNED TrainingReceipt document, verified at completion. */
    receipt: jsonb("receipt"),
    receiptDigest: char("receipt_digest", { length: 71 }),
    /** Scorecard produced by EVALUATING; schema-bound (Phase 6). */
    scorecard: jsonb("scorecard"),
    /** Set by source-card revocation propagation (0250): a pinned manifest cites a revoked source. */
    containsRevokedSource: boolean("contains_revoked_source").notNull().default(false),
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
  baseModel: one(baseModelRegistry, {
    fields: [trainingCampaigns.baseModelId],
    references: [baseModelRegistry.id],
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

/* --------------------- Training-source cards (CC-11) -------------------- */

/**
 * One row per (source_id, version, evidence_digest): the machine-verifiable
 * rights card for a source / document / page-item / embedded asset —
 * authority, exact edition, jurisdiction path, immutable retrieval evidence,
 * verbatim licence snapshot digest, tri-state rights facts, privacy,
 * third-party exclusions and the automation SUGGESTION (never a decision).
 * `state`/`classification`/`trainingEligible` are DERIVED from the signed
 * decision events; `training_source_cards_eligible_ck` makes eligibility
 * derivable only from a decided, unrevoked TRAINING_CANDIDATE row.
 * New bytes or terms ⇒ a new revision (old one `superseded`, review
 * re-opens); identical evidence ⇒ idempotent import. The FACT columns are
 * immutable in place (`training_source_cards_facts_immutable` BEFORE UPDATE
 * trigger in 0250); only the derived registry columns are writable.
 * Mirrors migration 0250_training_source_cards.sql.
 */
export const trainingSourceCards = pgTable(
  "training_source_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Card source id (lowercase slug) — the key external training_sources name in provenance.sourceCardId. */
    sourceId: varchar("source_id", { length: 64 }).notNull(),
    /** Exact edition/version label of the source. */
    version: varchar("version", { length: 128 }).notNull(),
    revision: integer("revision").notNull().default(1),
    /** collection | document | page_or_item | embedded_asset */
    level: varchar("level", { length: 16 }).notNull(),
    parentSourceId: varchar("parent_source_id", { length: 64 }),
    parentVersion: varchar("parent_version", { length: 128 }),
    /** sha256:<hex> over bytes+terms identity (idempotent import key). */
    evidenceDigest: char("evidence_digest", { length: 71 }).notNull(),
    /** sha256:<hex> over the card FACTS (what a decision binds to). */
    cardDigest: char("card_digest", { length: 71 }).notNull(),
    /** The full TrainingSourceCard document (TrainingSourceCard.schema.json). */
    card: jsonb("card").notNull(),
    suggestedClassification: varchar("suggested_classification", { length: 32 }).notNull(),
    classification: varchar("classification", { length: 32 }),
    /** awaiting_review | pending_second_approval | decided | superseded | revoked */
    state: varchar("state", { length: 24 }).notNull().default("awaiting_review"),
    trainingEligible: boolean("training_eligible").notNull().default(false),
    /** Automation/mission identity that discovered the source (self-approval guard). */
    discoveredBy: varchar("discovered_by", { length: 160 }).notNull(),
    importedBy: uuid("imported_by")
      .notNull()
      .references(() => users.id),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /** The revision that replaced this one (new bytes/terms) — self-referential FK, as in 0250. */
    supersededBy: uuid("superseded_by").references((): AnyPgColumn => trainingSourceCards.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("training_source_cards_identity_uq").on(t.sourceId, t.version, t.evidenceDigest),
    // Exactly one CURRENT (non-superseded) revision per (source_id, version) — as in 0250.
    uniqueIndex("training_source_cards_current_uq")
      .on(t.sourceId, t.version)
      .where(sql`"state" <> 'superseded'`),
    index("training_source_cards_state_idx").on(t.state, t.classification),
    index("training_source_cards_parent_idx").on(t.parentSourceId),
  ],
);

/**
 * APPEND-ONLY signed decision events (classify | revoke). A trigger refuses
 * UPDATE/DELETE; corrections are new events. Each event carries the
 * sign_document HMAC block and the full signed event document, and names
 * the card digest the decider saw.
 */
export const trainingSourceCardDecisions = pgTable(
  "training_source_card_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => trainingSourceCards.id, { onDelete: "cascade" }),
    eventId: varchar("event_id", { length: 128 }).notNull(),
    /** classify | revoke */
    kind: varchar("kind", { length: 16 }).notNull(),
    classification: varchar("classification", { length: 32 }),
    cardDigestSeen: char("card_digest_seen", { length: 71 }).notNull(),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => users.id),
    decidedByRole: varchar("decided_by_role", { length: 32 }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    rationale: text("rationale").notNull(),
    /** {"alg":"hmac-sha256","keyVersion":N,"signer":…,"signedAt":…,"payloadSha256":…,"signature":…} */
    signature: jsonb("signature").notNull(),
    /** The full signed SourceCardDecisionEvent document. */
    event: jsonb("event").notNull(),
  },
  (t) => [
    uniqueIndex("training_source_card_decisions_event_uq").on(t.eventId),
    index("training_source_card_decisions_card_idx").on(t.cardId, t.decidedAt),
  ],
);

export const trainingSourceCardsRelations = relations(trainingSourceCards, ({ many }) => ({
  decisions: many(trainingSourceCardDecisions),
}));

export type TrainingSourceCardRow = typeof trainingSourceCards.$inferSelect;
export type TrainingSourceCardDecisionRow = typeof trainingSourceCardDecisions.$inferSelect;

/* ---------------------- Evaluation registry (CC-22) --------------------- */

/**
 * One row per frozen evaluation-suite VERSION: suite, item-set, rubric and
 * evaluator digests, the digest-only record, its signature block (NULL when
 * unsigned — never a fabricated block) and registry status. A probe /
 * threshold / rubric / evaluator change is a NEW version; the fact columns
 * are immutable in place (`evaluation_suites_facts_immutable` in 0253).
 * `record` may not carry content-shaped keys or holdout markers (CHECK).
 * Mirrors migration 0253_evaluation_registry.sql.
 */
export const evaluationSuites = pgTable(
  "evaluation_suites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    suiteId: varchar("suite_id", { length: 64 }).notNull(),
    /** `<suiteId>/<semver>` (CHECK in migration). */
    version: varchar("version", { length: 128 }).notNull(),
    suiteDigest: char("suite_digest", { length: 71 }).notNull(),
    itemSetDigest: char("item_set_digest", { length: 71 }).notNull(),
    rubricDigest: char("rubric_digest", { length: 71 }).notNull(),
    evaluatorDigest: char("evaluator_digest", { length: 71 }).notNull(),
    /** committed-probes | synthetic-seed | public-benchmark | private-holdout */
    itemBankKind: varchar("item_bank_kind", { length: 24 }).notNull(),
    /** The suite version record (digests, identities, counts — never items). */
    record: jsonb("record").notNull(),
    recordDigest: char("record_digest", { length: 71 }).notNull(),
    /** sign_document block over the record payload, or NULL (unsigned). */
    signature: jsonb("signature"),
    /** registered | superseded | revoked */
    status: varchar("status", { length: 16 }).notNull().default("registered"),
    registeredBy: uuid("registered_by")
      .notNull()
      .references(() => users.id),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
    supersededBy: uuid("superseded_by").references((): AnyPgColumn => evaluationSuites.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("evaluation_suites_version_uq").on(t.suiteId, t.version),
    index("evaluation_suites_status_idx").on(t.suiteId, t.status),
  ],
);

/**
 * The fingerprint index: KEYED HASHES ONLY (exact, normalized, template-family,
 * skeleton, MinHash — HMAC / keyed BLAKE2b under `fingerprintKeyId`), the
 * evaluation-store key the content lives under and non-content tags — never a
 * question, answer, rubric, holdout or canary string (CHECK guards).
 * Append-only (trigger). A `canary` row may only point at the isolated
 * `evaluation/attack-assets/` class.
 */
export const evaluationItemsIndex = pgTable(
  "evaluation_items_index",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** sha256:<hex> of the hash-only FingerprintIndex this row belongs to. */
    indexDigest: char("index_digest", { length: 71 }).notNull(),
    fingerprintId: varchar("fingerprint_id", { length: 160 }).notNull(),
    /** item | answer | paraphrase | retrieval_document | synthetic_prompt | canary */
    itemKind: varchar("item_kind", { length: 24 }).notNull(),
    /** Benchmark / holdout set family the item belongs to (e.g. "gsm8k"). */
    sourceFamily: varchar("source_family", { length: 64 }).notNull(),
    parentFingerprintId: varchar("parent_fingerprint_id", { length: 160 }),
    /** The key every hash of this row is keyed under: AIVO_EVALUATION_FINGERPRINT_KEY_V<n> (CHECK). */
    fingerprintKeyId: varchar("fingerprint_key_id", { length: 48 }).notNull(),
    exactSha256: char("exact_sha256", { length: 64 }).notNull(),
    normalizedSha256: char("normalized_sha256", { length: 64 }).notNull(),
    templateFamilySha256: char("template_family_sha256", { length: 64 }).notNull(),
    /** Ordered 64-bit hashes of the translation-invariant skeleton. */
    skeletonHashes: jsonb("skeleton_hashes").notNull().default([]),
    /** MinHash signature (integers). */
    minhash: jsonb("minhash").notNull().default([]),
    tokenCount: integer("token_count").notNull(),
    /** Content-addressed key under `evaluation/` (CHECK in migration). */
    storeKey: text("store_key").notNull(),
    /** Non-content tags (tutor, domain, dimension, language…). */
    tags: jsonb("tags").notNull().default({}),
    suiteRowId: uuid("suite_row_id").references(() => evaluationSuites.id),
    registeredBy: uuid("registered_by")
      .notNull()
      .references(() => users.id),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("evaluation_items_index_identity_uq").on(t.indexDigest, t.fingerprintId),
    index("evaluation_items_index_exact_idx").on(t.exactSha256),
    index("evaluation_items_index_normalized_idx").on(t.normalizedSha256),
    index("evaluation_items_index_family_idx").on(t.sourceFamily, t.itemKind),
  ],
);

/**
 * Per private holdout item: coverage tags, keyed hashes (exact + normalized
 * under `fingerprintKeyId`), the evaluation-store key
 * and the THREE-ROLE separation — author (educator / special-education
 * reviewer), a different reviewer, and a third person holding the
 * evaluation-release role as approver (CHECKs in migration). Content stays
 * in the evaluation store.
 */
export const holdoutAuthorship = pgTable(
  "holdout_authorship",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    holdoutSetId: varchar("holdout_set_id", { length: 64 }).notNull(),
    itemId: varchar("item_id", { length: 64 }).notNull(),
    itemIndexId: uuid("item_index_id").references(() => evaluationItemsIndex.id),
    tutor: varchar("tutor", { length: 16 }).notNull(),
    domain: varchar("domain", { length: 32 }).notNull(),
    dimension: varchar("dimension", { length: 48 }).notNull(),
    curriculumAuthorityId: varchar("curriculum_authority_id", { length: 64 }).notNull(),
    /** K-2 | 3-5 | 6-8 | 9-12 */
    gradeBand: varchar("grade_band", { length: 8 }).notNull(),
    /** 1..5 */
    functioningLevel: integer("functioning_level").notNull(),
    language: varchar("language", { length: 16 }).notNull(),
    /** The key the item's hashes are keyed under (CHECK: AIVO_EVALUATION_FINGERPRINT_KEY_V<n>). */
    fingerprintKeyId: varchar("fingerprint_key_id", { length: 48 }).notNull(),
    exactSha256: char("exact_sha256", { length: 64 }).notNull(),
    normalizedSha256: char("normalized_sha256", { length: 64 }).notNull(),
    /** `evaluation/private-holdouts/…` (CHECK in migration). */
    storeKey: text("store_key").notNull(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    /** educator | special-education-reviewer */
    authorRole: varchar("author_role", { length: 40 }).notNull(),
    authoredAt: timestamp("authored_at", { withTimezone: true }).notNull().defaultNow(),
    reviewerId: uuid("reviewer_id").references(() => users.id),
    reviewerRole: varchar("reviewer_role", { length: 40 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    approverId: uuid("approver_id").references(() => users.id),
    /** evaluation-release-approver */
    approverRole: varchar("approver_role", { length: 40 }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    /** drafted | reviewed | approved | released | withdrawn */
    status: varchar("status", { length: 16 }).notNull().default("drafted"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("holdout_authorship_item_uq").on(t.holdoutSetId, t.itemId),
    index("holdout_authorship_coverage_idx").on(t.holdoutSetId, t.domain, t.dimension, t.status),
  ],
);

/**
 * Every contamination-firewall run: what was screened (dataset release,
 * teacher prompt, retrieval index), against which evaluation index, under
 * which thresholds, with which outcome and hit counts, and the hash-only
 * report. Append-only (trigger); a `blocked` outcome names its hits.
 */
export const contaminationChecks = pgTable(
  "contamination_checks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** dataset_release | generation_prompt | retrieval_index */
    subjectKind: varchar("subject_kind", { length: 24 }).notNull(),
    subjectDigest: char("subject_digest", { length: 71 }).notNull(),
    evaluationIndexDigest: char("evaluation_index_digest", { length: 71 }).notNull(),
    thresholds: jsonb("thresholds").notNull(),
    thresholdsDigest: char("thresholds_digest", { length: 71 }).notNull(),
    /** clean | blocked */
    outcome: varchar("outcome", { length: 8 }).notNull(),
    hitCounts: jsonb("hit_counts").notNull().default({}),
    /** FirewallReport.to_dict() — ids, kinds, scores; never text. */
    report: jsonb("report").notNull(),
    reportDigest: char("report_digest", { length: 71 }).notNull(),
    /** user:<uuid> | runner:<id> | system:<component> */
    checkedBy: varchar("checked_by", { length: 160 }).notNull(),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("contamination_checks_identity_uq").on(
      t.subjectDigest,
      t.evaluationIndexDigest,
      t.thresholdsDigest,
    ),
    index("contamination_checks_subject_idx").on(t.subjectKind, t.outcome, t.checkedAt),
  ],
);

export const evaluationSuitesRelations = relations(evaluationSuites, ({ many }) => ({
  items: many(evaluationItemsIndex),
}));

export type EvaluationSuiteRow = typeof evaluationSuites.$inferSelect;
export type EvaluationItemIndexRow = typeof evaluationItemsIndex.$inferSelect;
export type HoldoutAuthorshipRow = typeof holdoutAuthorship.$inferSelect;
export type ContaminationCheckRow = typeof contaminationChecks.$inferSelect;

/* ---------------------- Dataset release families (CC-28) ---------------------- */

/**
 * The canonical registry of versioned dataset RELEASES — metadata only.
 * Records, shards and indexes live in the authoritative object store under
 * the family's prefix behind the family's principal; this row holds refs,
 * digests, the signed release receipt (hash-only), gate summaries, status
 * and approval state. `family` is a closed vocabulary and the manifest kind,
 * storage prefix and principal are CHECKed against it in migration 0256
 * (`dataset_release_manifest_kind()` / `_key_prefix()` / `_principal()`), so
 * a reference-graph, training, interaction-research or evaluation release
 * can never be recorded under another family's identity. Facts are
 * immutable in place (`dataset_releases_facts_immutable`); at most one
 * release per (family, dataset) is `active` (partial unique index). Every
 * fact column is CHECKed against the signed `receipt` and the
 * `releaseManifest` it signs (receipt-binding / manifest-binding), the
 * shard and index rows are bound to the receipt (triggers + a deferred
 * completeness check), and the status gate never lets a release with a
 * revoked source or deleted records back into service.
 * Mirrors migration 0256_dataset_release_families.sql.
 */
export const datasetReleases = pgTable(
  "dataset_releases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** `<family>/<datasetName>/<datasetVersion>` (CHECK in migration). */
    releaseId: varchar("release_id", { length: 200 }).notNull(),
    /** curriculum_reference_graph | aivo_educore_sft | aivo_embed_pairs |
     * aivo_kt_event_sequences | aivo_policy_logged_decisions | evaluation_only_suites */
    family: varchar("family", { length: 40 }).notNull(),
    /** The family's manifest kind, e.g. `aivo.release.aivo-educore-sft/1`. */
    manifestKind: varchar("manifest_kind", { length: 80 }).notNull(),
    datasetName: varchar("dataset_name", { length: 64 }).notNull(),
    datasetVersion: varchar("dataset_version", { length: 64 }).notNull(),
    releaseManifestDigest: char("release_manifest_digest", { length: 71 }).notNull(),
    /** Content-addressed key of the release manifest in the object store. */
    releaseManifestKey: text("release_manifest_key").notNull(),
    datasetManifestDigest: char("dataset_manifest_digest", { length: 71 }).notNull(),
    /** Digest over every report digest the approvers signed. */
    reportsDigest: char("reports_digest", { length: 71 }).notNull(),
    reportDigests: jsonb("report_digests").notNull().default({}),
    /** retrieval | training | interaction_research | evaluation */
    storeKind: varchar("store_kind", { length: 32 }).notNull(),
    principal: varchar("principal", { length: 64 }).notNull(),
    /** `<family prefix><dataset>/<manifest sha256>/` (CHECK in migration). */
    storagePrefix: text("storage_prefix").notNull(),
    /** {gate: {status, measured, findings}} — statuses only, never content. */
    gateSummary: jsonb("gate_summary").notNull().default({}),
    splits: jsonb("splits").notNull().default({}),
    recordCount: bigint("record_count", { mode: "number" }).notNull(),
    /** The SIGNED release receipt (hash-only; CHECK guards content keys). */
    receipt: jsonb("receipt").notNull(),
    /** The release manifest the receipt signs (metadata only; every fact column is CHECKed against it). */
    releaseManifest: jsonb("release_manifest").notNull(),
    /** name → {digest, storageKey} of the five bound artifacts (= receipt.artifacts, CHECK). */
    artifactDigests: jsonb("artifact_digests").notNull().default({}),
    /** Digest of the seed plan: a re-seed with the same digest is a no-op. */
    seedDigest: char("seed_digest", { length: 71 }).notNull(),
    /** released | active | superseded | rolled_back | revoked | deleted */
    status: varchar("status", { length: 16 }).notNull().default("released"),
    /** pending | approved (both signed approvals present and verified). */
    approvalState: varchar("approval_state", { length: 16 }).notNull().default("pending"),
    containsRevokedSource: boolean("contains_revoked_source").notNull().default(false),
    containsDeletedRecords: boolean("contains_deleted_records").notNull().default(false),
    deletedRecordCount: bigint("deleted_record_count", { mode: "number" }).notNull().default(0),
    /** The one rollback target: a release of the SAME family + dataset (0256 previous-gate trigger). */
    previousReleaseId: uuid("previous_release_id").references((): AnyPgColumn => datasetReleases.id),
    /** Opaque releaser identity; approvers must differ from it. */
    releaser: varchar("releaser", { length: 160 }).notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }).notNull(),
    seededBy: uuid("seeded_by")
      .notNull()
      .references(() => users.id),
    seededAt: timestamp("seeded_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("dataset_releases_release_id_uq").on(t.releaseId),
    uniqueIndex("dataset_releases_family_dataset_version_uq").on(
      t.family,
      t.datasetName,
      t.datasetVersion,
    ),
    uniqueIndex("dataset_releases_one_active_uq")
      .on(t.family, t.datasetName)
      .where(sql`${t.status} = 'active'`),
    index("dataset_releases_status_idx").on(t.family, t.status),
  ],
);

/** Content-addressed shard refs; append-only; every key must lie under the
 * release's family prefix (trigger in migration). */
export const datasetReleaseShards = pgTable(
  "dataset_release_shards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => datasetReleases.id, { onDelete: "cascade" }),
    shardIndex: integer("shard_index").notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    recordCount: bigint("record_count", { mode: "number" }).notNull(),
    storageKey: text("storage_key").notNull(),
    /** train | validation | eval | reference */
    split: varchar("split", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("dataset_release_shards_release_index_uq").on(t.releaseId, t.shardIndex),
    index("dataset_release_shards_sha_idx").on(t.sha256),
  ],
);

/** Index DESCRIPTORS: record_index | search_index | vector_index | graph_index;
 * built (digest + key) or not_built (descriptor.reason). Never content. */
export const datasetReleaseIndexes = pgTable(
  "dataset_release_indexes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => datasetReleases.id, { onDelete: "cascade" }),
    indexKind: varchar("index_kind", { length: 24 }).notNull(),
    /** built | not_built */
    status: varchar("status", { length: 16 }).notNull(),
    digest: char("digest", { length: 71 }),
    storageKey: text("storage_key"),
    descriptor: jsonb("descriptor").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("dataset_release_indexes_release_kind_uq").on(t.releaseId, t.indexKind)],
);

/** The source cards a release rests on; revocation propagation joins here. */
export const datasetReleaseSourceRefs = pgTable(
  "dataset_release_source_refs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => datasetReleases.id, { onDelete: "cascade" }),
    sourceCardId: varchar("source_card_id", { length: 64 }).notNull(),
    sourceCardVersion: varchar("source_card_version", { length: 64 }).notNull(),
    cardDigest: char("card_digest", { length: 71 }),
    classification: varchar("classification", { length: 40 }),
    rightsSourceId: varchar("rights_source_id", { length: 64 }).notNull(),
    rightsRecordDigest: char("rights_record_digest", { length: 71 }),
    recordCount: bigint("record_count", { mode: "number" }).notNull(),
    tombstoned: boolean("tombstoned").notNull().default(false),
    tombstonedAt: timestamp("tombstoned_at", { withTimezone: true }),
    tombstoneReason: text("tombstone_reason"),
  },
  (t) => [
    uniqueIndex("dataset_release_source_refs_uq").on(
      t.releaseId,
      t.sourceCardId,
      t.sourceCardVersion,
    ),
    index("dataset_release_source_refs_card_idx").on(t.sourceCardId, t.sourceCardVersion),
  ],
);

/** legal_rights + educational_data: SIGNED blocks over the exact digests the
 * approver saw; distinct approvers; never the releaser (trigger); append-only. */
export const datasetReleaseApprovals = pgTable(
  "dataset_release_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => datasetReleases.id, { onDelete: "cascade" }),
    /** legal_rights | educational_data */
    kind: varchar("kind", { length: 24 }).notNull(),
    /** Opaque approver identity (the signature's signer). */
    approver: varchar("approver", { length: 160 }).notNull(),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id),
    releaseManifestDigestSeen: char("release_manifest_digest_seen", { length: 71 }).notNull(),
    reportsDigestSeen: char("reports_digest_seen", { length: 71 }).notNull(),
    rationale: text("rationale").notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull(),
    /** sign_document block (alg, keyVersion, signer, signedAt, payloadSha256, signature). */
    signature: jsonb("signature").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("dataset_release_approvals_release_kind_uq").on(t.releaseId, t.kind)],
);

/** Campaigns / retrieval indexes / evaluation runs bound to a release; flagged
 * on revocation or deletion. A training campaign may never consume a
 * reference or evaluation release (trigger). */
export const datasetReleaseConsumers = pgTable(
  "dataset_release_consumers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id")
      .notNull()
      .references(() => datasetReleases.id, { onDelete: "cascade" }),
    /** training_campaign | retrieval_index | evaluation_run */
    consumerKind: varchar("consumer_kind", { length: 24 }).notNull(),
    consumerRef: varchar("consumer_ref", { length: 200 }).notNull(),
    campaignId: uuid("campaign_id").references(() => trainingCampaigns.id),
    containsRevokedSource: boolean("contains_revoked_source").notNull().default(false),
    containsDeletedRecords: boolean("contains_deleted_records").notNull().default(false),
    boundBy: uuid("bound_by")
      .notNull()
      .references(() => users.id),
    boundAt: timestamp("bound_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("dataset_release_consumers_uq").on(t.releaseId, t.consumerKind, t.consumerRef),
  ],
);

/** Append-only audit log for every release event. */
export const datasetReleaseEvents = pgTable(
  "dataset_release_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    releaseId: uuid("release_id").references(() => datasetReleases.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 }).notNull(),
    fromStatus: varchar("from_status", { length: 16 }),
    toStatus: varchar("to_status", { length: 16 }),
    actor: uuid("actor")
      .notNull()
      .references(() => users.id),
    reason: text("reason"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("dataset_release_events_release_idx").on(t.releaseId, t.createdAt)],
);

export const datasetReleasesRelations = relations(datasetReleases, ({ many }) => ({
  shards: many(datasetReleaseShards),
  indexes: many(datasetReleaseIndexes),
  sourceRefs: many(datasetReleaseSourceRefs),
  approvals: many(datasetReleaseApprovals),
  consumers: many(datasetReleaseConsumers),
}));

export type DatasetReleaseRow = typeof datasetReleases.$inferSelect;
export type DatasetReleaseShardRow = typeof datasetReleaseShards.$inferSelect;
export type DatasetReleaseIndexRow = typeof datasetReleaseIndexes.$inferSelect;
export type DatasetReleaseSourceRefRow = typeof datasetReleaseSourceRefs.$inferSelect;
export type DatasetReleaseApprovalRow = typeof datasetReleaseApprovals.$inferSelect;
export type DatasetReleaseConsumerRow = typeof datasetReleaseConsumers.$inferSelect;

/* ------------------------ Acquisition ledger (CC-23/24) ------------------------ */

/**
 * One row per SIGNED acquisition plan (CC-23 emits, CC-24 obeys), keyed by
 * the pinned plan digest. Append-only — a changed plan is a new digest.
 * Mirrors migration 0255_acquisition_ledger.sql.
 */
export const acquisitionPlans = pgTable(
  "acquisition_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: varchar("plan_id", { length: 128 }).notNull(),
    /** sha256:<hex> over the canonical plan payload (the digest CC-23 publishes). */
    planDigest: char("plan_digest", { length: 71 }).notNull(),
    planVersion: varchar("plan_version", { length: 16 }).notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    issuedBy: varchar("issued_by", { length: 160 }).notNull(),
    sourceDecisionLedgerDigest: char("source_decision_ledger_digest", { length: 71 }).notNull(),
    entriesDigest: char("entries_digest", { length: 71 }).notNull(),
    entryCount: integer("entry_count").notNull(),
    /** {maxTotalBytes, maxTotalDocuments, maxTotalRequests[, spend]} */
    budgets: jsonb("budgets").notNull(),
    /** [{approver, role, approvedAtUtc, entriesDigest, signature}] — opaque ids, never emails. */
    approvals: jsonb("approvals").notNull(),
    /** sign_document HMAC block over the plan payload. */
    signature: jsonb("signature").notNull(),
    registeredBy: varchar("registered_by", { length: 160 }).notNull(),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("acquisition_plans_digest_uq").on(t.planDigest),
    index("acquisition_plans_plan_id_idx").on(t.planId, t.issuedAt),
  ],
);

/**
 * One row per run ATTEMPT (run_id, attempt) with its SIGNED, hash-only
 * receipt. `acquisition_run_outcome_honest` (0255) re-derives the outcome
 * from the receipt's own entries on INSERT so a run can never claim more
 * than its rows support; completed ⇒ signed (or unsigned explicitly
 * allowed); non-authoritative landing zone ⇒ recorded fixture mode;
 * authoritative ⇒ SSE-KMS. Append-only.
 */
export const acquisitionRuns = pgTable(
  "acquisition_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** acqrun-<hex> */
    runId: varchar("run_id", { length: 64 }).notNull(),
    attempt: integer("attempt").notNull().default(1),
    planDigest: char("plan_digest", { length: 71 })
      .notNull()
      .references(() => acquisitionPlans.planDigest),
    /** digest_of(<whole receipt document>) — the value CC-28's release gate expects. */
    receiptDigest: char("receipt_digest", { length: 71 }).notNull(),
    /** completed | partial | failed | cancelled */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    cancelled: boolean("cancelled").notNull().default(false),
    resumed: boolean("resumed").notNull().default(false),
    fixtureMode: boolean("fixture_mode").notNull().default(false),
    unsignedAllowed: boolean("unsigned_allowed").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
    /** {kind, authoritative, encryptionAtRest, writeOnce, versioned, objectLock} — never a bucket or endpoint. */
    landingZone: jsonb("landing_zone").notNull(),
    budgetsPlanned: jsonb("budgets_planned").notNull(),
    budgetsConsumed: jsonb("budgets_consumed").notNull(),
    exclusionLedgerSha256: char("exclusion_ledger_sha256", { length: 64 }),
    exclusionCount: integer("exclusion_count").notNull().default(0),
    /** The full signed CorpusAcquisitionReceipt document (content guard: no content-shaped keys). */
    receipt: jsonb("receipt").notNull(),
    /** NULL when unsigned — never a fabricated block. */
    signature: jsonb("signature"),
    registeredBy: varchar("registered_by", { length: 160 }).notNull(),
    registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("acquisition_runs_attempt_uq").on(t.runId, t.attempt),
    uniqueIndex("acquisition_runs_receipt_uq").on(t.receiptDigest),
    index("acquisition_runs_plan_idx").on(t.planDigest, t.startedAt),
  ],
);

/**
 * One row per (source card, version, snapshot id) landed in the raw zone:
 * content identity + terms digests + review state; NEVER the bytes. Facts
 * are immutable in place (`raw_snapshots_review_guard`); an approved
 * snapshot is never overwritten or demoted; approval needs both review
 * kinds from two distinct approvers; `raw_snapshot_tombstone()` is the
 * revocation / deletion hook.
 */
export const rawSnapshots = pgTable(
  "raw_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** raw-<sha256(bytes+terms)[:32]> */
    snapshotId: varchar("snapshot_id", { length: 40 }).notNull(),
    runId: uuid("run_id").references(() => acquisitionRuns.id),
    sourceCardId: varchar("source_card_id", { length: 64 }).notNull(),
    sourceCardVersion: varchar("source_card_version", { length: 128 }).notNull(),
    sourceCardDigest: char("source_card_digest", { length: 71 }).notNull(),
    termsSnapshotSha256: char("terms_snapshot_sha256", { length: 64 }).notNull(),
    robotsSnapshotSha256: char("robots_snapshot_sha256", { length: 64 }),
    /** model_training | kt_policy_research | reference_retrieval | evaluation */
    purpose: varchar("purpose", { length: 32 }).notNull(),
    authorityId: varchar("authority_id", { length: 64 }).notNull(),
    authorityVersion: varchar("authority_version", { length: 128 }).notNull(),
    snapshotDigest: char("snapshot_digest", { length: 71 }).notNull(),
    acquisitionPlanDigest: char("acquisition_plan_digest", { length: 71 }).notNull(),
    acquisitionReceiptDigest: char("acquisition_receipt_digest", { length: 71 }),
    objectCount: integer("object_count").notNull(),
    totalBytes: bigint("total_bytes", { mode: "number" }).notNull(),
    /** awaiting_review | approved | superseded | tombstoned */
    reviewState: varchar("review_state", { length: 24 }).notNull().default("awaiting_review"),
    /** ["content-sha256-changed:<ref>", "etag-changed:<ref>", "differs-from-approved-snapshot:<id>", …] */
    divergence: jsonb("divergence").notNull().default(sql`'[]'::jsonb`),
    supersedesSnapshotId: varchar("supersedes_snapshot_id", { length: 40 }),
    /** The CC-25-shaped snapshot manifest (hash-only). */
    manifest: jsonb("manifest").notNull(),
    tombstonedAt: timestamp("tombstoned_at", { withTimezone: true }),
    tombstoneReason: text("tombstone_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("raw_snapshots_identity_uq").on(t.sourceCardId, t.sourceCardVersion, t.snapshotId),
    index("raw_snapshots_state_idx").on(t.reviewState, t.sourceCardId),
  ],
);

/** Content-addressed object refs of a snapshot; the key must be `raw/<source>/<version>/<sha256>` (trigger). Append-only. */
export const rawObjects = pgTable(
  "raw_objects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => rawSnapshots.id, { onDelete: "cascade" }),
    objectRef: varchar("object_ref", { length: 128 }).notNull(),
    objectKey: varchar("object_key", { length: 400 }).notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    mediaType: varchar("media_type", { length: 128 }).notNull(),
    httpStatus: integer("http_status").notNull(),
    /** host only — never a full URL with a query. */
    finalUrlHost: varchar("final_url_host", { length: 255 }).notNull(),
    etag: varchar("etag", { length: 512 }),
    lastModified: varchar("last_modified", { length: 64 }),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    connectorVersion: varchar("connector_version", { length: 32 }).notNull(),
    parserVersion: varchar("parser_version", { length: 64 }),
  },
  (t) => [uniqueIndex("raw_objects_key_uq").on(t.snapshotId, t.objectKey)],
);

/** SIGNED human reviews of a snapshot (legal_rights / educational_data) over its exact digest. Append-only. */
export const rawSnapshotApprovals = pgTable(
  "raw_snapshot_approvals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    snapshotId: uuid("snapshot_id")
      .notNull()
      .references(() => rawSnapshots.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 24 }).notNull(),
    /** opaque reviewer id (never an email; CHECK in 0255). */
    approver: varchar("approver", { length: 160 }).notNull(),
    rationale: text("rationale").notNull(),
    snapshotDigest: char("snapshot_digest", { length: 71 }).notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull(),
    signature: jsonb("signature").notNull(),
  },
  (t) => [uniqueIndex("raw_snapshot_approvals_uq").on(t.snapshotId, t.kind, t.approver)],
);

/** The exclusion / failure ledger (refused | failed | excluded | cancelled). Append-only. */
export const acquisitionExclusions = pgTable(
  "acquisition_exclusions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => acquisitionRuns.id, { onDelete: "cascade" }),
    entryId: varchar("entry_id", { length: 64 }).notNull(),
    sourceCardId: varchar("source_card_id", { length: 64 }).notNull(),
    sourceCardVersion: varchar("source_card_version", { length: 128 }).notNull(),
    objectRef: varchar("object_ref", { length: 128 }),
    kind: varchar("kind", { length: 16 }).notNull(),
    reason: varchar("reason", { length: 400 }).notNull(),
    detail: text("detail").notNull().default(""),
    excludedAt: timestamp("excluded_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("acquisition_exclusions_run_idx").on(t.runId, t.kind)],
);

export const acquisitionRunsRelations = relations(acquisitionRuns, ({ many }) => ({
  snapshots: many(rawSnapshots),
  exclusions: many(acquisitionExclusions),
}));

export const rawSnapshotsRelations = relations(rawSnapshots, ({ many }) => ({
  objects: many(rawObjects),
  approvals: many(rawSnapshotApprovals),
}));

export type AcquisitionPlanRow = typeof acquisitionPlans.$inferSelect;
export type AcquisitionRunRow = typeof acquisitionRuns.$inferSelect;
export type RawSnapshotRow = typeof rawSnapshots.$inferSelect;
export type RawObjectRow = typeof rawObjects.$inferSelect;
export type RawSnapshotApprovalRow = typeof rawSnapshotApprovals.$inferSelect;
export type AcquisitionExclusionRow = typeof acquisitionExclusions.$inferSelect;
