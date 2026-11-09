/**
 * Per-subject measurement record and honest precision claims (V1.6 additive
 * — implementation contract §2.2).
 *
 * Four distinct things stay distinct: enrolled grade ≠ curriculum target ≠
 * measured ability ≠ operational instructional band. A `SubjectMeasurement`
 * is the SERVER-SIDE persisted record of one canonical subject's academic
 * IRT evidence; θ and SE live here and never travel on family wires (the
 * family projection carries only the `MeasurementClaim` and counts).
 *
 * Invariants enforced by shape (see `./schema`):
 * - A point value exists only with a validated, pinned, applicable
 *   calibration artifact and finite, ordered uncertainty bounds; otherwise
 *   a range / policy band, a labelled legacy level, or `unmeasured`.
 * - Fractional values only through an artifact whose `resolution` divides
 *   them; whole-band consumers read the explicit `operational` projection.
 * - Supported success is recorded as evidence (`supportedEvidence`), never as
 *   independent mastery.
 * - Evidence sufficiency uses the `not_assessed` spelling shared with the
 *   pedagogy synthesis types; item-count heuristics are never confidence.
 *
 * Logic (sufficiency evaluator, claim resolver, operational projection)
 * lives in @aivo/scoring; this module is vocabulary and shape only.
 */

import type { AcademicDiscoveryAreaKey, ElaSubdomainKey } from "./discovery.js";

/* ------------------------------ Vocabulary ----------------------------- */

/** Spelling matches pedagogy `EvidenceSufficiency.level` (`not_assessed`). */
export const EVIDENCE_SUFFICIENCY_LEVELS = [
  "sufficient",
  "provisional",
  "insufficient",
  "not_assessed",
] as const;
export type EvidenceSufficiencyLevel = (typeof EVIDENCE_SUFFICIENCY_LEVELS)[number];

/**
 * - `point`: a calibrated reporting-scale value with bounds (artifact-backed).
 * - `range`: a calibrated reporting-scale interval too wide for a point.
 * - `policy_band`: an operational policy band label — NOT a statistical
 *   interval, so it carries no numbers.
 * - `legacy_uncalibrated`: a stored pre-1.6 level, labelled as such.
 * - `unmeasured`: no usable evidence.
 */
export const MEASUREMENT_CLAIM_KINDS = [
  "point",
  "range",
  "policy_band",
  "legacy_uncalibrated",
  "unmeasured",
] as const;
export type MeasurementClaimKind = (typeof MEASUREMENT_CLAIM_KINDS)[number];

/** Claim kinds that carry reporting-scale numbers (and therefore a unit). */
export const SCALED_MEASUREMENT_CLAIM_KINDS = ["point", "range"] as const satisfies readonly MeasurementClaimKind[];

export const CALIBRATION_ARTIFACT_SCOPES = ["test_only", "production"] as const;
export type CalibrationArtifactScope = (typeof CALIBRATION_ARTIFACT_SCOPES)[number];

export const MEASUREMENT_UNITS = ["grade_equivalent", "scale_score"] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

export const MEASUREMENT_BASES = ["estimated", "insufficient", "prior_only"] as const;
export type MeasurementBasis = (typeof MEASUREMENT_BASES)[number];

/** `AIVO_BASELINE_ESTIMATOR` modes. */
export const ESTIMATION_MODES = ["sgd", "posterior"] as const;
export type EstimationMode = (typeof ESTIMATION_MODES)[number];

/** How the estimator was seeded; `legacy_unrecorded` for rows that predate lineage. */
export const MEASUREMENT_SEED_SOURCES = [
  "none",
  "prior_profile",
  "enrolled_grade_ladder",
  "legacy_unrecorded",
] as const;
export type MeasurementSeedSource = (typeof MEASUREMENT_SEED_SOURCES)[number];

/**
 * Mirrors @aivo/adaptive-baseline `SupportPromptType` (the dynamic retest
 * prompts); pinned by the twin test in subject-measurement.test.ts.
 */
export const SUPPORT_PROMPT_TYPES = ["hint", "visual_model", "worked_example"] as const;
export type SupportPromptType = (typeof SUPPORT_PROMPT_TYPES)[number];

