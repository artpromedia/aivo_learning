/**
 * Grade precision (WS5 — family adaptive journey) — the
 * family-learning-profile/1.0 projection of a measurement claim.
 *
 * Separates the exact enrolled grade (curriculum target, always exact) from
 * what the MEASUREMENT can honestly claim about access levels. The claim
 * itself is decided by `resolveMeasurementClaim` (scale-artifact.ts): a
 * point only under a validated, applicable calibration artifact with finite
 * uncertainty and sufficient evidence; otherwise a range on the artifact's
 * scale, the operational policy band, or unmeasured. This adapter maps that
 * claim onto the 1.0 fields (`calibration`, `bandLabel`,
 * `exactGradeEquivalent`, `precisionReason`) so 1.0 writers and readers keep
 * working:
 *
 *   * `calibration: "point"` only for a point that IS a whole grade on a
 *     grade-equivalent scale — 1.0 clients render a point from
 *     `exactGradeEquivalent`, so a 5.5 point is projected as its interval
 *     band here (the value travels in `exactValue` / `claim`);
 *   * the exact value is never clamped to enrollment;
 *   * a missing θ is `band` with NO label (`no_theta`) — never a band
 *     centred on the enrolled grade;
 *   * `bandLabel` stays in the 1.0 vocabulary (`K` | `n` | `a-b`, whole
 *     K–12 grades): a reporting-scale range is widened to whole grades, and
 *     a policy band keeps the WS5 1.0 label (`operationalPolicyBand`) that
 *     1.0 readers were built against. That label is capped at enrollment;
 *     the measurement claim is not — the uncapped, open-ended claim label
 *     travels in `claim` (contract §5.4).
 *
 * The method/version is part of the output and must be persisted wherever
 * the result is stored (mission GRADE PRECISION: "the method/version is
 * persisted").
 */
import type { MeasurementClaim } from "@aivo/aivo-intelligence-contracts";

import { GRADE_BANDS, type GradeBand } from "./delivery-level.js";
import {
  operationalPolicyBand,
  resolveMeasurementClaimDetail,
  type ClaimEstimate,
  type MeasurementClaimInput,
  type MeasurementClaimReason,
  type ValidatedScaleArtifact,
} from "./scale-artifact.js";

/**
 * 2.0.0: an adapter over `resolveMeasurementClaim` (validated scale
 * artifacts replace the cut-score registry; an omitted SE no longer passes
 * the point gate; the exact value is no longer clamped to enrollment; a
 * missing θ carries no enrollment-centred band).
 */
export const GRADE_PRECISION_VERSION = "grade-precision/2.0.0";

export type PlacementCalibration = "point" | "band";

export interface GradePrecisionInput {
  subjectKey: string;
  /** Per-subject theta from the learner's own scored responses. */
  theta: number | null | undefined;
  /** Independent (theta-evidence) items administered in this subject. */
  independentItemCount: number;
  /** Exact enrolled grade band (the curriculum target — never lowered). */
  enrolledBand: GradeBand;
  /** Standard error of the subject estimate. Unknown ⇒ no point. */
  standardError?: number | null;
  /**
   * Kernel estimate facts (`SubjectEstimate`). Unknown ⇒ fail closed: a
   * point needs them, so a caller that cannot supply them gets a band.
   */
  distinctSkills?: number;
  floorBound?: boolean;
  ceilingBound?: boolean;
  converged?: boolean;
  kernelVersion?: string | null;
  estimatorVersion?: string | null;
  /** A validated artifact for this subject (none is pinned today). */
  artifact?: ValidatedScaleArtifact | null;
  context?: MeasurementClaimInput["context"];
}

/** 1.0 machine reasons (the first five are the 1.0 vocabulary, kept). */
export type GradePrecisionReason =
  | "validated_scale_artifact"
  | "no_theta"
  | "no_validated_cut_scores"
  | "insufficient_evidence"
  | "standard_error_too_wide"
  | "theta_outside_cut_range"
  | "point_not_whole_grade"
  | "artifact_not_applicable"
  | "no_standard_error"
  | "floor_bound"
  | "ceiling_bound"
  | "not_converged"
  | "evidence_provisional"
  | "evidence_insufficient"
  | "evidence_not_assessed";

export interface GradePrecisionResult {
  calibration: PlacementCalibration;
  /** Set ONLY when calibration === "point": the whole grade, never clamped. */
  exactGrade: GradeBand | null;
  /** The claim's point value on its scale (e.g. 5.5), whatever `calibration` says. */
  exactValue: number | null;
  /** The artifact's resolution behind `exactValue` / the range. */
  resolution: number | null;
  /** Whole-grade band bounds (a whole-grade point: the grade); null only when unmeasured. */
  bandMin: GradeBand | null;
  bandMax: GradeBand | null;
  /** "4" for a point, "3-5" for a band (1.0 vocabulary), null when nothing was measured. */
  bandLabel: string | null;
  reason: GradePrecisionReason;
  method: typeof GRADE_PRECISION_VERSION;
  /** `key@version` of the artifact that backed the claim; null otherwise. */
  cutScoreVersion: string | null;
  /** The full measurement claim (the 2.0 wire's `precision`). */
  claim: MeasurementClaim;
}

/** Claim reason → 1.0 reason; the 1.0 names are kept where the meaning is the same. */
const CLAIM_TO_V1_REASON: Readonly<Record<MeasurementClaimReason, GradePrecisionReason>> = {
  calibrated: "validated_scale_artifact",
  no_evidence: "no_theta",
  insufficient_evidence: "no_theta",
  no_artifact: "no_validated_cut_scores",
  artifact_not_applicable: "artifact_not_applicable",
  no_standard_error: "no_standard_error",
  floor_bound: "floor_bound",
  ceiling_bound: "ceiling_bound",
  outside_scale_range: "theta_outside_cut_range",
  not_converged: "not_converged",
  below_artifact_min_items: "insufficient_evidence",
  se_too_wide: "standard_error_too_wide",
  evidence_provisional: "evidence_provisional",
  evidence_insufficient: "evidence_insufficient",
  evidence_not_assessed: "evidence_not_assessed",
};

