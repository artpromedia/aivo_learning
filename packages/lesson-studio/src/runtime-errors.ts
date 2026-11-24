/**
 * What each failure of the installed studio runtime becomes on the wire.
 *
 * The runtime (`services/learning-svc/src/services/generated-studio-v1`)
 * throws `LessonGenerationError` with a `GenerationErrorCode`, and
 * `LessonCompileError` with a compile code. Those codes are for the service.
 * A learner's client sees one of the `aivo.lesson-error.v1` states instead,
 * with the runtime code as `reason` at most.
 *
 * Server-side reference. Not exported from the client entry.
 * learning-svc checks at compile time that both tables name exactly the
 * runtime's codes (`src/services/generated-studio-wire.ts`).
 */
import type { LessonErrorCode } from "./errors.js";

export const GENERATION_ERROR_CODES = [
  "context_invalid",
  "resume_missing",
  "resume_mismatch",
  "binding_conflict",
  "stored_invalid",
  "storage_unavailable",
  "provider_unavailable",
  "review_unavailable",
  "generation_rejected",
  "cancelled",
] as const;
export type StudioGenerationErrorCode = (typeof GENERATION_ERROR_CODES)[number];

export const LESSON_COMPILE_ERROR_CODES = [
  "invalid_plan",
  "invalid_payload",
  "step_count",
  "choice_limit",
  "disallowed_tool",
  "unsupported_response",
  "asset_unavailable",
  "generation_mismatch",
] as const;
export type StudioCompileErrorCode = (typeof LESSON_COMPILE_ERROR_CODES)[number];

interface WireState {
  /** The `aivo.lesson-error.v1` code the client receives. */
  code: LessonErrorCode;
  /** When the service knows more than the runtime, the code it sends instead. */
  unless?: { when: string; code: LessonErrorCode };
  /** What happened, for the service author. */
  because: string;
}

export const LESSON_ERROR_FOR_GENERATION_ERROR = {
  context_invalid: {
    code: "lesson_generation_withheld",
    because: "The host built a model context the runtime refused (an unknown field, or text that looks like an identifier, an address or a link). No provider call was made. A retry builds the same context.",
  },
  resume_missing: {
    code: "generation_not_found",
    because: "The request pins a generation and the store has no record for its scope. A pinned resume never generates. This is also what a generation id from another learner's scope produces.",
  },
  resume_mismatch: {
    code: "generation_not_found",
    unless: { when: "the service's assignment record shows the pinned id is a superseded generation of this same occurrence", code: "stale_generation" },
    because: "The scope has an accepted generation and it is not the one the request pins.",
  },
  binding_conflict: {
    code: "lesson_generation_withheld",
    unless: { when: "the cause is a newer approved profile revision that the request does not pin", code: "profile_revision_changed" },
    because: "The stored generation was accepted under another plan (presentation, modes, tools, choice limit, step occurrences or resources) or another model context. The runtime will not serve it under this one, and will not generate over it.",
  },
  stored_invalid: {
    code: "lesson_generation_withheld",
    because: "The stored record failed its checks on reopen: its shape, its content digest, or compilation against the plan. It is never served.",
  },
  storage_unavailable: { code: "lesson_generation_unavailable", because: "The lookup or the publish did not complete." },
  provider_unavailable: { code: "lesson_generation_unavailable", because: "The provider call failed or returned no usable receipt. This covers a refusal, a safety denial and a cut-off reply when the adapter reports them as failures; none of them is repaired." },
  review_unavailable: { code: "lesson_generation_unavailable", because: "The required review did not return a decision with a receipt." },
  generation_rejected: {
    code: "lesson_generation_withheld",
    because: "Two candidates failed: invalid JSON, an invalid payload, a plan check or a review rejection, with one bounded repair between them. No lesson exists for this occurrence.",
  },
  cancelled: {
    code: "lesson_generation_unavailable",
    because: "The request was aborted. A client that aborted shows nothing; this state is for a request the server ended.",
  },
} as const satisfies Record<StudioGenerationErrorCode, WireState>;

/**
 * For a `LessonCompileError` the service catches itself. Inside the
 * generator the same codes never reach the client directly: on a candidate
 * they are repair issues (then `generation_rejected`), and on a stored
 * record they become `stored_invalid`.
 */
export const LESSON_ERROR_FOR_COMPILE_ERROR = {
  invalid_plan: {
    code: "lesson_generation_withheld",
    because: "The trusted plan is malformed, or it asks for input modes the rubric does not allow. Nothing reaches the provider.",
  },
  invalid_payload: { code: "lesson_generation_withheld", because: "The content is not a valid aivo.lesson.v1 document." },
  step_count: { code: "lesson_generation_withheld", because: "The content does not have one step per planned step occurrence." },
  choice_limit: { code: "lesson_generation_withheld", because: "A mark step offers more choices than the plan's approved limit." },
  disallowed_tool: { code: "lesson_generation_withheld", because: "A step uses a tool the plan does not allow." },
  unsupported_response: { code: "lesson_generation_withheld", because: "A step's tool cannot be answered in the input modes this learner works in." },
  asset_unavailable: { code: "asset_unavailable", because: "A step names a picture, recording or instrument that is not in the plan's resource map, or whose entry is incomplete (no description, no playable part, an unapproved location)." },
  generation_mismatch: {
    code: "generation_not_found",
    unless: { when: "the service's assignment record shows the pinned id is a superseded generation of this same occurrence", code: "stale_generation" },
    because: "The generation being compiled is not the one the request pins.",
  },
} as const satisfies Record<StudioCompileErrorCode, WireState>;
