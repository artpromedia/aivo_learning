/**
 * C6 — the scoring boundary for five banked domain families.
 *
 * `interpretBankedDomainResponse` reads a submitted `domainResponse.value`
 * against the SERVED item (its version, construct, scoring mode, learner
 * payload and server-held key) and decides, before any scorer runs, what
 * the response is:
 *
 *   scored                    a readable answer → the family's own scorer
 *                             receives the value it has always read
 *   incomplete / malformed    nothing is scored; the step stays current and
 *                             the receipt says what to repair
 *   uncalibrated              rhythm taps without a valid calibration —
 *                             never "poor rhythm"
 *   expressive_communication  never right or wrong
 *   optional_disclosure /
 *   private_check_in          the learner's own sharing — never scored
 *   unscored_alternate        the explicitly unscored alternative
 *
 * Two contracts are read:
 *
 *   - the canonical `banked-domain-response@v1` value (@aivo/lesson-shell
 *     banked-domain-response.ts) — exact ids only, unknown fields refused;
 *   - the unversioned values clients sent before that contract existed,
 *     through the compatibility rules below. Each rule maps ONE historical
 *     shape to the canonical meaning and only when the mapping is unique
 *     for this item: Sage `q<index>` / `<index>` keys are resolved against
 *     this item's own question ids, a `notes` array is a note only when it
 *     holds exactly one, a `message` is a receptive choice only when it
 *     equals exactly one served choice, `selected` is the identified set
 *     only when every id is one of the item's. Anything unknown,
 *     conflicting, duplicated or outside the item is refused — never
 *     guessed, never marked incorrect.
 *
 * The scorers in domain-scorers.ts are unchanged, and so is every other
 * family (CHR-SEQ, ATL-MAP, NOVA-RATIO, PIXEL-CODE, the whole-learner
 * schemas): their values still reach their scorer as submitted.
 *
 * Nothing here logs. The interpretation carries codes and served ids only.
 */
import {
  BANKED_DOMAIN_RESPONSE_VERSION,
  BANKED_RESPONSE_VALUE_SCHEMAS,
  bankedQuestionIds,
  isBankedResponseSchema,
  type BankedResponseContract,
  type BankedResponseDisposition,
  type BankedResponseKind,
  type BankedResponseReason,
  type BankedResponseReceipt,
  type BankedResponseRepairAction,
  type BankedResponseSchema,
  type BankedResponseStatus,
} from "@aivo/lesson-shell";

export type { BankedResponseReceipt };

/** Stamped on every persisted interpretation; bump when a rule changes. */
export const BANKED_RESPONSE_INTERPRETATION_VERSION = "banked-response-interpretation@v1";

/** What the boundary needs of the bank row. The key never leaves the server. */
export interface BankedItemView {
  schema: string;
  version: number;
  construct: string;
  scoringMode: string;
  payload: unknown;
  answerKey: unknown;
}

export interface BankedResponseInterpretation {
  schema: BankedResponseSchema;
  contract: BankedResponseContract;
  kind: BankedResponseKind | null;
  status: BankedResponseStatus;
  disposition: BankedResponseDisposition;
  reasonCode: BankedResponseReason | null;
  /** The item's construct when scored; otherwise what the response was instead. */
  observedConstruct: string;
  adaptations: string[];
  repair?: { action: BankedResponseRepairAction; targets?: string[] };
  /** `scored` only: the value the family's scorer reads. Never persisted as evidence. */
  scorerValue?: Record<string, unknown>;
}

/** The `domain_item_responses.evidence` payload of an interpreted response. */
export interface BankedResponseEvidence {
  kind: "banked_response_interpretation";
  interpretationVersion: typeof BANKED_RESPONSE_INTERPRETATION_VERSION;
  schema: BankedResponseSchema;
  itemVersion: number;
  construct: string;
  scoringMode: string;
  contract: BankedResponseContract;
  responseKind: BankedResponseKind | null;
  status: BankedResponseStatus;
  disposition: BankedResponseDisposition;
  reasonCode: BankedResponseReason | null;
  observedConstruct: string;
  adaptations: string[];
  repair?: { action: BankedResponseRepairAction; targets?: string[]; attemptsRemaining: number };
  /** Set when a repair could not be completed and the step closed unscored. */
  unrepairedReason?: BankedResponseReason | null;
}

