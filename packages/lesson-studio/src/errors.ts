/**
 * `aivo.lesson-error.v1`: the states a studio request can end in other than
 * success. Each has a stable code, an HTTP status, whether a retry of the
 * same request can succeed, and what the client does. No body carries
 * lesson content, an answer, a reviewer's note or another learner's data.
 *
 * Codes that already exist on the lesson-shell routes keep their names and
 * meanings here (`lesson_generation_unavailable`, `lesson_generation_paused`,
 * `stale_cursor`, `work_interpretation_unconfirmed`,
 * `work_artifact_not_authorized`).
 *
 * Client-safe: zod and the client entry of `@aivo/lesson-shell`.
 */
import { z } from "zod";
import { learnerWorkReceiptSchema } from "@aivo/lesson-shell/client";
import { STUDIO_RESPONSE_MODES, servedIdentifierSchema } from "./served.js";
import { lessonCursorSchema } from "./documents.js";
import { studioSessionSchema } from "./work.js";

export const LESSON_ERROR_CONTRACT = "aivo.lesson-error.v1" as const;

/** What the client does with the state. Machine words; the screen wording is the client's. */
export const LESSON_ERROR_CLIENT_ACTIONS = [
  "show_preparing_and_retry_later",
  "show_paused_keep_saved_work",
  "show_unavailable_keep_saved_work",
  "drop_sequence_and_reopen_assignment",
  "show_not_found",
  "reload_journey",
  "show_stored_work_do_not_overwrite",
  "ask_learner_to_confirm",
  "remove_the_artifact_reference",
  "offer_a_permitted_mode",
  "hold_the_step_and_retry",
  "reopen_assignment",
  "sign_in_again",
  "report_client_fault",
] as const;
export type LessonErrorClientAction = (typeof LESSON_ERROR_CLIENT_ACTIONS)[number];

interface ErrorState {
  httpStatus: number;
  /** True when sending the same request again later can succeed without the client changing anything. */
  retryable: boolean;
  /** The learner-facing state, as one word. */
  state: string;
  clientAction: LessonErrorClientAction;
  /** For the developer. Not learner copy. */
  meaning: string;
}

export const LESSON_ERROR_STATES = {
  lesson_generation_unavailable: {
    httpStatus: 503,
    retryable: true,
    state: "preparing",
    clientAction: "show_preparing_and_retry_later",
    meaning: "No accepted generation exists yet for this occurrence and one could not be produced now. Nothing was started, saved or scored.",
  },
  lesson_generation_paused: {
    httpStatus: 503,
    retryable: true,
    state: "paused",
    clientAction: "show_paused_keep_saved_work",
    meaning: "Generation is paused by the operator. No generation was attempted. An occurrence that already has an accepted generation still opens.",
  },
  lesson_generation_withheld: {
    httpStatus: 503,
    retryable: false,
    state: "withheld",
    clientAction: "show_unavailable_keep_saved_work",
    meaning: "A lesson was produced or stored for this occurrence and is not served: it failed validation, the plan check or review, or the stored copy failed its integrity check. Retrying the request does not change that.",
  },
  stale_generation: {
    httpStatus: 409,
    retryable: false,
    state: "stale_generation",
    clientAction: "drop_sequence_and_reopen_assignment",
    meaning: "The request names a generation this occurrence no longer serves; a newer accepted generation exists. Work saved against the older generation is kept against it.",
  },
  generation_not_found: {
    httpStatus: 404,
    retryable: false,
    state: "not_found",
    clientAction: "show_not_found",
    meaning: "No generation with this identity belongs to this learner's occurrence. A generation that belongs to someone else answers exactly the same way.",
  },
  stale_cursor: {
    httpStatus: 409,
    retryable: true,
    state: "stale_cursor",
    clientAction: "reload_journey",
    meaning: "The request is about a step the journey is not on, or a step that is not in this generation. Nothing was changed.",
  },
  stale_work_revision: {
    httpStatus: 409,
    retryable: false,
    state: "work_conflict",
    clientAction: "show_stored_work_do_not_overwrite",
    meaning: "The saved work has moved on from baseRevision (another device or tab saved). The stored work is returned; nothing was overwritten.",
  },
  work_interpretation_unconfirmed: {
    httpStatus: 409,
    retryable: false,
    state: "needs_confirmation",
    clientAction: "ask_learner_to_confirm",
    meaning: "The work includes a reading of ink, speech or a photo that the learner has not confirmed. It can be saved; it cannot be checked.",
  },
  work_artifact_not_authorized: {
    httpStatus: 403,
    retryable: false,
    state: "artifact_refused",
    clientAction: "remove_the_artifact_reference",
    meaning: "The work refers to an artifact this learner's session does not own. Nothing was saved.",
  },
  response_mode_not_permitted: {
    httpStatus: 422,
    retryable: false,
    state: "mode_not_permitted",
    clientAction: "offer_a_permitted_mode",
    meaning: "The work was given in a mode this learner's approved plan does not include for this step. Nothing was saved or scored.",
  },
  asset_unavailable: {
    httpStatus: 503,
    retryable: true,
    state: "step_held",
    clientAction: "hold_the_step_and_retry",
    meaning: "A picture, recording or instrument the step needs cannot be served now (the alias is no longer bound, or playback is unavailable). The step is held; it is never shown without the resource.",
  },
  profile_revision_changed: {
    httpStatus: 409,
    retryable: false,
    state: "profile_changed",
    clientAction: "reopen_assignment",
    meaning: "The learner's approved profile revision is no longer the one this request pins. Saved work is kept against the revision it was made under.",
  },
  unauthorized: {
    httpStatus: 401,
    retryable: false,
    state: "signed_out",
    clientAction: "sign_in_again",
    meaning: "There is no valid signed-in learner for this request.",
  },
  invalid_request: {
    httpStatus: 400,
    retryable: false,
    state: "client_fault",
    clientAction: "report_client_fault",
    meaning: "The body is not a document of this contract. Nothing was changed.",
  },
} as const satisfies Record<string, ErrorState>;

