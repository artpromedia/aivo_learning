/**
 * Versioned, curriculum-reviewed assessment bank (Adaptive Baseline V2).
 *
 * Replaces the code-authored fallback bank with synthetic distractors and a
 * uniform placeholder difficulty. Each bank VERSION is immutable once frozen;
 * items carry authored answer choices + distractors and CALIBRATED IRT a/b/c
 * parameters with calibration provenance (method, sample size, run id).
 */
import {
  boolean,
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

export const assessmentBankVersions = pgTable(
  "assessment_bank_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Logical bank id (e.g. "baseline-core"). */
    bankId: varchar("bank_id", { length: 64 }).notNull(),
    /** Immutable semantic version, e.g. "v1.0.0". */
    version: varchar("version", { length: 32 }).notNull(),
    /** sha256 of the frozen item set — pins the exact bank contents. */
    contentHash: varchar("content_hash", { length: 71 }).notNull(),
    /** Curriculum reviewer sign-off. */
    reviewedBy: text("reviewed_by").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull(),
    /**
     * Review gate (migration 0179): "approved" | "pending_review". FROZEN
     * means immutable; APPROVED means human-reviewed content. They are
     * deliberately distinct — an AI-authored bank freezes (so its contents
     * are pinned for the review queue) but serves in production only once a
     * human review flips this to approved. Default approved grandfathers the
     * pre-existing v1 row, which carries its own review attribution.
     */
    reviewState: varchar("review_state", { length: 20 }).notNull().default("approved"),
    /** Once frozen the version is immutable (import tooling refuses edits). */
    frozen: boolean("frozen").notNull().default(false),
    frozenAt: timestamp("frozen_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqBankVersion: uniqueIndex("uq_assessment_bank_version").on(t.bankId, t.version),
    bankIdx: index("idx_assessment_bank_versions_bank").on(t.bankId),
  }),
);

export const assessmentBankItems = pgTable(
  "assessment_bank_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bankVersionId: uuid("bank_version_id").notNull(),
    /** Stable authoring id, unique within a bank version. */
    itemKey: varchar("item_key", { length: 96 }).notNull(),
    subject: varchar("subject", { length: 48 }).notNull(),
    skillId: varchar("skill_id", { length: 128 }).notNull(),
    /**
     * The @aivo/skill-graphs catalogue id this item measures (migration 0387;
     * BD-3). Filled by the import from the ADJUDICATED crosswalk's "mapped"
     * entries only — needs_review and unmapped stay NULL, never guessed. A v3
     * bank requires it on every item.
     */
    graphSkillId: varchar("graph_skill_id", { length: 160 }),
    /** Graph sub-domain grouping (e.g. a CCSS math domain), when known. */
    subDomain: varchar("sub_domain", { length: 96 }),
    gradeBand: varchar("grade_band", { length: 16 }),
    standardCode: varchar("standard_code", { length: 64 }),
    surface: varchar("surface", { length: 32 }).notNull().default("multiple_choice"),
    prompt: text("prompt").notNull(),
    /** Authored answer choices: [{ id, label, correct }] — includes real
     *  authored distractors (NOT synthesised at runtime). */
    choices: jsonb("choices").notNull(),
    /** id of the correct choice. */
    answerKey: varchar("answer_key", { length: 32 }).notNull(),
    /** Authored hint ladder (presentation-only). */
    hints: jsonb("hints").notNull().default([]),
    modalities: jsonb("modalities").notNull().default([]),
    lightReading: boolean("light_reading").notNull().default(false),
    /** Calibrated 3-PL IRT parameters. */
    irtA: doublePrecision("irt_a").notNull(),
    irtB: doublePrecision("irt_b").notNull(),
    irtC: doublePrecision("irt_c").notNull().default(0),
    /** Calibration provenance: how a/b/c were derived. */
    calibrationMethod: varchar("calibration_method", { length: 48 }).notNull(),
    calibrationSampleSize: integer("calibration_sample_size").notNull().default(0),
    calibrationRunId: varchar("calibration_run_id", { length: 96 }),
    calibratedAt: timestamp("calibrated_at", { withTimezone: true }),
    // ---- Four-area Discovery content (migration 0297, implementation
    // contract §6). NULL = not recorded, which serving reads as today's
    // item: an academic_irt, English, multiple-choice item.
    /**
     * academic_irt | sel_task | communication_measure (CHECKed). A
     * non-academic measure labels only its own subject (sel_task → sel,
     * communication_measure → speech); a Speech-named subject requires
     * communication_measure (academic_irt and NULL are both refused) —
     * reading MCQs are never relabelled as Speech.
     */
    measure: varchar("measure", { length: 32 }),
    /** Learner response modes the task supports (non-empty array of RESPONSE_MODES). */
    responseModes: jsonb("response_modes"),
    /** Content language tag (e.g. "en", "es-MX"). */
    contentLanguage: varchar("content_language", { length: 35 }),
    /** Evidence format of a non-multiple-choice task ({ criteria: [...] }). */
    rubric: jsonb("rubric"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqItem: uniqueIndex("uq_assessment_bank_item").on(t.bankVersionId, t.itemKey),
    versionIdx: index("idx_assessment_bank_items_version").on(t.bankVersionId),
    subjectIdx: index("idx_assessment_bank_items_subject").on(t.bankVersionId, t.subject),
  }),
);

/**
 * Per-graph-skill baseline evidence (migration 0387; BD-3 item 3).
 *
 * One row per ANSWERED baseline item that carries a `graph_skill_id`:
 * the outcome (correct | incorrect | skipped) plus the item's difficulty,
 * written atomically inside the baseline finalize transaction by
 * assessment-svc and read by learning-svc's lesson planner so the first
 * lessons can target real missed skills. EVIDENCE, not mastery — the
 * `baseline:<subject>` learner_skill_mastery anchors are untouched.
 */
export const baselineSkillEvidence = pgTable(
  "baseline_skill_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    sessionId: uuid("session_id").notNull(),
    subject: varchar("subject", { length: 48 }).notNull(),
    graphSkillId: varchar("graph_skill_id", { length: 160 }).notNull(),
    subDomain: varchar("sub_domain", { length: 96 }),
    itemKey: varchar("item_key", { length: 96 }).notNull(),
    /** correct | incorrect | skipped (a skip is never scored as wrong). */
    outcome: varchar("outcome", { length: 16 }).notNull(),
    difficulty: doublePrecision("difficulty"),
    standardCode: varchar("standard_code", { length: 64 }),
    bankVersion: varchar("bank_version", { length: 32 }),
    source: varchar("source", { length: 32 }).notNull().default("baseline_v2"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uqSessionItem: uniqueIndex("uq_baseline_skill_evidence_session_item").on(
      t.sessionId,
      t.itemKey,
    ),
    learnerSkillIdx: index("idx_baseline_skill_evidence_learner_skill").on(
      t.learnerId,
      t.graphSkillId,
    ),
    learnerSubjectIdx: index("idx_baseline_skill_evidence_learner_subject").on(
      t.learnerId,
      t.subject,
    ),
  }),
);