export function isBankedResponseEvidence(v: unknown): v is BankedResponseEvidence {
  return isRecord(v) && v.kind === "banked_response_interpretation" && typeof v.disposition === "string" && typeof v.status === "string";
}

/** Constructs that are the learner's own report, never an identification. */
const PRIVATE_CHECK_IN_CONSTRUCTS: ReadonlySet<string> = new Set(["feelings-check-in", "private-check-in", "self-report"]);

/** An item that asks for the learner's own feelings: never scored, whatever its key says. */
function isPrivateCheckInItem(item: BankedItemView): boolean {
  return (isRecord(item.payload) && item.payload.privateCheckIn === true) || PRIVATE_CHECK_IN_CONSTRUCTS.has(item.construct);
}

const EXPRESSIVE_CONSTRUCT = "expressive-communication";
const DISCLOSURE_CONSTRUCT = "optional-disclosure";
const PRIVATE_CONSTRUCT = "private-check-in";
const NO_CONSTRUCT = "none";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function stringArray(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null;
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  if (left.size !== right.size) return false;
  for (const x of left) if (!right.has(x)) return false;
  return true;
}

/** Served ids of a list whose entries are strings or `{ id }` objects; null when the list is unusable. */
function servedIds(list: unknown): string[] | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const ids: string[] = [];
  for (const entry of list) {
    if (typeof entry === "string") ids.push(entry);
    else if (isRecord(entry) && typeof entry.id === "string") ids.push(entry.id);
    else return null;
  }
  return hasDuplicates(ids) ? null : ids;
}

type Ctx = { schema: BankedResponseSchema; construct: string; contract: BankedResponseContract; adaptations: string[] };

function scored(ctx: Ctx, kind: BankedResponseKind, scorerValue: Record<string, unknown>): BankedResponseInterpretation {
  return {
    schema: ctx.schema,
    contract: ctx.contract,
    kind,
    status: "scored",
    disposition: "scored",
    reasonCode: null,
    observedConstruct: ctx.construct,
    adaptations: ctx.adaptations,
    scorerValue,
  };
}

function repair(
  ctx: Ctx,
  kind: BankedResponseKind | null,
  status: "incomplete" | "malformed",
  reasonCode: BankedResponseReason,
  action: BankedResponseRepairAction,
  targets?: string[],
): BankedResponseInterpretation {
  return {
    schema: ctx.schema,
    contract: ctx.contract,
    kind,
    status,
    disposition: "repair",
    reasonCode,
    observedConstruct: NO_CONSTRUCT,
    adaptations: ctx.adaptations,
    repair: { action, ...(targets && targets.length > 0 ? { targets } : {}) },
  };
}

function unscored(
  ctx: Ctx,
  kind: BankedResponseKind | null,
  status: Exclude<BankedResponseStatus, "scored" | "incomplete" | "malformed">,
  reasonCode: BankedResponseReason,
  observedConstruct: string,
): BankedResponseInterpretation {
  return {
    schema: ctx.schema,
    contract: ctx.contract,
    kind,
    status,
    disposition: "unscored",
    reasonCode,
    observedConstruct,
    adaptations: ctx.adaptations,
  };
}

/**
 * Parse a canonical value. A failure is malformed — except a rhythm
 * calibration that is present but not a plausible measurement, which is
 * "no calibration", never an unreadable response.
 */