export type LessonErrorCode = keyof typeof LESSON_ERROR_STATES;
export const LESSON_ERROR_CODES = Object.keys(LESSON_ERROR_STATES) as LessonErrorCode[];

const base = <Code extends LessonErrorCode>(code: Code) => ({
  contract: z.literal(LESSON_ERROR_CONTRACT),
  error: z.literal(code),
  code: z.literal(code),
  retryable: z.literal(LESSON_ERROR_STATES[code].retryable as (typeof LESSON_ERROR_STATES)[Code]["retryable"]),
  state: z.literal(LESSON_ERROR_STATES[code].state as (typeof LESSON_ERROR_STATES)[Code]["state"]),
  /** A stable code. Never free text. */
  reason: z.string().regex(/^[a-z][a-z0-9_]{0,79}$/).optional(),
});

const timestamp = z.string().datetime({ offset: true });

/**
 * Generated-lesson reserve: subjects the learner can start now, offered on
 * `lesson_generation_unavailable` (max 3). `nextLessonTitle` is null when only
 * the subject's fresh path is healthy.
 */
export const readyTutorOfferSchema = z
  .object({
    tutorSlug: z.string().min(1).max(64),
    subject: z.string().min(1).max(160),
    nextLessonTitle: z.string().min(1).max(200).nullable(),
  })
  .strict();
export type ReadyTutorOffer = z.infer<typeof readyTutorOfferSchema>;

export const lessonErrorSchema = z.discriminatedUnion("code", [
  // `retryable: false` when no retry can serve (e.g. reason `authored_only_no_studio_equivalent`).
  z.object({ ...base("lesson_generation_unavailable"), retryable: z.boolean(), readyTutors: z.array(readyTutorOfferSchema).max(3).optional() }).strict(),
  z.object(base("lesson_generation_paused")).strict(),
  z.object(base("lesson_generation_withheld")).strict(),
  z
    .object({
      ...base("stale_generation"),
      /** The generation the occurrence serves now. Reopen the assignment to receive its sequence. */
      current: z.object({ generationId: servedIdentifierSchema }).strict(),
    })
    .strict(),
  z.object(base("generation_not_found")).strict(),
  z
    .object({
      ...base("stale_cursor"),
      /** The server's cursor, and the step it is on. */
      cursor: lessonCursorSchema,
      currentStep: z.object({ stepIndex: z.number().int().min(0).max(7), occurrenceId: servedIdentifierSchema }).strict(),
    })
    .strict(),
  z
    .object({
      ...base("stale_work_revision"),
      /** The stored work the request did not overwrite. */
      current: z.object({ revision: z.number().int().min(1), savedAt: timestamp, session: studioSessionSchema }).strict(),
      /** The `learner-work/v1` receipt with status `conflict`. */
      receipt: learnerWorkReceiptSchema,
    })
    .strict(),
  z
    .object({
      ...base("work_interpretation_unconfirmed"),
      /** Where the unconfirmed readings are: part ids of the saved work. */
      where: z.array(z.string().min(1).max(160)).min(1).max(64),
    })
    .strict(),
  z.object({ ...base("work_artifact_not_authorized"), where: z.string().min(1).max(160) }).strict(),
  z
    .object({
      ...base("response_mode_not_permitted"),
      /** The modes this learner may use on this step. */
      permitted: z.array(z.enum(STUDIO_RESPONSE_MODES)).min(1).max(STUDIO_RESPONSE_MODES.length),
    })
    .strict(),
  z
    .object({
      ...base("asset_unavailable"),
      /** Which resource of the step is missing. */
      asset: z.enum(["visual", "audio", "instrument"]),
      occurrenceId: servedIdentifierSchema.optional(),
    })
    .strict(),
  z.object(base("profile_revision_changed")).strict(),
  z.object(base("unauthorized")).strict(),
  z.object(base("invalid_request")).strict(),
]);
export type LessonError = z.infer<typeof lessonErrorSchema>;

/**
 * The state of a failed studio request. Reads `code` when the body carries
 * a known one, so it also understands a body from a shared layer that has
 * no `contract` field (the sign-in check, the generation pause). Falls back
 * to the HTTP status. Returns null for a failure this contract does not
 * name; show the generic error then.
 */
export function readLessonError(httpStatus: number, body: unknown): { code: LessonErrorCode } & (typeof LESSON_ERROR_STATES)[LessonErrorCode] | null {
  const named = body && typeof body === "object" ? ((body as { code?: unknown }).code ?? (body as { error?: unknown }).error) : undefined;
  if (typeof named === "string" && Object.hasOwn(LESSON_ERROR_STATES, named)) {
    const code = named as LessonErrorCode;
    // A server that says no retry can succeed is believed: never a retry loop.
    if (code === "lesson_generation_unavailable" && (body as { retryable?: unknown }).retryable === false) {
      return { code, ...LESSON_ERROR_STATES[code], retryable: false, clientAction: "show_unavailable_keep_saved_work" } as never;
    }
    return { code, ...LESSON_ERROR_STATES[code] };
  }
  if (httpStatus === 401) return { code: "unauthorized", ...LESSON_ERROR_STATES.unauthorized };
  return null;
}
