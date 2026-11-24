/**
 * C2 — tutor-svc's side of homework-coaching-action/1, the per-turn
 * structured coaching contract of the Homework Helper.
 *
 * ai-svc owns the model call: it gives the model the fixed coaching
 * instruction, validates the ONE JSON action the model returns against the
 * fixed schema and the trusted turn context, regenerates at most once, and
 * otherwise serves a reviewed neutral cue. tutor-svc does two things here:
 *
 *   1. it SUPPLIES the trusted turn context, resolved from stored rows and
 *      never from a request body: the current item's id (ownership +
 *      version), the work ids of this attempt, the hint ceiling (the
 *      server-derived rung), the response mode and the approved example ids;
 *   2. it CHECKS what comes back, independently, before anything is stored
 *      or served: the action against the same schema and the context it
 *      sent, and the reply text against the action (the text must be the
 *      action's projection). Only the six checked fields of an action are
 *      ever passed on to a client. A reply with no valid coaching block is
 *      not served — the deterministic ladder step is (no raw fallback).
 *
 * This is the first check of a reply. The answer-withholding guard
 * (lib/answer-withholding.ts) still runs on the text afterwards, unchanged,
 * as the second, independent one. tutor-svc never regenerates.
 *
 * The contract (versions, schema, actions per hint level) is pinned to
 * packages/answer-withholding/fixtures/homework-coaching-contract.json, the
 * same file ai-svc's services/homework_coaching.py is pinned to.
 */
import { createHash } from "node:crypto";
import { checkReply, ladderStep, parallelExample, RUNGS, type Rung } from "@aivo/answer-withholding";
import { createCounter } from "@aivo/observability";
import { isAnswerRequest, negatedAt, type AnswerRequestContext } from "./answer-requests.js";
import type { VerifiedExample } from "./homework-release.js";

export const COACHING_SCHEMA_VERSION = "homework-coaching-action/1";
export const COACHING_ADAPTER_VERSION = "homework-coaching-adapter/1";

export const COACHING_ACTIONS = [
  "clarify",
  "ask",
  "cue",
  "parallel_example",
  "check_step",
  "transfer",
] as const;
export type CoachingActionKind = (typeof COACHING_ACTIONS)[number];

/** The exact JSON Schema every action is validated against before release. */
export const COACHING_ACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["action", "item_id", "work_ref", "feedback", "question", "example_ref"],
  properties: {
    action: { enum: ["clarify", "ask", "cue", "parallel_example", "check_step", "transfer"] },
    item_id: { type: "string", minLength: 1 },
    work_ref: { type: ["string", "null"] },
    feedback: { type: "string", maxLength: 180 },
    question: { type: "string", minLength: 1, maxLength: 220 },
    example_ref: { type: ["string", "null"] },
  },
} as const;

const ACTION_KEYS: readonly string[] = COACHING_ACTION_SCHEMA.required;
const MAX_FEEDBACK_CHARS = COACHING_ACTION_SCHEMA.properties.feedback.maxLength;
const MAX_QUESTION_CHARS = COACHING_ACTION_SCHEMA.properties.question.maxLength;

/**
 * Which actions the server-assigned hint level permits (a ceiling: no cue at
 * `reread`, no parallel example before `scaffold` — and never without an
 * approved example id). `review_chat` is the learner-offered-an-answer rung.
 */
export const ACTIONS_BY_RUNG: Record<Rung, readonly CoachingActionKind[]> = {
  reread: ["clarify", "ask"],
  prompt: ["clarify", "ask", "cue"],
  scaffold: ["clarify", "ask", "cue", "parallel_example"],
  review_chat: ["clarify", "ask", "check_step", "transfer", "parallel_example"],
};