function parseCanonical(ctx: Ctx, value: Record<string, unknown>):
  | { ok: true; data: { kind: BankedResponseKind } & Record<string, unknown> }
  | { ok: false; interpretation: BankedResponseInterpretation } {
  const parsed = BANKED_RESPONSE_VALUE_SCHEMAS[ctx.schema].safeParse(value);
  if (parsed.success) return { ok: true, data: parsed.data as { kind: BankedResponseKind } & Record<string, unknown> };
  const issues = parsed.error.issues;
  if (ctx.schema === "CAD-BEAT@v1" && value.kind === "rhythm_taps" && issues.every((issue) => issue.path[0] === "calibration")) {
    const reason = value.calibration === undefined ? "calibration_missing" : "calibration_invalid";
    return { ok: false, interpretation: unscored(ctx, "rhythm_taps", "uncalibrated", reason, NO_CONSTRUCT) };
  }
  const reason: BankedResponseReason = issues.some((issue) => issue.code === "invalid_union_discriminator")
    ? "kind_not_accepted_for_item"
    : issues.every((issue) => issue.code === "unrecognized_keys")
      ? "unknown_field"
      : "unreadable_shape";
  return { ok: false, interpretation: repair(ctx, null, "malformed", reason, "resend_response") };
}

/* -------------------------------- CAD-NOTE -------------------------------- */

function interpretNote(ctx: Ctx, item: BankedItemView, value: Record<string, unknown>, canonical: boolean): BankedResponseInterpretation | null {
  const key = isRecord(item.answerKey) ? item.answerKey : null;
  const notes = servedIds(isRecord(item.payload) ? item.payload.notes : null);
  if (!key || typeof key.noteId !== "string" || !notes || !notes.includes(key.noteId)) return null;

  let noteId: string;
  if (canonical) {
    const parsed = parseCanonical(ctx, value);
    if (!parsed.ok) return parsed.interpretation;
    if (parsed.data.kind !== "note_identification") return unscoredAlternate(ctx, parsed.data);
    noteId = parsed.data.noteId as string;
  } else {
    const hasNoteId = value.noteId !== undefined;
    const hasNotes = value.notes !== undefined;
    if (!hasNoteId && !hasNotes) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    if (hasNoteId && (typeof value.noteId !== "string" || value.noteId === "")) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    const picked = hasNotes ? stringArray(value.notes) : null;
    if (hasNotes && !picked) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    if (picked) {
      if (hasDuplicates(picked)) return repair(ctx, "note_identification", "malformed", "duplicate_values", "select_one_note");
      if (hasNoteId) {
        if (picked.length !== 1 || picked[0] !== value.noteId) return repair(ctx, "note_identification", "malformed", "conflicting_values", "select_one_note");
      } else {
        if (picked.length === 0) return repair(ctx, "note_identification", "incomplete", "no_selection", "select_one_note");
        if (picked.length > 1) return repair(ctx, "note_identification", "malformed", "ambiguous_selection", "select_one_note");
        ctx.adaptations.push("cad_note_single_notes_array");
      }
    }
    noteId = hasNoteId ? (value.noteId as string) : picked![0]!;
  }
  if (!notes.includes(noteId)) return repair(ctx, "note_identification", "malformed", "value_not_in_item", "select_one_note");
  return scored(ctx, "note_identification", { noteId });
}

/* -------------------------------- CAD-BEAT -------------------------------- */

/** The rhythm scorer's own floor: fewer taps cannot be judged. */
const MIN_RHYTHM_TAPS = 3;

