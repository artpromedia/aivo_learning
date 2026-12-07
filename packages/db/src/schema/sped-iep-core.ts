/**
 * Canonical IEP legal record — core entities (`sped_` family).
 *
 * The persistence layer for services/iep-svc, the SOLE writer of the IEP
 * legal record. Column design mirrors the frozen contracts in
 * @aivo/iep-contracts (scoping.ts, domain-core.ts) field-for-field; closed
 * vocabularies live there and are referenced here in doc comments — the
 * database stores them as varchar so vocabulary evolution is a contracts
 * release, not a migration.
 *
 * This is a PARALLEL CANONICAL set: the legacy `iep_profiles` / `iep_goals`
 * tables remain untouched (repo precedent: `nces_districts` beside the
 * legacy `districts`). Nothing here references the legacy tables.
 *
 * Truth rules encoded structurally:
 *   * The active legal document is NOT one mutable JSON blob: typed rows
 *     compose an immutable, content-addressed `sped_iep_versions` snapshot;
 *     signatures bind to `content_hash`, never to a mutable row.
 *   * Corrections never overwrite: every domain table carries
 *     `superseded_by_id` / `correction_of_id` / `correction_reason` lineage
 *     and the predecessor row is preserved.
 *   * Goal progress is measurement-grade: observations bind to an exact
 *     goal/objective/measurement-plan VERSION, keep their native unit and
 *     channel, and are idempotent on (tenant_id, source_event_id).
 *   * Progress statuses come only from the team-approved measurement plan's
 *     decision rule — no universal thresholds exist anywhere in this schema.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Creation pathway for a canonical row (contracts `RECORD_SOURCES`). An AI
 * proposal only ever lands via `applied_recommendation` — there is no
 * pathway for a model to write the legal record directly.
 */
export const SPED_RECORD_SOURCES = [
  "human_entry",
  "migration",
  "applied_recommendation",
  "integration_sync",
  "system",
] as const;
export type SpedRecordSource = (typeof SPED_RECORD_SOURCES)[number];

/* ----------------------- Shared column fragments ------------------------ */
/* Each helper returns FRESH builders per call so tables never share state. */

/** Tenant → district → school → learner scope chain (contracts LearnerScope). */
export const spedLearnerScope = () => ({
  tenantId: uuid("tenant_id").notNull(),
  districtId: uuid("district_id").notNull(),
  schoolId: uuid("school_id").notNull(),
  learnerId: uuid("learner_id").notNull(),
});

/** Creator/source audit fields (contracts AuditFields). `created_by` is null only for system-produced rows. */
export const spedAudit = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  createdBy: uuid("created_by"),
  /** SPED_RECORD_SOURCES member. */
  source: varchar("source", { length: 30 }).notNull().default("human_entry"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: uuid("updated_by"),
});

/** Supersession / correction lineage (contracts Lineage). Corrections append; predecessors are preserved. */
export const spedLineage = () => ({
  supersededById: uuid("superseded_by_id"),
  correctionOfId: uuid("correction_of_id"),
  correctionReason: text("correction_reason"),
});

/**
 * Governance envelope (contracts CanonicalRecord). `data_classification` is a
 * DATA_CLASSIFICATIONS member, `retention_class` a RETENTION_CLASSES member;
 * defaults are per-table and overridable per row for edge cases.
 */
export const spedGovernance = (classification: string, retention: string) => ({
  dataClassification: varchar("data_classification", { length: 40 })
    .notNull()
    .default(classification),
  retentionClass: varchar("retention_class", { length: 40 }).notNull().default(retention),
});

/**
 * Migration provenance (contracts MigrationProvenance), nullable on every
 * migratable table: the deterministic source→canonical trace kept on the row
 * itself so reconciliation never depends on a join. `source_digest` is the
 * SHA-256 of the source row as exported.
 */
export const spedMigrationProvenance = () => ({
  sourceSystem: varchar("source_system", { length: 80 }),
  sourceTable: varchar("source_table", { length: 120 }),
  sourceId: varchar("source_id", { length: 160 }),
  migrationRunId: uuid("migration_run_id"),
  sourceDigest: varchar("source_digest", { length: 80 }),
});

