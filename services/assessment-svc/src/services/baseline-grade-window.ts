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
