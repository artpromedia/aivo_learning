/**
 * Global Curriculum Authority Synchronization — durable source-sync domain.
 *
 * Continuous, license-aware synchronization from explicit, human-verified
 * curriculum authorities (ministries, standards consortia, national
 * agencies) into the canonical curriculum-alignment domain. This domain is
 * deliberately SEPARATE from `curriculum_parse_jobs`, which represents
 * uploaded-document parsing for teachers/districts — overloading that table
 * would conflate two different lifecycles (tenant uploads vs platform
 * authority sync).
 *
 * Truth rules (mirroring ADR 0013 and the platform source registry):
 *   * A connector executes ONLY its human-authored descriptor
 *     (@aivo/curriculum-source-contract) — exact hosts, media types, size
 *     bounds, parser/normalizer versions, rights. No generic crawling.
 *   * Verification remains a dated human decision on the linked
 *     `curriculum_sources` row; nothing in this domain can flip it.
 *   * Automation terminates at a NEEDS_REVIEW `curriculum_versions` draft +
 *     an immutable semantic diff. Approval/publication/assignment stay on
 *     the existing human-gated routes.
 *   * Artifacts and diffs are IMMUTABLE (insert-only; enforced in the
 *     owning service and pinned by tests). Published curriculum history is
 *     never rewritten by a sync.
 *
 * Mirrors migration 0213_curriculum_source_sync.sql.
 */
import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  bigint,
  jsonb,
  timestamp,
  boolean,
  char,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users.js";
import { curriculumSources, curriculumVersions } from "./curriculum-alignment.js";

/**
 * One row per synchronized authority connector. The full human-verified
 * descriptor lives in `descriptor` (validated against
 * @aivo/curriculum-source-contract on every write); hot query fields are
 * duplicated as typed columns. Verification state is NOT here — it lives on
 * the linked `curriculum_sources` row and is joined at gate time, so the
 * existing platform verification surface keeps sole authority over it.
 */
export const curriculumSourceConnectors = pgTable(
  "curriculum_source_connectors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Descriptor sourceId, e.g. "us-ccss-csp". Stable machine id. */
    sourceId: varchar("source_id", { length: 64 }).notNull(),
    /** The platform-level curriculum_sources row this connector feeds (tenant NULL). */
    alignmentSourceId: uuid("alignment_source_id")
      .notNull()
      .references(() => curriculumSources.id),
    /** Full CurriculumSourceDescriptor (contract-validated on write). */
    descriptor: jsonb("descriptor").notNull(),
    contractVersion: varchar("contract_version", { length: 16 }).notNull(),
    /** json_api | downloadable_json | csv | xml | html_publication | pdf_publication | one_roster | manual_upload */
    connectorKind: varchar("connector_kind", { length: 32 }).notNull(),
    /** ISO-3166 alpha-2 (plus CA_INT-style disambiguation). */
    jurisdiction: varchar("jurisdiction", { length: 8 }).notNull(),
    region: varchar("region", { length: 64 }),
    frameworkCode: varchar("framework_code", { length: 32 }).notNull(),
    /** daily | weekly | monthly | quarterly | manual */
    refreshCadence: varchar("refresh_cadence", { length: 16 }).notNull(),
    scheduleEnabled: boolean("schedule_enabled").notNull().default(false),
    /** Next scheduled check; NULL when cadence=manual or scheduling disabled. */
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
    normalizerVersion: varchar("normalizer_version", { length: 64 }).notNull(),
    /** Operator pause — independent of (and additional to) descriptor pause state. */
    paused: boolean("paused").notNull().default(false),
    pausedReason: text("paused_reason"),
    pausedBy: uuid("paused_by").references(() => users.id),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    /** Consecutive failed runs (reset on success/unchanged) — alerting input. */
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    lastRunId: uuid("last_run_id"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    /** Last time a CONTENT change was detected (new artifact sha). */
    lastChangedAt: timestamp("last_changed_at", { withTimezone: true }),
    lastUpstreamVersion: varchar("last_upstream_version", { length: 128 }),
    lastEtag: varchar("last_etag", { length: 256 }),
    lastLastModified: varchar("last_last_modified", { length: 64 }),
    lastArtifactSha256: char("last_artifact_sha256", { length: 64 }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("curriculum_source_connectors_source_id_uq").on(t.sourceId),
    index("curriculum_source_connectors_due_idx").on(t.scheduleEnabled, t.paused, t.nextCheckAt),
    index("curriculum_source_connectors_jurisdiction_idx").on(t.jurisdiction, t.frameworkCode),
    index("curriculum_source_connectors_alignment_idx").on(t.alignmentSourceId),
  ],
);

/**
 * One sync-run attempt chain: CHECK → FETCH → PARSE → NORMALIZE → DIFF.
 * Bounded retries with exponential backoff land in `dead_letter`; blocked
 * gates land in `blocked` with the blocker list; an unchanged source is an
 * `unchanged` receipt and creates NOTHING downstream. `idempotency_key`
 * (sourceId | content identity | parserVersion | normalizerVersion) makes
 * pipeline re-runs no-ops: same content + same code = the prior run's
 * result, never a duplicate draft.
 */
export const curriculumSourceSyncRuns = pgTable(
  "curriculum_source_sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectorId: uuid("connector_id")
      .notNull()
      .references(() => curriculumSourceConnectors.id, { onDelete: "cascade" }),
    /** schedule | manual | retry | requeue */
    trigger: varchar("trigger", { length: 16 }).notNull(),
    /** check | fetch | parse | normalize | diff | done — furthest stage reached. */
    stage: varchar("stage", { length: 16 }).notNull().default("check"),
    /** pending | running | unchanged | succeeded | blocked | failed | dead_letter */
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    /** Claim lease — a `running` row past its lease is stale and reclaimable. */
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    claimedBy: varchar("claimed_by", { length: 128 }),
    /** Conditional-request state observed upstream on this run. */
    etag: varchar("etag", { length: 256 }),
    lastModified: varchar("last_modified", { length: 64 }),
    upstreamVersion: varchar("upstream_version", { length: 128 }),
    /** Redacted response metadata: status, media type, byte size — never tokens. */
    responseMeta: jsonb("response_meta").notNull().default({}),
    /** Sync gate blockers when status=blocked: [{code, detail}]. */
    blockers: jsonb("blockers").notNull().default([]),
    resultArtifactId: uuid("result_artifact_id"),
    draftVersionId: uuid("draft_version_id").references(() => curriculumVersions.id),
    diffId: uuid("diff_id"),
    /** Closed error code (fetch_denied_host, media_type_mismatch, …). */
    errorCode: varchar("error_code", { length: 64 }),
    /** Redacted error metadata — no URLs with secrets, no auth headers, ever. */
    errorMeta: jsonb("error_meta").notNull().default({}),
    /** sourceId|contentIdentity|parserVersion|normalizerVersion once known. */
    idempotencyKey: varchar("idempotency_key", { length: 200 }),
    correlationId: varchar("correlation_id", { length: 128 }).notNull(),
    causationId: varchar("causation_id", { length: 128 }),
    requestedBy: uuid("requested_by").references(() => users.id),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_source_sync_runs_connector_idx").on(t.connectorId, t.createdAt),
    index("curriculum_source_sync_runs_due_idx").on(t.status, t.nextAttemptAt),
    uniqueIndex("curriculum_source_sync_runs_idem_uq").on(t.idempotencyKey),
    index("curriculum_source_sync_runs_status_idx").on(t.status),
  ],
);

