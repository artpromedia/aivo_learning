/**
 * PreK observation evidence (migration 0396; audit item B07) — and, since
 * migration 0400 (K6), KINDERGARTEN facilitator observations on the same
 * ladder, kept apart by `grade_band`.
 *
 * One row per OBSERVATION of one `k12w5-prek-<subject>` graph skill (PRE_K
 * rows) or one gradeBand-"K" skill of a kindergarten graph (K rows) on the
 * shared four-state observation ladder (`PREK_OBSERVATION_LEVELS` in
 * @aivo/skill-graphs): independent | prompted | partner_assisted |
 * not_observed. Only `independent` is a demonstrated skill; `prompted` and
 * `partner_assisted` are instructional facts recorded for planning the next
 * support fade; `not_observed` is a STATE (no opportunity, no engagement,
 * declined) that is never a score and never read as inability.
 *
 * Written by assessment-svc only: adult-assisted recording (a PARENT of the
 * learner, a TEACHER or THERAPIST with a live relationship, platform) and the
 * internal intake learning-svc's first-lesson probes deliver to. Nothing here
 * is a theta, a percentile, a grade equivalent or a clinical finding, and
 * the `baseline:<subject>` mastery anchors are untouched. K rows are
 * adult-reported, informational evidence: they never write the learner's
 * curriculum alignment.
 */
import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

/** Who recorded the observation: an adult role, or the server-side lesson probe. */
export const PREK_OBSERVER_ROLES = [
  "PARENT",
  "TEACHER",
  "THERAPIST",
  "PLATFORM_ADMIN",
  "system_probe",
] as const;
export type PrekObserverRole = (typeof PREK_OBSERVER_ROLES)[number];

/**
 * Where the evidence came from. `adult_observation`, `play_discovery` and
 * `facilitator_observation` (the K stage's PRE_SYMBOLIC step, K6) are
 * adult-reported (an adult watched and recorded); `first_lesson_probe` is the
 * learner's own performance on a lesson step the server graded. Consumers
 * keep them apart — adult-reported evidence is never relabelled as
 * independent performance.
 */
export const PREK_OBSERVATION_SOURCES = [
  "adult_observation",
  "first_lesson_probe",
  "play_discovery",
  "facilitator_observation",
] as const;
export type PrekObservationSource = (typeof PREK_OBSERVATION_SOURCES)[number];

/** The grade band a row belongs to; statuses are derived per band (K6). */
export const OBSERVATION_GRADE_BANDS = ["PRE_K", "K"] as const;
export type ObservationGradeBand = (typeof OBSERVATION_GRADE_BANDS)[number];

/** Bounds enforced by the service AND the column widths. */
export const PREK_OBSERVATION_NOTE_MAX = 280;
export const PREK_OBSERVATION_CUE_MAX = 200;

export const prekObservationEvidence = pgTable(
  "prek_observation_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** `k12w5-prek-<subject>` (PRE_K rows) or a kindergarten graph id (K rows, 0400). */
    graphId: varchar("graph_id", { length: 64 }).notNull(),
    /** The skill id — validated against @aivo/skill-graphs. */
    skillId: varchar("skill_id", { length: 160 }).notNull(),
    /** Universe subject token, e.g. "math", "social-studies" (PreK graph id suffix; K graph subject mapped). */
    subject: varchar("subject", { length: 48 }).notNull(),
    /** PRE_K | K — the band the row's status derivation belongs to (0400; default PRE_K). */
    gradeBand: varchar("grade_band", { length: 8 }).notNull().default("PRE_K"),
    subDomain: varchar("sub_domain", { length: 96 }),
    /** independent | prompted | partner_assisted | not_observed. */
    level: varchar("level", { length: 24 }).notNull(),
    /** The cue or prompt used (bounded; empty for an independent response). */
    cue: varchar("cue", { length: PREK_OBSERVATION_CUE_MAX }),
    observerRole: varchar("observer_role", { length: 32 }).notNull(),
    /** Null for `system_probe`. */
    observerUserId: uuid("observer_user_id"),
    /** adult_observation | first_lesson_probe | play_discovery | facilitator_observation. */
    source: varchar("source", { length: 32 }).notNull(),
    /** Lesson session id or other occasion reference. */
    sessionRef: varchar("session_ref", { length: 128 }),
    /** Lesson step / pack activity reference. */
    activityRef: varchar("activity_ref", { length: 128 }),
    /** The only free text; bounded. */
    note: varchar("note", { length: PREK_OBSERVATION_NOTE_MAX }),
    /** Observation protocol revision in force when recorded (0415; NULL on pre-0415 rows). */
    protocolRevision: varchar("protocol_revision", { length: 64 }),
    /** Reference to the active consent record in force when recorded (0415; NULL on pre-0415 rows). */
    consentBasisRef: varchar("consent_basis_ref", { length: 160 }),
    /** Unique per tenant — a replay inserts nothing. */
    idempotencyKey: varchar("idempotency_key", { length: 200 }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqTenantKey: uniqueIndex("uq_prek_observation_evidence_tenant_key").on(t.tenantId, t.idempotencyKey),
    learnerSkillIdx: index("idx_prek_observation_evidence_learner_skill").on(
      t.learnerId,
      t.skillId,
      t.observedAt,
    ),
    learnerSubjectIdx: index("idx_prek_observation_evidence_learner_subject").on(
      t.learnerId,
      t.subject,
      t.observedAt,
    ),
    learnerBandSubjectIdx: index("idx_prek_observation_evidence_learner_band_subject").on(
      t.learnerId,
      t.gradeBand,
      t.subject,
      t.observedAt,
    ),
  }),
);

export type PrekObservationEvidenceRow = typeof prekObservationEvidence.$inferSelect;
export type NewPrekObservationEvidenceRow = typeof prekObservationEvidence.$inferInsert;