function v1Reason(claimReason: string): GradePrecisionReason {
  // resolveMeasurementClaim only emits MEASUREMENT_CLAIM_REASONS.
  return CLAIM_TO_V1_REASON[claimReason as MeasurementClaimReason];
}

/** A whole grade on a grade-equivalent scale, as a band (0 ⇒ K); else null. */
function wholeGrade(claim: MeasurementClaim): GradeBand | null {
  if (claim.unit !== "grade_equivalent" || claim.value === null || !Number.isInteger(claim.value)) return null;
  return (GRADE_BANDS[claim.value] as GradeBand | undefined) ?? null;
}

function clampGradeIndex(i: number): number {
  return Math.max(0, Math.min(GRADE_BANDS.length - 1, i));
}

/**
 * A reporting-scale range (or a non-whole point's interval) in the 1.0
 * vocabulary, where `bandLabel` is `K` | `n` | `a-b` over whole K–12 bands:
 * fractional bounds widen outward to whole grades (8.5–10.5 ⇒ "8-11"),
 * grade-equivalent 0 is K, and an open side runs to the end of the K–12
 * scale (≤1 ⇒ "K-1", ≥12 ⇒ "12"). Widening only — never narrower than the
 * claim. Null when the claim is not on a grade-equivalent scale (1.0 has no
 * scale-score vocabulary).
 */
function wholeGradeSpan(
  claim: MeasurementClaim,
  openLower: boolean,
  openUpper: boolean,
): { min: GradeBand; max: GradeBand; label: string } | null {
  if (claim.unit !== "grade_equivalent" || claim.lower === null || claim.upper === null) return null;
  const lo = openLower ? 0 : clampGradeIndex(Math.floor(claim.lower));
  const hi = Math.max(lo, openUpper ? GRADE_BANDS.length - 1 : clampGradeIndex(Math.ceil(claim.upper)));
  const min = GRADE_BANDS[lo] as GradeBand;
  const max = GRADE_BANDS[hi] as GradeBand;
  return { min, max, label: min === max ? min : `${min}-${max}` };
}

/**
 * Resolve what the measurement may claim for one subject, in 1.0 terms.
 * Pure; never throws on missing data.
 */
export function resolveGradePrecision(input: GradePrecisionInput): GradePrecisionResult {
  const theta = input.theta ?? null;
  const measured = theta !== null && Number.isFinite(theta);
  const estimate: ClaimEstimate = {
    subjectKey: input.subjectKey,
    basis: measured ? "estimated" : input.independentItemCount > 0 ? "insufficient" : "prior_only",
    theta: measured ? theta : null,
    standardError: measured ? (input.standardError ?? null) : null,
    independentCount: input.independentItemCount,
    distinctSkills: input.distinctSkills ?? 0,
    floorBound: input.floorBound ?? false,
    ceilingBound: input.ceilingBound ?? false,
    converged: input.converged ?? false,
    kernelVersion: input.kernelVersion ?? null,
    estimatorVersion: input.estimatorVersion ?? null,
  };
  const { claim, openLower, openUpper } = resolveMeasurementClaimDetail({
    estimate,
    artifact: input.artifact ?? null,
    context: input.context ?? null,
    enrolledBand: input.enrolledBand,
  });
  const common: Pick<GradePrecisionResult, "exactValue" | "resolution" | "method" | "cutScoreVersion" | "claim"> = {
    exactValue: claim.kind === "point" ? claim.value : null,
    resolution: claim.resolution,
    method: GRADE_PRECISION_VERSION,
    cutScoreVersion: claim.artifact ? `${claim.artifact.key}@${claim.artifact.version}` : null,
    claim,
  };
  const band = (span: { min: GradeBand; max: GradeBand; label: string }, reason: GradePrecisionReason) => ({
    ...common,
    calibration: "band" as const,
    exactGrade: null,
    bandMin: span.min,
    bandMax: span.max,
    bandLabel: span.label,
    reason,
  });

  if (claim.kind === "unmeasured" || !measured) {
    // No θ: no label, no bounds — never a band centred on the enrolled grade.
    return {
      ...common,
      calibration: "band",
      exactGrade: null,
      bandMin: null,
      bandMax: null,
      bandLabel: null,
      reason: v1Reason(claim.reason),
    };
  }
  if (claim.kind === "point") {
    const grade = wholeGrade(claim);
    if (grade !== null) {
      return {
        ...common,
        calibration: "point",
        exactGrade: grade,
        bandMin: grade,
        bandMax: grade,
        bandLabel: grade,
        reason: "validated_scale_artifact",
      };
    }
    // A 1.0 client would print a "point" from exactGradeEquivalent (or the
    // policy level) — so a non-whole point is shown as its interval band.
    const span = wholeGradeSpan(claim, openLower, openUpper) ?? operationalPolicyBand(theta, input.enrolledBand);
    return band(span, "point_not_whole_grade");
  }
  // A range on the artifact's scale, in whole 1.0 grades; the 1.0 band for a
  // policy band (the WS5 label every 1.0 reader was built against — the
  // uncapped claim label travels in `claim`), and for a range with no grade
  // meaning.
  const span =
    (claim.kind === "range" ? wholeGradeSpan(claim, openLower, openUpper) : null) ??
    operationalPolicyBand(theta, input.enrolledBand);
  return band(span, v1Reason(claim.reason));
}
