/**
 * C6 — versioned canonical responses for five banked domain families, and
 * the receipt the answer route returns for them.
 *
 * A surface still answers with `domainResponse = { schema, value }`, where
 * `schema` is the served task's schema ("CAD-NOTE@v1"). The CANONICAL `value`
 * is one of the shapes below: it names its own contract in
 * `responseVersion` and what the learner did in `kind`, so the server never
 * has to infer the meaning of a field from its presence.
 *
 *   CAD-NOTE@v1   note_identification   { noteId }
 *   CAD-BEAT@v1   rhythm_taps           { timingReference: "cue", tapOffsetsMs, calibration }
 *   SAGE-COMP@v1  question_choices      { answers: [{ questionId, choice }] }
 *   ECHO-COMM@v1  receptive_choice      { choiceId }
 *                 expressive_message    { message, symbols? }      (never right/wrong)
 *   HAR-ID@v1     identified_set        { ids }
 *                 optional_disclosure   {}                         (never scored)
 *                 private_check_in      { ids? }                   (never scored)
 *   any of them   unscored_alternate    { reason }                 (never scored)
 *
 * CR-A: `unscored_alternate` is accepted on EVERY banked domain step, not
 * only the five families above (ATL-MAP, CHR-SEQ, SAGE-WRI, PIXEL-CODE, the
 * task-support families, …): `bankedUnscoredAlternateSchema` is the one
 * shape. It is the learner's explicit pass on a task whose renderer cannot
 * be used. The step advances, nothing is scored, no item statistic moves,
 * and the receipt says it was skipped.
 *
 * Every id is one the SERVED item carries: a note of `payload.notes`, a
 * choice of `payload.choices`, an id of `payload.items`, a question id from
 * `bankedQuestionIds(payload)`. The server refuses anything else instead of
 * guessing. The shapes carry no key and no verdict; scoring stays on the
 * server.
 *
 * The server also reads the unversioned shapes clients sent before this
 * contract existed (see learning-svc services/banked-domain-response.ts);
 * a new client should send only the canonical shapes.
 */
import { z } from "zod";

export const BANKED_DOMAIN_RESPONSE_VERSION = "banked-domain-response@v1" as const;

/** The families whose responses are interpreted before scoring. */
export const BANKED_RESPONSE_SCHEMAS = ["CAD-NOTE@v1", "CAD-BEAT@v1", "SAGE-COMP@v1", "ECHO-COMM@v1", "HAR-ID@v1"] as const;
export type BankedResponseSchema = (typeof BANKED_RESPONSE_SCHEMAS)[number];

export function isBankedResponseSchema(schema: unknown): schema is BankedResponseSchema {
  return typeof schema === "string" && (BANKED_RESPONSE_SCHEMAS as readonly string[]).includes(schema);
}

/** Why a learner took the explicitly unscored alternative. */
export const BANKED_UNSCORED_ALTERNATE_REASONS = [
  /** Rhythm: no valid timing calibration could be collected on this device. */
  "calibration_unavailable",
  /** Note / listening: the item has no playable or visible stimulus to answer about. */
  "stimulus_unavailable",
  /** The response method the task needs is not accessible to this learner. */
  "access_need",
  /** The learner chose the unscored alternative. */
  "learner_choice",
] as const;
export type BankedUnscoredAlternateReason = (typeof BANKED_UNSCORED_ALTERNATE_REASONS)[number];

/** Upper bound of a plausible measured latency; anything else is not a calibration. */
export const BANKED_RHYTHM_LATENCY_MAX_MS = 2000;

const head = {
  responseVersion: z.literal(BANKED_DOMAIN_RESPONSE_VERSION),
  /** Provenance only: which client composed the response. */
  surface: z.enum(["web", "native"]).optional(),
};

const unscoredAlternateValue = z
  .object({ ...head, kind: z.literal("unscored_alternate"), reason: z.enum(BANKED_UNSCORED_ALTERNATE_REASONS) })
  .strict();

/**
 * CR-A: the explicitly unscored alternative, for ANY banked domain schema.
 * The same value the five families take, exported on its own so a surface
 * of another family (ATL-MAP, CHR-SEQ, PIXEL-CODE, …) can send it.
 */
export const bankedUnscoredAlternateSchema = unscoredAlternateValue;
export type BankedUnscoredAlternate = z.infer<typeof bankedUnscoredAlternateSchema>;

/** Does this value CLAIM to be the unscored alternative (whether or not it parses)? */
export function claimsBankedUnscoredAlternate(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && (value as { kind?: unknown }).kind === "unscored_alternate"
    && (value as { responseVersion?: unknown }).responseVersion !== undefined;
}