/* ---------------------------- IDEA timeline ----------------------------- */

/**
 * Discrete IDEA process events with their policy-computed deadline chain.
 * `event_type` is an IDEA_EVENT_TYPES member. A deadline this event STARTS
 * is (starts_timeline_rule_id, starts_due_date); a deadline it SATISFIES
 * points back at the starting event. Deadline math comes from the active
 * compliance pack — never hard-coded here.
 */
export const spedIdeaEvents = pgTable(
  "sped_idea_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id"),
    eventType: varchar("event_type", { length: 40 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    /** Compliance-pack timeline rule this event starts, with its computed due date. */
    startsTimelineRuleId: varchar("starts_timeline_rule_id", { length: 120 }),
    startsDueDate: date("starts_due_date"),
    /** Compliance-pack timeline rule this event satisfies, and the event that started it. */
    satisfiesTimelineRuleId: varchar("satisfies_timeline_rule_id", { length: 120 }),
    satisfiesIdeaEventId: uuid("satisfies_idea_event_id"),
    note: text("note"),
    compliancePackVersionId: uuid("compliance_pack_version_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_idea_events_tenant_learner_idx").on(t.tenantId, t.learnerId, t.occurredAt),
    index("sped_idea_events_type_idx").on(t.tenantId, t.eventType, t.occurredAt),
    /** Open-deadline scans ("what is due when") for compliance dashboards. */
    index("sped_idea_events_due_idx").on(t.tenantId, t.startsDueDate),
  ],
);

/* ------------------------------ Plan head -------------------------------- */

/**
 * The one plan head per learner per effective period. `lifecycle_state` is
 * an IEP_LIFECYCLE_STATES member (the 15-state ADR 0010 lifecycle, reused
 * verbatim). The head is the only mutable spine row; the legal document
 * itself lives in immutable `sped_iep_versions` snapshots referenced by
 * `active_version_id` (no FK: the plan↔version pair is mutually referential
 * and version rows carry the validated plan_id FK).
 *
 * Eligibility is entered by the AUTHORIZED HUMAN TEAM — there is no pathway
 * for AI to derive or write it.
 */
export const spedIepPlans = pgTable(
  "sped_iep_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    lifecycleState: varchar("lifecycle_state", { length: 30 })
      .notNull()
      .default("evidence_collecting"),
    /**
     * iep | section_504 | mtss_tier2 | mtss_tier3 (DB-09, 0484). Every plan
     * written before 0484 is an IEP. The database refuses any other value and
     * any change to a stored plan's type: open a new plan instead.
     */
    planType: varchar("plan_type", { length: 20 }).notNull().default("iep"),
    activeVersionId: uuid("active_version_id"),
    effectiveStart: date("effective_start"),
    effectiveEnd: date("effective_end"),
    annualReviewDue: date("annual_review_due"),
    reevaluationDue: date("reevaluation_due"),
    eligibilityPrimaryCategory: varchar("eligibility_primary_category", { length: 80 }),
    eligibilitySecondaryCategory: varchar("eligibility_secondary_category", { length: 80 }),
    eligibilityDecidedAt: date("eligibility_decided_at"),
    eligibilityDecidedByMeetingId: uuid("eligibility_decided_by_meeting_id"),
    eligibilityEnteredBy: uuid("eligibility_entered_by"),
    compliancePackVersionId: uuid("compliance_pack_version_id"),
    /**
     * IDEA rights transfer at the age of majority (34 C.F.R. §300.520). Once
     * set, consent-decision authority moves from the guardian to the
     * eligible student themself (`lib/authz.ts` `requireConsentDecisionAuthority`
     * / `domain/consent.ts` `canDecideConsent`); the guardian retains VIEW
     * access. `rightsTransferNoticeId` points at the `sped_notices` row
     * (notice_type `age_of_majority`) documenting the required prior notice.
     */
    rightsTransferredAt: timestamp("rights_transferred_at", { withTimezone: true }),
    rightsTransferNoticeId: uuid("rights_transfer_notice_id"),
    /**
     * The language (BCP 47 tag) the team recorded for written notice to the
     * parent (34 C.F.R. §300.503(c); DB-15, 0480). A new notice defaults to
     * it. Set together with who recorded it and when, or not at all (CHECK
     * in the migration).
     */
    parentNoticeLanguage: varchar("parent_notice_language", { length: 30 }),
    parentNoticeLanguageRecordedBy: uuid("parent_notice_language_recorded_by"),
    parentNoticeLanguageRecordedAt: timestamp("parent_notice_language_recorded_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_iep_plans_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_iep_plans_lifecycle_idx").on(t.tenantId, t.lifecycleState),
    index("sped_iep_plans_review_due_idx").on(t.tenantId, t.annualReviewDue),
  ],
);

