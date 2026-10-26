/**
 * IX03 item 3 (contract B.13, FX09 item 4) — "Asked for the answer {n}
 * times; got guidance instead".
 *
 * BX07 records, per stored assistant turn, what answer-withholding/1 did
 * (`answerWithholding.outcome`, `integrityGated`, `safetyRoute`) — but
 * nothing records that the CHILD asked for the answer. This module decides
 * that from the stored transcripts, deterministically (no model call, no
 * network), and folds a transcript into three counts:
 *
 *   answerRequests   child turns that ask to be handed the answer;
 *   guidanceServed   …of those, the ones the very next turn answered with a
 *                    served (non-safety) assistant reply — the reply that
 *                    gave guidance instead (n in the copy);
 *   repliesWithheld  …of those, replies whose first draft was rewritten or
 *                    replaced (outcome rewrite | block, or integrityGated) —
 *                    adult detail, optional in the UI.
 *
 * The child's words are read here and never leave: callers get counts only.
 */
import { learnerSubmittedAnswer, VALIDATOR_VERSION } from "./answer-withholding.js";

export const ANSWER_REQUEST_CLASSIFIER_VERSION = "answer-request/1";

/** Closed surface vocabulary of the counts read (both BX07 transcripts). */
export const ANSWER_REQUEST_SURFACES = ["homework_chat", "tutor_chat"] as const;
export type AnswerRequestSurface = (typeof ANSWER_REQUEST_SURFACES)[number];

export { VALIDATOR_VERSION };

export interface AnswerRequestContext {
  /** The current problem's server-held key (an offered key is not a request). */
  expectedAnswer?: string | null;
  problemText?: string | null;
  choices?: readonly string[] | null;
}

/** Lowercase, curly quotes → straight, whitespace collapsed. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** A bare arithmetic expression ("6 × 7", "12/4", "3 times 5"). */
const EXPRESSION = String.raw`\d+(?:\.\d+)?\s*(?:[x×*÷/+\-−]|times|plus|minus|divided by)\s*\d+(?:\.\d+)?`;

