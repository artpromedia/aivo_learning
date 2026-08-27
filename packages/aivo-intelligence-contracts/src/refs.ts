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
  /**
   * Active approved Brain revision the record was computed against. A Brain
   * revision in main is identified by the pair (brain_state_id,
   * brain_version) — `brain_states` versions in place, so the id alone is
   * not a revision. This pin is the canonical composite encoding of that
   * pair: `composeBrainRevisionId(brainStateId, brainVersion)`.
   */
  brainRevisionId: string;
  /**
   * Governed profile revision (authorized-review workflow output): the uuid
   * of a `learner_adaptive_profiles` row, persisted across main as
   * `profile_revision_id` / `learning_profile_revision_id`.
   */
  governedProfileRevisionId: string;
  /**
   * Monotonic integer version of observed learner state at decision time
   * (`learner_observed_state_checkpoints.version`, unique per learner).
   */
  observedStateVersion: number;
  /** Curriculum graph version the record's nodes resolve against. */
  curriculumVersion: string;
  /** Approved access plan (accommodations are hard constraints). */
  accessPlanVersion: string;
  /** Next-best-action policy version that produced/consumed the record. */
  policyVersion: string;
}

/* ------------------------ Brain revision identity ---------------------- */

/**
 * Canonical encoding of the (brainStateId, brainVersion) pair as one opaque
 * pin. Format: `<brainStateId>@v<brainVersion>`.
 */
export function composeBrainRevisionId(brainStateId: string, brainVersion: number): string {
  if (brainStateId.length === 0 || !Number.isInteger(brainVersion) || brainVersion < 0) {
    throw new Error("brainStateId must be non-empty and brainVersion a non-negative integer");
  }
  return `${brainStateId}@v${brainVersion}`;
}

export function parseBrainRevisionId(
  pin: string,
): { brainStateId: string; brainVersion: number } | null {
  const at = pin.lastIndexOf("@v");
  if (at <= 0) return null;
  const version = Number(pin.slice(at + 2));
  if (!Number.isInteger(version) || version < 0) return null;
  return { brainStateId: pin.slice(0, at), brainVersion: version };
}

/**
 * Brain approval lifecycle — mirrors packages/db/src/schema/approval-contract
 * and brain-svc's `brain_states.approval_status` (ADR 0042 parity pair). The
 * literals are restated here (this package stays dependency-free of the
 * schema graph); the vocabulary test pins them against drift.
 */
export const BRAIN_APPROVAL_STATUSES = [
  "pending_parent_review",
  "approved",
  "amended",
  "declined",
] as const;
export type BrainApprovalStatus = (typeof BRAIN_APPROVAL_STATUSES)[number];

/** Statuses from which a lesson pipeline MAY teach (the teach gate's set). */
export const TEACHING_APPROVAL_STATUSES = ["approved", "amended"] as const;
export type TeachingApprovalStatus = (typeof TEACHING_APPROVAL_STATUSES)[number];

/**
 * The Brain identity pin tutor-svc already emits (`BrainIdentity` in
 * services/tutor-svc, columns from migrations 0178/0184 on tutor_sessions,
 * lesson_sessions, learning_paths, homework_sessions, gradebook_entries).
 * All-null means "no approved Brain revision available" — services return it
 * rather than fabricating provenance.
 */
export interface BrainIdentity {
  brainStateId: string | null;
  brainVersion: number | null;
  brainApprovalStatus: BrainApprovalStatus | null;
  /** uuid of the approved learner_adaptive_profiles revision. */
  profileRevisionId: string | null;
}

/** Records that predate a pin dimension may carry a partial pin set, but every
 *  pin they do carry must be exact. */
export type PartialVersionPins = Partial<VersionPins>;

/* ------------------------- Governed profile --------------------------- */

/**
 * Reference to a governed profile revision. Shared invariant 7: observed
 * learner state may change from verified evidence; governed profile changes
 * require the authorized review workflow.
 *
 * The status vocabulary is exactly `learner_adaptive_profiles.review_status`
 * as persisted in main (packages/db/src/schema/adaptive.ts): only an
 * `approved` revision may drive a Brain clone, and the newest approved
 * `profile_version` wins.
 */
export const GOVERNED_PROFILE_REVISION_STATUSES = [
  "pending_review",
  "approved",
  "superseded",
] as const;
export type GovernedProfileRevisionStatus =
  (typeof GOVERNED_PROFILE_REVISION_STATUSES)[number];

export interface GovernedProfileRevisionRef {
  learnerId: string;
  /** uuid of the learner_adaptive_profiles row. */
  governedProfileRevisionId: string;
  /** Monotonic profile_version within the learner's revision history. */
  profileVersion: number;
  status: GovernedProfileRevisionStatus;
  /** Evidence-bundle snapshot the revision was synthesized from. */
  bundleSnapshotId?: string;
  /** RFC3339 timestamp of review approval, absent while pending. */
  reviewedAt?: string;
}

/* ---------------------- Observed-state checkpoint --------------------- */

/**
 * Immutable checkpoint of observed learner state (Workstream A6). Checkpoints
 * are append-only; a checkpoint id never maps to different content. Backed by
 * `learner_observed_state_checkpoints` with a unique (learner_id, version)
 * index — `observedStateVersion` is that monotonic integer version.
 */
export interface ObservedStateCheckpointRef {
  learnerId: string;
  checkpointId: string;
  observedStateVersion: number;
  /** RFC3339 capture timestamp. */
  capturedAt: string;
}

/* -------------------------- Curriculum node --------------------------- */

/**
 * Node kinds of the curriculum authority graph (Workstream A4). Prerequisite
 * and compatibility relations are edges, not nodes, so they are not listed.
 *
 * Backing status in main (audit @ base 11b3d513): `skill` is served by
 * curriculum-svc today (`nodeId` is an opaque lowercase dotted slug such as
 * "ccss.math.k.cc.a.1", varchar(128) — not a uuid); `jurisdiction` maps to
 * the district registry; `course`/`unit`/`standard`/`objective` exist as
 * curriculum-alignment DB rows not yet served; the remaining kinds are
 * forward-looking targets of Workstream A4 with no producer yet. Consumers
 * must not assume every kind resolves until the authority serves it.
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

/* ------------------------- Standard reference -------------------------- */

/**
 * Reference to one academic standard in a named framework (V1.4). Unlike
 * `CurriculumNodeRef` this carries no graph-version binding: evidence
 * producers cite the framework + code pair they actually served and the
 * curriculum authority resolves it against the pinned curriculum version on
 * the surrounding record. Both parts are opaque non-empty strings.
 */
export interface StandardRef {
  /** Standards framework identifier, e.g. "CCSS-M", "NGSS", "TEKS". */
  framework: string;
  /** The framework's own code for the standard, e.g. "4.NF.A.1". */
  code: string;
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
