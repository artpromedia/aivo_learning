/**
 * Language-complexity provenance on a revision's accessProfile (D7).
 *
 * The lesson access resolver (@aivo/pedagogy resolveAccessLevel) drives each
 * subject's language complexity and reading demand from THAT subject's
 * delivery band. `accessProfile.languageComplexityLevel` only CAPS it — and
 * only when an adult set it on purpose (simplified language), which the
 * revision records as `languageComplexitySource`. The baseline never writes
 * the key: its global θ band is `baselineLanguageLevel`, evidence only.
 * Revisions written before D7 hold the baseline's global band in
 * `languageComplexityLevel` with no source; no adult writer ever set the key,
 * so an unattributed value is that legacy measure, never a cap.
 *
 * Mirrors @aivo/pedagogy LANGUAGE_COMPLEXITY_CAP_SOURCES /
 * adultLanguageComplexityCap — kept structural to avoid the dependency.
 * Pure.
 */

/** Sources whose `languageComplexityLevel` is an adult-set language cap. */
export const ADULT_LANGUAGE_CAP_SOURCES: ReadonlySet<string> = new Set([
  "parent",
  "teacher",
  "therapist",
  "iep",
  "parent_approved_recommendation",
]);

/** The access keys that together record an adult language cap. */
export const LANGUAGE_CAP_KEYS: ReadonlySet<string> = new Set(["languageComplexityLevel", "languageComplexitySource"]);

/** True when an access profile's languageComplexityLevel is an adult-set cap. */
export function hasAdultLanguageCap(access: Record<string, unknown> | null | undefined): boolean {
  return (
    typeof access?.languageComplexityLevel === "string" &&
    typeof access.languageComplexitySource === "string" &&
    ADULT_LANGUAGE_CAP_SOURCES.has(access.languageComplexitySource)
  );
}
