/**
 * BX07 — tutor-svc's defense-in-depth layer of answer-withholding/1.
 *
 * ai-svc owns the enforcement loop on every child-facing reply (check, ONE
 * regeneration with the violation named, else the deterministic ladder
 * step). tutor-svc runs the SAME shared validator (@aivo/answer-withholding,
 * the TypeScript twin pinned to the Python one by shared fixtures) a second
 * time on whatever text it is about to persist and serve:
 *
 *   - it runs regardless of feature flags and regardless of what ai-svc
 *     reported, so a regression, a stale ai-svc pod or a misconfigured
 *     guardrail flag never lets a leaked answer reach the child;
 *   - tutor-svc NEVER regenerates (no model call from here); a failing
 *     reply is replaced with the next deterministic ladder step;
 *   - every check is counted as
 *     aivo_answer_withholding_total{surface,outcome,enforcer="tutor-svc"}.
 *
 * The answer key is server-held. It is resolved by the route from stored
 * rows, never from a request body, and it never appears in a client
 * response — `stripAnswerKeys` is the one serializer every client-facing
 * problem list goes through.
 */
import {
  checkReply,
  CODE_EXPECTED_ANSWER,
  CODE_HANDOVER,
  CODE_OWN_PROBLEM,
  CODE_PARALLEL_MATCH,
  CODE_WORKED_SOLUTION,
  deriveExpectedAnswer,
  LADDER_LINES,
  ladderStep,
  learnerOfferedKey,
  normalizeText,
  RUNGS,
  VALIDATOR_VERSION,
  type Rung,
  type WithholdingOutcome,
  type WithholdingVerdict,
} from "@aivo/answer-withholding";
import { decideRelease } from "@aivo/answer-withholding/release";
import { createCounter } from "@aivo/observability";

export { VALIDATOR_VERSION, deriveExpectedAnswer };

/** The label this layer reports under (ai-svc reports its own enforcer). */
export const ANSWER_WITHHOLDING_ENFORCER = "tutor-svc";

/** Closed surface vocabulary for this service's checks. */
export type TutorSvcWithholdingSurface =
  | "homework_chat"
  | "tutor_chat"
  | "tutor_agent"
  | "homework_adapter";

const answerWithholdingTotal = createCounter("aivo_answer_withholding_total", [
  "surface",
  "outcome",
  "enforcer",
]);

/** One increment per child-facing reply this layer judged. */
export function recordLocalWithholdingOutcome(
  surface: TutorSvcWithholdingSurface,
  outcome: "pass" | "block",
): void {
  answerWithholdingTotal.increment(1, {
    surface,
    outcome,
    enforcer: ANSWER_WITHHOLDING_ENFORCER,
  });
}

export interface GuardInput {
  surface: TutorSvcWithholdingSurface;
  /** Server-held key for the current problem (never from the client). */
  expectedAnswer?: string | null;
  /** The learner's own problem, or their latest message when none is active. */
  problemText?: string | null;
  rung?: Rung | null;
  choices?: readonly string[] | null;
  /** The learner's latest message (an answer they offered is not leaked by confirming it). */
  learnerText?: string | null;
  locale?: string | null;
  /**
   * Other problems the reply must not solve either (tutor chat: the child's
   * latest message and the transcript's other open problems). Each is
   * checked with the key derived from its own text, the same rung and the
   * same learner text, and only its problem-dependent codes
   * (EXTRA_PROBLEM_CODES) count, or its hand-over unless that is only the
   * confirmation of the child's offered key (mergeExtraCheck); a ladder step
   * that solves one is served as the plain line instead.
   */
  alsoProblemTexts?: readonly (string | null | undefined)[] | null;
  /**
   * HW-04: the answer-bearing text the learner works from (the worksheet or
   * passage as recognized). A reply that restates the sentence holding the
   * answer is a prose leak.
   */
  sourceText?: string | null;
}

export interface GuardResult {
  /** The text to persist and serve. */
  text: string;
  /** pass: served as-is; block: the deterministic ladder step replaced it. */
  outcome: "pass" | "block";
  verdict: WithholdingVerdict;
}

/**
 * The codes a reply earns from the problem it is judged against — the codes
 * taken from an `alsoProblemTexts` check (ai-svc's `_WithholdingInputs.judge`
 * takes the same set, `_PROBLEM_CODES`). Hand-over phrasing, a revealed
 * choice and an answers list belong to the reply alone, so they are judged
 * once, against `problemText`, where confirming the child's own offered
 * answer ("is it 42?" → "Yes, the answer is 42!") stays a pass; judged again
 * against the child's message (no key, so nothing they offered) the
 * confirmation would read as a hand-over. One exception: mergeExtraCheck.
 */
