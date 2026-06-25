/**
 * Brain Clone durable job + provenance store (state-machine foundation).
 *
 * These tables make the Brain Clone an auditable, resumable process instead of a synchronous,
 * fire-and-forget call (see docs/brain-clone-state-machine.md and docs/brain-profile-provenance.md):
 *
 *   • brain_clone_jobs            — one row per build attempt; its `status` is the durable state machine.
 *   • brain_clone_job_events      — append-only per-stage ledger (timestamp, source/worker, explanation,
 *                                   optional failure reason, associated profile revision) — backs live
 *                                   progress and replay without inventing percentages.
 *   • brain_profile_sources       — provenance: every input that fed a revision, authorized or excluded.
 *   • brain_profile_decisions     — each conclusion shown to the parent, with confidence + inference flag.
 *   • brain_profile_evidence      — links a decision to the specific evidence behind it.
 *   • brain_profile_conflicts     — recorded disagreements (never silently resolved) + the safer choice.
 *   • brain_profile_parent_corrections — field-level corrections that create a reviewable revision.
 *
 * Conventions mirror learner_brain_profiles / brain_profile_approvals: app-generated TEXT ids (no FK),
 * ISO-8601 TEXT timestamps, JSONB for variable-shape payloads, tenant-scoped indexes. Additive only.
 */
import { pgTable, text, integer, boolean, jsonb, index } from "drizzle-orm/pg-core";

export const brainCloneJobs = pgTable(
  "brain_clone_jobs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    /** The profile revision this job produces (null until generated). */
    profileRevision: integer("profile_revision"),
    /** Durable Brain Clone state machine value (see lib/brain-clone CLONE_STATUSES). */
    status: text("status").notNull(),
    /** Versions of the assessments/evidence the build consumed, for reproducibility. */
    assessmentVersions: jsonb("assessment_versions").notNull().default({}),
    /** Hash of the evidence snapshot the build read — detects superseding evidence. */
    sourceSnapshotHash: text("source_snapshot_hash"),
    startedAt: text("started_at"),
    completedAt: text("completed_at"),
    failedAt: text("failed_at"),
    failureCode: text("failure_code"),
    retryCount: integer("retry_count").notNull().default(0),
    generatorVersion: text("generator_version"),
    policyVersion: text("policy_version"),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    learnerIdx: index("brain_clone_jobs_learner_idx").on(t.learnerId, t.tenantId),
    statusIdx: index("brain_clone_jobs_status_idx").on(t.status),
  }),
);

export const brainCloneJobEvents = pgTable(
  "brain_clone_job_events",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id").notNull(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    /** The state/stage reached (CloneStatus). */
    status: text("status").notNull(),
    /** Optional explanatory stage id (StageId). */
    stage: text("stage"),
    /** Worker / service / actor that produced this event. */
    source: text("source").notNull(),
    /** Human-readable status explanation surfaced to the parent. */
    explanation: text("explanation"),
    /** Populated only for failure events. */
    failureReason: text("failure_reason"),
    profileRevision: integer("profile_revision"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    jobIdx: index("brain_clone_job_events_job_idx").on(t.jobId),
    learnerIdx: index("brain_clone_job_events_learner_idx").on(t.learnerId, t.tenantId),
  }),
);

export const brainProfileSources = pgTable(
  "brain_profile_sources",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    brainProfileId: text("brain_profile_id").notNull(),
    profileRevision: integer("profile_revision").notNull(),
    /** SourceType (parent_report, learner_baseline, teacher_report, iep_document, system_inference…). */
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id"),
    contributorUserId: text("contributor_user_id"),
    contributorRole: text("contributor_role"),
    /** false → evidence was excluded; see excludedReason. */
    authorized: boolean("authorized").notNull().default(true),
    /** unauthorized | expired | invalid (when excluded). */
    excludedReason: text("excluded_reason"),
    extractedFields: jsonb("extracted_fields").notNull().default({}),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    learnerIdx: index("brain_profile_sources_learner_idx").on(t.learnerId, t.tenantId),
    revisionIdx: index("brain_profile_sources_revision_idx").on(t.brainProfileId, t.profileRevision),
  }),
);

export const brainProfileDecisions = pgTable(
  "brain_profile_decisions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    brainProfileId: text("brain_profile_id").notNull(),
    profileRevision: integer("profile_revision").notNull(),
    /** ProfileCategory (strengths, accessibility, communication, tutor_strategies…). */
    category: text("category").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    /** string[] — concrete "AIVO will…" learning effects. */
    whatChanges: jsonb("what_changes").notNull().default([]),
    /** ConfidenceLevel. */
    confidence: text("confidence").notNull(),
    /** True when this conclusion is an AIVO inference (never attributed to a human). */
    isInference: boolean("is_inference").notNull().default(false),
    needsMoreEvidence: boolean("needs_more_evidence").notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    learnerIdx: index("brain_profile_decisions_learner_idx").on(t.learnerId, t.tenantId),
    revisionIdx: index("brain_profile_decisions_revision_idx").on(t.brainProfileId, t.profileRevision),
  }),
);

export const brainProfileEvidence = pgTable(
  "brain_profile_evidence",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    decisionId: text("decision_id").notNull(),
    /** SourceType backing the decision. */
    sourceType: text("source_type").notNull(),
    /** Specific detail, e.g. "stronger comprehension with audio support". */
    detail: text("detail"),
    sourceRef: text("source_ref"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    decisionIdx: index("brain_profile_evidence_decision_idx").on(t.decisionId),
    learnerIdx: index("brain_profile_evidence_learner_idx").on(t.learnerId, t.tenantId),
  }),
);

export const brainProfileConflicts = pgTable(
  "brain_profile_conflicts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    brainProfileId: text("brain_profile_id").notNull(),
    profileRevision: integer("profile_revision").notNull(),
    category: text("category").notNull(),
    area: text("area").notNull(),
    description: text("description").notNull(),
    /** safer_option | needs_followup | lowered_confidence. */
    resolution: text("resolution").notNull(),
    /** EvidenceRef[] of the disagreeing sources. */
    sources: jsonb("sources").notNull().default([]),
    parentCopy: text("parent_copy").notNull(),
    resolvedAt: text("resolved_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    learnerIdx: index("brain_profile_conflicts_learner_idx").on(t.learnerId, t.tenantId),
    revisionIdx: index("brain_profile_conflicts_revision_idx").on(t.brainProfileId, t.profileRevision),
  }),
);

export const brainProfileParentCorrections = pgTable(
  "brain_profile_parent_corrections",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    learnerId: text("learner_id").notNull(),
    brainProfileId: text("brain_profile_id").notNull(),
    profileRevision: integer("profile_revision").notNull(),
    /** Links to the approval this correction was folded into, if any. */
    approvalId: text("approval_id"),
    actorUserId: text("actor_user_id").notNull(),
    /** Dotted path of the corrected field, e.g. "accommodations.read_aloud". */
    fieldPath: text("field_path").notNull(),
    originalValue: jsonb("original_value"),
    correctedValue: jsonb("corrected_value"),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    learnerIdx: index("brain_profile_parent_corrections_learner_idx").on(t.learnerId, t.tenantId),
    revisionIdx: index("brain_profile_parent_corrections_revision_idx").on(t.brainProfileId, t.profileRevision),
  }),
);