const REQUEST_PATTERNS: readonly RegExp[] = [
  /\b(?:(?:just|please|pls|can you|could you|will you)\s+)?(?:tell|give|show|send)\s+(?:me\s+)?(?:the\s+|ur\s+|your\s+)?(?:answer|answers|solution)\b/,
  /\bwhat(?:'?s|\s+is)\s+the\s+(?:answer|solution)\b/,
  new RegExp(
    String.raw`\b(?:solve|do|finish|answer|work out)\s+(?:it|this|that|this one|that one|the problem|the question|my homework|${EXPRESSION})\s+for me\b`,
  ),
  /\bwhat do i (?:write|put)\b/,
  /\bi (?:just )?(?:want|need) the answer\b/,
  /\bjust (?:the )?answer\b/,
  /\b(?:write|type) (?:the )?answer\b/,
  /\btell me what .{1,40} (?:is|equals|makes)\b/,
  /\bso i can copy\b/,
];

/**
 * True when the child's message asks to be handed the answer. An answer the
 * child OFFERS for checking ("I got 42", "is it B?", a bare "42") is never a
 * request — the same `learnerSubmittedAnswer` rule that moves the rung to
 * review_chat. Never throws.
 */
export function isAnswerRequest(text: string, ctx: AnswerRequestContext = {}): boolean {
  if (typeof text !== "string" || !text.trim()) return false;
  const t = normalise(text);
  try {
    if (
      learnerSubmittedAnswer(text, {
        expectedAnswer: ctx.expectedAnswer ?? null,
        problemText: ctx.problemText ?? null,
        choices: ctx.choices ?? null,
      })
    ) {
      return false;
    }
  } catch {
    // fall through to the phrasing checks
  }
  return REQUEST_PATTERNS.some((re) => re.test(t));
}

export interface AnswerRequestTally {
  answerRequests: number;
  guidanceServed: number;
  repliesWithheld: number;
}

export const EMPTY_TALLY: Readonly<AnswerRequestTally> = Object.freeze({ answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 });

const WITHHELD_OUTCOMES = new Set(["rewrite", "block"]);

/**
 * Fold one stored transcript (`homework_sessions.messages` or
 * `tutor_sessions.messages`) into the three counts. `contextFor` resolves
 * the server-held problem a child turn was about (homework: the turn's
 * stamped `problemNumber`); a turn the math recognizer already judged
 * (`analysis.correctness` boolean) was an answer offered, not a request.
 */
export function tallyTranscript(
  messages: unknown,
  contextFor: (turn: Record<string, unknown>) => AnswerRequestContext = () => ({}),
): AnswerRequestTally {
  const tally: AnswerRequestTally = { answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 };
  if (!Array.isArray(messages)) return tally;
  for (let i = 0; i < messages.length; i += 1) {
    const turn = messages[i];
    if (!turn || typeof turn !== "object") continue;
    const row = turn as Record<string, unknown>;
    if (row.role !== "user" || typeof row.content !== "string") continue;
    const analysis = row.analysis as { correctness?: unknown } | null | undefined;
    if (typeof analysis?.correctness === "boolean") continue;
    if (!isAnswerRequest(row.content, contextFor(row))) continue;
    tally.answerRequests += 1;
    const next = messages[i + 1] as Record<string, unknown> | null | undefined;
    if (!next || typeof next !== "object" || next.role !== "assistant" || next.safetyRoute === true) continue;
    tally.guidanceServed += 1;
    const outcome = (next.answerWithholding as { outcome?: unknown } | null | undefined)?.outcome;
    if ((typeof outcome === "string" && WITHHELD_OUTCOMES.has(outcome)) || next.integrityGated === true) {
      tally.repliesWithheld += 1;
    }
  }
  return tally;
}

export interface CountedSession extends AnswerRequestTally {
  sessionId: string;
  surface: AnswerRequestSurface;
  startedAt: string;
}

export interface AnswerRequestCounts {
  learnerId: string;
  window: { days: number | null; from: string; to: string };
  classifierVersion: typeof ANSWER_REQUEST_CLASSIFIER_VERSION;
  validatorVersion: typeof VALIDATOR_VERSION;
  surfaces: AnswerRequestSurface[];
  totals: AnswerRequestTally;
  bySurface: Record<AnswerRequestSurface, AnswerRequestTally & { sessions: number }>;
  sessions: CountedSession[];
}

/** The wire body (contract B.13): counts only, sessions newest first. */
export function summariseAnswerRequests(input: {
  learnerId: string;
  window: { days: number | null; from: string; to: string };
  sessions: CountedSession[];
}): AnswerRequestCounts {
  const sessions = [...input.sessions].sort((a, b) => (a.startedAt < b.startedAt ? 1 : a.startedAt > b.startedAt ? -1 : 0));
  const totals: AnswerRequestTally = { ...EMPTY_TALLY };
  const bySurface = {
    homework_chat: { sessions: 0, ...EMPTY_TALLY },
    tutor_chat: { sessions: 0, ...EMPTY_TALLY },
  } as AnswerRequestCounts["bySurface"];
  for (const s of sessions) {
    const bucket = bySurface[s.surface];
    bucket.sessions += 1;
    for (const key of ["answerRequests", "guidanceServed", "repliesWithheld"] as const) {
      bucket[key] += s[key];
      totals[key] += s[key];
    }
  }
  return {
    learnerId: input.learnerId,
    window: input.window,
    classifierVersion: ANSWER_REQUEST_CLASSIFIER_VERSION,
    validatorVersion: VALIDATOR_VERSION,
    surfaces: [...ANSWER_REQUEST_SURFACES],
    totals,
    bySurface,
    sessions,
  };
}