const EXTRA_PROBLEM_CODES: ReadonlySet<string> = new Set([
  CODE_EXPECTED_ANSWER,
  CODE_OWN_PROBLEM,
  CODE_PARALLEL_MATCH,
  CODE_WORKED_SOLUTION,
]);

/** Number spellings in normalised text: mixed numbers, fractions, decimals (with thousands commas), percents. */
const REPLY_NUMBER_RE = /(?:\d+\s+\d+\/\d+|\d+\/\d+|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:\s*%)?/g;
/** The same, with a sign written against it ("-2"). */
const SIGNED_NUMBER_RE = new RegExp(`-?(?:${REPLY_NUMBER_RE.source})`, "g");
/** A simple "a op b" in normalised text (the validator's expression shape). */
const EXPRESSION_RE = /(\d+(?:\.\d+)?(?:\/\d+)?)\s*(?:[+\-×÷]|\s\/\s)\s*(\d+(?:\.\d+)?(?:\/\d+)?)/g;

type KeyInput = { expectedAnswer: string | null; problemText: string | null; choices: readonly string[] | null };

/**
 * Does `reply` state a key of `problemText` anywhere — the one derived from
 * it, or one per expression — in any spelling the validator reads ("7",
 * "seven", "-2", "½", "75%")? Each number is judged by the validator
 * itself, asserted ("= 7") so a key of 10 or under, or one of the problem's
 * own numbers, counts wherever it stands.
 */
function statesKeyOf(reply: string, problemText: string): boolean {
  for (const n of new Set(normalizeText(reply).match(REPLY_NUMBER_RE) ?? [])) {
    for (const sign of ["", "-"]) {
      if (checkReply(`= ${sign}${n}`, { problemText }).codes.includes(CODE_EXPECTED_ANSWER)) return true;
    }
  }
  return false;
}

/**
 * `reply`, normalised, without its confirmation of the open problem's key:
 * in each sentence that states that key and no other number (the operands
 * of the open problem written out, "6 × 7", aside), everything up to its
 * last statement of the key. "Yes, the answer is 42! Now try 9 × 8." →
 * "now try 9 × 8."; "Yes, the answer is 42, and for Sam the answer is 7."
 * and "Yes! For Sam, the answer is 6." stay whole.
 */
function withoutKeyConfirmation(reply: string, key: KeyInput): string {
  const statesKey = (s: string) => checkReply(s, key).codes.includes(CODE_EXPECTED_ANSWER);
  return normalizeText(reply)
    .split(SENTENCE_BREAK_RE)
    .map((sentence) => {
      if (!statesKey(sentence)) return sentence;
      const operands = new Set<number>();
      for (const m of sentence.matchAll(EXPRESSION_RE)) {
        if (!checkReply(`${m[0]} = 0`, key).codes.includes(CODE_OWN_PROBLEM)) continue;
        operands.add(m.index!);
        operands.add(m.index! + m[0].length - m[2]!.length);
      }
      let cut = 0;
      for (const m of sentence.matchAll(SIGNED_NUMBER_RE)) {
        if (operands.has(m.index!)) continue;
        if (!statesKey(`= ${m[0]}`)) return sentence;
        cut = m.index! + m[0].length;
      }
      return sentence.slice(cut);
    })
    .join("\n");
}

/**
 * Fold one `alsoProblemTexts` check into the verdict: its problem-dependent
 * codes (EXTRA_PROBLEM_CODES) not already present are added; a worked
 * solution among them blocks, any other makes it at least a rewrite.
 * `keySource` stays the problem's.
 *
 * The exception: when that check found no problem-dependent code but a
 * hand-over, the hand-over counts when `handoverCounts()`: the reply states
 * one of that problem's keys (statesKeyOf), or the hand-over is not just the
 * confirmation of the key the child offered for `problemText`
 * (withoutKeyConfirmation). The key layer reads a key of 10 or under (or one
 * of the problem's own numbers) only when asserted, and a word problem has
 * no key at all, so "Just write 7." for the child's newer "what is 3 + 4?"
 * and "For Sam, the answer is 7." are the hand-over alone — and
 * `problemText`'s check waived it (the child offered ITS key, "is it 42?")
 * or, at a parallel rung, read it as a parallel example's answer.
 * ai-svc's judge does not apply this exception; this layer catches it.
 */