/**
 * CR-D: the actions the trusted context adds, at ANY hint level, on a turn
 * the server marked `transfer_eligible`: the learner asked for another
 * problem of their own after showing work on this item (`transferEligible`).
 * Before CR-D a transfer could only be offered on the very turn the learner
 * submitted an answer (`review_chat`); one turn later the rung was `prompt`
 * and a valid transfer was replaced by the neutral cue. Pinned, with
 * ai-svc, to `transferOnRequest` in the shared contract fixture.
 */
export const ACTIONS_WHEN_TRANSFER_ELIGIBLE: readonly CoachingActionKind[] = ["transfer"];

/** One coaching action: exactly the schema's six fields. */
export interface CoachingAction {
  action: CoachingActionKind;
  item_id: string;
  work_ref: string | null;
  feedback: string;
  question: string;
  example_ref: string | null;
}

export interface ApprovedExample {
  id: string;
  text: string;
}

/** The trusted turn context sent to ai-svc as `coaching` (snake_case wire shape). */
export interface CoachingTurnContext {
  item_id: string;
  permitted_work_ids: string[];
  hint_ceiling: Rung;
  response_mode: string;
  approved_examples: ApprovedExample[];
  /**
   * CR-D: present (and true) only on a turn where a `transfer` may be
   * offered whatever the hint level. Decided from stored rows and the
   * learner's message (`transferEligible`); never a client field.
   */
  transfer_eligible?: true;
}

/** The current item as the route resolved it from the stored assignment. */
export interface CoachingItem {
  itemNumber: string;
  text: string;
  expectedAnswer?: string | null;
  /** The options as the guards read them. */
  choices?: readonly string[] | null;
  /**
   * CR-D: the options the item id's version digest covers, when they are
   * not `choices` — a recognized row keeps its options in
   * `extracted_choices`, which the guards read and the digest never
   * covered. Absent: the digest covers `choices`.
   */
  identityChoices?: readonly string[] | null;
}

/** Most learner turns of one attempt offered as work references. */
export const MAX_PERMITTED_WORK_IDS = 8;

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");
const idPart = (value: string, max: number): string =>
  value.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, max) || "none";

/**
 * The item id of this turn: whose item it is (the stored assignment and the
 * item number) and which version of it the learner is looking at (a digest
 * of the item text and choices as served). A reference to another item, or
 * to this item before it was re-adapted or corrected, does not match.
 *
 * CR-D: "choices as served" are the row's `choices` field, as they always
 * were. A recognized row serves its options from `extracted_choices`; the
 * resolver hands those to the guards as `choices` and the digest's own
 * input as `identityChoices`, so the id of such an item is the one issued
 * before the guards could read its options. Sessions, confirmations, saved
 * work and displayed-hint ledgers keyed on it carry over unchanged.
 */
export function coachingItemId(input: {
  assignmentId: string | null | undefined;
  sessionId: string;
  item: CoachingItem | null;
}): string {
  if (!input.assignmentId || !input.item) return `hw-session:${idPart(input.sessionId, 64)}`;
  const digested = input.item.identityChoices !== undefined ? input.item.identityChoices : input.item.choices;
  const version = sha256(JSON.stringify([input.item.text, digested ?? []])).slice(0, 12);
  return `hw:${idPart(input.assignmentId, 64)}:${idPart(input.item.itemNumber, 32)}:${version}`;
}

/** The work id of the stored transcript turn at `index` (the transcript is append-only). */
export function workIdForTurn(index: number): string {
  return `msg-${index}`;
}

/**
 * The work of THIS attempt: the learner's turns on the current item in this
 * session (each stored turn is stamped with the server-resolved item
 * number), newest last, at most MAX_PERMITTED_WORK_IDS. Keyed by transcript
 * index so the same ids label the turns sent to ai-svc.
 */
