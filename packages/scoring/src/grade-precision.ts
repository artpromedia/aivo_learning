/**
 * Grade precision (WS5 — family adaptive journey).
 *
 * Separates the exact enrolled grade (curriculum target, always exact) from
 * what the MEASUREMENT can honestly claim about access levels. An exact
 * grade-equivalent label ("Grade 4 reading access") may be shown only when:
 *
 *   1. a VALIDATED exact-grade cut-score table exists for the subject
 *      (versioned, registered below — never inferred from the product's
 *      delivery-theta offsets, which are placement policy, not equating);
 *   2. the subject has enough independent scored evidence
 *      (MIN_ITEMS_FOR_EXACT_GRADE); and
 *   3. the theta sits inside a cut band (not beyond the table's range).
 *
 * Otherwise the honest answer is a BAND ("Grades 3–5") — computed from the
 * same delivery-level policy the product already uses, widened ±1 grade and
 * clamped to [K, enrolled]. A band is never formatted as a grade; the
 * calibration flag travels with every placement so no client can print a
 * number the measurement does not support.
 *
 * The method/version is part of the output and must be persisted wherever
 * the result is stored (mission GRADE PRECISION: "the method/version is
 * persisted").
 */
import {
  GRADE_BANDS,
  deliveryLevelFromTheta,
  gradeBandIndex,
  type GradeBand,
} from "./delivery-level.js";

export const GRADE_PRECISION_VERSION = "grade-precision/1.0.0";

/** Minimum independent scored items in a subject before an exact grade may print. */
export const MIN_ITEMS_FOR_EXACT_GRADE = 6;

/** Maximum standard error accepted for an exact-grade claim (when known). */
export const MAX_SE_FOR_EXACT_GRADE = 0.35;

/** One validated cut band: theta in [minTheta, maxTheta) ⇒ this grade. */
export interface ExactGradeCutScore {
  grade: GradeBand;
  minTheta: number;
  maxTheta: number;
}

/**
 * A validated, versioned cut-score table for ONE subject. `validation`
 * documents where the equating came from; tables without a validation label
 * are refused at registration.
 */
export interface ExactGradeCutScoreTable {
  subjectKey: string;
  version: string;
  validation: string;
  cuts: ExactGradeCutScore[];
}

/**
 * Registry of validated tables. EMPTY by default and by design: no validated
 * exact-grade equating exists for the current bank, so every subject reports
 * a band until a psychometrician registers a table (tests inject fixtures).
 * Registration is explicit — nothing in production code path adds entries.
 */
const CUT_SCORE_TABLES = new Map<string, ExactGradeCutScoreTable>();

export function registerExactGradeCutScores(table: ExactGradeCutScoreTable): void {
  if (!table.validation || table.validation.trim().length === 0) {
    throw new Error(
      `registerExactGradeCutScores: table for "${table.subjectKey}" has no validation provenance — refused.`,
    );
  }
  if (!Array.isArray(table.cuts) || table.cuts.length === 0) {
    throw new Error(`registerExactGradeCutScores: table for "${table.subjectKey}" has no cuts.`);
  }
  CUT_SCORE_TABLES.set(table.subjectKey, table);
}

export function clearExactGradeCutScoresForTest(): void {
  CUT_SCORE_TABLES.clear();
}

export function exactGradeCutScoresFor(subjectKey: string): ExactGradeCutScoreTable | null {
  return CUT_SCORE_TABLES.get(subjectKey) ?? null;
}

export type PlacementCalibration = "point" | "band";

export interface GradePrecisionInput {
  subjectKey: string;
  /** Per-subject theta from the learner's own scored responses. */
  theta: number | null | undefined;
  /** Independent (theta-evidence) items administered in this subject. */
  independentItemCount: number;
  /** Exact enrolled grade band (the curriculum target — never lowered). */
  enrolledBand: GradeBand;
  /** Standard error of the subject estimate when the estimator provides one. */
  standardError?: number | null;
  /** Override table (tests); defaults to the registered table. */
  cutScores?: ExactGradeCutScoreTable | null;
}