function interpretBeat(ctx: Ctx, _item: BankedItemView, value: Record<string, unknown>, canonical: boolean): BankedResponseInterpretation | null {
  let taps: number[];
  let latencyMs: number;
  if (canonical) {
    const parsed = parseCanonical(ctx, value);
    if (!parsed.ok) return parsed.interpretation;
    if (parsed.data.kind !== "rhythm_taps") return unscoredAlternate(ctx, parsed.data);
    const calibration = parsed.data.calibration as { latencyMs: number } | null;
    if (!calibration) return unscored(ctx, "rhythm_taps", "uncalibrated", "calibration_missing", NO_CONSTRUCT);
    taps = parsed.data.tapOffsetsMs as number[];
    latencyMs = calibration.latencyMs;
  } else {
    const raw = Array.isArray(value.tapOffsetsMs) && value.tapOffsetsMs.every((x) => typeof x === "number" && Number.isFinite(x))
      ? (value.tapOffsetsMs as number[])
      : null;
    if (!raw) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    // The historical surfaces send offsets from the first tap and no latency:
    // there is nothing to judge timing against, so it is never "poor rhythm".
    if (value.latencyMs === undefined || value.latencyMs === null) return unscored(ctx, "rhythm_taps", "uncalibrated", "calibration_missing", NO_CONSTRUCT);
    if (typeof value.latencyMs !== "number" || !Number.isFinite(value.latencyMs)) return unscored(ctx, "rhythm_taps", "uncalibrated", "calibration_invalid", NO_CONSTRUCT);
    taps = raw;
    latencyMs = value.latencyMs;
  }
  if (taps.length < MIN_RHYTHM_TAPS) return repair(ctx, "rhythm_taps", "incomplete", "too_few_taps", "tap_every_beat");
  return scored(ctx, "rhythm_taps", { tapOffsetsMs: taps, latencyMs });
}

/* -------------------------------- SAGE-COMP ------------------------------- */

function interpretComprehension(ctx: Ctx, item: BankedItemView, value: Record<string, unknown>, canonical: boolean): BankedResponseInterpretation | null {
  const key = isRecord(item.answerKey) && isRecord(item.answerKey.answers) ? (item.answerKey.answers as Record<string, unknown>) : null;
  const questions = isRecord(item.payload) && Array.isArray(item.payload.questions) ? (item.payload.questions as unknown[]) : null;
  if (!key || !questions || questions.length === 0) return null;
  const ids = bankedQuestionIds(item.payload);
  const keyed = Object.keys(key);
  if (hasDuplicates(ids) || keyed.length === 0 || keyed.some((qid) => !ids.includes(qid))) return null;
  const choicesOf = (qid: string): string[] | null => {
    const question = questions[ids.indexOf(qid)];
    return isRecord(question) ? stringArray(question.choices) : null;
  };

  const answers = new Map<string, string>();
  if (canonical) {
    const parsed = parseCanonical(ctx, value);
    if (!parsed.ok) return parsed.interpretation;
    if (parsed.data.kind !== "question_choices") return unscoredAlternate(ctx, parsed.data);
    for (const entry of parsed.data.answers as Array<{ questionId: string; choice: string }>) {
      if (!ids.includes(entry.questionId)) return repair(ctx, "question_choices", "malformed", "unknown_question_id", "answer_every_question");
      if (answers.has(entry.questionId)) return repair(ctx, "question_choices", "malformed", "duplicate_values", "answer_every_question", [entry.questionId]);
      answers.set(entry.questionId, entry.choice);
    }
  } else {
    if (!isRecord(value.answers)) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    for (const [rawKey, rawChoice] of Object.entries(value.answers)) {
      const exact = ids.includes(rawKey) ? rawKey : null;
      // `q<index>` (historical web) and `<index>` (historical native) name a
      // POSITION in this item's question list, never an id of another item.
      const position = /^q(0|[1-9]\d{0,3})$/.exec(rawKey)?.[1] ?? /^(0|[1-9]\d{0,3})$/.exec(rawKey)?.[1] ?? null;
      const positional = position !== null && Number(position) < ids.length ? ids[Number(position)]! : null;
      if (!exact && !positional) {
        // The historical native surface always sends an empty `text` beside
        // the choices; it answers no question of this item.
        if (rawKey === "text" && rawChoice === "") {
          ctx.adaptations.push("sage_empty_text_field_ignored");
          continue;
        }
        return repair(ctx, "question_choices", "malformed", "unknown_question_id", "answer_every_question");
      }
      if (exact && positional && exact !== positional) {
        return repair(ctx, "question_choices", "malformed", "ambiguous_question_id", "answer_every_question");
      }
      const qid = (exact ?? positional)!;
      if (typeof rawChoice !== "string") return repair(ctx, "question_choices", "malformed", "unreadable_shape", "resend_response");
      if (rawChoice === "") continue; // cleared selection: unanswered
      if (!exact) ctx.adaptations.push(rawKey.startsWith("q") ? "sage_q_index_alias" : "sage_positional_index");
      const prior = answers.get(qid);
      if (prior !== undefined && prior !== rawChoice) return repair(ctx, "question_choices", "malformed", "conflicting_values", "answer_every_question", [qid]);
      answers.set(qid, rawChoice);
    }
  }
  for (const [qid, choice] of answers) {
    const choices = choicesOf(qid);
    if (choices && !choices.includes(choice)) return repair(ctx, "question_choices", "malformed", "value_not_in_item", "answer_every_question", [qid]);
  }
  const unanswered = keyed.filter((qid) => !answers.has(qid));
  if (unanswered.length > 0) return repair(ctx, "question_choices", "incomplete", "unanswered_questions", "answer_every_question", unanswered);
  ctx.adaptations = [...new Set(ctx.adaptations)];
  return scored(ctx, "question_choices", { answers: Object.fromEntries(answers) });
}

