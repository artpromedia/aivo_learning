/**
 * Version-pinned reference shapes shared across the intelligence engine.
 *
 * Charter Workstream A1 requires exact `brainRevisionId`,
 * `governedProfileRevisionId`, `observedStateVersion`, `curriculumVersion`,
 * `accessPlanVersion`, and `policyVersion` pins on every affected record. The
 * `VersionPins` shape here is that pin set; records embed it (fully or
 * partially, per contract) so no learned adaptation can depend on ambiguous
 * Brain state.
 *
 * Ids are opaque non-empty strings: the freeze covers semantics, not id
 * formats, so services keep their own uuid/prefixed conventions.
 */

import type { ReadinessState, SubjectId } from "./vocabulary.js";

/* ---------------------------- Version pins ---------------------------- */

export interface VersionPins {
  /** Active approved Brain revision the record was computed against. */
  brainRevisionId: string;
  /** Governed profile revision (authorized-review workflow output). */
  governedProfileRevisionId: string;
  /** Monotonic version of observed learner state at decision time. */
  observedStateVersion: string;
  /** Curriculum graph version the record's nodes resolve against. */
  curriculumVersion: string;
  /** Approved access plan (accommodations are hard constraints). */
  accessPlanVersion: string;
  /** Next-best-action policy version that produced/consumed the record. */
  policyVersion: string;
}

/** Records that predate a pin dimension may carry a partial pin set, but every
 *  pin they do carry must be exact. */
export type PartialVersionPins = Partial<VersionPins>;

/* ------------------------- Governed profile --------------------------- */

/**
 * Reference to a governed profile revision. Shared invariant 7: observed
 * learner state may change from verified evidence; governed profile changes
 * require the authorized review workflow — so a revision is only `active`
 * after review approval, and history is immutable.
 */
export const GOVERNED_PROFILE_REVISION_STATUSES = [
  "draft",
  "pending-review",
  "approved",
  "active",
  "superseded",
  "rejected",
] as const;
export type GovernedProfileRevisionStatus =
  (typeof GOVERNED_PROFILE_REVISION_STATUSES)[number];

export interface GovernedProfileRevisionRef {
  learnerId: string;
  governedProfileRevisionId: string;
  status: GovernedProfileRevisionStatus;
  /** RFC3339 timestamp when this revision became active, absent otherwise. */
  activatedAt?: string;
}

/* ---------------------- Observed-state checkpoint --------------------- */

/**
 * Immutable checkpoint of observed learner state (Workstream A6). Checkpoints
 * are append-only; a checkpoint id never maps to different content.
 */
export interface ObservedStateCheckpointRef {
  learnerId: string;
  checkpointId: string;
  observedStateVersion: string;
  /** RFC3339 capture timestamp. */
  capturedAt: string;
}

/* -------------------------- Curriculum node --------------------------- */

/**
 * Node kinds of the curriculum authority graph (Workstream A4). Prerequisite
 * and compatibility relations are edges, not nodes, so they are not listed.
 */
export const CURRICULUM_NODE_KINDS = [
  "jurisdiction",
  "framework",
  "course",
  "unit",
  "standard",
  "objective",
  "skill",
  "subskill",
  "misconception",
  "assessment-item",
  "lesson",
  "activity",
  "rubric",
  "goal",
] as const;
export type CurriculumNodeKind = (typeof CURRICULUM_NODE_KINDS)[number];

export interface CurriculumNodeRef {
  nodeId: string;
  nodeKind: CurriculumNodeKind;
  subjectId: SubjectId;
  /** Curriculum graph version this node id resolves against. */
  curriculumVersion: string;
}

/* -------------------------- Content artifact -------------------------- */

/**
 * Reference to an approved content artifact. Shared invariant / Workstream A2:
 * lesson-content binding is by exact SHA-256, so consumers can prove the bytes
 * they rendered are the bytes that were approved.
 */
export const CONTENT_SOURCE_KINDS = [
  "authored",
  "generated",
  "district-ingested",
  "publisher-licensed",
  "teacher-submitted",
] as const;
export type ContentSourceKind = (typeof CONTENT_SOURCE_KINDS)[number];

export interface ContentArtifactRef {
  artifactId: string;
  /** Immutable artifact version; a version's sha256 never changes. */
  artifactVersion: string;
  /** Lowercase hex SHA-256 of the exact content bytes. */
  sha256: string;
  sourceKind: ContentSourceKind;
  /** License/provenance record id in the curriculum authority, when scoped. */
  licenseRef?: string;
}

/* ------------------------ Capability readiness ------------------------ */

/** Readiness of one named capability for a given scope (tenant/learner/subject). */
export interface CapabilityReadiness {
  capabilityId: string;
  state: ReadinessState;
  /** Stable machine reason codes; human copy is a product-plane concern. */
  reasonCodes: string[];
  /** RFC3339 timestamp the state was computed. */
  computedAt: string;
}
