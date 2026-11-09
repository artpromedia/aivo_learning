/**
 * D1 response methods: the pure mapping from "how the learner chose to
 * answer" onto the shared answer-request wire enum.
 *
 * It lives beside the session hook rather than inside it so the step surfaces
 * can use it without importing the hook (they render under a mocked hook in
 * tests, and a pure function has no business being mockable anyway).
 */
import type { AnswerRequest, ResponseMethod } from "@aivo/lesson-shell/client";

/**
 * The input mode an answer given through the CURRENT response method reports.
 *
 * Only the alternative-access methods rename the mode, because they describe
 * how the very same control was reached: an answer chosen by switch scanning,
 * an AAC board, a partner or a look target is still that choice, and it earns
 * exactly what a tap earns. "type", "voice" and "move" are properties of the
 * surface the learner is on (a text field, a mic, a manipulative), so a tap on
 * a choice tile stays a tap under them rather than claiming a mode the learner
 * did not use.
 */
export function responseInputMode(
  method: ResponseMethod | null | undefined,
): AnswerRequest["inputMode"] {
  return method === "aac" || method === "switch" || method === "partner" || method === "look"
    ? method
    : "tap";
}
