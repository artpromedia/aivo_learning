/**
 * F1 — learning-error correction and content/scorer recall (migration 0306).
 *
 * Owner: learning-svc owns the INCIDENT lifecycle (identification, impact
 * preview, quarantine, authorized adjudication, recompute orchestration,
 * reconciliation, closure). It never rewrites canonical mastery: the
 * recompute is requested from mastery-svc through its own adjudication
 * ledger (`mastery_observation_adjudications`, same migration, written only
 * by mastery-svc), and brain projections re-fold through the existing
 * mastery-svc → brain_states aggregate path. Original attempts
 * (`mastery_observations`, `mastery_observation_intake`, `lesson_sessions`)
 * are NEVER updated or deleted by anything in this module — every
 * correction is a new, attributed record.
 *
 * Truth rules:
 *   * an impact report that hit its scan cap is `partial` and can never be
 *     presented as complete coverage;
 *   * a quarantine blocks NEW serving and makes resumed/offline clients
 *     revalidate; it cannot erase content a client already displayed;
 *   * an adjudication names the incident, reason, actor, versions and the
 *     original verdict it stands beside;
 *   * jobs are idempotent, batched, checkpointed, leased, retried and
 *     dead-lettered; every record touched gets a receipt;
 *   * nothing here touches `brain_states.active_accommodations`, teacher
 *     `grade_scores`, or any approval record.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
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

/** What was wrong. Closed vocabulary; the impact scan is keyed by it. */
export const LEARNING_CORRECTION_INCIDENT_KINDS = [
  /** A served content version (cv1 digest) carried a wrong answer key. */
  "content_version",
  /** A generated lesson script (generated_lesson_scripts.id) was defective. */
  "generated_script",
  /** A grading rubric version mis-graded a response kind. */
  "rubric_version",
  /** A scorer/model version (mastery_observations.model_version) mis-scored. */
  "scorer_version",
] as const;
export type LearningCorrectionIncidentKind = (typeof LEARNING_CORRECTION_INCIDENT_KINDS)[number];

export const LEARNING_CORRECTION_INCIDENT_STATUSES = [
  "identified",
  "impact_previewed",
  "quarantined",
  "correcting",
  "recomputing",
  "reconciling",
  "closed",
  "cancelled",
] as const;
export type LearningCorrectionIncidentStatus =
  (typeof LEARNING_CORRECTION_INCIDENT_STATUSES)[number];

/** Legal forward transitions (server-owned; the route refuses anything else). */
export const LEARNING_CORRECTION_TRANSITIONS: Record<
  LearningCorrectionIncidentStatus,
  readonly LearningCorrectionIncidentStatus[]
> = {
  identified: ["impact_previewed", "quarantined", "cancelled"],
  impact_previewed: ["impact_previewed", "quarantined", "correcting", "cancelled"],
  quarantined: ["impact_previewed", "correcting", "cancelled"],
  correcting: ["impact_previewed", "recomputing", "cancelled"],
  recomputing: ["recomputing", "reconciling", "correcting"],
  reconciling: ["reconciling", "closed", "recomputing"],
  closed: [],
  cancelled: [],
};

