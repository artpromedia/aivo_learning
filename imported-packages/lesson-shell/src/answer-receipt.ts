/**
 * C04 — the answer attempt / receipt contract shared by every lesson-shell
 * runtime (learning-svc, the web-local PGlite runtime) and every client
 * (the shared web/mobile hook).
 *
 * One idempotency key (`clientEventId`, the "attempt key") names one learner
 * attempt on one step. A transport retry resends the SAME key with the SAME
 * scoped input; the server replays the verdict it already committed and
 * never re-scores. A key that comes back with a DIFFERENT scoped input is a
 * client defect (or a forged replay) and is refused, never silently applied.
 *
 * The scoped input is (stepId, response) — the attempt itself. Hint counts
 * and input modes are attempt metadata: a learner who opened a hint between
 * a lost response and its retry still retries the same attempt.
 */

/** The step-scoped input an attempt key is bound to. */
export interface ScopedAnswerInput {
  stepId: string;
  response: unknown;
}

/**
 * Deterministic JSON of a value: object keys sorted recursively, arrays kept
 * in order, `undefined` members dropped (JSON.stringify would drop them too).
 * Pure and dependency-free so the browser hook and the servers agree.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v === undefined ? null : v)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

/**
 * The canonical text of an attempt's scoped input. Servers hash it
 * (`sha256:` prefix) and store the digest beside the attempt; the hook uses
 * it as the in-memory key that decides whether a resubmission is a retry of
 * the pending attempt or a genuinely new one.
 */
export function canonicalAnswerInput(input: ScopedAnswerInput): string {
  return stableStringify({ stepId: input.stepId, response: input.response ?? null });
}

/** The verdict row's client_event_id for an attempt key. */
export function verdictClientEventId(attemptKey: string): string {
  return `${attemptKey}:verdict`;
}

/** Longest attempt / event key a runtime accepts. */
export const ATTEMPT_KEY_MAX_LENGTH = 128;

/**
 * The attempt-key NAMESPACE (C04 fix 1). A runtime derives the sibling
 * event-row keys of one attempt from its key by suffixing `:verdict`,
 * `:scaffold`, `:stage`, `:adjust` (ATTEMPT_EVENT_SUFFIXES) in the ONE
 * (session, client_event_id) space every event row shares. A client key that
 * contains `:` could therefore pre-empt the slot a LATER attempt's verdict or
 * sibling row needs — then that attempt's receipt would name a
 * `response_submitted` row (which the tutor's resolver refuses) and its
 * replay would report the wrong verdict. So `:` is reserved for the runtime:
 * a client key is 1..128 visible characters with no `:` and no whitespace.
 * The shared hook's `crypto.randomUUID()` / `evt-…` keys and the mobile
 * `m-…` keys never contain one; a key that does is a client defect and both
 * runtimes refuse it (400 invalid_answer / invalid_event) before anything
 * is written.
 */
export const ATTEMPT_KEY_PATTERN = /^[^\s:]{1,128}$/;

export function isValidAttemptKey(key: unknown): key is string {
  return typeof key === "string" && ATTEMPT_KEY_PATTERN.test(key);
}

export const ATTEMPT_KEY_INVALID_MESSAGE =
  "clientEventId must be 1-128 characters with no ':' or whitespace (':' is reserved for the runtime's receipt rows)";

/** Sibling event-row keys the runtime writes for one attempt. */
export const ATTEMPT_EVENT_SUFFIXES = {
  verdict: ":verdict",
  scaffold: ":scaffold",
  stage: ":stage",
  adjust: ":adjust",
} as const;

/** Error code both runtimes answer when an attempt key is reused with different input. */
export const ANSWER_KEY_REUSED = "idempotency_key_reused";
/** Error code both runtimes answer when the durable commit failed (retry with the same key). */
export const ANSWER_NOT_SAVED = "answer_not_saved";
/**
 * Error code both runtimes answer (409, never retryable) when a receipt or
 * sibling row of this attempt cannot be written because its
 * (session, client_event_id) slot already holds a DIFFERENT event — the
 * namespace was pre-empted (a key that slipped past validation, or an
 * engagement event posted under a reserved key). Nothing is recorded; the
 * client mints a fresh key for the next attempt.
 */
export const ANSWER_KEY_COLLISION = "attempt_key_collision";
