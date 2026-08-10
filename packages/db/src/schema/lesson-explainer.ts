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
import {
  pgTable,
  text,
  integer,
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