export function attemptWorkIds(messages: unknown, itemNumber: string | null): Map<number, string> {
  const rows: unknown[] = Array.isArray(messages) ? messages : [];
  const indexes: number[] = [];
  rows.forEach((m, i) => {
    if (!m || typeof m !== "object") return;
    const row = m as { role?: unknown; problemNumber?: unknown };
    if (row.role !== "user") return;
    const stamped = row.problemNumber == null ? null : String(row.problemNumber);
    if (stamped === itemNumber) indexes.push(i);
  });
  return new Map(indexes.slice(-MAX_PERMITTED_WORK_IDS).map((i) => [i, workIdForTurn(i)]));
}

/**
 * The approved parallel example of this turn, if the hint level authorizes
 * one: the deterministic different-numbers example the ladder already
 * serves, kept only when it passes answer-withholding as a parallel of this
 * item (a different problem with a different outcome).
 */
export function approvedExamplesFor(rung: Rung, item: CoachingItem | null): ApprovedExample[] {
  if (!item || !ACTIONS_BY_RUNG[rung].includes("parallel_example")) return [];
  try {
    const text = parallelExample(item.text);
    if (!text) return [];
    const verdict = checkReply(text, {
      expectedAnswer: item.expectedAnswer ?? null,
      problemText: item.text,
      rung: "scaffold",
      choices: item.choices ?? null,
    });
    return verdict.outcome === "pass" ? [{ id: `px:${sha256(text).slice(0, 12)}`, text }] : [];
  } catch {
    return [];
  }
}

// ── CR-D: a transfer on request ─────────────────────────────────────────────

/**
 * Ways a learner asks for another problem to do themselves ("another one",
 * "one more question", "a new problem", "one like it", "a practice
 * problem", "with different numbers"). English only. "Another example" is
 * not among them: that asks the helper to show one, which is the parallel
 * example's business. "Again" is not either: that is this item once more.
 */
const TRANSFER_REQUEST_PATTERNS: readonly RegExp[] = [
  /\b(?:another|one\s+more|a\s+new|a\s+different|a\s+similar|a\s+fresh|a\s+harder|an?\s+extra)\s+(?:one|problem|question|exercise|sum|challenge)\b/g,
  /\b(?:one|problem|question|something)\s+(?:just\s+)?like\s+(?:it|this|that)\b/g,
  /\bpractice\s+(?:problem|question|one)\b/g,
  /\b(?:with|using)\s+(?:new|different|other)\s+numbers\b/g,
];

/**
 * True when the learner's message asks for another problem of their own.
 * A message that asks to be given the answer is never one, whatever else
 * it asks for ("give me the answer and then another one"), and neither is
 * a negated ask ("I don't want another one"). Never throws.
 */
export function isTransferRequest(text: unknown, ctx: AnswerRequestContext = {}): boolean {
  if (typeof text !== "string" || !text.trim()) return false;
  try {
    if (isAnswerRequest(text, ctx)) return false;
    const t = text.toLowerCase().replace(/[‘’‛′]/g, "'").replace(/\s+/g, " ").trim();
    return TRANSFER_REQUEST_PATTERNS.some((re) => [...t.matchAll(re)].some((m) => !negatedAt(t, m.index ?? 0)));
  } catch {
    return false;
  }
}

/**
 * True when the learner demonstrated work on this item earlier in the
 * attempt: a stored learner turn on the item that the service recorded as
 * the learner's own work (C1's stamp, `workCheck.kind === "attempt"`: a
 * submitted answer or saved work; for a turn stored before that stamp, a
 * reply at the answer-review level) and that a served coach reply followed.
 * That is C1's "verified attempt"; a turn the safety line answered, or that
 * got no reply, is not one. `turns` are the coaching turns of the current
 * question (C18: `currentCoachingTurns`, so work on a question from before
 * a correction does not count).
 */
