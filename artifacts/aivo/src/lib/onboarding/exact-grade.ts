/**
 * Exact enrolled grade (FX05). Onboarding captures the learner's ACTUAL
 * grade — PreK, K, 1…12 — and forwards it unchanged; placements and the
 * level-vs-grade strip key off it. The old grade-band picker collapsed a
 * whole band onto one representative grade (K–2 → "Grade 1"), so a
 * kindergartner or second-grader enrolled as a first-grader.
 *
 * The vocabulary and the band rule are @aivo/grade-placement's, the same
 * package identity-svc runs, so the web picker, the BFF and the canonical
 * store share one definition.
 *
 * The band codes stay accepted ONLY as a legacy input from older mobile
 * builds; the web picker never sends them. A band is never rounded to a
 * middle grade: it keeps its LOWEST grade, recorded as `legacy_band`, and the
 * parent is asked once to confirm (the date of birth, when given, chooses
 * the grade instead). "Not sure" narrows the grid to a band but still
 * requires an exact grade before continuing.
 */
import {
  EXACT_GRADES as PLACEMENT_EXACT_GRADES,
  GRADES_IN_LEGACY_BAND,
  LEGACY_BAND_CODES,
  classifyGradeInput,
  isExactGrade as isPlacementExactGrade,
  toStoredGradeLevel,
  type ExactGrade as PlacementExactGrade,
  type LegacyBandCode,
} from "@aivo/grade-placement";

export const EXACT_GRADES = PLACEMENT_EXACT_GRADES;
export type ExactGrade = PlacementExactGrade;

export const GRADE_BANDS = LEGACY_BAND_CODES;
export type GradeBandCode = LegacyBandCode;

export const GRADES_IN_BAND: Record<GradeBandCode, readonly ExactGrade[]> = GRADES_IN_LEGACY_BAND;

export function isExactGrade(value: unknown): value is ExactGrade {
  return isPlacementExactGrade(value);
}

/** Stored/forwarded spelling of an exact grade ("PreK", "K", "Grade 6"). */
export function enrolledGradeLevel(grade: ExactGrade): string {
  return toStoredGradeLevel(grade);
}

export type ResolvedGrade =
  | { kind: "exact"; gradeLevel: string }
  | { kind: "legacy_band"; gradeLevel: string }
  | { kind: "missing" }
  | { kind: "invalid" };

/**
 * Resolves a picker `grade` without ever rounding an exact grade. Only the
 * picker vocabulary is accepted here (`PreK`, `K`, `1`…`12`, or a legacy
 * band); the BFF create route validates through resolveGradeForCreate, which
 * additionally accepts the stored spelling and the date of birth.
 */
export function resolveEnrolledGrade(input: unknown): ResolvedGrade {
  if (input === undefined || input === null || input === "") return { kind: "missing" };
  if (isExactGrade(input)) return { kind: "exact", gradeLevel: enrolledGradeLevel(input) };
  const classified = classifyGradeInput(input);
  if (classified.kind === "legacy_band") {
    return { kind: "legacy_band", gradeLevel: enrolledGradeLevel(GRADES_IN_LEGACY_BAND[classified.band][0]) };
  }
  return { kind: "invalid" };
}

export const IEP_ANSWERS = ["yes", "no", "unsure"] as const;
export type IepAnswer = (typeof IEP_ANSWERS)[number];

export function normalizeIepAnswer(input: unknown): IepAnswer | undefined {
  return typeof input === "string" && (IEP_ANSWERS as readonly string[]).includes(input)
    ? (input as IepAnswer)
    : undefined;
}

/** A stored grade ("Grade 6", "6", "K", "PreK") as an exact grade, or "" for anything else (old bands). */
export function exactGradeOf(stored: string | null | undefined): ExactGrade | "" {
  const g = (stored ?? "").trim().replace(/^grade\s+/i, "");
  return isExactGrade(g) ? g : "";
}
