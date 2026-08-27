/**
 * Pure Keep-It-Fresh review decision helpers (MOBILE-PARITY-01,
 * LEARNER-RETENTION-03). Types only from @aivo/adaptive-states (erased at
 * build time) so this stays exercisable by the plain Node test runner.
 */
import type { ReviewOutcomeVM } from "@aivo/adaptive-states";

/**
 * Whether a supported retry is offered after this SERVER verdict. Mirrors
 * web ReviewCheck's `onRetry` gate exactly: a supported re-try is offered
 * only once, only when the server restored support on the first attempt —
 * never after "remembered"/"almost", and never a second time.
 */
export function canRetryAfterOutcome(outcome: ReviewOutcomeVM): boolean {
  return outcome.outcome === "restored" && outcome.attempt < 2;
}
