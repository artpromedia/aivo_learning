/**
 * Bank-readiness validator — refuse to place a learner the bank cannot measure.
 *
 * WHY (P0 — AIVO-P0-06). The production bank
 * (packages/item-bank/data/assessment-bank-v1.json) holds TWELVE items covering
 * 12 of 78 K-12 subject x grade cells. Grades 7-12 contain zero items. The
 * selection layer never filtered by grade at all — it bucketed by SUBJECT only
 * and rotated through whatever existed — so a 9th grader's "adaptive placement"
 * was the same kindergarten counting item and 5th-grade fraction item every
 * other learner saw, scored as if it measured them.
 *
 * The only production guard tested bank EXISTENCE, not bank ADEQUACY:
 *
 *     if (!bank) { if (isProdLike()) throw ... }
 *
 * so a bank with one item per subject passed it. Every downstream safety valve
 * then degraded silently rather than failing: the engine's own floors
 * (SUBJECT_THETA_MIN_ITEMS = 4, SE_STOP = 0.5, MAX_ITEMS = 20) exceed what the
 * pool can supply, so the subject-coverage hold is released on pool exhaustion,
 * subject theta estimation drops under-evidenced subjects instead of erroring,
 * and the runner can return no next item with stop = false — leaving the
 * session row in_progress forever. Nothing in that chain told anyone the
 * placement was unmeasurable.
 *
 * This module makes adequacy an explicit, checkable precondition. It does NOT
 * invent items and it does NOT lower the bar; it reports honestly what the bank
 * can and cannot support so the caller can fail closed with a real reason.
 */

/** One item's coverage-relevant facts (a structural subset of LoadedItem). */
export interface CoverageItem {
  subject: string;
  gradeBand: string | null;
}

export interface BankCoverageReport {
  /** Can a defensible placement run be served for the requested grade band? */
  adequate: boolean;
  /** The grade band the report was computed for (null = unknown/ungraded). */
  gradeBand: string | null;
  /** Numeric grade parsed from gradeBand, or null when unparseable. */
  grade: number | null;
  /** Items whose grade falls inside the in-window band around the learner. */
  itemsInWindow: number;
  /** Distinct subjects represented among those in-window items. */
  subjectsInWindow: string[];
  /** Plain-language reasons the bank is inadequate (empty when adequate). */
  blockers: string[];
}

/**
 * Minimum items within the grade window needed for a defensible run.
 *
 * Matches the engine's own SUBJECT_THETA_MIN_ITEMS (4) per subject across the
 * MIN_SUBJECTS floor — below this the run cannot reach its stopping rule and
 * silently exhausts the pool instead.
 */
export const MIN_ITEMS_IN_WINDOW = 8;

/** Minimum distinct subjects needed for a MULTIDOMAIN placement. */
export const MIN_SUBJECTS_IN_WINDOW = 2;

/**
 * How far from the learner's enrolled grade an item may sit and still measure
 * them. A placement test legitimately probes below and above grade to find the
 * floor and ceiling, so this is deliberately generous — but it is not
 * unbounded, which is the actual defect: a K item does not measure a 9th grader.
 */
export const GRADE_WINDOW = 3;

/**
 * Parse a grade band into a number. Accepts the shapes the platform stores:
 * "K", "0".."12", "Grade 3", "3rd", "grade-5". Returns null when unparseable
 * (an ungraded learner is not the same as a grade-0 learner).
 */
export function parseGrade(gradeBand: string | null | undefined): number | null {
  if (gradeBand === null || gradeBand === undefined) return null;
  const raw = String(gradeBand).trim().toLowerCase();
  if (raw === "") return null;
  if (raw === "k" || raw === "kindergarten" || raw.includes("kinder")) return 0;
  const m = raw.match(/(\d{1,2})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0 && n <= 12 ? n : null;
}

/**
 * Assess whether `items` can support a placement run for `gradeBand`.
 *
 * An UNKNOWN learner grade is not treated as a failure: without a grade there
 * is no window to apply, so the whole bank is in scope and only the overall
 * volume/spread floors apply. Items with an unparseable grade are likewise
 * counted as in-window rather than discarded — this validator's job is to catch
 * a bank that cannot measure the learner, not to reject imperfect metadata.
 */
export function assessBankCoverage(
  items: readonly CoverageItem[],
  gradeBand: string | null,
): BankCoverageReport {
  const grade = parseGrade(gradeBand);

  const inWindow = items.filter((it) => {
    if (grade === null) return true; // no learner grade → no window to apply
    const g = parseGrade(it.gradeBand);
    if (g === null) return true; // ungraded item → usable at any grade
    return Math.abs(g - grade) <= GRADE_WINDOW;
  });

  const subjects = [...new Set(inWindow.map((it) => it.subject))].sort();
  const blockers: string[] = [];

  if (inWindow.length < MIN_ITEMS_IN_WINDOW) {
    blockers.push(
      `only ${inWindow.length} item(s) within ${GRADE_WINDOW} grade(s) of ` +
        `${gradeBand ?? "the learner's grade"}; ${MIN_ITEMS_IN_WINDOW} are required for a defensible placement`,
    );
  }
  if (subjects.length < MIN_SUBJECTS_IN_WINDOW) {
    blockers.push(
      `only ${subjects.length} subject(s) covered (${subjects.join(", ") || "none"}); ` +
        `${MIN_SUBJECTS_IN_WINDOW} are required for a multidomain placement`,
    );
  }

  return {
    adequate: blockers.length === 0,
    gradeBand,
    grade,
    itemsInWindow: inWindow.length,
    subjectsInWindow: subjects,
    blockers,
  };
}

/**
 * Thrown when the bank cannot support the requested cell. Carries the report so
 * the route can surface a specific, operator-actionable reason instead of a
 * generic 500 — and so the learner is told the baseline is unavailable rather
 * than being handed a mis-levelled one.
 */
export class BankInsufficientError extends Error {
  readonly code = "bank_insufficient";
  readonly report: BankCoverageReport;

  constructor(report: BankCoverageReport) {
    super(
      `assessment-svc: the frozen assessment bank cannot support a baseline for ` +
        `grade band "${report.gradeBand ?? "unknown"}" — ${report.blockers.join("; ")}. ` +
        `Import a bank with adequate coverage (pnpm assessment:bank:import) before serving placements.`,
    );
    this.name = "BankInsufficientError";
    this.report = report;
  }
}
