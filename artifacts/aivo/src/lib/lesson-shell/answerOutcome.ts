/**
 * What `useLessonSession.answer` resolves with when it did NOT send the
 * response at all (C03 / F4 of its verification).
 *
 * Three outcomes leave the answer seam and they must stay distinguishable
 * for a scene renderer:
 *
 *   AnswerResponse   the server's verdict — the only source of correctness,
 *                    credited success and solve-together.
 *   null             the response WAS sent and no verdict landed (transport
 *                    failure / offline): the work is shown as awaiting
 *                    verification, never a win, retry of the same snapshot.
 *   AnswerNotSent    the hook refused to send (another submission is still
 *                    in flight, the step already advanced, no session): a
 *                    no-op for the renderer. It is NOT an offline state and
 *                    must never show the offline copy while the first
 *                    request is on the wire and online.
 *
 * Pure, dependency-free, so web renderers, the mobile natives and the hook
 * can all import it without pulling the hook module in.
 */

/** stale_task_binding: the server refused a task-support answer bound to an old plan/item; the hook re-read the session, nothing was recorded. */
export type AnswerNotSentReason = "no_session" | "busy" | "awaiting_next" | "stale_task_binding";

export interface AnswerNotSent {
  readonly notSent: true;
  readonly reason: AnswerNotSentReason;
}

export function answerNotSent(reason: AnswerNotSentReason): AnswerNotSent {
  return { notSent: true, reason };
}

/** Narrow a resolved answer outcome to the not-sent sentinel. */
export function isAnswerNotSent(value: unknown): value is AnswerNotSent {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { notSent?: unknown }).notSent === true &&
    typeof (value as { reason?: unknown }).reason === "string"
  );
}