/**
 * Immutable raw retrieved artifacts. INSERT-ONLY: rows are never updated or
 * deleted by the pipeline (pinned by tests); the blob lives in object
 * storage under `storage_key` with signed access only. `license_snapshot`
 * freezes the descriptor's rights block at retrieval time so later license
 * changes can never retroactively relicense an old artifact.
 */
export const curriculumSourceArtifacts = pgTable(
  "curriculum_source_artifacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectorId: uuid("connector_id")
      .notNull()
      .references(() => curriculumSourceConnectors.id, { onDelete: "cascade" }),
    runId: uuid("run_id"),
    sha256: char("sha256", { length: 64 }).notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    mediaType: varchar("media_type", { length: 128 }).notNull(),
    /** Exact retrieval URL, credentials structurally impossible (contract forbids them). */
    sourceUrl: varchar("source_url", { length: 1000 }).notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    etag: varchar("etag", { length: 256 }),
    lastModified: varchar("last_modified", { length: 64 }),
    upstreamVersion: varchar("upstream_version", { length: 128 }),
    /** Frozen SourceLicense at retrieval time. */
    licenseSnapshot: jsonb("license_snapshot").notNull(),
    parserVersion: varchar("parser_version", { length: 64 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    /** Retrieval provenance: redirects followed, response headers subset, worker id. */
    provenance: jsonb("provenance").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("curriculum_source_artifacts_content_uq").on(t.connectorId, t.sha256),
    index("curriculum_source_artifacts_connector_idx").on(t.connectorId, t.retrievedAt),
  ],
);

/**
 * Immutable semantic diffs between the previously synced state and a
 * candidate draft. Counts are aggregates for the review queue; the full
 * diff document is an immutable object-storage artifact
 * (`diff_storage_key`, content-addressed by `diff_sha256`). `review_state`
 * is the ONE mutable field — a dated human decision, required before the
 * candidate draft can be approved.
 */
export const curriculumSourceDiffs = pgTable(
  "curriculum_source_diffs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectorId: uuid("connector_id")
      .notNull()
      .references(() => curriculumSourceConnectors.id, { onDelete: "cascade" }),
    runId: uuid("run_id"),
    previousArtifactId: uuid("previous_artifact_id").references(() => curriculumSourceArtifacts.id),
    candidateArtifactId: uuid("candidate_artifact_id")
      .notNull()
      .references(() => curriculumSourceArtifacts.id),
    previousVersionId: uuid("previous_version_id").references(() => curriculumVersions.id),
    candidateVersionId: uuid("candidate_version_id")
      .notNull()
      .references(() => curriculumVersions.id),
    /** Semantic change counts: standardsAdded/Removed/Changed, units, objectives, … */
    changeCounts: jsonb("change_counts").notNull(),
    /** Aggregate impact counts: activeAssignments, districts, schools, classrooms, learners, … */
    impactCounts: jsonb("impact_counts").notNull(),
    /** parser_only | normalization_only | content — what actually changed. */
    changeOrigin: varchar("change_origin", { length: 24 }).notNull().default("content"),
    diffStorageKey: varchar("diff_storage_key", { length: 512 }).notNull(),
    diffSha256: char("diff_sha256", { length: 64 }).notNull(),
    /** pending | accepted | rejected — dated human review decision. */
    reviewState: varchar("review_state", { length: 24 }).notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_source_diffs_connector_idx").on(t.connectorId, t.createdAt),
    index("curriculum_source_diffs_review_idx").on(t.reviewState, t.createdAt),
    index("curriculum_source_diffs_candidate_idx").on(t.candidateVersionId),
  ],
);