/** The unscored alternative a surface sends when its task cannot be used. */
export function bankedUnscoredAlternate(reason: BankedUnscoredAlternateReason, surface?: "web" | "native"): BankedUnscoredAlternate {
  return { responseVersion: BANKED_DOMAIN_RESPONSE_VERSION, kind: "unscored_alternate", reason, ...(surface ? { surface } : {}) };
}

const noteIdentificationValue = z.object({ ...head, kind: z.literal("note_identification"), noteId: z.string().min(1) }).strict();

const rhythmTapsValue = z
  .object({
    ...head,
    kind: z.literal("rhythm_taps"),
    /** Each offset is measured from that tap's own cue, never from the first tap. */
    timingReference: z.literal("cue"),
    tapOffsetsMs: z.array(z.number().finite()).max(64),
    /** The measured device latency from the timing flow; null when none was collected. */
    calibration: z
      .object({
        latencyMs: z.number().finite().min(0).max(BANKED_RHYTHM_LATENCY_MAX_MS),
        source: z.string().min(1).max(64).optional(),
      })
      .strict()
      .nullable(),
  })
  .strict();

const questionChoicesValue = z
  .object({
    ...head,
    kind: z.literal("question_choices"),
    /** One entry per ANSWERED question; an unanswered question is left out. */
    answers: z.array(z.object({ questionId: z.string().min(1), choice: z.string().min(1) }).strict()).max(64),
  })
  .strict();

const receptiveChoiceValue = z.object({ ...head, kind: z.literal("receptive_choice"), choiceId: z.string().min(1) }).strict();

const expressiveMessageValue = z
  .object({
    ...head,
    kind: z.literal("expressive_message"),
    message: z.string().max(4000),
    symbols: z.array(z.string()).max(128).optional(),
  })
  .strict();

const identifiedSetValue = z.object({ ...head, kind: z.literal("identified_set"), ids: z.array(z.string().min(1)).max(64) }).strict();

const optionalDisclosureValue = z.object({ ...head, kind: z.literal("optional_disclosure") }).strict();

const privateCheckInValue = z
  .object({ ...head, kind: z.literal("private_check_in"), ids: z.array(z.string().min(1)).max(64).optional() })
  .strict();

/** The canonical `domainResponse.value` per family (discriminated on `kind`). */
export const BANKED_RESPONSE_VALUE_SCHEMAS = {
  "CAD-NOTE@v1": z.discriminatedUnion("kind", [noteIdentificationValue, unscoredAlternateValue]),
  "CAD-BEAT@v1": z.discriminatedUnion("kind", [rhythmTapsValue, unscoredAlternateValue]),
  "SAGE-COMP@v1": z.discriminatedUnion("kind", [questionChoicesValue, unscoredAlternateValue]),
  "ECHO-COMM@v1": z.discriminatedUnion("kind", [receptiveChoiceValue, expressiveMessageValue, unscoredAlternateValue]),
  "HAR-ID@v1": z.discriminatedUnion("kind", [identifiedSetValue, optionalDisclosureValue, privateCheckInValue, unscoredAlternateValue]),
} as const satisfies Record<BankedResponseSchema, z.ZodTypeAny>;

export type BankedResponseValue<S extends BankedResponseSchema = BankedResponseSchema> = z.infer<(typeof BANKED_RESPONSE_VALUE_SCHEMAS)[S]>;
export type BankedResponseKind = BankedResponseValue["kind"];

/**
 * The stable question ids of a served SAGE-COMP payload, in order: a
 * question's own `id` when the item carries one, otherwise its index as a
 * string ("0", "1", …) — the id the starter bank's key is written in. Both
 * clients build `questionId` from this; the server resolves against the
 * same list for the same item version.
 */
export function bankedQuestionIds(payload: unknown): string[] {
  const questions = payload && typeof payload === "object" ? (payload as { questions?: unknown }).questions : null;
  if (!Array.isArray(questions)) return [];
  return questions.map((question, index) => {
    const id = question && typeof question === "object" ? (question as { id?: unknown }).id : null;
    return typeof id === "string" && id.length > 0 ? id : String(index);
  });
}

/* ------------------------------- the receipt ------------------------------ */

/** Which contract the submitted value used. */
export const BANKED_RESPONSE_CONTRACTS = [BANKED_DOMAIN_RESPONSE_VERSION, "legacy"] as const;
export type BankedResponseContract = (typeof BANKED_RESPONSE_CONTRACTS)[number];

