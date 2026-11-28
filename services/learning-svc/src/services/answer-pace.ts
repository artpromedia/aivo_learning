/**
 * LS4 (S5): answer pacing and effort signals on lesson-shell `/answer`.
 *
 * Two consecutive wrong answers each given in under two seconds read as blind
 * tapping. The verdict then carries `rapidGuessSlowdown: true`, a cue for the
 * renderer to slow the learner down; scoring is never changed by it. Learners
 * whose responses are slow or indirect by design (AAC, switch or partner
 * scanning, NON_VERBAL, PRE_SYMBOLIC, extra wait time) are never flagged.
 *
 * A wrong attempt revised into a correct one earns effort recognition.
 */
import type { EffortReward } from "@aivo/lesson-shell";

const RAPID_GUESS_MS = 2000;
const PACE_EXEMPT_LEVELS = new Set(["NON_VERBAL", "PRE_SYMBOLIC"]);
const PACE_EXEMPT_INPUT_MODES = new Set(["aac", "switch", "partner", "look"]);

interface PaceProfile {
  switchScan?: boolean;
  extraWaitTime?: boolean;
}

/** Recorded at prepare: the learner's access plan or functioning level exempts them. */
export function rapidGuessExemptAtServe(input: {
  accessClass?: string | null;
  functioningLevel?: string | null;
  renderProfile?: PaceProfile | null;
}): boolean {
  return (
    input.accessClass === "aac_first" ||
    PACE_EXEMPT_LEVELS.has(String(input.functioningLevel ?? "").toUpperCase()) ||
    input.renderProfile?.switchScan === true ||
    input.renderProfile?.extraWaitTime === true
  );
}

const rapidWrong = (result: unknown, clientMs: unknown) =>
  result === "incorrect" && typeof clientMs === "number" && clientMs < RAPID_GUESS_MS;

export function rapidGuessSlowdown(input: {
  exemptAtServe: boolean;
  renderProfile?: PaceProfile | null;
  inputMode: string;
  result: string;
  clientMs: number | null | undefined;
  /** The session's previous attempt (its `response_submitted` payload), if any. */
  previous: { result?: unknown; clientMs?: unknown; inputMode?: unknown } | null;
}): boolean {
  if (input.exemptAtServe || rapidGuessExemptAtServe({ renderProfile: input.renderProfile })) return false;
  if (PACE_EXEMPT_INPUT_MODES.has(input.inputMode) || PACE_EXEMPT_INPUT_MODES.has(String(input.previous?.inputMode ?? ""))) return false;
  return rapidWrong(input.result, input.clientMs) && rapidWrong(input.previous?.result, input.previous?.clientMs);
}

export function effortRewardFor(input: { result: string; priorAttempts: number }): EffortReward | null {
  if (input.result !== "correct" || input.priorAttempts < 1) return null;
  return {
    kind: "revised_to_correct",
    attemptsBeforeCorrect: input.priorAttempts,
    message: "You went back, fixed it and got it right. That's how strong learners work.",
  };
}
