/**
 * Exact enrolled grade (FX05). Onboarding captures the learner's ACTUAL
 * grade — PreK, K, 1…12 — and forwards it unchanged; placements and the
 * level-vs-grade strip key off it. The old grade-band picker collapsed a
 * whole band onto one representative grade (K–2 → "Grade 1"), so a
 * kindergartner or second-grader enrolled as a first-grader.
 *
 * The band codes stay accepted ONLY as a legacy input from older mobile
 * builds; the web picker never sends them. "Not sure" narrows the grid to a
 * band but still requires an exact grade before continuing.
 */
export const EXACT_GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type ExactGrade = (typeof EXACT_GRADES)[number];

export const GRADE_BANDS = ["preK", "k2", "g35", "g68", "g912"] as const;
export type GradeBandCode = (typeof GRADE_BANDS)[number];

export const GRADES_IN_BAND: Record<GradeBandCode, readonly ExactGrade[]> = {
  preK: ["PreK"],
  k2: ["K", "1", "2"],
  g35: ["3", "4", "5"],
  g68: ["6", "7", "8"],
  g912: ["9", "10", "11", "12"],
};

/** Legacy band → representative grade (older mobile clients only). */
const LEGACY_BAND_GRADE: Record<GradeBandCode, string> = {
  preK: "PreK",
  k2: "Grade 1",
  g35: "Grade 4",
  g68: "Grade 7",
  g912: "Grade 10",
};

export function isExactGrade(value: unknown): value is ExactGrade {
  return typeof value === "string" && (EXACT_GRADES as readonly string[]).includes(value);
}

/** Stored/forwarded spelling of an exact grade ("PreK", "K", "Grade 6"). */
export function enrolledGradeLevel(grade: ExactGrade): string {
  return grade === "PreK" || grade === "K" ? grade : `Grade ${grade}`;
}

export type ResolvedGrade =
  | { kind: "exact"; gradeLevel: string }
  | { kind: "legacy_band"; gradeLevel: string }
  | { kind: "missing" }
  | { kind: "invalid" };

/** Resolves the onboarding body's `grade` without ever rounding an exact grade. */
export function resolveEnrolledGrade(input: unknown): ResolvedGrade {
  if (input === undefined || input === null || input === "") return { kind: "missing" };
  if (isExactGrade(input)) return { kind: "exact", gradeLevel: enrolledGradeLevel(input) };
  if (typeof input === "string" && (GRADE_BANDS as readonly string[]).includes(input)) {
    return { kind: "legacy_band", gradeLevel: LEGACY_BAND_GRADE[input as GradeBandCode] };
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