function mergeExtraCheck(
  verdict: WithholdingVerdict,
  also: WithholdingVerdict,
  handoverCounts: () => boolean,
): WithholdingVerdict {
  let found = also.codes.filter((c) => EXTRA_PROBLEM_CODES.has(c));
  if (found.length === 0 && also.codes.includes(CODE_HANDOVER) && handoverCounts()) found = [CODE_HANDOVER];
  const extra = found.filter((c) => !verdict.codes.includes(c));
  if (extra.length === 0) return verdict;
  const block = verdict.outcome === "block" || extra.includes(CODE_WORKED_SOLUTION);
  return { ...verdict, outcome: block ? "block" : "rewrite", codes: [...verdict.codes, ...extra] };
}

/**
 * Judge one child-facing reply with the shared validator, against the
 * problem and then each of `alsoProblemTexts` (their problem-dependent
 * codes count, and a hand-over that is not only the confirmation of the
 * child's offered key: mergeExtraCheck). A reply
 * failing (outcome rewrite OR block — tutor-svc never regenerates) is
 * replaced by the next deterministic ladder step for the rung. Never throws.
 */
export function guardChildReply(reply: string, input: GuardInput): GuardResult {
  const text = typeof reply === "string" ? reply : String(reply ?? "");
  const problemText = input.problemText ?? null;
  const rung = input.rung ?? null;
  const others = [
    ...new Set(
      (input.alsoProblemTexts ?? []).filter(
        (p): p is string => typeof p === "string" && p.trim() !== "" && p !== problemText,
      ),
    ),
  ];
  const learnerText = input.learnerText ?? null;
  const key: KeyInput = { expectedAnswer: input.expectedAnswer ?? null, problemText, choices: input.choices ?? null };
  let verdict: WithholdingVerdict;
  try {
    verdict = checkReply(text, { ...key, rung, learnerText, sourceText: input.sourceText ?? null });
    // The reply judged without its confirmation of the key the child offered
    // for `problemText`; null when they offered none (nothing to confirm).
    let rest: string | null | undefined;
    const handoverBeyondConfirmation = (other: string): boolean => {
      if (rest === undefined) rest = learnerOfferedKey(learnerText, key) ? withoutKeyConfirmation(text, key) : null;
      return rest === null || checkReply(rest, { problemText: other, rung, learnerText }).codes.includes(CODE_HANDOVER);
    };
    for (const other of others) {
      const also = checkReply(text, { problemText: other, rung, learnerText });
      verdict = mergeExtraCheck(verdict, also, () => statesKeyOf(text, other) || handoverBeyondConfirmation(other));
    }
  } catch {
    // The validator is specified never to throw; if it ever does, fail
    // closed — the ladder step is always safe to serve.
    verdict = { outcome: "block", codes: [], keySource: "none", version: VALIDATOR_VERSION };
  }
  if (verdict.outcome === "pass") {
    recordLocalWithholdingOutcome(input.surface, "pass");
    return { text, outcome: "pass", verdict };
  }
  recordLocalWithholdingOutcome(input.surface, "block");
  const locale = input.locale ?? null;
  const step = ladderStep(rung ?? "prompt", { problemText, locale });
  // The scaffold step works a parallel of `problemText`; when that parallel
  // is one of the other open problems ("6 × 8 = 48" while the tutor's
  // "what is 6 × 8?" is open) the plain line is served instead.
  const stepSolvesAnother = others.some((other) => {
    try {
      return checkReply(step, { problemText: other, rung }).outcome !== "pass";
    } catch {
      return true;
    }
  });
  return {
    text: stepSolvesAnother ? ladderStep(rung ?? "prompt", { problemText: null, locale }) : step,
    outcome: "block",
    verdict,
  };
}

/** What a client response carries: the outcome and validator version only —
 *  never the codes and never the key (FX09 renders its fixed card on
 *  rewrite | block). */
export interface ClientAnswerWithholding {
  outcome: WithholdingOutcome;
  version: typeof VALIDATOR_VERSION;
}

const OUTCOMES: ReadonlySet<string> = new Set(["pass", "rewrite", "block"]);

/**
 * Fold ai-svc's reported `answer_withholding.outcome` and this layer's
 * result into the one client-facing outcome. A local block always wins; an
 * absent or malformed upstream report reads as the local result.
 */
export function clientAnswerWithholding(
  upstream: unknown,
  local: Pick<GuardResult, "outcome">,
): ClientAnswerWithholding {
  if (local.outcome === "block") return { outcome: "block", version: VALIDATOR_VERSION };
  const reported =
    upstream && typeof upstream === "object"
      ? (upstream as { outcome?: unknown }).outcome
      : undefined;
  if (typeof reported === "string" && OUTCOMES.has(reported)) {
    return { outcome: reported as WithholdingOutcome, version: VALIDATOR_VERSION };
  }
  return { outcome: "pass", version: VALIDATOR_VERSION };
}

