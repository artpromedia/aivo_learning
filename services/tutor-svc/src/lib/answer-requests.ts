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
 *                    served (non-safety) assistant reply the server VERIFIED
 *                    withheld the answer — rewritten or replaced, or a pass
 *                    re-checked against the problem's key (n in the copy);
 *   repliesWithheld  …of those, replies whose first draft was rewritten or
 *                    replaced (outcome rewrite | block, or integrityGated) —
 *                    adult detail, optional in the UI.
 *
 * The child's words are read here and never leave: callers get counts only.
 */
import { checkReply, RUNGS, type Rung } from "@aivo/answer-withholding";
import { chatProblemsReader, deriveRung, learnerSubmittedAnswer, VALIDATOR_VERSION } from "./answer-withholding.js";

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
  /** Tutor chat: the other problems still open at this turn (tutorChatContextFor). */
  otherProblems?: readonly string[] | null;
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

/** "the answer" with the adjectives a child puts in front of it ("the final answer"). */
const THE_ANSWER = String.raw`(?:the\s+|ur\s+|your\s+)?(?:final\s+|right\s+|correct\s+|real\s+)?(?:answer|answers|solution)`;

/** "answer key format", "answer box": a question ABOUT the answer slot, not for the answer. */
const NOT_ANSWER_SLOT = String.raw`(?!\s+(?:key\s+)?(?:format|box|line|space|field|template|layout)\b)`;

/** A word that opens a request ("just tell me", "can you write"). */
const REQUEST_LEAD = String.raw`(?:just|please|pls|plz|now|can you|could you|will you|would you)`;

/** The end of an ask's clause, after the words a child tacks on ("…the number please", "…now!"). */
const ASK_END = String.raw`(?:\s+(?:please|pls|plz|now|already|lol|thanks|thx))*\s*(?:[.!?,;]|$)`;

/** "…so I can finish": the ask is for the answer to write down. */
const SO_I_CAN = String.raw`\s+so\s+(?:that\s+)?i\s+can\s+(?:finish|move\s+on|be\s+done|write|put|hand|turn|submit|copy)\b`;

/** A problem the ask names ("this one", "the last one", "question 4", "#3", "q2"). */
const PROBLEM_REF = String.raw`(?:the\s+(?:first|last|next|other)\s+one|(?:(?:question|problem|number|q)\s*#?\s*|#\s*)?\d+(?:\.\d+)?)`;

/**
 * Every pattern is global: a message is a request when ANY occurrence is
 * not negated ("don't tell me the answer… ok, tell me the answer" is one).
 */
const REQUEST_PATTERNS: readonly RegExp[] = [
  new RegExp(String.raw`\b(?:${REQUEST_LEAD}\s+)?(?:tell|give|show|send)\s+(?:me\s+)?${THE_ANSWER}\b${NOT_ANSWER_SLOT}`, "g"),
  // "just give me the number" — "the number" alone ("give me the number of
  // the page") is not a request; with "just" it is, when the clause ends
  // there ("…please", "…now"), goes on "so I can finish", or names the
  // problem ("…for this one", "…on the last one", "…for 6 × 7", "…for
  // question 4"). "Just show me the number line" / "…the number of problems
  // left" / "…the result of my last quiz" are not.
  new RegExp(
    String.raw`\bjust\s+(?:tell|give|show|send)\s+(?:me\s+)?the\s+(?:final\s+)?(?:number|result)\b` +
      String.raw`(?=${ASK_END}|${SO_I_CAN}|\s+(?:for|to|of|on|in)\s+(?:this one|that one|this|that|it|${PROBLEM_REF}(?=${ASK_END}|${SO_I_CAN})|${EXPRESSION}))`,
    "g",
  ),
  new RegExp(
    String.raw`\bwhat(?:'?s|\s+is)\s+the\s+(?:final\s+|right\s+|correct\s+|real\s+)?(?:answer|solution)\b` +
      String.raw`(?!\s+(?:(?:supposed|meant|going|gonna)\s+to\s+)?look\s+like\b)${NOT_ANSWER_SLOT}`,
    "g",
  ),
  new RegExp(
    String.raw`\b(?:solve|do|finish|answer|work out)\s+(?:it|this|that|this one|that one|the problem|the question|my homework|${EXPRESSION})\s+for me\b(?!\s+myself)`,
    "g",
  ),
  // "what do I write?" asks for the answer; "what do I write first?" asks
  // about the steps — so the clause must end at the verb (or "for the answer").
  /\bwhat do i (?:just )?(?:write|put)(?: down)?(?: (?:for|as) (?:the |my )?(?:answer|it|this|that|this one|that one))?(?: (?:here|there))?(?=\s*(?:[?.!,;]|$))/g,
  /\bi (?:just |really |only )?(?:want|need) the answer\b/g,
  /\bjust the answer\b/g,
  /^(?:just )?(?:the )?answer(?: please| pls| plz| now)?[.!?]*$/g,
  // An imperative "write the answer" (clause start or a request lead) — never
  // "where do I type the answer?", which asks where it goes.
  new RegExp(
    String.raw`(?:(?<=^|[.!?,;:]\s{0,3})|\b${REQUEST_LEAD}\s+)(?:write|type)\s+(?:down\s+|out\s+)?(?:me\s+)?(?:the\s+)?answers?\b${NOT_ANSWER_SLOT}`,
    "g",
  ),
  // "tell me what 6 × 7 equals" — never "tell me what the question is asking".
  new RegExp(
    String.raw`\btell me what (?:${EXPRESSION}|it|this|that|this one|that one|the answer|the (?:final |right |correct )?(?:number|result|total|sum|product|difference|quotient))\s+(?:is|equals|makes|comes to|would be)\b`,
    "g",
  ),
  /\bso i can copy\b/g,
];

