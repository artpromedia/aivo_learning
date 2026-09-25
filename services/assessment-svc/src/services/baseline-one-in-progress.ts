/**
 * One in-progress Discovery bundle (adaptive_baseline_sessions row) per
 * learner — migration 0297's partial unique index, enforced by the database.
 *
 * Before 0297 two concurrent starts could open two bundles, and an older
 * duplicate was resumed again once the newer one completed. Every writer that
 * opens a bundle now either resumes the learner's in-progress row or abandons
 * a row it cannot resume before inserting; a concurrent start that loses the
 * race gets this index's unique violation and resumes the winner instead
 * (implementation contract §8 row 0297; map P01 "/start must catch the unique
 * violation and resume the winner").
 */
export const ONE_IN_PROGRESS_INDEX = "adaptive_baseline_sessions_one_in_progress_uq";

/**
 * True when `err` (or an error it wraps — drizzle wraps the driver error in
 * `cause`) is the unique violation of the one-in-progress index; any other
 * error, including another unique violation, is not.
 */
export function isOneInProgressViolation(err: unknown): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    const e = cursor as { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown };
    if (String(e.code) === "23505" && (e.constraint_name === ONE_IN_PROGRESS_INDEX || e.constraint === ONE_IN_PROGRESS_INDEX)) {
      return true;
    }
    cursor = e.cause;
  }
  return false;
}