// ── help-ladder rung ────────────────────────────────────────────────────────

/**
 * The rung from server-tracked state. Mapping (documented for the BX07
 * change log):
 *
 *   learner submitted an answer to check  -> review_chat
 *   hint_count 0                          -> reread
 *   hint_count 1-2                        -> prompt
 *   hint_count >= 3                       -> scaffold (parallel worked example)
 *
 * `hintCount` is the number of assistant turns already served on the
 * current problem, counted from the stored transcript — never a client
 * field.
 */
export function deriveRung(input: {
  hintCount: number;
  learnerSubmittedAnswer: boolean;
  /** HW-3 step 4: the learner's access plan / support level; absent = the
   *  default ladder above, unchanged. */
  policy?: HintLadderPolicy | null;
}): Rung {
  if (input.learnerSubmittedAnswer) return "review_chat";
  const n = Number.isFinite(input.hintCount) ? Math.max(0, Math.floor(input.hintCount)) : 0;
  const ladder = hintLadderThresholds(input.policy ?? null);
  if (n < ladder.promptFrom) return "reread";
  if (n < ladder.scaffoldFrom) return "prompt";
  return "scaffold";
}

/**
 * HW-3 step 4: what keys the ladder. All fields come from the governed
 * access plan (hintPolicy, examplesRequired) and the learner's support level
 * and delivery band — never from the client.
 */
export interface HintLadderPolicy {
  hintPolicy?: string | null;
  examplesRequired?: number | null;
  /** STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC */
  functioningLevel?: string | null;
  /** The per-subject delivery band (grade number or "K"). */
  deliveryBand?: string | null;
}

/**
 * The ladder thresholds (hint counts at which each rung starts):
 *
 *   default                       reread at 0, prompt from 1, scaffold from 3
 *   hintPolicy "immediate"        no re-read rung: a hint from the first turn
 *   examplesRequired >= 1         the parallel worked example comes after ONE
 *                                 hint (the plan requires examples before an
 *                                 independent attempt)
 *   higher support needs          (SUPPORTED and above) scaffold from 2
 *   lower bands (K-2)             stricter: scaffold no earlier than 3 unless
 *                                 the plan itself requires examples
 *
 * No policy ever reaches a rung that states the answer: every rung withholds
 * it (the "show the answer" choice is an adult policy, HW-D2, not a rung).
 */
export function hintLadderThresholds(policy: HintLadderPolicy | null): {
  promptFrom: number;
  scaffoldFrom: number;
} {
  let promptFrom = 1;
  let scaffoldFrom = 3;
  if (!policy) return { promptFrom, scaffoldFrom };
  if (policy.hintPolicy === "immediate") promptFrom = 0;
  const level = String(policy.functioningLevel ?? "STANDARD").toUpperCase();
  const higherSupport = level !== "STANDARD" && level !== "";
  const examples = typeof policy.examplesRequired === "number" ? policy.examplesRequired : 0;
  const bandNum = /^\s*k\s*$/i.test(String(policy.deliveryBand ?? ""))
    ? 0
    : Number.parseInt(String(policy.deliveryBand ?? ""), 10);
  const lowerBand = Number.isFinite(bandNum) && bandNum <= 2;
  if (examples >= 1) scaffoldFrom = Math.max(promptFrom + 1, 1);
  else if (higherSupport && !lowerBand) scaffoldFrom = 2;
  return { promptFrom, scaffoldFrom: Math.max(scaffoldFrom, promptFrom + 1) };
}

/** Narrow any value to the closed rung vocabulary (default "prompt"). */
export function asRung(value: unknown): Rung {
  return (RUNGS as readonly string[]).includes(String(value)) ? (value as Rung) : "prompt";
}