export interface GradePrecisionResult {
  calibration: PlacementCalibration;
  /** Set ONLY when calibration === "point". */
  exactGrade: GradeBand | null;
  /** Honest access band (always present; equals the exact grade for points). */
  bandMin: GradeBand;
  bandMax: GradeBand;
  /** Display label: "4" for a point, "3-5" for a band. */
  bandLabel: string;
  /** Why the calibration landed where it did (machine reason). */
  reason:
    | "validated_cut_scores"
    | "no_theta"
    | "no_validated_cut_scores"
    | "insufficient_evidence"
    | "standard_error_too_wide"
    | "theta_outside_cut_range";
  method: typeof GRADE_PRECISION_VERSION;
  cutScoreVersion: string | null;
}

function clampIndex(i: number): number {
  return Math.max(0, Math.min(GRADE_BANDS.length - 1, i));
}

function bandLabelFor(min: GradeBand, max: GradeBand): string {
  return min === max ? String(min) : `${min}-${max}`;
}

/**
 * Resolve what the measurement may claim for one subject. Pure; never
 * throws on missing data — a null theta yields the widest honest band
 * (K..enrolled is too wide to be useful, so it centers on the enrolled band
 * with the not-yet-calibrated reason for the caller to display honestly).
 */
export function resolveGradePrecision(input: GradePrecisionInput): GradePrecisionResult {
  const table = input.cutScores === undefined ? exactGradeCutScoresFor(input.subjectKey) : input.cutScores;
  const enrolledIdx = gradeBandIndex(input.enrolledBand);

  if (input.theta == null || !Number.isFinite(input.theta)) {
    return {
      calibration: "band",
      exactGrade: null,
      bandMin: GRADE_BANDS[clampIndex(enrolledIdx - 2)] as GradeBand,
      bandMax: input.enrolledBand,
      bandLabel: bandLabelFor(
        GRADE_BANDS[clampIndex(enrolledIdx - 2)] as GradeBand,
        input.enrolledBand,
      ),
      reason: "no_theta",
      method: GRADE_PRECISION_VERSION,
      cutScoreVersion: null,
    };
  }

  // Delivery policy gives the band CENTER; the honest band is ±1 grade
  // around it, clamped to [K, enrolled] (access never exceeds the target's
  // presentation ceiling, mirroring deliveryLevelFromTheta's own clamp).
  const center = deliveryLevelFromTheta(input.theta, input.enrolledBand);
  const centerIdx = gradeBandIndex(center);
  const bandMin = GRADE_BANDS[clampIndex(centerIdx - 1)] as GradeBand;
  const bandMax = GRADE_BANDS[Math.min(clampIndex(centerIdx + 1), enrolledIdx)] as GradeBand;

  const band = (reason: GradePrecisionResult["reason"]): GradePrecisionResult => ({
    calibration: "band",
    exactGrade: null,
    bandMin,
    bandMax,
    bandLabel: bandLabelFor(bandMin, bandMax),
    reason,
    method: GRADE_PRECISION_VERSION,
    cutScoreVersion: table?.version ?? null,
  });

  if (!table) return band("no_validated_cut_scores");
  if (input.independentItemCount < MIN_ITEMS_FOR_EXACT_GRADE) return band("insufficient_evidence");
  if (
    input.standardError != null &&
    Number.isFinite(input.standardError) &&
    input.standardError > MAX_SE_FOR_EXACT_GRADE
  ) {
    return band("standard_error_too_wide");
  }
  const cut = table.cuts.find((c) => input.theta! >= c.minTheta && input.theta! < c.maxTheta);
  if (!cut) return band("theta_outside_cut_range");

  // Exact grade never exceeds the enrolled band on the ACCESS axis (the
  // enrolled grade itself is the target; a higher measured equivalent is
  // reported as at-grade access).
  const exactIdx = Math.min(gradeBandIndex(cut.grade), enrolledIdx);
  const exact = GRADE_BANDS[exactIdx] as GradeBand;
  return {
    calibration: "point",
    exactGrade: exact,
    bandMin: exact,
    bandMax: exact,
    bandLabel: bandLabelFor(exact, exact),
    reason: "validated_cut_scores",
    method: GRADE_PRECISION_VERSION,
    cutScoreVersion: table.version,
  };
}
