/**
 * Grade vocabulary.
 *
 * - Exact grades are what clients send: `PreK`, `K`, `1` to `12`.
 * - The stored spelling is the one identity-svc and the web already use:
 *   `PreK`, `K`, `Grade 1` to `Grade 12`.
 * - Legacy band codes (`preK`, `k2`, `g35`, `g68`, `g912`) come from older
 *   mobile builds and are accepted as `legacy_band`.
 * - Activation v2 range codes (`preK_k`, `g1_2`, `g3_5`, `g6_8`, `g9_12`,
 *   `unsure`) are refused with a typed error: those clients are told to send
 *   a date of birth or an exact grade.
 */

export const EXACT_GRADES = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
export type ExactGrade = (typeof EXACT_GRADES)[number];

export const LEGACY_BAND_CODES = ["preK", "k2", "g35", "g68", "g912"] as const;
export type LegacyBandCode = (typeof LEGACY_BAND_CODES)[number];

export const ACTIVATION_V2_RANGE_CODES = ["preK_k", "g1_2", "g3_5", "g6_8", "g9_12", "unsure"] as const;
export type ActivationV2RangeCode = (typeof ACTIVATION_V2_RANGE_CODES)[number];

/** Grades in each legacy band, lowest first. */
export const GRADES_IN_LEGACY_BAND: Record<LegacyBandCode, readonly ExactGrade[]> = {
  preK: ["PreK"],
  k2: ["K", "1", "2"],
  g35: ["3", "4", "5"],
  g68: ["6", "7", "8"],
  g912: ["9", "10", "11", "12"],
};

export function isExactGrade(value: unknown): value is ExactGrade {
  return typeof value === "string" && (EXACT_GRADES as readonly string[]).includes(value);
}

/** `PreK` is -1, `K` is 0, grade n is n. */
export function gradeIndex(grade: ExactGrade): number {
  return grade === "PreK" ? -1 : grade === "K" ? 0 : Number(grade);
}

export function gradeFromIndex(index: number): ExactGrade {
  if (index <= -1) return "PreK";
  if (index === 0) return "K";
  return String(Math.min(index, 12)) as ExactGrade;
}

/** Stored spelling: `PreK`, `K`, `Grade 6`. */
export function toStoredGradeLevel(grade: ExactGrade): string {
  return grade === "PreK" || grade === "K" ? grade : `Grade ${grade}`;
}

/** Reads the stored spelling (or an exact grade) back; null when it is neither. */
export function parseStoredGradeLevel(value: unknown): ExactGrade | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (isExactGrade(v)) return v;
  const match = /^Grade (\d{1,2})$/.exec(v);
  if (match && isExactGrade(match[1])) return match[1] as ExactGrade;
  return null;
}

export type GradeInput =
  | { kind: "exact"; grade: ExactGrade }
  | { kind: "legacy_band"; band: LegacyBandCode }
  | { kind: "range_not_accepted"; code: ActivationV2RangeCode }
  | { kind: "missing" }
  | { kind: "invalid" };

/** Classifies every grade value a client can send. */
export function classifyGradeInput(raw: unknown): GradeInput {
  if (raw === undefined || raw === null || raw === "") return { kind: "missing" };
  const exact = parseStoredGradeLevel(raw);
  if (exact) return { kind: "exact", grade: exact };
  if (typeof raw === "string" && (LEGACY_BAND_CODES as readonly string[]).includes(raw)) {
    return { kind: "legacy_band", band: raw as LegacyBandCode };
  }
  if (typeof raw === "string" && (ACTIVATION_V2_RANGE_CODES as readonly string[]).includes(raw)) {
    return { kind: "range_not_accepted", code: raw as ActivationV2RangeCode };
  }
  return { kind: "invalid" };
}