const ANSWER_CLAIM_RE =
  /\b(?:i\s+got|i\s+get|my\s+answer|i\s+think\s+(?:it'?s|it\s+is|the\s+answer)|is\s+it|i\s+put|i\s+wrote|i\s+said|the\s+answer\s+is|answer\s*[:=]|check\s+(?:my|this|it))\b/i;
const HAS_CANDIDATE_RE = /(?:\d|\b[a-d]\b|\b(?:true|false|yes|no)\b)/i;
const BARE_ANSWER_RE = /^\s*(?:\(?[a-d]\)?|-?\d+(?:[.,/]\d+)?|[a-z]\s*=\s*-?\d+(?:\.\d+)?)\s*[.?!]?\s*$/i;

/**
 * True when the learner's message submits an answer for checking: the math
 * recognizer reported a correctness verdict for it, the learner offered the
 * key as their one candidate, they phrased a claim ("I got 42", "is it B?"),
 * or the message is a bare answer ("42", "x = 4", "B").
 */
export function learnerSubmittedAnswer(
  message: string | null | undefined,
  ctx: {
    analysis?: { correctness?: unknown } | null;
    expectedAnswer?: string | null;
    problemText?: string | null;
    choices?: readonly string[] | null;
  } = {},
): boolean {
  if (typeof ctx.analysis?.correctness === "boolean") return true;
  const text = typeof message === "string" ? message : "";
  if (!text.trim()) return false;
  try {
    if (
      learnerOfferedKey(text, {
        expectedAnswer: ctx.expectedAnswer ?? null,
        problemText: ctx.problemText ?? null,
        choices: ctx.choices ?? null,
      })
    ) {
      return true;
    }
  } catch {
    // fall through to the phrasing checks
  }
  if (BARE_ANSWER_RE.test(text)) return true;
  return ANSWER_CLAIM_RE.test(text) && HAS_CANDIDATE_RE.test(text);
}

// ── tutor chat: the server-held current problem ─────────────────────────────

/** A tutor-chat problem in the shape ai-svc's `brain_context.current_problem` takes. */
export interface ChatCurrentProblem {
  text: string;
  /** Always null: the validator derives the key from `text`, so no key is stored or sent. */
  expected_answer: null;
  choices: null;
}

/** The tutor chat's problems at one turn of a stored transcript (chatProblemsReader). */
export interface ChatProblems {
  /** The problem the reply is judged against and ai-svc is sent; null when none is open. */
  current: ChatCurrentProblem | null;
  /** The other problems still open, newest first: the reply must solve none of them either. */
  others: string[];
}

/** Most other open problems one reply is also checked against. */
export const MAX_OTHER_OPEN_PROBLEMS = 3;

/** Most problems the walk judges solved-or-open from each end of its chain (chatProblemsReader). */
const MAX_RETIREMENT_CHECKS = 8;

/** The parallel ladder line's fixed head and tail in every locale ("Here's one like it: " … ". Now try yours …"). */
const PARALLEL_LADDER_PARTS = Object.values(LADDER_LINES).map((lines) => {
  const [head = "", tail = ""] = lines.parallel.split("{example}");
  return { head, tail };
});

function isParallelLadderLine(text: string): boolean {
  const t = text.trim();
  return PARALLEL_LADDER_PARTS.some(
    ({ head, tail }) => t.length > head.length + tail.length && t.startsWith(head) && t.endsWith(tail),
  );
}

/** Sentence ends ("6 × 7 is 42. Now try 8 × 3."), never a decimal point ("1.5 × 2"). */
const SENTENCE_BREAK_RE = /(?<=[.!?])\s+|\n+/;

/**
 * True when `text` poses one problem: the shared validator derives a key
 * from it (exactly one simple expression: "What is 6 × 7?") and it does not
 * work that expression itself ("6 × 8 = 48", "6 × 6 = 36, now what?" is a
 * worked example or a step of the child's working, never the child's
 * problem — else the parallel's 48 becomes the key and the 42 leak passes).
 */
function posesProblem(text: string): boolean {
  try {
    if (!deriveExpectedAnswer(text)) return false;
    return !checkReply(text, { problemText: text }).codes.includes(CODE_OWN_PROBLEM);
  } catch {
    return false;
  }
}

/**
 * The problems one stored chat turn, of either role, puts to the child, in
 * reading order: the whole turn when it poses one (posesProblem), else each
 * sentence that does ("Yes! 6 × 7 is 42. Now try 8 × 3." poses "Now try
 * 8 × 3."). Never a problem: a safety-route turn, or the server's own ladder
 * lines (an assistant turn stored as `block`, or the parallel line "Here's
 * one like it: 6 × 8 = 48 …").
 */
function posedProblemTexts(turn: unknown): string[] {
  if (!turn || typeof turn !== "object") return [];
  const row = turn as Record<string, unknown>;
  if (row.safetyRoute === true || typeof row.content !== "string") return [];
  const text = row.content;
  if (row.role === "assistant") {
    const outcome = (row.answerWithholding as { outcome?: unknown } | null | undefined)?.outcome;
    if (outcome === "block" || isParallelLadderLine(text)) return [];
  } else if (row.role !== "user") {
    return [];
  }
  if (posesProblem(text)) return [text];
  const sentences = text.split(SENTENCE_BREAK_RE).map((s) => s.trim()).filter(Boolean);
  return sentences.length > 1 ? sentences.filter(posesProblem) : [];
}

/** Does this stored turn offer the key of `problemText` as the child's one candidate? */
function childOfferedKey(turn: unknown, problemText: string): boolean {
  const row = turn as { role?: unknown; content?: unknown } | null;
  if (row?.role !== "user" || typeof row.content !== "string") return false;
  try {
    return learnerOfferedKey(row.content, { problemText });
  } catch {
    // an unjudgeable turn solves nothing
    return false;
  }
}

interface PosedTurn {
  at: number;
  texts: string[];
  /** A child's own new problem (not a check of their working): older turns are not walked. */
  stands: boolean;
}

/**
 * The tutor chat's problems at each turn of one stored transcript —
 * `reader(i)` is what the route judges turn `i`'s reply against (it calls
 * it after pushing the child's new turn). Walking newest to oldest over the
 * turns that pose a problem (posedProblemTexts):
 *
 *   - a child's new problem stands at once ("Never mind. What is 8 × 3?")
 *     and older turns are not walked;
 *   - a problem the TUTOR writes, and a child turn that checks their
 *     working ("is it like 6 × 6?"), are tentative: while an older problem
 *     is still open they are steps on it ("What do you already know about
 *     6 × 6?" while the child is on 6 × 7), so the walk goes on past them —
 *     else the key is 36 and the scaffold's parallel for 6 × 6 is "6 × 7 =
 *     42" — and stops at an older problem the child solved before the newer
 *     one was posed;
 *   - a problem the child solved since (offered its key as their one
 *     candidate, in a turn before `i`) is retired.
 *
 * `current` is the oldest problem the walk reached that is still open;
 * `others` are the newer open ones (at most MAX_OTHER_OPEN_PROBLEMS), which
 * a reply must not solve either ("Great! Now try this one: what is 9 × 8?"
 * while 6 × 7 is open). Nothing open → current null, and the route judges
 * the child's latest message alone, as ai-svc does. Each child turn is
 * judged at most once per problem per reader.
 */
export function chatProblemsReader(messages: unknown): (index: number) => ChatProblems {
  const rows: unknown[] = Array.isArray(messages) ? messages : [];
  const posed = new Map<number, PosedTurn | null>();
  const posedAt = (i: number): PosedTurn | null => {
    if (!posed.has(i)) {
      const texts = posedProblemTexts(rows[i]);
      const isChild = (rows[i] as { role?: unknown }).role === "user";
      posed.set(
        i,
        texts.length ? { at: i, texts, stands: isChild && texts.some((t) => !learnerSubmittedAnswer(t)) } : null,
      );
    }
    return posed.get(i) ?? null;
  };
  // A derived key is a number, so only a child turn with a digit once
  // normalised ("forty-two" → 42) can offer one: judged once per turn.
  const numeric = new Map<number, boolean>();
  const mayOfferKey = (k: number): boolean => {
    if (!numeric.has(k)) {
      const row = rows[k] as { role?: unknown; content?: unknown } | null;
      numeric.set(k, row?.role === "user" && typeof row.content === "string" && /\d/.test(normalizeText(row.content)));
    }
    return numeric.get(k) === true;
  };
  // Per posed problem: how far the turns after it were scanned for its key,
  // and the first child turn that offered it. Scans only ever extend, so
  // across every turn of a transcript (the answer-requests fold) each turn
  // is judged once per problem.
  const solves = new Map<string, { scanned: number; solvedAt: number | null }>();
  const solvedBefore = (at: number, text: string, before: number): boolean => {
    const id = `${at}:${text}`;
    let s = solves.get(id);
    if (!s) {
      s = { scanned: at, solvedAt: null };
      solves.set(id, s);
    }
    while (s.solvedAt === null && s.scanned + 1 < before) {
      s.scanned += 1;
      if (mayOfferKey(s.scanned) && childOfferedKey(rows[s.scanned], text)) s.solvedAt = s.scanned;
    }
    return s.solvedAt !== null && s.solvedAt < before;
  };
  return (index) => {
    const chain: PosedTurn[] = [];
    for (let i = Math.min(index, rows.length - 1); i >= 0; i -= 1) {
      const turn = posedAt(i);
      if (turn === null) continue;
      const newer = chain[chain.length - 1];
      if (newer && turn.texts.every((t) => solvedBefore(turn.at, t, newer.at))) break;
      chain.push(turn);
      if (turn.stands) break;
    }
    const open = (turn: PosedTurn, text: string) => !solvedBefore(turn.at, text, index);
    // Retirement is judged for at most MAX_RETIREMENT_CHECKS problems from
    // each end of the chain, so a long chain (the child answering each hint
    // after the next one was posed) costs O(turns), not O(turns²); past the
    // budget the current problem is taken as open — withheld, never leaked.
    let current: string | null = null;
    let currentIn = -1;
    let checks = 0;
    for (let c = chain.length - 1; c >= 0 && current === null; c -= 1) {
      const turn = chain[c]!;
      const text = turn.texts.find((t) => checks++ >= MAX_RETIREMENT_CHECKS || open(turn, t));
      if (text !== undefined) {
        current = text;
        currentIn = c;
      }
    }
    const others: string[] = [];
    checks = 0;
    for (let c = 0; c <= currentIn && others.length < MAX_OTHER_OPEN_PROBLEMS && checks < MAX_RETIREMENT_CHECKS; c += 1) {
      const turn = chain[c]!;
      for (let k = turn.texts.length - 1; k >= 0 && others.length < MAX_OTHER_OPEN_PROBLEMS && checks < MAX_RETIREMENT_CHECKS; k -= 1) {
        const text = turn.texts[k]!;
        if (text === current || others.includes(text)) continue;
        checks += 1;
        if (open(turn, text)) others.push(text);
      }
    }
    return { current: current === null ? null : { text: current, expected_answer: null, choices: null }, others };
  };
}

/** The problems after the newest stored turn (see chatProblemsReader). */
export function chatProblems(messages: unknown): ChatProblems {
  const rows: unknown[] = Array.isArray(messages) ? messages : [];
  return chatProblemsReader(rows)(rows.length - 1);
}

// ── server-held answer keys ─────────────────────────────────────────────────

/** Same bound ai-svc applies to a model-proposed key. */
export const MAX_EXPECTED_ANSWER_CHARS = 64;

/** A storable key: non-empty, single-line, <= 64 chars — else null. */
export function cleanExpectedAnswer(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > MAX_EXPECTED_ANSWER_CHARS || /[\r\n]/.test(text)) return null;
  return text;
}

/** Choice option texts in letter order, or null when absent/malformed. */
export function cleanChoices(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out = value.filter((c): c is string => typeof c === "string" && c.trim().length > 0);
  return out.length > 0 ? out.slice(0, 26) : null;
}

// ── the option texts of a stored problem row ────────────────────────────────
//
// CR-D. A stored problem row keeps its options in one of two fields:
// `choices` (an adapted row, and a recognized row once it has been
// corrected) or `extracted_choices` (a recognized row as the recognizer
// wrote it; adaptation that returns no rows leaves the assignment served
// from these). Three readers used to pick the field on their own and the
// current-item resolver read `choices` only, so a photographed
// multiple-choice question served from recognized rows reached every guard
// with no options. The readers below are the only places that name the two
// fields for a guard, for the item id and for the confirmed source.

const rowOf = (row: unknown): Record<string, unknown> =>
  row && typeof row === "object" && !Array.isArray(row) ? (row as Record<string, unknown>) : {};

/**
 * The options of a stored problem row AS THE GUARDS READ THEM: `choices`,
 * else `extracted_choices` — whichever holds a usable list. Used by the
 * current-item resolver (so by answer withholding, the release decision,
 * the coaching context sent to ai-svc, the turn classifier and the example
 * cards) and by the guide-field check.
 */
export function problemRowChoices(row: unknown): string[] | null {
  const r = rowOf(row);
  return cleanChoices(r.choices) ?? cleanChoices(r.extracted_choices);
}

/**
 * The options the ITEM ID's version digest covers (`coachingItemId`): the
 * row's `choices` field alone, exactly as before CR-D. The id is the
 * question identity of C18, the key of C3's displayed-hints ledger and the
 * id on every stored coaching and release block, so it must not move for
 * rows that exist already: a recognized row with only `extracted_choices`
 * keeps the id it was issued. Nothing is lost by that: a recognized row's
 * options change only through a correction, and a correction writes
 * `choices` too, which does move the id.
 */
export function problemRowIdentityChoices(row: unknown): string[] | null {
  return cleanChoices(rowOf(row).choices);
}

/**
 * The options of a RECOGNIZED row as C18's confirmed source reads them
 * (`homeworkSourceQuestions`): the field value `extracted_choices`, else
 * `choices`, uncleaned — the caller applies its own cleaning. Kept byte for
 * byte as it was before CR-D: the source digest is what a recorded
 * confirmation and a saved work record are bound to.
 */
export function problemRowSourceChoiceList(row: unknown): unknown {
  const r = rowOf(row);
  return r.extracted_choices ?? r.choices;
}

const KEY_FIELDS = ["expected_answer", "expectedAnswer"] as const;

/**
 * Prepare ai-svc's adapted problems for SERVER-side storage: each object
 * row keeps its key under `expected_answer`, validated (non-empty, <= 64
 * chars) or null. Rows that are not objects pass through unchanged.
 */
export function withServerAnswerKeys(problems: unknown): unknown[] {
  if (!Array.isArray(problems)) return [];
  return problems.map((p) => {
    if (p == null || typeof p !== "object" || Array.isArray(p)) return p;
    const row = { ...(p as Record<string, unknown>) };
    const key = cleanExpectedAnswer(row.expected_answer ?? row.expectedAnswer);
    delete row.expectedAnswer;
    row.expected_answer = key;
    return row;
  });
}

/**
 * Free-text fields of an adapted problem that the learner's client renders
 * (web HomeworkWorkspace and mobile HomeworkSession show `parent_guide` to
 * pre-symbolic learners). ai-svc's adapter pass checks `scaffolding` and
 * `adapted`; these are checked here, with the row's own server-held key.
 */
export const ADAPTED_GUIDE_FIELDS = ["parent_guide", "accommodation_notes"] as const;

/**
 * C3: the row's own hint line. Both clients' hint ladders show `scaffolding`
 * to the learner as a step of its own, so it goes through the same release
 * decision as every other hint — judged first, then each guide field
 * together with what the row already shows.
 */
const ADAPTED_HINT_FIELD = "scaffolding";

function guideFieldPasses(
  row: Record<string, unknown>,
  text: string,
  kind: "helper_text" | "guide",
  earlier: readonly string[],
): boolean {
  const problemText = String(
    row.original || row.adapted || row.problem_text || row.text || "",
  ).trim();
  try {
    // homework-release/1 runs answer-withholding/1 on the text (as a
    // scaffold-rung hint: it may walk through a parallel example, it may
    // never state this problem's own answer) and adds the rules a single
    // check cannot make — including the row's fields read together.
    return (
      decideRelease({
        item: {
          itemId: "adapted-row",
          expectedAnswer: cleanExpectedAnswer(row.expected_answer ?? row.expectedAnswer),
          problemText: problemText || null,
          choices: problemRowChoices(row),
        },
        kind,
        parts: [{ channel: "hint", text }],
        displayed: earlier.map((shown) => ({ text: shown })),
        rung: "scaffold",
      }).verdict === "release"
    );
  } catch {
    return false; // fail closed: an unjudgeable guide is not served
  }
}

/**
 * Remove every hint or guide field that fails the release decision
 * (homework-release/1, which includes answer-withholding/1) from each row.
 * A failing field is dropped (the UI renders nothing; the hint ladder drops
 * its scaffold step) rather than replaced with a ladder line. Must run
 * while the rows still carry their key. `record` counts each judged field
 * on aivo_answer_withholding_total{surface="homework_adapter"} — on at
 * storage time, off on the read path so reads are not recounted.
 */
export function withholdAnswerInGuides(
  problems: unknown,
  opts: { record?: boolean } = {},
): unknown[] {
  if (!Array.isArray(problems)) return [];
  return problems.map((p) => {
    if (p == null || typeof p !== "object" || Array.isArray(p)) return p;
    const row = { ...(p as Record<string, unknown>) };
    const shown: string[] = [];
    for (const field of [ADAPTED_HINT_FIELD, ...ADAPTED_GUIDE_FIELDS]) {
      const value = row[field];
      if (value == null) continue;
      if (typeof value !== "string") {
        // A guide is text or nothing; a hint line of another shape is not
        // rendered as a hint by either client and is left as stored.
        if (field !== ADAPTED_HINT_FIELD) delete row[field];
        continue;
      }
      if (!value.trim()) continue;
      const ok = guideFieldPasses(row, value, field === ADAPTED_HINT_FIELD ? "helper_text" : "guide", shown);
      if (opts.record) recordLocalWithholdingOutcome("homework_adapter", ok ? "pass" : "block");
      if (ok) shown.push(value);
      else delete row[field];
    }
    return row;
  });
}

/**
 * THE client-facing (and model-context) serializer for a stored problem
 * list: guide fields that would state the answer are dropped (this also
 * covers rows stored before the upload-time check existed), then every
 * answer-key field is removed. Used for the assignment GET, the session
 * start and state responses, and homework_context.adapted_problems.
 */
export function stripAnswerKeys(problems: unknown): unknown[] {
  return withholdAnswerInGuides(problems).map((p) => {
    if (p == null || typeof p !== "object" || Array.isArray(p)) return p;
    const row = { ...(p as Record<string, unknown>) };
    for (const f of KEY_FIELDS) delete row[f];
    return row;
  });
}