/**
 * Immutable, content-addressed snapshot of the full legal document. Rows are
 * NEVER updated after activation; supersession stamps `superseded_at` and
 * state. `content_hash` is SHA-256 over the normalized typed content — the
 * exact bytes signatures bind to. `state` is an IEP_VERSION_STATES member
 * (draft | active | superseded | historical | voided); `reason` is one of
 * initial | annual_review | reevaluation | amendment | correction | migration.
 */
export const spedIepVersions = pgTable(
  "sped_iep_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    /** Monotonic within the plan (v0 = first draft). */
    versionNumber: integer("version_number").notNull(),
    state: varchar("state", { length: 20 }).notNull().default("draft"),
    contentHash: varchar("content_hash", { length: 80 }).notNull(),
    /** Evidence snapshot the version was drafted against. */
    evidenceSnapshotId: uuid("evidence_snapshot_id"),
    evidenceSnapshotHash: varchar("evidence_snapshot_hash", { length: 80 }),
    effectiveStart: date("effective_start"),
    effectiveEnd: date("effective_end"),
    amendmentOfVersionId: uuid("amendment_of_version_id"),
    reason: varchar("reason", { length: 30 }).notNull(),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    uniqueIndex("sped_iep_versions_plan_number_uq").on(t.planId, t.versionNumber),
    index("sped_iep_versions_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_iep_versions_plan_state_idx").on(t.planId, t.state),
    // Backing key for composite (version_id, plan_id) FKs — a referrer can
    // then bind a version to the exact plan structurally (C07, 0285; first
    // used by sped_consents_version_plan_fk).
    unique("sped_iep_versions_id_plan_uq").on(t.id, t.planId),
  ],
);

/** Version-bound scope: learner chain plus the exact immutable version a row belongs to. */
export const spedIepScope = () => ({
  ...spedLearnerScope(),
  planId: uuid("plan_id")
    .notNull()
    .references(() => spedIepPlans.id),
  versionId: uuid("version_id")
    .notNull()
    .references(() => spedIepVersions.id),
});

/* ---------------------------- Present levels ----------------------------- */

/**
 * PLAAFP — one row per area within a version. Every material claim carries
 * `evidence` (EvidenceRef[]); an uncited material statement is a release-gate
 * defect upstream, not a database concern, but the refs are stored verbatim
 * so audits can resolve them.
 */