/* -------------------------------- ECHO-COMM ------------------------------- */

function interpretCommunication(
  ctx: Ctx,
  item: BankedItemView,
  value: unknown,
  canonical: boolean,
  supportedVersion: boolean,
): BankedResponseInterpretation | null {
  const key = isRecord(item.answerKey) ? item.answerKey : null;
  if (!key) return null;
  const canonicalValue = canonical && supportedVersion && isRecord(value) ? parseCanonical(ctx, value) : null;
  // An expressive item measures no receptive choice: whatever arrives is
  // communication, recorded and never right or wrong.
  if (key.mode !== "comprehension") {
    if (canonicalValue?.ok && canonicalValue.data.kind === "unscored_alternate") return unscoredAlternate(ctx, canonicalValue.data);
    return unscored(ctx, canonicalValue?.ok ? canonicalValue.data.kind : null, "expressive_communication", "expressive_communication", EXPRESSIVE_CONSTRUCT);
  }
  const choices = servedIds(isRecord(item.payload) ? item.payload.choices : null);
  if (typeof key.choiceId !== "string" || !choices || !choices.includes(key.choiceId)) return null;
  if (!isRecord(value)) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
  if (!supportedVersion) return repair(ctx, null, "malformed", "unsupported_response_version", "resend_response");

  let choiceId: string;
  if (canonical) {
    if (!canonicalValue!.ok) return canonicalValue!.interpretation;
    const data = canonicalValue!.data;
    if (data.kind === "expressive_message") return unscored(ctx, "expressive_message", "expressive_communication", "expressive_communication", EXPRESSIVE_CONSTRUCT);
    if (data.kind !== "receptive_choice") return unscoredAlternate(ctx, data);
    choiceId = data.choiceId as string;
    if (!choices.includes(choiceId)) return repair(ctx, "receptive_choice", "malformed", "value_not_in_item", "select_listed_choice");
  } else {
    const hasChoice = value.choiceId !== undefined;
    const hasMessage = value.message !== undefined;
    if (!hasChoice && !hasMessage) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    if (hasChoice && (typeof value.choiceId !== "string" || value.choiceId === "")) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    if (hasMessage && typeof value.message !== "string") return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    if (hasChoice && !choices.includes(value.choiceId as string)) return repair(ctx, "receptive_choice", "malformed", "value_not_in_item", "select_listed_choice");
    // A message is a receptive answer only when it IS one served choice.
    const message = hasMessage ? (value.message as string).trim() : null;
    const fromMessage = message !== null && choices.includes(message) ? message : null;
    if (hasChoice) {
      if (message !== null && message !== "" && fromMessage !== value.choiceId) return repair(ctx, "receptive_choice", "malformed", "conflicting_values", "select_one_choice");
      choiceId = value.choiceId as string;
    } else {
      if (message === "") return repair(ctx, "receptive_choice", "incomplete", "no_selection", "select_one_choice");
      if (!fromMessage) return repair(ctx, null, "malformed", "choice_unresolved", "select_one_choice");
      ctx.adaptations.push("echo_message_exact_choice");
      choiceId = fromMessage;
    }
  }
  return scored(ctx, "receptive_choice", { choiceId });
}