export const learningCorrectionIncidents = pgTable(
  "learning_correction_incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Caller-supplied idempotency key (replay returns the same incident). */
    incidentKey: text("incident_key").notNull(),
    /** Null = platform-wide content; set = scoped to one tenant's evidence. */
    tenantId: uuid("tenant_id"),
    kind: varchar("kind", { length: 32 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("identified"),
    /**
     * The exact affected identity: { contentVersion?, generatedScriptId?,
     * templateId?, itemIds?: string[], rubricVersion?, scorerVersion?,
     * subject?, skillIds?: string[] }.
     */
    affectedRef: jsonb("affected_ref").notNull(),
    /** Serving window the defect was live for (bounds the scan). */
    servingWindowStart: timestamp("serving_window_start").notNull(),
    servingWindowEnd: timestamp("serving_window_end"),
    /**
     * Authoritative references for the correction: the corrected key per
     * item ({ itemId: correctResponseKey }), replacement content version,
     * approval/evidence references. Required before adjudication.
     */
    authoritativeRefs: jsonb("authoritative_refs").notNull().default({}),
    reason: text("reason").notNull(),
    openedBy: varchar("opened_by", { length: 128 }).notNull(),
    openedByRole: varchar("opened_by_role", { length: 40 }).notNull(),
    closedBy: varchar("closed_by", { length: 128 }),
    closedAt: timestamp("closed_at"),
    closureReason: text("closure_reason"),
    /** Optimistic version; every mutation requires the expected version. */
    version: integer("version").notNull().default(1),
    /** Adult-facing explanation template (never names other learners). */
    adultExplanation: text("adult_explanation"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lci_incident_key").on(t.incidentKey),
    index("idx_lci_status").on(t.status, t.createdAt),
    index("idx_lci_tenant").on(t.tenantId, t.createdAt),
  ],
);

export const LEARNING_CORRECTION_IMPACT_CLASSES = [
  "known_affected",
  "uncertain_lineage",
  "already_corrected",
  "unaffected",
] as const;
export type LearningCorrectionImpactClass = (typeof LEARNING_CORRECTION_IMPACT_CLASSES)[number];

export const LEARNING_CORRECTION_RECORD_KINDS = [
  "intake_batch",
  "mastery_observation",
  "lesson_session",
  "gradebook_entry",
  "web_skill_mastery",
  "finding",
  "recommendation",
  "notification_task",
  "learner_skill_mastery",
] as const;
export type LearningCorrectionRecordKind = (typeof LEARNING_CORRECTION_RECORD_KINDS)[number];

/** One dry-run impact report per scan run; `partial` when the cap was hit. */
export const learningCorrectionImpactReports = pgTable(
  "learning_correction_impact_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id")
      .notNull()
      .references(() => learningCorrectionIncidents.id, { onDelete: "cascade" }),
    runNo: integer("run_no").notNull(),
    /** complete | partial */
    coverage: varchar("coverage", { length: 16 }).notNull(),
    scanCap: integer("scan_cap").notNull(),
    /** { knownAffected, uncertainLineage, alreadyCorrected, unaffected, learners, tenants } */
    counts: jsonb("counts").notNull().default({}),
    /** Which sources were scanned and the window used; which were unavailable. */
    scope: jsonb("scope").notNull().default({}),
    asOf: timestamp("as_of").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_lcir_incident_run").on(t.incidentId, t.runNo)],
);

/** Per-record classification with the lineage that justified it. */
export const learningCorrectionImpactRecords = pgTable(
  "learning_correction_impact_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id")
      .notNull()
      .references(() => learningCorrectionIncidents.id, { onDelete: "cascade" }),
    reportId: uuid("report_id")
      .notNull()
      .references(() => learningCorrectionImpactReports.id, { onDelete: "cascade" }),
    recordKind: varchar("record_kind", { length: 32 }).notNull(),
    recordId: text("record_id").notNull(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id"),
    classification: varchar("classification", { length: 24 }).notNull(),
    /** Why: { contentVersion, itemIds, eventIds, via, note } — ids only, no prose. */
    lineage: jsonb("lineage").notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lcir_record").on(t.reportId, t.recordKind, t.recordId),
    index("idx_lcir_incident_class").on(t.incidentId, t.classification),
    index("idx_lcir_learner").on(t.learnerId),
  ],
);

export const CONTENT_QUARANTINE_SCOPE_KINDS = [
  "content_version",
  "generated_script",
  "template",
  "item",
  "rubric_version",
  "scorer_version",
] as const;
export type ContentQuarantineScopeKind = (typeof CONTENT_QUARANTINE_SCOPE_KINDS)[number];

/**
 * Active quarantine = refuse NEW serving of the scope and tell resumed /
 * offline clients to revalidate before submitting accepted scoring
 * evidence. Lifting a quarantine keeps the row (status lifted) so a
 * client that revalidated during the window can explain what it saw.
 */