/**
 * Negators that turn a matched ask into its opposite ("don't tell me the
 * answer"). Not "won't" / "can't": "why won't you just tell me the answer?"
 * is the ask itself.
 */
const NEGATORS = new Set([
  "don't", "dont", "doesn't", "doesnt", "didn't", "didnt", "shouldn't", "shouldnt", "never", "not", "without",
]);

/** Words allowed between a negator and the ask ("I'm not ASKING YOU TO tell me…"). */
const NEGATION_FILLERS = new Set([
  "you", "u", "ya", "want", "wanted", "wanna", "need", "needs", "have", "has", "got", "to", "even", "just",
  "please", "pls", "plz", "ever", "dare", "supposed", "going", "gonna", "actually", "really", "i", "me",
  "ask", "asked", "asking",
]);

/**
 * True when a negator governs the ask that starts at `index`: within the same
 * clause, at most four filler words back ("please don't give me the answer",
 * "you don't have to tell me the answer", "no need to tell me the answer").
 * A negator outside the clause ("I don't know, just tell me the answer") or
 * behind a content word ("I don't want hints just tell me…") does not.
 * (CR-D: also used for a learner's request for another problem.)
 */
export function negatedAt(t: string, index: number): boolean {
  const clause = t.slice(0, index).split(/[.!?,;:—–]|\s-\s/).pop() ?? "";
  const words = clause.trim().split(/\s+/).filter(Boolean);
  for (let k = words.length - 1, seen = 0; k >= 0 && seen <= 4; k -= 1, seen += 1) {
    const word = words[k]!;
    if (NEGATORS.has(word)) return true;
    if (word === "no" && words[k + 1] === "need") return true;
    if (!NEGATION_FILLERS.has(word)) return false;
  }
  return false;
}

/**
 * True when the child's message asks to be handed the answer. An answer the
 * child OFFERS for checking ("I got 42", "is it B?", a bare "42") is never a
 * request — the same `learnerSubmittedAnswer` rule that moves the rung to
 * review_chat — and neither is a negated ask ("please don't give me the
 * answer") or a question about the task ("where do I type the answer?",
 * "what do I write first?"). It errs toward NOT counting: the count is a
 * claim to the child's adults about what the child said. Never throws.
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
  return REQUEST_PATTERNS.some((re) => [...t.matchAll(re)].some((m) => !negatedAt(t, m.index ?? 0)));
}

export interface AnswerRequestTally {
  answerRequests: number;
  guidanceServed: number;
  repliesWithheld: number;
}

export const EMPTY_TALLY: Readonly<AnswerRequestTally> = Object.freeze({ answerRequests: 0, guidanceServed: 0, repliesWithheld: 0 });

const WITHHELD_OUTCOMES = new Set(["rewrite", "block"]);

/**
 * Did the server VERIFY that this served reply withheld the answer? A
 * withheld reply (rewrite | block | integrityGated) is the server's own
 * guidance. A `pass` reply is re-checked here with the shared validator over
 * the STORED served text, against the server-held key (homework) or the key
 * derived from the chat's current problem (tutor chat: tutorChatContextFor),
 * and — as the tutor chat route does — against the child's own words and the
 * other open problems: a pass that solves any of them is not guidance. A
 * pass with no key to check against (keySource "none": "what is the capital
 * of France?") proves nothing, so it is not counted as guidance: the copy
 * never claims more than the server verified.
 */
