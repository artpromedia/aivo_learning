/**
 * Mastery-scale normalization for reads of shared `brain_states.mastery_levels`.
 *
 * The column is schema-less jsonb and TWO value scales are written in
 * production today:
 *   - 0..1 floats  — brain-svc clone pipeline (`_compute_mastery_from_discovery`,
 *     rounded to 3 dp), brain-svc approve/amend, mastery-svc per-session
 *     aggregate (`sync_brain_state_aggregate`), and the web BFF's brain writers.
 *   - 0..100 pcts  — learning-svc's session-completion rollup
 *     (`foldSubjectMastery`) and `packages/db` seed-demo rows.
 *
 * family-svc's dashboard reads (engagement loadMastery, teacher/therapist
 * masteryAvg) render percentages, so a 0..1 value displayed raw shows e.g.
 * 0.72 → "1%". Normalize each numeric leaf at the read boundary: values in
 * (0, 1] are fractions → ×100; anything else is already a pct (clamped to
 * 0..100). Backward compatible with existing 0..100 rows — the only ambiguity
 * is a literal 1, which we resolve as 100% (a genuine 1% is
 * indistinguishable and vanishingly rare vs. a mastered 1.0 skill).
 */
export function normalizeMasteryPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const pct = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, pct));
}