export const contentServingQuarantines = pgTable(
  "content_serving_quarantines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id")
      .notNull()
      .references(() => learningCorrectionIncidents.id, { onDelete: "cascade" }),
    scopeKind: varchar("scope_kind", { length: 32 }).notNull(),
    scopeValue: text("scope_value").notNull(),
    /** active | lifted */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    /** Safe replacement for new serving: { contentVersion?, generatedScriptId?, templateId?, note? } */
    replacementRef: jsonb("replacement_ref"),
    /** What a client must do with saved work: keep_saved_work | resubmit_against_replacement | review_required */
    savedWorkPolicy: varchar("saved_work_policy", { length: 40 })
      .notNull()
      .default("keep_saved_work"),
    reason: text("reason").notNull(),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    liftedBy: varchar("lifted_by", { length: 128 }),
    liftedAt: timestamp("lifted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_csq_active_scope")
      .on(t.scopeKind, t.scopeValue)
      .where(sql`${t.status} = 'active'`),
    index("idx_csq_incident").on(t.incidentId),
  ],
);

export const EVIDENCE_ADJUDICATION_KINDS = ["retract", "correct", "annotate", "uphold"] as const;
export type EvidenceAdjudicationKind = (typeof EVIDENCE_ADJUDICATION_KINDS)[number];

export const EVIDENCE_ADJUDICATION_EVIDENCE_KINDS = [
  "mastery_observation",
  "intake_batch",
  "lesson_session_item",
] as const;

/**
 * learning-svc's adjudication record: the incident-side decision about one
 * piece of evidence. The ORIGINAL verdict is copied in (`original`) and the
 * underlying row is left untouched. Delivery to the owner (mastery-svc)
 * goes through the correction job, which records a receipt per record.
 */
export const evidenceAdjudications = pgTable(
  "evidence_adjudications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id")
      .notNull()
      .references(() => learningCorrectionIncidents.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id").notNull(),
    evidenceKind: varchar("evidence_kind", { length: 32 }).notNull(),
    /** mastery_observations.event_id | intake observation_id | <sessionId>:<itemId> */
    evidenceRef: text("evidence_ref").notNull(),
    adjudication: varchar("adjudication", { length: 16 }).notNull(),
    /** Immutable copy of the verdict being adjudicated ({ correct, responseKey, contentVersion, … }). */
    original: jsonb("original").notNull().default({}),
    /** For `correct`: { correct: boolean } — the re-graded truth. Null correct ⇒ review required. */
    corrected: jsonb("corrected"),
    reason: text("reason").notNull(),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    /** service | platform_admin | educator_approval */
    authority: varchar("authority", { length: 32 }).notNull(),
    contentVersion: text("content_version"),
    rubricVersion: text("rubric_version"),
    scorerVersion: text("scorer_version"),
    /** Set when the owner acknowledged the adjudication (receipt id). */
    deliveredAt: timestamp("delivered_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_ea_incident_evidence").on(t.incidentId, t.evidenceKind, t.evidenceRef),
    index("idx_ea_learner").on(t.learnerId, t.incidentId),
  ],
);

export const LEARNING_CORRECTION_JOB_KINDS = [
  "impact_scan",
  "quarantine_fanout",
  "recompute",
  "reconcile",
] as const;
export type LearningCorrectionJobKind = (typeof LEARNING_CORRECTION_JOB_KINDS)[number];

export const LEARNING_CORRECTION_JOB_STATUSES = [
  "pending",
  "running",
  "completed",
  "failed",
  "dead_letter",
] as const;

/**
 * Batched, checkpointed, leased job. `checkpoint` holds the last processed
 * cursor (learner id / record id) so a restart resumes; `lease_owner` /
 * `lease_expires_at` make concurrent runners safe; `attempts` ≥
 * `max_attempts` ⇒ dead_letter (replay = reset to pending by an operator).
 */