export function demonstratedWorkOn(turns: readonly unknown[], itemNumber: string | null): boolean {
  if (itemNumber === null) return false;
  for (let i = 0; i < turns.length - 1; i += 1) {
    const row = turns[i] as { role?: unknown; problemNumber?: unknown; workCheck?: unknown } | null;
    if (!row || typeof row !== "object" || row.role !== "user") continue;
    if (row.problemNumber == null || String(row.problemNumber) !== itemNumber) continue;
    const reply = turns[i + 1] as { role?: unknown; safetyRoute?: unknown; rung?: unknown } | null;
    if (!reply || typeof reply !== "object" || reply.role !== "assistant" || reply.safetyRoute === true) continue;
    const stamp = row.workCheck as { kind?: unknown } | null | undefined;
    if (stamp && typeof stamp === "object" ? stamp.kind === "attempt" : reply.rung === "review_chat") return true;
  }
  return false;
}

/**
 * CR-D: may a `transfer` be offered on this turn whatever its hint level?
 * Only when both hold: the learner asks for another problem of their own
 * (`isTransferRequest`), and they demonstrated work on this item earlier in
 * the attempt (`demonstratedWorkOn`). Asking alone opens nothing, so the
 * transfer cannot be used to skip the item. What a served transfer may say
 * is the release decision's business (`transferProblem`).
 */
export function transferEligible(input: {
  message: string;
  /** The coaching turns of the current question, the turn being answered included or not. */
  turns: readonly unknown[];
  item: CoachingItem | null;
}): boolean {
  if (!input.item) return false;
  return (
    isTransferRequest(input.message, {
      expectedAnswer: input.item.expectedAnswer ?? null,
      problemText: input.item.text,
      choices: input.item.choices ?? null,
    }) && demonstratedWorkOn(input.turns, input.item.itemNumber)
  );
}

export function buildCoachingTurnContext(input: {
  assignmentId: string | null | undefined;
  sessionId: string;
  item: CoachingItem | null;
  rung: Rung;
  responseMode?: string | null;
  workIds: ReadonlyMap<number, string>;
  /** CR-D: the result of `transferEligible` for this turn. */
  transferEligible?: boolean;
}): CoachingTurnContext {
  return {
    item_id: coachingItemId(input),
    permitted_work_ids: [...input.workIds.values()],
    hint_ceiling: input.rung,
    response_mode: input.responseMode || "text",
    approved_examples: approvedExamplesFor(input.rung, input.item),
    ...(input.transferEligible === true ? { transfer_eligible: true as const } : {}),
  };
}

// ── checking what ai-svc returned ───────────────────────────────────────────

/** Closed reason codes of this layer's check (codes only, never content). */
export type CoachingRejection =
  | "contract_missing"
  | "contract_version"
  | "contract_malformed"
  | "schema_violation"
  | "item_mismatch"
  | "action_not_allowed_at_hint_level"
  | "example_ref_required"
  | "example_ref_not_approved"
  | "example_ref_not_allowed"
  | "work_ref_not_permitted"
  | "projection_mismatch";

const codePoints = (s: string): number => [...s].length;

/**
 * The actions this turn's context allows (no parallel example without an
 * approved id; CR-D: a transfer at any hint level on a `transfer_eligible`
 * turn).
 */
export function allowedCoachingActions(ctx: CoachingTurnContext): readonly CoachingActionKind[] {
  const rung = (RUNGS as readonly string[]).includes(ctx.hint_ceiling) ? ctx.hint_ceiling : "prompt";
  const byRung = ACTIONS_BY_RUNG[rung];
  const allowed = ctx.approved_examples.length > 0 ? byRung : byRung.filter((a) => a !== "parallel_example");
  if (ctx.transfer_eligible !== true) return allowed;
  return [...allowed, ...ACTIONS_WHEN_TRANSFER_ELIGIBLE.filter((a) => !allowed.includes(a))];
}

/**
 * One action checked against the schema and the trusted turn context. On
 * success the returned object is rebuilt from the six schema fields — never
 * the object that came over the wire.
 */
