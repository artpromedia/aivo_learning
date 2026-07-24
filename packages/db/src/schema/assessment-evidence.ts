/**
 * Canonical assessment-evidence ledger (ADR 0009).
 *
 * `assessment_evidence` is the APPEND-ONLY unit of record behind every
 * learner-adaptive-profile assertion: one row per (construct, contributor,
 * submission) observation, with full provenance — who, in what role and
 * relationship, in which setting, with which supports, on which instrument
 * version. Rows are never updated or deleted; a correction appends a new row
 * with `supersedesEvidenceId` pointing at the old one, so contradictions and
 * history stay visible forever.
 *
 * `assessment_bundle_snapshots` pin the exact evidence set a synthesis run
 * consumed (ids + content hash + the selection rules applied), so every
 * profile revision can be replayed and audited against immutable inputs.
 */
import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

/**
 * Who produced a piece of evidence. `official` covers verified IEP/504 and
 * external evaluation records; `system` covers platform-derived telemetry.
 */
export const EVIDENCE_CONTRIBUTOR_ROLES = [
  "learner",
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "official",
  "system",
] as const;

/** The evidence taxonomy (ADR 0009 §1). Ordered roughly by directness. */
export const EVIDENCE_KINDS = [
  "self_report",
  "informant_report",
  "direct_observation",
  "direct_task",
  "standardized_record",
  "official_iep_504",
] as const;

/**
 * First-class declared-missing-data states. These clear the value and are
 * themselves evidence (of a coverage gap) — never coerced into a guess.
 */
export const EVIDENCE_KNOWLEDGE_STATES = ["not_observed", "not_applicable", "unsure"] as const;

export const assessmentEvidence = pgTable(
  "assessment_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** Source row id (parent/teacher/therapist assessment, baseline session, IEP profile…). */
    sourceAssessmentId: varchar("source_assessment_id", { length: 160 }),
    /** What kind of source row `sourceAssessmentId` points at (table-ish discriminator). */
    sourceKind: varchar("source_kind", { length: 60 }),
    contributorId: varchar("contributor_id", { length: 160 }),
    /** EVIDENCE_CONTRIBUTOR_ROLES member. */
    contributorRole: varchar("contributor_role", { length: 30 }).notNull(),
    /**
     * Free-form relationship to the learner ("mother", "grandparent", "after
     * school caregiver"). NEVER used to infer education-decision authority.
     */
    contributorRelationship: varchar("contributor_relationship", { length: 80 }),
    /** Professional discipline where applicable (speech, occupational, …). */
    discipline: varchar("discipline", { length: 40 }),
    /** Shared construct-registry id, e.g. "EF-01", "COM-01", "MTH-PLACEMENT". */
    constructId: varchar("construct_id", { length: 60 }).notNull(),
    /** Profile domain the construct belongs to (attention, communication, …). */
    domain: varchar("domain", { length: 60 }).notNull(),
    /** EVIDENCE_KINDS member. */
    evidenceKind: varchar("evidence_kind", { length: 30 }).notNull(),
    /** Typed payload: scalar | string[] | number | narrative — with scale/unit. */
    value: jsonb("value"),
    scale: varchar("scale", { length: 60 }),
    unit: varchar("unit", { length: 30 }),
    /** EVIDENCE_KNOWLEDGE_STATES member — set iff the contributor declined to guess. */
    knowledgeState: varchar("knowledge_state", { length: 20 }),
    /** Observation context. */
    setting: varchar("setting", { length: 120 }),
    observedFrom: timestamp("observed_from"),
    observedTo: timestamp("observed_to"),
    frequency: varchar("frequency", { length: 60 }),
    durationMinutes: varchar("duration_minutes", { length: 30 }),
    /** independent | reminders | steps | physical — support level during the observation. */
    independenceLevel: varchar("independence_level", { length: 40 }),
    /** Prompts/accommodations in force when the evidence was produced. */
    promptsUsed: jsonb("prompts_used").default([]),
    administrationLanguage: varchar("administration_language", { length: 30 }),
    responseMode: varchar("response_mode", { length: 30 }),
    instrumentName: varchar("instrument_name", { length: 120 }),
    instrumentVersion: varchar("instrument_version", { length: 60 }),
    itemId: varchar("item_id", { length: 120 }),
    /** e.g. ["rushed_administration", "interrupted", "partial_section"] */
    validityFlags: jsonb("validity_flags").default([]),
    /** Verified source document (IEP upload, evaluation report) where applicable. */
    sourceDocumentId: varchar("source_document_id", { length: 160 }),
    /** Appended correction chain — the superseded row is kept forever. */
    supersedesEvidenceId: uuid("supersedes_evidence_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    learnerConstructIdx: index("assessment_evidence_learner_construct_idx").on(
      t.learnerId,
      t.constructId,
      t.createdAt,
    ),
    learnerIdx: index("assessment_evidence_learner_idx").on(t.tenantId, t.learnerId, t.createdAt),
    sourceIdx: index("assessment_evidence_source_idx").on(t.sourceAssessmentId),
  }),
);

export type AssessmentEvidenceRow = typeof assessmentEvidence.$inferSelect;

/**
 * Immutable pin of the evidence set one synthesis run consumed. A profile
 * revision references exactly one snapshot; replaying the synthesizer over
 * the snapshot's evidence ids must reproduce the revision (SYNTHESIS_VERSION
 * + selection rules are recorded for that purpose).
 */
export const assessmentBundleSnapshots = pgTable(
  "assessment_bundle_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** Ordered evidence-row ids included in the bundle. */
    evidenceIds: jsonb("evidence_ids").notNull().default([]),
    /** SHA-256 over the canonical serialization of the included evidence. */
    contentHash: varchar("content_hash", { length: 71 }).notNull(),
    /** The deterministic selection rules applied (latest-per-contributor etc.). */
    selectionRules: jsonb("selection_rules").notNull().default({}),
    /** Per-contributor summary {contributorId, role, relationship, sourceAssessmentId, completedAt}. */
    contributorSummary: jsonb("contributor_summary").notNull().default([]),
    /** Declared coverage gaps at snapshot time (constructs with no/insufficient evidence). */
    missingEvidence: jsonb("missing_evidence").notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    learnerIdx: index("assessment_bundle_snapshots_learner_idx").on(
      t.tenantId,
      t.learnerId,
      t.createdAt,
    ),
  }),
);

export type AssessmentBundleSnapshotRow = typeof assessmentBundleSnapshots.$inferSelect;
