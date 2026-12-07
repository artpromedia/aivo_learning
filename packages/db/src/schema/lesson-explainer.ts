/**
 * Personalized Lesson Explainer persistence (ADR 0017).
 *
 * Three tables, mirroring the shell's own patterns (./lesson-shell.ts):
 *
 *  - `lesson_explainer_assets` — one row per composed storyboard cell,
 *    keyed by the PII-free cache key (lesson content hash × safe profile
 *    fingerprint × locale × tutor × composer version). Rows are
 *    cross-learner shareable BY CONSTRUCTION: no learner column exists.
 *    `status` is the review lever — 'retired' never serves again.
 *  - `lesson_session_explainers` — one row per lesson session binding the
 *    session to an asset with the cross-device playback ledger
 *    (not_started | in_progress | completed | skipped). This is the state
 *    "resume on another device never re-shows a settled gate" reads.
 *  - `lesson_explainer_events` — append-only engagement ledger, idempotent
 *    on (lesson_session_id, client_event_id) via a partial unique index
 *    (SQL migration 0196), strict payload allowlist enforced at the route.
 *    NEVER learning evidence: nothing here feeds mastery, stars, hints or
 *    confidence.
 */
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import {
  pgTable,
  text,
  integer,
  bigint,
  uuid,
  jsonb,
  timestamp,
  varchar,
  index,
  uniqueIndex,
  boolean,
  date,
  primaryKey,
} from "drizzle-orm/pg-core";

export const lessonExplainerAssets = pgTable(
  "lesson_explainer_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schemaVersion: text("schema_version").notNull().default("lesson-explainer/1"),
    /** sha256:<hex> of the served lesson content (freshness binding). */
    lessonContentHash: varchar("lesson_content_hash", { length: 80 }).notNull(),
    /** sha256 hex over the canonical safe-profile cell — provably PII-free. */
    profileFingerprint: varchar("profile_fingerprint", { length: 80 }).notNull(),
    /** sha256 hex over the canonical cache-key input; unique per cell. */
    cacheKey: varchar("cache_key", { length: 80 }).notNull(),
    lessonTemplateId: text("lesson_template_id").notNull(),
    lessonVersion: integer("lesson_version").notNull().default(0),
    tutorSlug: text("tutor_slug").notNull(),
    skillCode: text("skill_code").notNull(),
    locale: text("locale").notNull().default("en"),
    /** profile_cell (default) | session_unique (pilot-only, flag-gated). */
    generationStrategy: text("generation_strategy").notNull().default("profile_cell"),
    /** active serves; retired never serves again (review/incident lever). */
    status: text("status").notNull().default("active"),
    /** Validated ExplainerScript (storyboard) — the v1 asset body. */
    storyboard: jsonb("storyboard").notNull(),
    durationMs: integer("duration_ms").notNull(),
    /** deterministic | generated — v1 composes deterministically. */
    source: text("source").notNull().default("deterministic"),
    composerVersion: text("composer_version").notNull(),
    /** Review class P0–P3 (design §5) — ops/review label, never identity. */
    profileClass: varchar("profile_class", { length: 4 }).notNull().default("P0"),
    qualityGateResult: jsonb("quality_gate_result"),
    retiredAt: timestamp("retired_at"),
    retirementReason: text("retirement_reason"),
    /** Migration 0333: quick (v1 ~90 s) | expanded (180–300 s) | targeted (reteach). */
    format: text("format").notNull().default("quick"),
    /** Migration 0333: preview | recap | reteach. */
    purpose: text("purpose").notNull().default("preview"),
    /** Migration 0333: global, or tenant:<id> for tenant-private content (never crosses tenants). */
    contentScope: varchar("content_scope", { length: 160 }).notNull().default("global"),
    /** Migration 0333: the reviewed explanation extension composed in, when any. */
    extensionId: text("extension_id"),
    extensionDigest: varchar("extension_digest", { length: 80 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    cacheKeyUq: uniqueIndex("lesson_explainer_assets_cache_key_uq").on(t.cacheKey),
    contentIdx: index("lesson_explainer_assets_content_idx").on(t.lessonContentHash, t.status),
    statusIdx: index("lesson_explainer_assets_status_idx").on(t.status, t.createdAt),
  }),
);