export function checkCoachingAction(
  raw: unknown,
  ctx: CoachingTurnContext,
): { ok: true; action: CoachingAction } | { ok: false; code: CoachingRejection } {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, code: "schema_violation" };
  const row = raw as Record<string, unknown>;
  const keys = Object.keys(row);
  if (keys.length !== ACTION_KEYS.length || !ACTION_KEYS.every((k) => k in row)) {
    return { ok: false, code: "schema_violation" };
  }
  const { action, item_id, work_ref, feedback, question, example_ref } = row;
  const schemaOk =
    typeof action === "string" &&
    (COACHING_ACTIONS as readonly string[]).includes(action) &&
    typeof item_id === "string" &&
    item_id.length >= 1 &&
    (work_ref === null || typeof work_ref === "string") &&
    typeof feedback === "string" &&
    codePoints(feedback) <= MAX_FEEDBACK_CHARS &&
    typeof question === "string" &&
    question.trim().length >= 1 &&
    codePoints(question) <= MAX_QUESTION_CHARS &&
    (example_ref === null || typeof example_ref === "string");
  if (!schemaOk) return { ok: false, code: "schema_violation" };
  const checked: CoachingAction = {
    action: action as CoachingActionKind,
    item_id: item_id as string,
    work_ref: work_ref as string | null,
    feedback: feedback as string,
    question: question as string,
    example_ref: example_ref as string | null,
  };
  if (checked.item_id !== ctx.item_id) return { ok: false, code: "item_mismatch" };
  if (!allowedCoachingActions(ctx).includes(checked.action)) {
    return { ok: false, code: "action_not_allowed_at_hint_level" };
  }
  if (checked.action === "parallel_example") {
    if (checked.example_ref === null) return { ok: false, code: "example_ref_required" };
    if (!ctx.approved_examples.some((e) => e.id === checked.example_ref)) {
      return { ok: false, code: "example_ref_not_approved" };
    }
  } else if (checked.example_ref !== null) {
    return { ok: false, code: "example_ref_not_allowed" };
  }
  if (checked.work_ref !== null && !ctx.permitted_work_ids.includes(checked.work_ref)) {
    return { ok: false, code: "work_ref_not_permitted" };
  }
  return { ok: true, action: checked };
}

/**
 * homework-coaching-adapter/1: the text projection of a checked action —
 * what existing clients render. A parallel example is the server's approved
 * text on its own line, never model-authored text.
 */
export function projectCoachingText(action: CoachingAction, ctx: CoachingTurnContext): string {
  const feedback = action.feedback.trim();
  const question = action.question.trim();
  const example =
    action.action === "parallel_example"
      ? (ctx.approved_examples.find((e) => e.id === action.example_ref)?.text ?? null)
      : null;
  if (example !== null) return [feedback, example, question].filter(Boolean).join("\n");
  return [feedback, question].filter(Boolean).join(" ");
}

const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();

export type UpstreamCoaching =
  /** A model action that passed this layer's check; `text` is its projection as ai-svc served it. */
  | { kind: "action"; action: CoachingAction; outcome: "pass" | "rewrite"; text: string }
  /** ai-svc served one of its reviewed deterministic lines; there is no model action. */
  | { kind: "reviewed"; source: "reviewed_cue" | "safety_line"; text: string }
  /** Nothing ai-svc returned may be served: the ladder step is. */
  | { kind: "rejected"; code: CoachingRejection };

/**
 * Read ai-svc's reply for one turn. The reply text is served only when it
 * comes with a coaching block of the versions this build understands and
 * is either (a) the projection of a model action that passes
 * checkCoachingAction, or (b) declared as one of ai-svc's reviewed lines
 * with no action. Anything else is rejected. Never throws.
 */
