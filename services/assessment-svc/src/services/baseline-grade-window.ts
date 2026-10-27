/**
 * The baseline grade window — its own dependency-free module so that both
 * the readiness gate (baseline-bank-readiness.ts, which re-exports it for its
 * existing callers) and the coverage blueprint (discovery-coverage-blueprint
 * .ts, whose content hash commits to it) can import it without an import
 * cycle between the two.
 */

/**
 * How far from the learner's enrolled grade an item may sit and still measure
 * them. A placement test legitimately probes below and above grade to find the
 * floor and ceiling, so this is deliberately generous — but it is not
 * unbounded, which is the actual defect: a K item does not measure a 9th grader.
 */
export const GRADE_WINDOW = 3;

/**
 * BX02 item 7 — the window the RUN actually uses. The ±3 default keeps a K
 * item away from a 9th grader, but it also keeps grade-3 items away from a
 * grade-7 learner whose ability IS grade 3, so delivery-policy/2's uncapped
 * placement could never be measured. Resolution:
 *   - `AIVO_BASELINE_GRADE_WINDOW=<n>` (1..12) wins when set;
 *   - else `AIVO_DELIVERY_POLICY=2` widens DOWNWARD reach to the full K floor
 *     (callers pass direction; see `withinBaselineGradeWindow`);
 *   - else the legacy ±3.
 */
export function baselineGradeWindow(
  env: Record<string, string | undefined> = process.env,
): { below: number; above: number } {
  const explicit = Number.parseInt(String(env.AIVO_BASELINE_GRADE_WINDOW ?? ""), 10);
  if (Number.isInteger(explicit) && explicit >= 1 && explicit <= 12) {
    return { below: explicit, above: Math.min(explicit, GRADE_WINDOW) };
  }
  if (String(env.AIVO_DELIVERY_POLICY ?? "").trim() === "2") {
    // Full downward reach (a far-below-grade learner can meet the items that
    // measure them); upward probing keeps the legacy bound — above-grade
    // stretch stays with the parent-approved loop, not the baseline.
    return { below: 12, above: GRADE_WINDOW };
  }
  return { below: GRADE_WINDOW, above: GRADE_WINDOW };
}

/** True when an item at `itemGrade` may be served to a learner at `learnerGrade`. */
export function withinBaselineGradeWindow(
  itemGrade: number,
  learnerGrade: number,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const window = baselineGradeWindow(env);
  const delta = itemGrade - learnerGrade;
  return delta >= -window.below && delta <= window.above;
}