export const lessonSessionExplainers = pgTable(
  "lesson_session_explainers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    assetId: uuid("asset_id").notNull(),
    /** Frozen copy of the asset's content hash — a changed lesson content
     *  hash requires a NEW assignment (freshness rule, design §4). */
    lessonContentHash: varchar("lesson_content_hash", { length: 80 }).notNull(),
    playbackState: text("playback_state").notNull().default("not_started"),
    progressMs: integer("progress_ms"),
    shownAt: timestamp("shown_at"),
    completedAt: timestamp("completed_at"),
    skippedAt: timestamp("skipped_at"),
    /** Typed fallback rung actually served, when not the storyboard. */
    fallbackUsed: text("fallback_used"),
    /** Optimistic-concurrency version for ledger updates. */
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionUq: uniqueIndex("lesson_session_explainers_session_uq").on(t.lessonSessionId),
    assetIdx: index("lesson_session_explainers_asset_idx").on(t.assetId),
    tenantIdx: index("lesson_session_explainers_tenant_idx").on(t.tenantId, t.createdAt),
  }),
);

export const lessonExplainerEvents = pgTable(
  "lesson_explainer_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    assetId: uuid("asset_id"),
    eventType: text("event_type").notNull(),
    /** 5s-bucketed playback position — never a fine-grained trace. */
    playbackPositionMs: integer("playback_position_ms"),
    /** Allowlisted payload only (explainerEventPayloadSchemas). */
    payload: jsonb("payload").notNull().default({}),
    clientEventId: text("client_event_id"),
    surface: text("surface"),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionIdx: index("lesson_explainer_events_session_idx").on(t.lessonSessionId, t.occurredAt),
    learnerIdx: index("lesson_explainer_events_learner_idx").on(t.learnerId, t.tenantId, t.occurredAt),
    typeIdx: index("lesson_explainer_events_type_idx").on(t.eventType, t.occurredAt),
    // The (lesson_session_id, client_event_id) PARTIAL unique index lives in
    // SQL migration 0196 (client_event_id IS NOT NULL) — mirrors
    // lesson_shell_events' offline-replay idempotency.
  }),
);

/**
 * Atomic per-(day, tenant) reservation ledger for session_unique explainer
 * composition (A2 — replaces the global read-then-act count(*) race). A slot
 * is reserved by upsert-increment; the RETURNING value decides the grant and
 * a degraded request releases its slot. Composite PK, no id column.
 */
export const lessonExplainerDailyQuota = pgTable(
  "lesson_explainer_daily_quota",
  {
    day: date("day").notNull(),
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    used: integer("used").notNull().default(0),
  },
  (t) => ({
    pk: primaryKey({ name: "lesson_explainer_daily_quota_pk", columns: [t.day, t.tenantId] }),
  }),
);

/**
 * One durable receipt per explainer serve decision for feature-enabled
 * tenants: strategy chosen, cache hit/miss, quota degradation, and the
 * outcome the learner actually got. Kill-switch/feature-off outcomes stay
 * metric-only by design (no per-prepare rows for disabled tenants).
 */
export const lessonExplainerServeReceipts = pgTable(
  "lesson_explainer_serve_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    learnerId: varchar("learner_id", { length: 128 }),
    lessonSessionId: varchar("lesson_session_id", { length: 128 }).notNull(),
    assetId: uuid("asset_id"),
    strategy: varchar("strategy", { length: 32 }),
    /** ready | retired_cell | no_asset | quota_degraded_ready | replaced_stale */
    outcome: varchar("outcome", { length: 40 }).notNull(),
    cacheHit: boolean("cache_hit"),
    quotaDegraded: boolean("quota_degraded").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionIdx: index("lesson_explainer_serve_receipts_session_idx").on(t.lessonSessionId),
    learnerIdx: index("lesson_explainer_serve_receipts_learner_idx").on(t.learnerId, t.createdAt),
  }),
);

/**
 * Profile Visibility & Recap pack (migration 0333): the optional expanded /
 * recap / targeted-reteach explanation a session requested — the asset served
 * (or the honest not_applicable reason), the keyed steps it narrated
 * (exposure accounting) and its own cross-device playback ledger. Engagement
 * only: nothing here is learning evidence.
 */