/**
 * What the server concluded about the response BEFORE any scorer ran.
 *
 *   scored                    readable answer to the item's scored construct
 *   incomplete                readable, but a required part is missing
 *   malformed                 unreadable, unknown, conflicting or ambiguous
 *   uncalibrated              rhythm taps with no valid timing calibration
 *   stimulus_missing          an answer to a listening item that has no
 *                             playable stimulus — there was nothing to hear
 *   expressive_communication  an expressive turn — never right or wrong
 *   optional_disclosure       the learner's optional share — never scored
 *   private_check_in          the learner's own feelings — never scored
 *   unscored_alternate        the explicitly unscored alternative
 */
export const BANKED_RESPONSE_STATUSES = [
  "scored",
  "incomplete",
  "malformed",
  "uncalibrated",
  "stimulus_missing",
  "expressive_communication",
  "optional_disclosure",
  "private_check_in",
  "unscored_alternate",
] as const;
export type BankedResponseStatus = (typeof BANKED_RESPONSE_STATUSES)[number];

/**
 * What happens next.
 *
 *   scored    a correct/incorrect verdict was reached from the item's key
 *   repair    nothing was scored; the step stays current and `repair` says
 *             what to change before sending again
 *   unscored  nothing was scored and nothing will be; the step is done
 */
export const BANKED_RESPONSE_DISPOSITIONS = ["scored", "repair", "unscored"] as const;
export type BankedResponseDisposition = (typeof BANKED_RESPONSE_DISPOSITIONS)[number];

/** Stable machine-readable reasons (never learner-facing copy). */
export const BANKED_RESPONSE_REASONS = [
  // malformed
  "unreadable_shape",
  "unsupported_response_version",
  "unknown_field",
  "unknown_question_id",
  "ambiguous_question_id",
  "value_not_in_item",
  "conflicting_values",
  "duplicate_values",
  "ambiguous_selection",
  "choice_unresolved",
  "kind_not_accepted_for_item",
  // incomplete
  "no_selection",
  "unanswered_questions",
  "too_few_taps",
  // uncalibrated
  "calibration_missing",
  "calibration_invalid",
  // stimulus_missing: the served listening item has no playable stimulus
  "stimulus_missing",
  // never scored
  "expressive_communication",
  "optional_disclosure",
  "private_check_in",
  "calibration_unavailable",
  "stimulus_unavailable",
  "access_need",
  "learner_choice",
  // a repair that could not be completed on this client
  "repair_attempts_exhausted",
] as const;
export type BankedResponseReason = (typeof BANKED_RESPONSE_REASONS)[number];

/** What the learner can do about a `repair` disposition. */
export const BANKED_RESPONSE_REPAIR_ACTIONS = [
  "select_one_note",
  "answer_every_question",
  "select_listed_choice",
  "select_one_choice",
  "select_listed_feelings",
  "tap_every_beat",
  "resend_response",
] as const;
export type BankedResponseRepairAction = (typeof BANKED_RESPONSE_REPAIR_ACTIONS)[number];

/** How many repair requests one step makes before it is closed unscored. */
export const BANKED_RESPONSE_MAX_REPAIRS = 2;

/**
 * `AnswerResponse.bankedResponse`: how the server read a banked response.
 * Server-derived, snapshotted on the verdict receipt, replayed verbatim.
 * It carries codes and served ids only — never the key, never learner text.
 */
export interface BankedResponseReceipt {
  /**
   * The served task's schema. One of `BANKED_RESPONSE_SCHEMAS` for a reading
   * of an answer; any banked domain schema for `unscored_alternate` (CR-A).
   */
  schema: string;
  contract: BankedResponseContract;
  /** The canonical `kind` the response was read as; null when unreadable. */
  kind: BankedResponseKind | null;
  status: BankedResponseStatus;
  disposition: BankedResponseDisposition;
  /** Null only for a scored response. */
  reasonCode: BankedResponseReason | null;
  /** The construct the response is evidence of, or what it was instead. */
  observedConstruct: string;
  /** The answer body's `inputMode` for this attempt. */
  inputMode: string | null;
  /** Compatibility rules applied to an unversioned value (codes only). */
  adaptations: string[];
  /** Present for `repair` only. */
  repair?: {
    action: BankedResponseRepairAction;
    /** Served ids the repair concerns (e.g. unanswered question ids). */
    targets?: string[];
    /** Further repair requests this step will make before closing unscored. */
    attemptsRemaining: number;
  };
}
