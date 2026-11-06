/**
 * K-T4 — the language a stored placement was measured in, for every read
 * surface (`GET /api/baseline/:learnerId/placements`, the family view).
 *
 *   - a measurement record (contracts SubjectMeasurement) written since K-T4
 *     names it: `lineage.measuredInLanguage`;
 *   - a record or placement written before K-T4 was measured in English:
 *     every snapshot builder then hard-coded `contentLanguage: "en"`
 *     (assessment-bank-db.ts legacy and discovery selections, the dev seed,
 *     and the LLM pool that copied the bank snapshot's language) — see the
 *     K-T4 design note, open decision 3;
 *   - nothing measured (no record, no stored level): null.
 */

/** Every baseline before K-T4 was built in this language. */
export const PRE_KT4_MEASURED_LANGUAGE = "en";

/**
 * @param record the persisted measurement record (or a subject estimate), if any
 * @param measured whether the surface holds a measured level for the subject
 *   even without a record (a legacy placement)
 */
export function measuredInLanguageOf(record: unknown, measured: boolean): string | null {
  if (record && typeof record === "object") {
    const lineage = (record as { lineage?: unknown }).lineage;
    const recorded =
      lineage && typeof lineage === "object" ? (lineage as { measuredInLanguage?: unknown }).measuredInLanguage : undefined;
    if (typeof recorded === "string" && recorded.length > 0) return recorded;
    return PRE_KT4_MEASURED_LANGUAGE;
  }
  return measured ? PRE_KT4_MEASURED_LANGUAGE : null;
}
