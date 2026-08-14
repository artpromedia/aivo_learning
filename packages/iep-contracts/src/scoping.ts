/**
 * Canonical scoping, lineage, and audit shapes shared by every IEP domain
 * entity. Every canonical row binds to tenant → district → school → learner →
 * plan → version, carries creator/source audit fields, supersession lineage,
 * a data classification, and a retention class. These shapes are the contract
 * for @aivo/db `iep_*` tables and for every wire payload iep-svc serves.
 *
 * Zero-dependency by package rule; Zod twins live in `./schema`.
 */

import type { DataClassification, RetentionClass } from "./vocabulary.js";

/** UUID string (canonical primary keys are UUIDs). */
export type Uuid = string;

/** RFC3339 timestamp string — never a Date; JSON round-trips must be lossless. */
export type IsoDateTime = string;

/** Calendar date (YYYY-MM-DD) for legal effective dates. */
export type IsoDate = string;

/** Tenant → district → school → learner scope chain. */
export interface LearnerScope {
  tenantId: Uuid;
  districtId: Uuid;
  schoolId: Uuid;
  learnerId: Uuid;
}

/** Scope chain plus the plan/version binding for version-bound entities. */
export interface IepScope extends LearnerScope {
  planId: Uuid;
  /** The immutable version this row belongs to; absent only on plan-head rows. */
  versionId?: Uuid;
}

/** Legal effective period. `end` is absent while open-ended. */
export interface EffectivePeriod {
  start: IsoDate;
  end?: IsoDate;
}

/**
 * Who created the row and through which pathway. `source` distinguishes a
 * human entry from a migration backfill from an accepted AI proposal — an AI
 * proposal only ever lands via an applied recommendation, never directly.
 */
export const RECORD_SOURCES = [
  "human_entry",
  "migration",
  "applied_recommendation",
  "integration_sync",
  "system",
] as const;
export type RecordSource = (typeof RECORD_SOURCES)[number];

export interface AuditFields {
  createdAt: IsoDateTime;
  createdBy: Uuid;
  source: RecordSource;
  updatedAt?: IsoDateTime;
  updatedBy?: Uuid;
}

/**
 * Supersession / correction lineage. Corrections never overwrite: a corrected
 * row points at its predecessor and the predecessor is preserved.
 */
export interface Lineage {
  supersedesId?: Uuid;
  supersededById?: Uuid;
  correctionOfId?: Uuid;
  correctionReason?: string;
}

/** Governance envelope every canonical entity carries. */
export interface CanonicalRecord extends AuditFields, Lineage {
  id: Uuid;
  dataClassification: DataClassification;
  retentionClass: RetentionClass;
}

/**
 * A citation to a source record. Every material factual assertion the agent
 * makes must resolve to at least one of these; validators reject citations to
 * ids the tool receipts did not actually return.
 */
export interface EvidenceRef {
  /** Canonical evidence id (evidence snapshot item, observation, assessment, document…). */
  evidenceId: Uuid;
  /** Which store the id resolves in. */
  kind:
    | "evidence_snapshot_item"
    | "goal_observation"
    | "assessment"
    | "progress_report"
    | "service_delivery"
    | "meeting_record"
    | "parent_input"
    | "learner_input"
    | "team_observation"
    | "source_document_extract"
    | "brain_profile_revision"
    | "curriculum_objective";
  /** Optional anchor (page, item, probe index) inside the source. */
  anchor?: string;
}

/** Provenance-carrying id preserved from a migrated legacy store. */
export interface MigrationProvenance {
  sourceSystem: string;
  sourceTable: string;
  sourceId: string;
  migrationRunId: Uuid;
  /** SHA-256 of the source row as exported, for reconciliation. */
  sourceDigest: string;
}