export const spedPresentLevels = pgTable(
  "sped_present_levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    area: varchar("area", { length: 120 }).notNull(),
    narrative: text("narrative").notNull(),
    /** How the disability affects involvement/progress in the general curriculum. */
    generalCurriculumImpact: text("general_curriculum_impact"),
    strengths: jsonb("strengths").notNull().default([]),
    needs: jsonb("needs").notNull().default([]),
    parentInput: text("parent_input"),
    learnerInput: text("learner_input"),
    /** EvidenceRef[] — citations behind every claim. */
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_present_levels_version_idx").on(t.versionId),
    index("sped_present_levels_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* -------------------------------- Goals ---------------------------------- */

/**
 * Annual measurable goals. `standard_refs` / `skill_refs` are the ONLY
 * sanctioned mapping mechanism to curriculum standards and the skill graph —
 * subject-substring matching is structurally impossible against this table.
 * `measurement_plan_id` points at the CURRENT team-approved plan (no FK: the
 * goal↔measurement-plan pair is mutually referential and the measurement
 * plan carries the validated goal_id FK).
 */
export const spedGoals = pgTable(
  "sped_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    /** Condition, behavior, criterion, timeframe — the full goal statement. */
    statement: text("statement").notNull(),
    domain: varchar("domain", { length: 80 }).notNull(),
    /** [{framework, code, description?}] explicit standard links. */
    standardRefs: jsonb("standard_refs").notNull().default([]),
    /** [{skillGraphId, skillId}] explicit skill-graph links. */
    skillRefs: jsonb("skill_refs").notNull().default([]),
    baselineStatement: text("baseline_statement").notNull(),
    targetStatement: text("target_statement").notNull(),
    measurementPlanId: uuid("measurement_plan_id"),
    /** Whether benchmarks/short-term objectives are policy-required for this learner. */
    objectivesRequired: boolean("objectives_required").notNull().default(false),
    /** EvidenceRef[]. */
    evidence: jsonb("evidence").notNull().default([]),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_goals_version_idx").on(t.versionId),
    index("sped_goals_plan_idx").on(t.planId),
    index("sped_goals_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Benchmarks / short-term objectives under a goal, ordered by `sequence`. */
export const spedObjectives = pgTable(
  "sped_objectives",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => spedGoals.id),
    statement: text("statement").notNull(),
    sequence: integer("sequence").notNull(),
    criterion: text("criterion").notNull(),
    targetDate: date("target_date"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
    /** [{skillGraphId, skillId}] explicit skill-graph links, as on goals (DB-11, 0496). */
    skillRefs: jsonb("skill_refs").notNull().default([]),
    /** [{framework, code, description?}] explicit standard links, as on goals (DB-11, 0496). */
    standardRefs: jsonb("standard_refs").notNull().default([]),
  },
  (t) => [
    index("sped_objectives_goal_idx").on(t.goalId, t.sequence),
    index("sped_objectives_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* -------------------------- Measurement plans ---------------------------- */

/**
 * Team-approved, VERSIONED measurement plan — the only pathway to a progress
 * status. `metric_type` is a METRIC_TYPES member and keeps its native `unit`
 * (no generic percentage coercion); `direction` is increase | decrease |
 * maintain. The decision rule (`decision_rule_kind` + `decision_rule_params`)
 * is validated per kind upstream and evaluated deterministically; universal
 * 50/80% thresholds do not exist. Editing a plan creates the next
 * `plan_version` — unique (goal_id, plan_version) pins observation lineage.
 */
export const spedMeasurementPlans = pgTable(
  "sped_measurement_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => spedGoals.id),
    objectiveId: uuid("objective_id"),
    planVersion: integer("plan_version").notNull().default(1),
    skillRefs: jsonb("skill_refs").notNull().default([]),
    standardRefs: jsonb("standard_refs").notNull().default([]),
    instrument: varchar("instrument", { length: 160 }).notNull(),
    metricType: varchar("metric_type", { length: 40 }).notNull(),
    unit: varchar("unit", { length: 60 }).notNull(),
    direction: varchar("direction", { length: 12 }).notNull(),
    baselineValue: real("baseline_value").notNull(),
    baselineAsOf: date("baseline_as_of").notNull(),
    baselineNote: text("baseline_note"),
    targetValue: real("target_value").notNull(),
    targetBy: date("target_by").notNull(),
    targetNote: text("target_note"),
    /** [{at, value}] expected trajectory checkpoints between baseline and target. */
    expectedTrajectory: jsonb("expected_trajectory").notNull().default([]),
    /** e.g. "three_consecutive_below_aimline", "four_point_trend", "gas_scale". */
    decisionRuleKind: varchar("decision_rule_kind", { length: 60 }).notNull(),
    /** Rule parameters (window sizes, consecutive counts, bands) — validated per kind. */
    decisionRuleParams: jsonb("decision_rule_params").notNull().default({}),
    /** daily | weekly | biweekly | monthly | quarterly. */
    cadencePeriod: varchar("cadence_period", { length: 12 }).notNull(),
    cadencePerPeriod: integer("cadence_per_period").notNull(),
    settings: jsonb("settings").notNull().default([]),
    responsibleCollectorId: uuid("responsible_collector_id"),
    responsibleCollectorRole: varchar("responsible_collector_role", { length: 80 }).notNull(),
    /** Below this count the decision rule reports insufficient_data — no trend claims. */
    minimumObservations: integer("minimum_observations").notNull(),
    /** OBSERVATION_CHANNELS members collected — independent/supported are never merged. */
    channels: jsonb("channels").notNull().default([]),
    generalizationSettings: jsonb("generalization_settings").notNull().default([]),
    maintenanceIntervalDays: integer("maintenance_interval_days"),
    dataQualityRules: jsonb("data_quality_rules").notNull().default([]),
    approvedByTeamAt: timestamp("approved_by_team_at", { withTimezone: true }),
    effectiveStart: date("effective_start").notNull(),
    effectiveEnd: date("effective_end"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    uniqueIndex("sped_measurement_plans_goal_version_uq").on(t.goalId, t.planVersion),
    index("sped_measurement_plans_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ----------------------------- Observations ------------------------------ */

/**
 * One measurement event, exactly linked to goal + measurement plan VERSION.
 * Idempotent on (tenant_id, source_event_id) so durable consumers can replay
 * producer streams safely. Exclusion never deletes: excluded rows keep
 * `excluded_reason/by/at` and stay visible; corrections append a new row with
 * `correction_of_id` lineage. `channel` is independent | supported —
 * `support_detail` carries the prompt level when supported. `value_raw` is in
 * the plan's native unit; `normalized_value` is set ONLY where mathematically
 * valid for the metric type.
 *
 * `plan_id`/`version_id`/`goal_id`/`measurement_plan_id`/
 * `measurement_plan_version` are NULLABLE: unlinked evidence (no matching
 * goal, or a goal with no active measurement plan —
 * `domain/progress/linkage.ts` `resolveGoalLinks`) persists as a literal row
 * with null links rather than only a `sped_tasks` assignment row, so it
 * stays queryable and human-assignable
 * (`PATCH /api/iep/observations/:id/assign-goal`). `learner_id` (and the
 * rest of `spedLearnerScope`) stays NOT NULL — an observation always has
 * SOME tenant/learner even before it has a plan/goal. `domain/progress/
 * compute.ts` filters inclusion on `measurementPlanId === plan.id`, so a
 * null-link row can never enter a progress computation (`null` never equals
 * a uuid).
 */
export const spedGoalObservations = pgTable(
  "sped_goal_observations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id").references(() => spedIepPlans.id),
    versionId: uuid("version_id").references(() => spedIepVersions.id),
    goalId: uuid("goal_id").references(() => spedGoals.id),
    objectiveId: uuid("objective_id"),
    measurementPlanId: uuid("measurement_plan_id").references(() => spedMeasurementPlans.id),
    measurementPlanVersion: integer("measurement_plan_version"),
    /** probe | teacher_entry | provider_entry | tutor_session | mastery_evidence | cbm | work_sample | external_assessment. */
    sourceKind: varchar("source_kind", { length: 40 }).notNull(),
    instrument: varchar("instrument", { length: 160 }).notNull(),
    skillRefs: jsonb("skill_refs").notNull().default([]),
    observerId: uuid("observer_id"),
    observerRole: varchar("observer_role", { length: 80 }).notNull(),
    setting: varchar("setting", { length: 120 }).notNull(),
    channel: varchar("channel", { length: 20 }).notNull(),
    supportDetail: text("support_detail"),
    accessBarriers: jsonb("access_barriers").notNull().default([]),
    /**
     * NULLABLE (0278): a producer event that carries no measurement stores
     * an explicit unknown (NULL), never a fabricated 0 — a real measured
     * zero and "no score reported" must stay distinguishable in the legal
     * record. `domain/progress/compute.ts` filters non-finite values, so an
     * unknown can never enter a trend/level computation.
     */
    valueRaw: real("value_raw"),
    valueNumerator: real("value_numerator"),
    valueDenominator: real("value_denominator"),
    normalizedValue: real("normalized_value"),
    /** high | medium | low. */
    quality: varchar("quality", { length: 10 }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    /** EvidenceRef for the underlying artifact (work sample, session, probe sheet). */
    evidenceArtifact: jsonb("evidence_artifact"),
    /**
     * Producer event id — the ROW key (unique per tenant). A single-goal
     * observation stores the producer key as-is; a multi-goal observation
     * stores one row per goal as `<key>:<goal_id>`; a correction row stores
     * `<original row key>:correction:<uuid>`.
     */
    sourceEventId: varchar("source_event_id", { length: 160 }).notNull(),
    /**
     * C06 (0288): the LOGICAL producer key of this row — `source_event_id`
     * with the two suffix conventions above stripped. STORED GENERATED from
     * the row's own columns (never written by code, correct for every writer
     * and every historical row). Ingestion looks up the whole family of a
     * key by (tenant_id, source_event_root) before writing, so a reused key
     * re-resolved to other goals is refused instead of landing as extra rows.
     */
    sourceEventRoot: varchar("source_event_root", { length: 160 }).generatedAlwaysAs(
      sql`CASE WHEN "goal_id" IS NOT NULL AND right(regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', ''), 37) = ':' || "goal_id"::text THEN left(regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', ''), length(regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', '')) - 37) ELSE regexp_replace("source_event_id", '(:correction:[0-9a-f-]{36})+$', '') END`,
    ),
    /**
     * C06 (0283): envelope id of the `sped_outbox` row that ANNOUNCES this
     * row, committed in the SAME transaction: `iep.goal_observation.recorded`
     * for an ingested/assigned row, `iep.goal_observation.corrected` for a
     * correction row (`correction_of_id` set). NULL on a goal-linked row is a
     * historical gap (repaired by replay or the reconciliation script); NULL
     * on an unlinked row is expected until a human assigns the goal.
     */
    recordedEventId: uuid("recorded_event_id"),
    /**
     * C06 (0283): sha256 of the normalized ingestion input. A replay of the
     * same (tenant, source_event_id) key with a different fingerprint is a
     * conflicting payload and is refused, never silently returned.
     */
    inputFingerprint: varchar("input_fingerprint", { length: 80 }),
    /**
     * C06 (0292): the plan id `input_fingerprint` was computed with (the plan
     * resolved at the first write, or when a legacy row's fingerprint was
     * stamped on a verified replay). Written once by the ingestion core and
     * never rewritten — `plan_id` may be re-scoped by a human assignment
     * (assign-goal onto a goal of the learner's newer plan), so a replay is
     * compared against THIS plan, not the mutable `plan_id`.
     */
    inputFingerprintPlanId: uuid("input_fingerprint_plan_id"),
    excludedReason: text("excluded_reason"),
    excludedBy: uuid("excluded_by"),
    excludedAt: timestamp("excluded_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    uniqueIndex("sped_goal_observations_source_event_uq").on(t.tenantId, t.sourceEventId),
    index("sped_goal_observations_goal_idx").on(t.goalId, t.observedAt),
    index("sped_goal_observations_mp_idx").on(t.measurementPlanId, t.measurementPlanVersion),
    index("sped_goal_observations_tenant_learner_idx").on(t.tenantId, t.learnerId, t.observedAt),
    /** Reconciliation poll: goal-linked rows whose recorded event is missing (0283). */
    index("sped_goal_observations_missing_event_idx")
      .on(t.tenantId, t.observedAt)
      .where(sql`${t.goalId} IS NOT NULL AND ${t.recordedEventId} IS NULL`),
    /** Replay-identity family lookup by the logical producer key (0288). */
    index("sped_goal_observations_source_root_idx").on(t.tenantId, t.sourceEventRoot),
  ],
);

/* ------------------------- Progress computation --------------------------- */

/**
 * Deterministic decision-rule output for one goal at one point in time.
 * Immutable; recomputation appends. `status` is a GOAL_PROGRESS_STATUSES
 * member (insufficient_data blocks any trend claim). Channel-separated
 * levels/trends live in jsonb keyed by channel — never merged into one
 * number. `decision_trace` records the rule kind and fired conditions so
 * every historical status is auditable and replayable.
 */
export const spedProgressSnapshots = pgTable(
  "sped_progress_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    versionId: uuid("version_id")
      .notNull()
      .references(() => spedIepVersions.id),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => spedGoals.id),
    objectiveId: uuid("objective_id"),
    measurementPlanId: uuid("measurement_plan_id")
      .notNull()
      .references(() => spedMeasurementPlans.id),
    measurementPlanVersion: integer("measurement_plan_version").notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 40 }).notNull(),
    /** Partial<Record<channel, {value, asOf}>>. */
    currentLevel: jsonb("current_level").notNull().default({}),
    /** Partial<Record<channel, {slopePerWeek, observationCount} | null>>. */
    trend: jsonb("trend").notNull().default({}),
    expectedValueNow: real("expected_value_now"),
    /** Worded sufficiency, never a bare score. */
    sufficiency: text("sufficiency").notNull(),
    observationCount: integer("observation_count").notNull(),
    includedObservationIds: jsonb("included_observation_ids").notNull().default([]),
    excludedObservationIds: jsonb("excluded_observation_ids").notNull().default([]),
    /** {lastCheckAt, maintained} when a maintenance check ran. */
    maintenance: jsonb("maintenance"),
    /** {settings, demonstratedIn} generalization evidence. */
    generalization: jsonb("generalization"),
    dataFreshAsOf: timestamp("data_fresh_as_of", { withTimezone: true }).notNull(),
    interventionPhase: varchar("intervention_phase", { length: 60 }),
    /** {rule, fired[]} — decision-rule evaluation trace. */
    decisionTrace: jsonb("decision_trace").notNull().default({}),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
  },
  (t) => [
    index("sped_progress_snapshots_goal_idx").on(t.goalId, t.computedAt),
    index("sped_progress_snapshots_tenant_learner_idx").on(t.tenantId, t.learnerId, t.computedAt),
  ],
);

/* --------------------------- Progress reports ----------------------------- */

/**
 * Immutable periodic progress report. AI may draft narratives; RELEASE is a
 * human act (`released_by/at`) and delivery/acknowledgement are tracked for
 * the parent-communication record. Per-goal bindings (snapshot ids, plan
 * versions, narratives with provenance) are pinned in `goals` jsonb;
 * `content_hash` is SHA-256 over the released content.
 */
export const spedProgressReports = pgTable(
  "sped_progress_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    versionId: uuid("version_id")
      .notNull()
      .references(() => spedIepVersions.id),
    reportingPeriodStart: date("reporting_period_start").notNull(),
    reportingPeriodEnd: date("reporting_period_end").notNull(),
    reportingPeriodLabel: varchar("reporting_period_label", { length: 80 }).notNull(),
    /** [{goalId, measurementPlanId, measurementPlanVersion, progressSnapshotId, status, narrative, narrativeProvenance, evidence}]. */
    goals: jsonb("goals").notNull().default([]),
    /** [{servicePrescriptionId, prescribedMinutes, deliveredMinutes, missedSessions, makeupOwed}]. */
    serviceFidelityContext: jsonb("service_fidelity_context").notNull().default([]),
    reviewedBy: uuid("reviewed_by"),
    releasedBy: uuid("released_by"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    deliveryMethod: varchar("delivery_method", { length: 60 }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    acknowledgedBy: uuid("acknowledged_by"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    language: varchar("language", { length: 30 }).notNull().default("en"),
    /** TRANSLATION_STATES member. */
    translation: varchar("translation", { length: 30 }).notNull().default("not_required"),
    contentHash: varchar("content_hash", { length: 80 }).notNull(),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_progress_reports_plan_idx").on(t.planId, t.reportingPeriodStart),
    index("sped_progress_reports_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type SpedIdeaEventRow = typeof spedIdeaEvents.$inferSelect;
export type SpedIepPlanRow = typeof spedIepPlans.$inferSelect;
export type SpedIepVersionRow = typeof spedIepVersions.$inferSelect;
export type SpedPresentLevelRow = typeof spedPresentLevels.$inferSelect;
export type SpedGoalRow = typeof spedGoals.$inferSelect;
export type SpedObjectiveRow = typeof spedObjectives.$inferSelect;
export type SpedMeasurementPlanRow = typeof spedMeasurementPlans.$inferSelect;
export type SpedGoalObservationRow = typeof spedGoalObservations.$inferSelect;
export type SpedProgressSnapshotRow = typeof spedProgressSnapshots.$inferSelect;
export type SpedProgressReportRow = typeof spedProgressReports.$inferSelect;
