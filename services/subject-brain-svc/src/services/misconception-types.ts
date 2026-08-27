/**
 * Learner-specific misconception hypothesis lifecycle — shared types.
 *
 * Mirrors `LearnerMisconceptionHypothesis` in
 * `@aivo/aivo-intelligence-contracts/src/misconception.ts` (V1.4 additive,
 * owned by a parallel workstream) field-for-field, without taking a hard
 * dependency on that package (subject-brain-svc stays dependency-light per
 * house convention). The persisted shape lives in
 * `packages/db/src/schema/adaptive.ts` (`learnerMisconceptionHypotheses` +
 * `learnerMisconceptionEvidence` + `learnerMisconceptionHypothesisEvents`).
 */

/** Lifecycle vocabulary — see packages/db/src/schema/adaptive.ts for the authoritative comment. */
export const MISCONCEPTION_HYPOTHESIS_STATUSES = [
  "considered",
  "suspected",
  "supported-by-evidence",
  "refuted",
  "remediation-active",
  "resolved",
  "recurring",
] as const;
export type MisconceptionHypothesisStatus = (typeof MISCONCEPTION_HYPOTHESIS_STATUSES)[number];

export const MISCONCEPTION_EVIDENCE_SPECIFICITIES = ["low", "medium", "high"] as const;
export type MisconceptionEvidenceSpecificity = (typeof MISCONCEPTION_EVIDENCE_SPECIFICITIES)[number];

export interface StandardRefLike {
  framework: string;
  code: string;
}

/**
 * Closed allowlist of REAL, deterministic detector reason codes specific
 * enough that ONE occurrence may confirm `supported-by-evidence` without
 * waiting for a second independent point. Every entry is a rule-based
 * (not probabilistic) check that fires on a verified, structured work
 * artifact — never on free-text guesswork. Provenance:
 *
 *   - "perimeter_instead_of_area" / "area_instead_of_perimeter" /
 *     "diameter_for_radius" / "radius_for_diameter" / "missing_unit":
 *     services/math-recognizer-svc/src/services/geometry-work-analyzer.ts
 *     (deterministic formula/keyword matching against verified typed work)
 *   - "inference_without_observation":
 *     services/science-solver-svc/src/services/science-reasoning-analyzer.ts
 *     (deterministic keyword-set classification of learner-written reasoning)
 *
 * Deliberately EXCLUDED: science-solver-svc's classification-analyzer.ts
 * emits dynamic, parameterized codes (`unknown_item:<label>`,
 * `wrong_group:<label>->...`) — a closed vocabulary cannot enumerate an
 * unbounded string family, so those stay in the "needs a second
 * independent point" tier even though they are also deterministic.
 */
export const HIGH_SPECIFICITY_REASON_CODES = [
  "perimeter_instead_of_area",
  "area_instead_of_perimeter",
  "diameter_for_radius",
  "radius_for_diameter",
  "missing_unit",
  "inference_without_observation",
] as const;
export type HighSpecificityReasonCode = (typeof HIGH_SPECIFICITY_REASON_CODES)[number];

/** One raw evidence point as stored in `learner_misconception_evidence`. */
export interface EvidencePoint {
  evidenceId: string;
  sessionId: string | null;
  sourceService: string | null;
  reasonCode: string | null;
  detectorVersion: string | null;
  specificity: MisconceptionEvidenceSpecificity;
  isContradiction: boolean;
  isAccessBarrier: boolean;
  observedAt: Date;
}

/** The mutable current-state snapshot the engine reads and returns. */
export interface HypothesisSnapshot {
  status: MisconceptionHypothesisStatus;
  confidence: number | null;
  calibrationVersion: string | null;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  firstObservedAt: Date;
  lastObservedAt: Date;
  detectorVersions: string[];
  reasonCodes: string[];
  remediationRecipeId: string | null;
  remediationVersion: string | null;
  verificationDueAt: Date | null;
  resolutionEvidenceIds: string[];
  resolvedAt: Date | null;
  observedStateVersion: number | null;
}

/** Structural identity of one hypothesis — the unique-constraint tuple. */
export interface HypothesisIdentity {
  tenantId: string;
  learnerId: string;
  subjectId: string;
  skillId: string;
  standardRefs: StandardRefLike[];
  misconceptionId: string;
}

export function freshHypothesis(
  identity: HypothesisIdentity,
  now: Date,
  status: MisconceptionHypothesisStatus = "considered",
): HypothesisSnapshot {
  return {
    status,
    confidence: null,
    calibrationVersion: null,
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    firstObservedAt: now,
    lastObservedAt: now,
    detectorVersions: [],
    reasonCodes: [],
    remediationRecipeId: null,
    remediationVersion: null,
    verificationDueAt: null,
    resolutionEvidenceIds: [],
    resolvedAt: null,
    observedStateVersion: null,
  };
}