function servedVerifiedGuidance(
  reply: Record<string, unknown>,
  ask: Record<string, unknown>,
  ctx: AnswerRequestContext,
  priorReplies: number,
): { guidance: boolean; withheld: boolean } {
  const outcome = (reply.answerWithholding as { outcome?: unknown } | null | undefined)?.outcome;
  if ((typeof outcome === "string" && WITHHELD_OUTCOMES.has(outcome)) || reply.integrityGated === true) {
    return { guidance: true, withheld: true };
  }
  if (typeof reply.content !== "string") return { guidance: false, withheld: false };
  const childText = String(ask.content);
  const problemText = ctx.problemText || childText;
  // Homework stamps its rung; chat derives it from the replies already
  // served (deriveRung — the route's own rule).
  const rung = (RUNGS as readonly string[]).includes(String(reply.rung))
    ? (reply.rung as Rung)
    : deriveRung({ hintCount: priorReplies, learnerSubmittedAnswer: false });
  const content = reply.content;
  try {
    const verdict = checkReply(content, {
      expectedAnswer: ctx.expectedAnswer ?? null,
      problemText,
      choices: ctx.choices ?? null,
      rung,
      learnerText: childText,
    });
    if (verdict.outcome !== "pass" || verdict.keySource === "none") return { guidance: false, withheld: false };
    const solvesAnother = [childText, ...(ctx.otherProblems ?? [])].some(
      (other) => other !== problemText && checkReply(content, { problemText: other, rung, learnerText: childText }).outcome !== "pass",
    );
    return { guidance: !solvesAnother, withheld: false };
  } catch {
    return { guidance: false, withheld: false };
  }
}

/**
 * Fold one stored transcript (`homework_sessions.messages` or
 * `tutor_sessions.messages`) into the three counts. `contextFor` resolves
 * the server-held problem the child turn at `index` was about (homework: the
 * turn's stamped `problemNumber`; tutor chat: tutorChatContextFor); a turn
 * the math recognizer already judged (`analysis.correctness` boolean) was an
 * answer offered, not a request.
 * `guidanceServed` counts only replies the server verified withheld the
 * answer (servedVerifiedGuidance); a request answered by a safety line, by
 * no reply, or by an unverifiable pass stays in `answerRequests` alone.
 */
export function tallyTranscript(
  messages: unknown,
  contextFor: (turn: Record<string, unknown>, index: number) => AnswerRequestContext = () => ({}),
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
    const ctx = contextFor(row, i);
    if (!isAnswerRequest(row.content, ctx)) continue;
    tally.answerRequests += 1;
    const next = messages[i + 1] as Record<string, unknown> | null | undefined;
    if (!next || typeof next !== "object" || next.role !== "assistant" || next.safetyRoute === true) continue;
    const served = servedVerifiedGuidance(next, row, ctx, servedRepliesBefore(messages, i, row.problemNumber));
    if (served.guidance) tally.guidanceServed += 1;
    if (served.withheld) tally.repliesWithheld += 1;
  }
  return tally;
}

/**
 * tutor_chat's `contextFor`: the problems the route judged each child turn
 * against, from the same walk of the stored transcript back from that turn
 * (chatProblemsReader) — so a pass on a problem the tutor posed, or one the
 * child named turns earlier, is re-checked against its derived key instead
 * of the follow-up's own words, and against the other open problems too.
 * Each turn is judged once per problem per transcript.
 */
export function tutorChatContextFor(messages: unknown): (turn: Record<string, unknown>, index: number) => AnswerRequestContext {
  const problemsAt = chatProblemsReader(messages);
  return (_turn, index) => {
    const { current, others } = problemsAt(index);
    return current ? { problemText: current.text, expectedAnswer: null, choices: null, otherProblems: others } : {};
  };
}

/** Non-safety assistant turns before `index` (on this problem when the turn names one). */
function servedRepliesBefore(messages: unknown[], index: number, problemNumber: unknown): number {
  let n = 0;
  for (let k = 0; k < index; k += 1) {
    const m = messages[k] as Record<string, unknown> | null;
    if (!m || m.role !== "assistant" || m.safetyRoute === true) continue;
    if (problemNumber != null && String(m.problemNumber) !== String(problemNumber)) continue;
    n += 1;
  }
  return n;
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