export function readUpstreamCoaching(
  upstream: unknown,
  responseText: unknown,
  ctx: CoachingTurnContext,
): UpstreamCoaching {
  if (upstream == null || typeof upstream !== "object" || Array.isArray(upstream)) {
    return { kind: "rejected", code: "contract_missing" };
  }
  const block = upstream as Record<string, unknown>;
  if (block.schema_version !== COACHING_SCHEMA_VERSION || block.adapter_version !== COACHING_ADAPTER_VERSION) {
    return { kind: "rejected", code: "contract_version" };
  }
  if (typeof responseText !== "string" || !responseText.trim()) {
    return { kind: "rejected", code: "contract_malformed" };
  }
  if (block.source === "reviewed_cue" || block.source === "safety_line") {
    if (block.action !== null && block.action !== undefined) return { kind: "rejected", code: "contract_malformed" };
    return { kind: "reviewed", source: block.source, text: responseText };
  }
  if (block.source !== "model" || (block.outcome !== "pass" && block.outcome !== "rewrite")) {
    return { kind: "rejected", code: "contract_malformed" };
  }
  const checked = checkCoachingAction(block.action, ctx);
  if (!checked.ok) return { kind: "rejected", code: checked.code };
  if (collapse(projectCoachingText(checked.action, ctx)) !== collapse(responseText)) {
    return { kind: "rejected", code: "projection_mismatch" };
  }
  return { kind: "action", action: checked.action, outcome: block.outcome, text: responseText };
}

// ── what a client (and the stored transcript) carries ───────────────────────

export type CoachingOutcome = "pass" | "rewrite" | "neutral_cue" | "unavailable";
export type CoachingSource = "model" | "reviewed_cue" | "safety_line";

/**
 * The coaching block of a client response and of a stored assistant turn:
 * versions, what was served, and — only when a model action was served —
 * its six checked fields. Never violation codes, never the key.
 */
export interface ClientCoaching {
  schemaVersion: typeof COACHING_SCHEMA_VERSION;
  adapterVersion: typeof COACHING_ADAPTER_VERSION;
  outcome: CoachingOutcome;
  source: CoachingSource;
  itemId: string;
  action: CoachingAction | null;
  /**
   * C3: the example of a served `parallel_example` action, present ONLY when
   * the release decision cleared it against this item (`exampleId` is the
   * action's `example_ref`). Absent otherwise — never "false, with text".
   */
  example?: VerifiedExample;
}

export function clientCoaching(
  ctx: Pick<CoachingTurnContext, "item_id">,
  served: {
    outcome: CoachingOutcome;
    source: CoachingSource;
    action?: CoachingAction | null;
    example?: VerifiedExample | null;
  },
): ClientCoaching {
  const action = served.source === "model" && served.action ? served.action : null;
  const example =
    action?.action === "parallel_example" &&
    served.example?.disclosureVerified === true &&
    served.example.exampleId === action.example_ref
      ? served.example
      : null;
  return {
    ...(example
      ? { example: { exampleId: example.exampleId, text: example.text, disclosureVerified: true as const } }
      : {}),
    schemaVersion: COACHING_SCHEMA_VERSION,
    adapterVersion: COACHING_ADAPTER_VERSION,
    outcome: served.outcome,
    source: served.source,
    itemId: ctx.item_id,
    // Rebuilt field by field: only the schema's six keys can leave here.
    action: action
      ? {
          action: action.action,
          item_id: action.item_id,
          work_ref: action.work_ref,
          feedback: action.feedback,
          question: action.question,
          example_ref: action.example_ref,
        }
      : null,
  };
}

/**
 * The reviewed neutral cue: the deterministic ladder step for the learner's
 * rung (the same localized lines the answer-withholding guard serves). No
 * model call; never the answer.
 */
export function neutralCoachingCue(
  rung: Rung,
  input: { problemText?: string | null; locale?: string | null } = {},
): string {
  return ladderStep(rung, { problemText: input.problemText ?? null, locale: input.locale ?? null });
}

const coachingTotal = createCounter("aivo_homework_coaching_total", ["outcome", "source", "enforcer"]);

/** One increment per homework turn this layer judged. */
export function recordCoachingOutcome(outcome: CoachingOutcome, source: CoachingSource): void {
  coachingTotal.increment(1, { outcome, source, enforcer: "tutor-svc" });
}