/* --------------------------------- HAR-ID --------------------------------- */

function interpretIdentification(ctx: Ctx, item: BankedItemView, value: Record<string, unknown>, canonical: boolean): BankedResponseInterpretation | null {
  const key = isRecord(item.answerKey) ? stringArray(item.answerKey.ids ?? item.answerKey.identified) : null;
  const payload = isRecord(item.payload) ? item.payload : null;
  const itemIds = servedIds(payload?.items);
  if (!key || !itemIds || key.some((id) => !itemIds.includes(id))) return null;
  const canonicalValue = canonical ? parseCanonical(ctx, value) : null;
  if (canonicalValue && !canonicalValue.ok) return canonicalValue.interpretation;
  const data = canonicalValue?.ok ? canonicalValue.data : null;
  if (data?.kind === "unscored_alternate") return unscoredAlternate(ctx, data);

  // The learner's own feelings are never an identification.
  if (data?.kind === "private_check_in") return unscored(ctx, "private_check_in", "private_check_in", "private_check_in", PRIVATE_CONSTRUCT);
  // Asking to talk to someone is optional and is never an answer.
  if (data?.kind === "optional_disclosure") return unscored(ctx, "optional_disclosure", "optional_disclosure", "optional_disclosure", DISCLOSURE_CONSTRUCT);
  if (!canonical && value.shareRequested === true) {
    ctx.adaptations.push("har_share_requested");
    return unscored(ctx, "optional_disclosure", "optional_disclosure", "optional_disclosure", DISCLOSURE_CONSTRUCT);
  }

  let ids: string[];
  if (data) {
    ids = data.ids as string[];
  } else {
    const fields = (["ids", "identified", "selected"] as const).filter((field) => value[field] !== undefined);
    if (fields.length === 0) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
    const lists: string[][] = [];
    for (const field of fields) {
      const list = stringArray(value[field]);
      if (!list) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
      lists.push(list);
    }
    if (lists.some((list) => !sameSet(list, lists[0]!))) return repair(ctx, "identified_set", "malformed", "conflicting_values", "select_listed_feelings");
    if (fields[0] === "selected") ctx.adaptations.push("har_selected_alias");
    ids = lists[0]!;
  }
  if (hasDuplicates(ids)) return repair(ctx, "identified_set", "malformed", "duplicate_values", "select_listed_feelings");
  if (ids.some((id) => !itemIds.includes(id))) return repair(ctx, "identified_set", "malformed", "value_not_in_item", "select_listed_feelings");
  if (ids.length === 0) return repair(ctx, "identified_set", "incomplete", "no_selection", "select_listed_feelings");
  return scored(ctx, "identified_set", { ids });
}

function unscoredAlternate(ctx: Ctx, data: Record<string, unknown>): BankedResponseInterpretation {
  return unscored(ctx, "unscored_alternate", "unscored_alternate", data.reason as BankedResponseReason, NO_CONSTRUCT);
}

/**
 * Read `value` against `item`. Returns null when this boundary does not
 * apply — another family, or an item whose key or payload cannot support
 * the checks (the scorer then reports the item defect as it always has).
 */