/**
 * Append-only ledger of stage transitions and operator actions across the
 * sync domain. System rows carry actor NULL; operator rows carry the acting
 * user. This is the sync-domain narrative — the hash-chained compliance
 * record additionally rides `admin_audit_log` via appendAudit in the routes.
 */
export const curriculumSourceSyncEvents = pgTable(
  "curriculum_source_sync_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    connectorId: uuid("connector_id")
      .notNull()
      .references(() => curriculumSourceConnectors.id, { onDelete: "cascade" }),
    runId: uuid("run_id"),
    /** e.g. run_started, stage_completed, run_unchanged, run_blocked, connector_paused … */
    eventType: varchar("event_type", { length: 64 }).notNull(),
    /** NULL = the sync system itself; otherwise the operator who acted. */
    actorId: uuid("actor_id").references(() => users.id),
    details: jsonb("details").notNull().default({}),
    correlationId: varchar("correlation_id", { length: 128 }),
    causationId: varchar("causation_id", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("curriculum_source_sync_events_connector_idx").on(t.connectorId, t.createdAt),
    index("curriculum_source_sync_events_run_idx").on(t.runId),
  ],
);

export const curriculumSourceConnectorsRelations = relations(
  curriculumSourceConnectors,
  ({ one, many }) => ({
    alignmentSource: one(curriculumSources, {
      fields: [curriculumSourceConnectors.alignmentSourceId],
      references: [curriculumSources.id],
    }),
    runs: many(curriculumSourceSyncRuns),
    artifacts: many(curriculumSourceArtifacts),
    diffs: many(curriculumSourceDiffs),
  }),
);

export const curriculumSourceSyncRunsRelations = relations(curriculumSourceSyncRuns, ({ one }) => ({
  connector: one(curriculumSourceConnectors, {
    fields: [curriculumSourceSyncRuns.connectorId],
    references: [curriculumSourceConnectors.id],
  }),
  draftVersion: one(curriculumVersions, {
    fields: [curriculumSourceSyncRuns.draftVersionId],
    references: [curriculumVersions.id],
  }),
}));

export const curriculumSourceArtifactsRelations = relations(
  curriculumSourceArtifacts,
  ({ one }) => ({
    connector: one(curriculumSourceConnectors, {
      fields: [curriculumSourceArtifacts.connectorId],
      references: [curriculumSourceConnectors.id],
    }),
  }),
);

export const curriculumSourceDiffsRelations = relations(curriculumSourceDiffs, ({ one }) => ({
  connector: one(curriculumSourceConnectors, {
    fields: [curriculumSourceDiffs.connectorId],
    references: [curriculumSourceConnectors.id],
  }),
  candidateArtifact: one(curriculumSourceArtifacts, {
    fields: [curriculumSourceDiffs.candidateArtifactId],
    references: [curriculumSourceArtifacts.id],
  }),
  candidateVersion: one(curriculumVersions, {
    fields: [curriculumSourceDiffs.candidateVersionId],
    references: [curriculumVersions.id],
  }),
}));

export const curriculumSourceSyncEventsRelations = relations(
  curriculumSourceSyncEvents,
  ({ one }) => ({
    connector: one(curriculumSourceConnectors, {
      fields: [curriculumSourceSyncEvents.connectorId],
      references: [curriculumSourceConnectors.id],
    }),
  }),
);