export const learningCorrectionJobs = pgTable(
  "learning_correction_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    incidentId: uuid("incident_id")
      .notNull()
      .references(() => learningCorrectionIncidents.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 }).notNull(),
    runNo: integer("run_no").notNull().default(1),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    batchSize: integer("batch_size").notNull().default(50),
    checkpoint: jsonb("checkpoint").notNull().default({}),
    /** { total, processed, recomputed, retracted, reviewRequired, preserved, skipped, failed } */
    totals: jsonb("totals").notNull().default({}),
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    lastError: text("last_error"),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    startedAt: timestamp("started_at"),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lcj_incident_kind_run").on(t.incidentId, t.kind, t.runNo),
    index("idx_lcj_status").on(t.status, t.updatedAt),
  ],
);

export const LEARNING_CORRECTION_RECEIPT_OUTCOMES = [
  "recomputed",
  "retracted",
  "review_required",
  "preserved_newer",
  "skipped_unaffected",
  "already_corrected",
  "quarantined",
  "superseded",
  "failed",
] as const;
export type LearningCorrectionReceiptOutcome = (typeof LEARNING_CORRECTION_RECEIPT_OUTCOMES)[number];

/** Per-record receipt. Idempotent per (job, record). */
export const learningCorrectionReceipts = pgTable(
  "learning_correction_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => learningCorrectionJobs.id, { onDelete: "cascade" }),
    incidentId: uuid("incident_id").notNull(),
    recordKind: varchar("record_kind", { length: 32 }).notNull(),
    recordId: text("record_id").notNull(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id"),
    outcome: varchar("outcome", { length: 24 }).notNull(),
    /** Owner-side before/after, replay counts, or the failure. Ids only. */
    detail: jsonb("detail").notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lcr_job_record").on(t.jobId, t.recordKind, t.recordId),
    index("idx_lcr_incident_outcome").on(t.incidentId, t.outcome),
    index("idx_lcr_learner").on(t.learnerId),
  ],
);

/* ───────────────── mastery-svc owned (same migration) ───────────────── */

/**
 * mastery-svc's own adjudication ledger (SQLAlchemy twin in
 * services/mastery-svc/src/mastery_svc/models/tables.py). The owner applies
 * a retraction/correction by REPLAYING the observation log for the
 * (learner, skill) with the adjudicated rows skipped/overridden, from the
 * cold-start prior, through the same BKT update — deterministic and
 * idempotent per (event_id, incident_key). The original observation row is
 * never changed.
 */
export const masteryObservationAdjudications = pgTable(
  "mastery_observation_adjudications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id").notNull(),
    skillId: text("skill_id").notNull(),
    /** mastery_observations.event_id */
    eventId: text("event_id").notNull(),
    incidentKey: text("incident_key").notNull(),
    /** retract | correct */
    adjudication: varchar("adjudication", { length: 16 }).notNull(),
    /** For `correct`: the replacement correctness. */
    correctedCorrect: boolean("corrected_correct"),
    /** Copy of the original row's correctness at adjudication time. */
    originalCorrect: boolean("original_correct"),
    reason: text("reason").notNull(),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    sourceService: varchar("source_service", { length: 64 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_moa_event_incident").on(t.eventId, t.incidentKey),
    index("idx_moa_learner_skill").on(t.learnerId, t.skillId),
  ],
);

/** Append-only recompute ledger: one row per (learner, skill, incident) replay. */
export const learnerSkillMasteryRecomputes = pgTable(
  "learner_skill_mastery_recomputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id"),
    learnerId: uuid("learner_id").notNull(),
    skillId: text("skill_id").notNull(),
    incidentKey: text("incident_key").notNull(),
    /** recomputed | review_required | unchanged */
    outcome: varchar("outcome", { length: 24 }).notNull(),
    before: jsonb("before").notNull().default({}),
    after: jsonb("after").notNull().default({}),
    observationsReplayed: integer("observations_replayed").notNull().default(0),
    retracted: integer("retracted").notNull().default(0),
    corrected: integer("corrected").notNull().default(0),
    modelVersion: text("model_version"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_lsmr_learner_skill_incident").on(t.learnerId, t.skillId, t.incidentKey),
    index("idx_lsmr_incident").on(t.incidentKey),
  ],
);
