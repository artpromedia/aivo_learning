/**
 * F3 — qualified content sufficiency forecast (migration 0308).
 *
 * Owner: admin-svc content platform (platform namespace). The forecast is a
 * VERSIONED, declared-scenario computation over the inventories that already
 * exist (item bank active items, assessment bank approved+frozen items,
 * approved content packs, certified authored variants, active reviewed
 * generated scripts) — it never creates content and never counts a
 * possibility as inventory.
 *
 * Truth rules:
 *   * only currently licensed, reviewed, compatible, serving-qualified
 *     content counts; expired / withdrawn / quarantined / generated-but-
 *     unreviewed material is listed under `excluded` with the reason;
 *   * teaching, practice, independent check and delayed transfer probe are
 *     counted separately; purposeful spaced repetition is declared demand,
 *     accidental repetition / held-out leakage is a flagged risk;
 *   * scenarios are DECLARED usage (learners × sessions/week × items/session
 *     × exposure rules); assumptions, unknowns and confidence are recorded;
 *     no probability is invented for an uncalibrated model;
 *   * the first (skill, cell) where eligible supply < demand within the
 *     window is flagged with the planning window; a replenishment task is
 *     created once per (scope, skill, kind, language, mode) while open;
 *   * learner-level planning is NOT in these tables — they hold aggregates
 *     only (counts, never learner ids).
 */
import { sql } from "drizzle-orm";
import {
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

export const CONTENT_KINDS = [
  "teaching",
  "practice",
  "independent_check",
  "delayed_transfer_probe",
] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const CONTENT_SUFFICIENCY_HORIZONS = [30, 60, 90] as const;

/** A launch scope: what is being launched, for whom, with which access requirements. */
export const contentSufficiencyScopes = pgTable(
  "content_sufficiency_scopes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stable operator key, e.g. "district-x-math-g3-es". */
    scopeKey: text("scope_key").notNull(),
    /** Optional tenant this scope is planned for; null = platform launch scope. */
    tenantId: uuid("tenant_id"),
    name: text("name").notNull(),
    /** Target skills / curriculum objectives: [{ skillId, subject, gradeBand }] */
    targetSkills: jsonb("target_skills").notNull().default([]),
    /** Prerequisite band to include (e.g. one band below target). */
    prerequisiteBand: text("prerequisite_band"),
    /** BCP-47 instructional language. */
    language: varchar("language", { length: 20 }).notNull().default("en"),
    /** Response/access modes that must be supported (closed list in @aivo/content-pack). */
    responseModes: jsonb("response_modes").notNull().default([]),
    /** Required accommodations the content must be qualified for. */
    requiredAccommodations: jsonb("required_accommodations").notNull().default([]),
    /**
     * Declared usage scenario — never a prediction of every learner:
     * { learners, sessionsPerWeek, itemsPerSession: { teaching, practice,
     *   independent_check, delayed_transfer_probe }, maxExposuresPerItem,
     *   spacedRepetitionShare, note }
     */
    scenario: jsonb("scenario").notNull().default({}),
    /** draft | active | archived */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    version: integer("version").notNull().default(1),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_css_scope_key").on(t.scopeKey),
    index("idx_css_tenant").on(t.tenantId, t.status),
  ],
);

/** One immutable forecast per (scope, scope version, run). */
export const contentSufficiencyForecasts = pgTable(
  "content_sufficiency_forecasts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scopeId: uuid("scope_id")
      .notNull()
      .references(() => contentSufficiencyScopes.id, { onDelete: "cascade" }),
    scopeVersion: integer("scope_version").notNull(),
    runNo: integer("run_no").notNull(),
    asOf: timestamp("as_of").notNull().defaultNow(),
    /** complete | partial (an inventory source was unavailable). */
    coverage: varchar("coverage", { length: 16 }).notNull(),
    /** Per source: { source, status: available|unavailable|empty, counted, asOf, version } */
    inventorySources: jsonb("inventory_sources").notNull().default([]),
    /**
     * Per cell: [{ skillId, kind, language, responseMode, eligible, demand30,
     *   demand60, demand90, sufficient30, sufficient60, sufficient90,
     *   firstInsufficientDay|null, excluded: [{ reason, count }] }]
     */
    cells: jsonb("cells").notNull().default([]),
    /** First insufficient cell and its planning window, or null. */
    firstShortage: jsonb("first_shortage"),
    /** Declared assumptions and unknowns, verbatim from the scenario plus derived. */
    assumptions: jsonb("assumptions").notNull().default([]),
    unknowns: jsonb("unknowns").notNull().default([]),
    /** low | medium | high — declared, not computed from an uncalibrated model. */
    confidence: varchar("confidence", { length: 16 }).notNull().default("low"),
    /** Risks: accidental repetition, held-out leakage, unqualified generator use. */
    risks: jsonb("risks").notNull().default([]),
    /** sha256 over cells + sources, for reproducibility. */
    digest: varchar("digest", { length: 80 }).notNull(),
    computedBy: varchar("computed_by", { length: 128 }).notNull(),
    engineVersion: varchar("engine_version", { length: 40 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_csf_scope_version_run").on(t.scopeId, t.scopeVersion, t.runNo),
    index("idx_csf_scope").on(t.scopeId, t.createdAt),
  ],
);

export const REPLENISHMENT_TASK_STATES = [
  "queued",
  "in_review",
  "approved",
  "rejected",
  "fulfilled",
  "routed_alternative",
  "unavailable",
] as const;

/** Deduplicated replenishment task, owned and reviewed; never auto-filled by generation. */
export const contentReplenishmentTasks = pgTable(
  "content_replenishment_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scopeId: uuid("scope_id")
      .notNull()
      .references(() => contentSufficiencyScopes.id, { onDelete: "cascade" }),
    /** `<scopeId>:<skillId>:<kind>:<language>:<responseMode>` */
    dedupKey: text("dedup_key").notNull(),
    skillId: text("skill_id").notNull(),
    kind: varchar("kind", { length: 32 }).notNull(),
    language: varchar("language", { length: 20 }).notNull(),
    responseMode: varchar("response_mode", { length: 40 }).notNull().default("any"),
    shortfall: integer("shortfall").notNull(),
    planningWindowDays: integer("planning_window_days").notNull(),
    /** Forecast that opened (and last confirmed) the shortage. */
    openedByForecastId: uuid("opened_by_forecast_id").notNull(),
    lastConfirmedForecastId: uuid("last_confirmed_forecast_id").notNull(),
    ownerId: varchar("owner_id", { length: 128 }),
    ownerRole: varchar("owner_role", { length: 40 }),
    reviewState: varchar("review_state", { length: 24 }).notNull().default("queued"),
    /** Qualified alternative route when one exists ({ kind: 'authored_variant'|'bank_item', ref }). */
    alternative: jsonb("alternative"),
    reviewedBy: varchar("reviewed_by", { length: 128 }),
    reviewedAt: timestamp("reviewed_at"),
    reviewNote: text("review_note"),
    /** Supply delta an approved task is expected to add (used by the next forecast). */
    approvedSupply: integer("approved_supply"),
    expectedConfidence: real("expected_confidence"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_crt_open_dedup")
      .on(t.dedupKey)
      .where(sql`${t.reviewState} IN ('queued','in_review','approved')`),
    index("idx_crt_scope_state").on(t.scopeId, t.reviewState),
  ],
);

export type ContentSufficiencyForecast = typeof contentSufficiencyForecasts.$inferSelect;