export function interpretBankedDomainResponse(item: BankedItemView, value: unknown): BankedResponseInterpretation | null {
  if (!isBankedResponseSchema(item.schema)) return null;
  const version = isRecord(value) ? value.responseVersion : undefined;
  const canonical = version !== undefined;
  const ctx: Ctx = {
    schema: item.schema,
    construct: item.construct,
    contract: canonical ? BANKED_DOMAIN_RESPONSE_VERSION : "legacy",
    adaptations: [],
  };
  const supportedVersion = !canonical || version === BANKED_DOMAIN_RESPONSE_VERSION;
  if (item.schema === "ECHO-COMM@v1") return interpretCommunication(ctx, item, value, canonical, supportedVersion);
  if (item.schema === "HAR-ID@v1" && isPrivateCheckInItem(item)) {
    return unscored(ctx, null, "private_check_in", "private_check_in", PRIVATE_CONSTRUCT);
  }
  if (!isRecord(value)) return repair(ctx, null, "malformed", "unreadable_shape", "resend_response");
  if (!supportedVersion) return repair(ctx, null, "malformed", "unsupported_response_version", "resend_response");
  switch (item.schema) {
    case "CAD-NOTE@v1":
      return interpretNote(ctx, item, value, canonical);
    case "CAD-BEAT@v1":
      return interpretBeat(ctx, item, value, canonical);
    case "SAGE-COMP@v1":
      return interpretComprehension(ctx, item, value, canonical);
    case "HAR-ID@v1":
      return interpretIdentification(ctx, item, value, canonical);
    default:
      return null;
  }
}

/** The wire receipt (`AnswerResponse.bankedResponse`) for a persisted interpretation. */
export function bankedResponseReceiptFor(evidence: BankedResponseEvidence, inputMode: string | null): BankedResponseReceipt {
  return {
    schema: evidence.schema,
    contract: evidence.contract,
    kind: evidence.responseKind,
    status: evidence.status,
    disposition: evidence.disposition,
    reasonCode: evidence.reasonCode,
    observedConstruct: evidence.observedConstruct,
    inputMode,
    adaptations: evidence.adaptations,
    ...(evidence.disposition === "repair" && evidence.repair ? { repair: evidence.repair } : {}),
  };
}

/** The neutral line a repair request is answered with (never a verdict, never the key). */
export const BANKED_REPAIR_FEEDBACK: Record<BankedResponseRepairAction, string> = {
  select_one_note: "Your work is saved. Pick one note, then send it again.",
  answer_every_question: "Your work is saved. Answer each question, then send it again.",
  select_listed_choice: "Your work is saved. Pick one of the choices, then send it again.",
  select_one_choice: "Your work is saved. Pick one of the choices, then send it again.",
  select_listed_feelings: "Your work is saved. Pick from the feelings shown, then send it again.",
  tap_every_beat: "Your work is saved. Tap each beat, then send it again.",
  resend_response: "We couldn't read that one. Try sending it again.",
};

/** The persisted evidence for one interpretation (codes and served ids only). */
export function bankedResponseEvidence(
  item: BankedItemView,
  interpretation: BankedResponseInterpretation,
  opts: { attemptsRemaining?: number; unrepairedReason?: BankedResponseReason | null } = {},
): BankedResponseEvidence {
  return {
    kind: "banked_response_interpretation",
    interpretationVersion: BANKED_RESPONSE_INTERPRETATION_VERSION,
    schema: interpretation.schema,
    itemVersion: item.version,
    construct: item.construct,
    scoringMode: item.scoringMode,
    contract: interpretation.contract,
    responseKind: interpretation.kind,
    status: interpretation.status,
    disposition: interpretation.disposition,
    reasonCode: interpretation.reasonCode,
    observedConstruct: interpretation.observedConstruct,
    adaptations: interpretation.adaptations,
    ...(interpretation.disposition === "repair" && interpretation.repair
      ? { repair: { ...interpretation.repair, attemptsRemaining: opts.attemptsRemaining ?? 0 } }
      : {}),
    ...(opts.unrepairedReason ? { unrepairedReason: opts.unrepairedReason } : {}),
  };
}