export const lessonSessionExplanationRequests = pgTable(
  "lesson_session_explanation_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lessonSessionId: uuid("lesson_session_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    purpose: text("purpose").notNull(),
    format: text("format").notNull(),
    /** reteach: the failed check targeted ('' for preview/recap). */
    focusStepId: text("focus_step_id").notNull().default(""),
    /** ready | not_applicable | unavailable */
    status: text("status").notNull(),
    reasonCode: text("reason_code"),
    assetId: uuid("asset_id"),
    lessonContentHash: varchar("lesson_content_hash", { length: 80 }).notNull(),
    narratedStepIds: jsonb("narrated_step_ids").notNull().default([]),
    exposureAppliedAt: timestamp("exposure_applied_at"),
    playbackState: text("playback_state").notNull().default("not_started"),
    progressMs: integer("progress_ms"),
    completedAt: timestamp("completed_at"),
    skippedAt: timestamp("skipped_at"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    sessionPurposeUq: uniqueIndex("lesson_session_explanation_requests_uq").on(t.lessonSessionId, t.purpose, t.focusStepId),
    learnerIdx: index("lesson_session_explanation_requests_learner_idx").on(t.learnerId, t.tenantId, t.createdAt),
    assetIdx: index("lesson_session_explanation_requests_asset_idx").on(t.assetId),
  }),
);

/**
 * Durable, leased render jobs (migration 0333) for SHARED explainer assets.
 * No learner identity: cost is attributed to the requesting tenant only.
 * queued → running → quality_check → ready | failed | cancelled | retired.
 */
export const lessonExplainerRenderJobs = pgTable(
  "lesson_explainer_render_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetId: uuid("asset_id").notNull(),
    renditionSet: text("rendition_set").notNull(),
    rendererVersion: text("renderer_version").notNull(),
    /** sha256(asset | rendition set | renderer version) — coalesces duplicates. */
    idempotencyKey: varchar("idempotency_key", { length: 80 }).notNull(),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    leaseOwner: text("lease_owner"),
    leaseExpiresAt: timestamp("lease_expires_at"),
    nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
    requestedByTenantId: varchar("requested_by_tenant_id", { length: 128 }),
    /** Generated clips may run only for a job admitted through overview prewarm. */
    aheadOfTime: boolean("ahead_of_time").notNull().default(false),
    overviewLevel: jsonb("overview_level").$type<OverviewLevelInput>(),
    lastError: text("last_error"),
    qcReport: jsonb("qc_report"),
    timings: jsonb("timings"),
    /** Measured render wall-clock seconds — the cost meter. */
    renderSeconds: integer("render_seconds"),
    queuedAt: timestamp("queued_at").notNull().defaultNow(),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    idemUq: uniqueIndex("lesson_explainer_render_jobs_idem_uq").on(t.idempotencyKey),
    claimIdx: index("lesson_explainer_render_jobs_claim_idx").on(t.status, t.nextAttemptAt),
    assetIdx: index("lesson_explainer_render_jobs_asset_idx").on(t.assetId),
  }),
);

/** Encoded artifacts of a ready render job (migration 0333); opaque storage keys only. */
export const lessonExplainerRenditions = pgTable(
  "lesson_explainer_renditions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id").notNull(),
    assetId: uuid("asset_id").notNull(),
    /** mp4 | low_data_mp4 | audio | poster | captions | transcript */
    kind: text("kind").notNull(),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    bytes: bigint("bytes", { mode: "number" }).notNull(),
    checksum: varchar("checksum", { length: 80 }).notNull(),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    /** Language of the narration/captions actually encoded. */
    language: varchar("language", { length: 16 }).notNull(),
    status: text("status").notNull().default("active"),
    expiresAt: timestamp("expires_at"),
    retiredAt: timestamp("retired_at"),
    retireReason: text("retire_reason"),
    /** When the retention sweep deleted the stored bytes (0336); the row stays as the record. */
    purgedAt: timestamp("purged_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    jobKindUq: uniqueIndex("lesson_explainer_renditions_job_kind_uq").on(t.jobId, t.kind),
    assetIdx: index("lesson_explainer_renditions_asset_idx").on(t.assetId, t.status),
    purgeIdx: index("lesson_explainer_renditions_purge_idx").on(t.status, t.purgedAt),
  }),
);

/** Atomic per-(day, tenant) render admission ledger (migration 0333). */
export const lessonExplainerRenderQuota = pgTable(
  "lesson_explainer_render_quota",
  {
    day: date("day").notNull(),
    tenantId: varchar("tenant_id", { length: 128 }).notNull(),
    used: integer("used").notNull().default(0),
  },
  (t) => ({
    pk: primaryKey({ name: "lesson_explainer_render_quota_pk", columns: [t.day, t.tenantId] }),
  }),
);