/**
 * Whole-grade operational bands — mirrors @aivo/scoring `GRADE_BANDS`
 * (uppercase `K`, matching persisted `delivery_levels`); the scoring package
 * twin-tests the two lists. Fractional values are never operational bands.
 */
export const OPERATIONAL_GRADE_BANDS = [
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
] as const;
export type OperationalGradeBand = (typeof OPERATIONAL_GRADE_BANDS)[number];

/* ------------------------------- Shapes -------------------------------- */

/** Immutable calibration artifact pin (`measurement_scale_artifacts`). */
export interface CalibrationArtifactRef {
  artifactId: string;
  key: string;
  version: string;
  /** `sha256:<hex64>`, recomputed at load. */
  digest: string;
  scope: CalibrationArtifactScope;
  /** Required for a production artifact to back a point. */
  approvedAt?: string;
}

export interface MeasurementClaim {
  kind: MeasurementClaimKind;
  /** Reporting-scale value (e.g. 5.5) — ONLY for kind `point`. */
  value: number | null;
  /** Reporting-scale bounds (point: θ±z·SE mapped; range: the range). */
  lower: number | null;
  upper: number | null;
  /** Artifact resolution (0.5 ⇒ halves allowed). */
  resolution: number | null;
  unit: MeasurementUnit | null;
  /** Policy band / range label for kinds `range` | `policy_band` (a point may carry its degrade label). */
  bandLabel: string | null;
  /** `legacy_uncalibrated` only: the stored level, as stored. */
  storedPolicyLevel: string | null;
  /** Closed code from the claim resolver, e.g. no_artifact | artifact_not_applicable | se_too_wide | floor_bound | legacy_revision | no_evidence. */
  reason: string;
  artifact: CalibrationArtifactRef | null;
}

export interface SupportedEvidence {
  attempted: number;
  helped: number;
  promptTypes: SupportPromptType[];
  /** Catalog keys for UI ("directions_read_aloud", …) — the projector maps promptTypes. */
  conditionKeys: string[];
}

export interface SubjectMeasurementSufficiency {
  level: EvidenceSufficiencyLevel;
  reasons: string[];
  /** e.g. "evidence-sufficiency/1" */
  version: string;
}

export interface SubjectMeasurementOperational {
  band: OperationalGradeBand;
  /** e.g. "delivery-policy/1" */
  policyVersion: string;
  clampedAtTarget: boolean;
  clampedAtFloor: boolean;
  /** Shadow-only projection (e.g. delivery-policy/2) — never served. */
  shadow?: { policyVersion: string; band: OperationalGradeBand };
}

export interface SubjectMeasurementLineage {
  kernelVersion: string;
  estimatorVersion: string;
  sufficiencyVersion: string;
  bankId: string;
  bankVersion: string;
  bankContentHash: string | null;
  seed: number;
  seedSource: MeasurementSeedSource;
  /**
   * K-T4: the language the subject's items were served in (BCP-47 base
   * code, e.g. "en", "es"). A measurement never mixes languages within a
   * subject. Absent on records written before K-T4 — every baseline then was
   * built in English (`contentLanguage: "en"` in every snapshot builder).
   */
  measuredInLanguage?: string;
}

/** SERVER-SIDE persisted record; θ/SE never go on family wires. */
export interface SubjectMeasurement {
  subjectKey: string;
  /** Academic areas only — Speech/SEL are never measured on this record. */
  area: AcademicDiscoveryAreaKey | null;
  /** Present iff area === "ela". */
  subdomain?: ElaSubdomainKey;
  basis: MeasurementBasis;
  mode: EstimationMode;
  fallbackReason?: string;
  theta: number | null;
  standardError: number | null;
  information: number | null;
  independentCount: number;
  supportedCount: number;
  distinctSkills: number;
  floorBound: boolean;
  ceilingBound: boolean;
  converged: boolean;
  sufficiency: SubjectMeasurementSufficiency;
  claim: MeasurementClaim;
  operational: SubjectMeasurementOperational;
  supportedEvidence: SupportedEvidence;
  lineage: SubjectMeasurementLineage;
}
