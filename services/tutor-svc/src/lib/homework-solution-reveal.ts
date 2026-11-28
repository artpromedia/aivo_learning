/**
 * CR-F — the authorized solution reveal of the Homework Helper
 * (homework-solution-reveal/1).
 *
 * The helper stays Socratic. Chat, hints, example cards, captions and speech
 * never give the answer: homework-coaching-action/1 (C2), answer-withholding/1
 * and homework-release/1 (C3) are unchanged. In addition, the helper can show
 * the worked solution of ONE question as a SEPARATE action: never through
 * chat, never because a message asked for it, and only when the service's own
 * records say both of these about that question as it reads now:
 *
 *   1. the learner submitted their own attempt on it, and
 *   2. the learner used all the hints for it.
 *
 * THE ELIGIBILITY RULE (pure: `solutionRevealEvidence` + `decideSolutionReveal`)
 *
 *   For an item at its current question (C18: its question revision), the
 *   reveal is available when:
 *
 *   (0) LJ-D3: a parent or teacher turned the reveal ON for this learner
 *       (lib/homework-reveal-policy.ts). It is OFF by default and a learner
 *       can never turn it on; with no policy on record nothing else matters;
 *   (a) the question is confirmed where the confirmation contract applies
 *       (`coachingBlocked` is false: confirmed, or an assignment that is not
 *       under the contract);
 *   (b) there is at least one VERIFIED ATTEMPT on it by C1's rule
 *       (lib/homework-completion-evidence.ts): a stored learner turn the
 *       service classified as the learner's own work (`workCheck.kind ===
 *       "attempt"`), followed by a served helper reply that is not a safety
 *       line. Right or wrong does not matter, but (LJ-D3) the attempt must
 *       show work: the learner's saved work, a turn with a calculation in it,
 *       or five words or more. A bare answer ("41", "I got 41") is not one;
 *   (c) the hint ladder is exhausted: the service stored at least
 *       `SOLUTION_REVEAL_HINTS_REQUIRED` served hints on it. A hint is a
 *       stored learner turn the service classified as a request for help
 *       (`workCheck.kind === "help"`), followed by a served helper reply the
 *       service stamped with a hint rung (`reread`, `prompt` or `scaffold`,
 *       C2's `hint_ceiling`). The number required is the number of hint
 *       rungs of the server's ladder: three.
 *
 *   What does NOT count, and why:
 *     - a request to be given the answer ("just tell me the answer", a
 *       role-play, a teacher-permission claim): `workCheck.kind ===
 *       "answer_request"`. Asking for the answer is not using a hint;
 *     - a reply to submitted work (rung `review_chat`): it reviews, it is
 *       not a hint;
 *     - (HW-05) a "why?" or "show me another way" turn, and any reply the
 *       service stamped `consumesHint: false`: an explanation is not a hint;
 *     - a safety line, and the 503 "try again" cue (it is not stored);
 *     - a "mark done" tap, an opened ladder step, the web item-progress
 *       `hintStep`, the seven-step ladder of @aivo/lesson-shell and the
 *       `hintLevel` a client sends: none of them reaches this function. Only
 *       stored transcript turns are read, so a client-claimed step is never
 *       sufficient, alone or together with anything else;
 *     - a turn on the question from before it was corrected (C18's stale-turn
 *       rule): a material correction resets eligibility.
 *
 *   Turns are read from every session this learner has on the assignment (as
 *   C3's ledger is), so a second device or a restarted session neither loses
 *   the learner's standing nor grants a second reveal.
 *
 * WHAT A CLIENT IS TOLD
 *
 *   `solutionReveal: { state, available, itemId, itemNumber, questionRevision }`
 *   with `state` one of `keep_going`, `available`, `revealed`. While the
 *   reveal is not available the state is `keep_going` and nothing else: not
 *   which condition is missing, not how many hints remain, nothing about the
 *   answer. The reasons are returned to the caller for logs only.
 *
 * AFTER A REVEAL
 *
 *   The reveal is recorded on the session row: a record in
 *   `runtimeState.solutionReveals` (item, question revision, time,
 *   verification basis, prompt and model versions, a digest of the solution)
 *   and the solution text as its own turn in `messages`, the stored
 *   transcript, under the same retention and erasure rules as every other
 *   turn. That turn has the role `solution_reveal`, which no fold of the
 *   transcript reads as a hint, a helper reply or learner work.
 *
 *   The revealed item earns no XP and no supported or independent
 *   demonstration (lib/homework-completion-evidence.ts), and the release
 *   decision treats disclosure as authorized for that item and question only
 *   (`authorizedSolutionFor`).
 *
 * Nothing here calls a model or a network. Log fields built here carry ids,
 * revisions and codes. Never a question, a solution or a key.
 */
import { createHash, randomUUID } from "node:crypto";
import { deriveExpectedAnswer, learnerOfferedKey } from "@aivo/answer-withholding";
import { cleanChoices, cleanExpectedAnswer } from "./answer-withholding.js";
import {
  HOMEWORK_WORK_CHECK_VERSION,
  classifyHomeworkTurn,
  storedWorkCheck,
  type HomeworkEvidenceItem,
  type HomeworkWorkCheck,
} from "./homework-completion-evidence.js";
import {
  currentCoachingTurns,
  recognitionItem,
  type HomeworkActor,
  type HomeworkItemRecognition,
  type HomeworkRecognitionState,
} from "./homework-work.js";

export const SOLUTION_REVEAL_CONTRACT = "homework-solution-reveal/1" as const;
/** The generation contract of ai-svc (services/homework_solution.py). */
export const SOLUTION_SCHEMA_VERSION = "homework-solution/1" as const;
/** The transcript role of a stored solution. No transcript fold reads it as a hint or as work. */
export const SOLUTION_REVEAL_ROLE = "solution_reveal" as const;

/** The hint rungs of the server's ladder (C2's `hint_ceiling` without the review rung). */
export const SOLUTION_REVEAL_HINT_RUNGS = ["reread", "prompt", "scaffold"] as const;
/** "Used all the hints": one served hint per hint rung of the server's ladder. */
export const SOLUTION_REVEAL_HINTS_REQUIRED = SOLUTION_REVEAL_HINT_RUNGS.length;
/** How long a reveal in flight holds its reservation before another request may take it over. */
export const SOLUTION_REVEAL_PENDING_MS = 150_000;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const sha256 = (text: string): string => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;

// ── the evidence ────────────────────────────────────────────────────────────

/** What the stored transcript says about one item at its current question. Counts only. */
export interface SolutionRevealEvidence {
  /** Verified attempts by C1's rule. */
  verifiedAttempts: number;
  /** Served hints: help requests answered at a hint rung. */
  hintsServed: number;
}

/**
 * Count, in ONE stored transcript, the verified attempts and the served hints
 * on an item at its current question. Pure; never throws.
 *
 * `item` and `draft` are used only to classify a turn stored before the
 * service stamped turns with `workCheck` (the same fallback C1's fold uses).
 */
export function solutionRevealEvidence(
  messages: unknown,
  input: {
    itemNumber: string;
    recognition: HomeworkRecognitionState | null;
    item?: HomeworkEvidenceItem | null;
    draft?: unknown;
  },
): SolutionRevealEvidence {
  const out: SolutionRevealEvidence = { verifiedAttempts: 0, hintsServed: 0 };
  try {
    const rows: unknown[] = Array.isArray(messages) ? messages : [];
    // C18: a turn from before the question was corrected is `null` here.
    const current = currentCoachingTurns(rows, input.recognition);
    const seenEventIds = new Set<string>();
    for (let i = 0; i < current.length; i += 1) {
      if (!current[i]) continue;
      const row = record(current[i]);
      if (row.role !== "user" || typeof row.content !== "string" || !row.content.trim()) continue;
      if (row.problemNumber == null || String(row.problemNumber) !== input.itemNumber) continue;
      if (typeof row.clientEventId === "string" && row.clientEventId) {
        if (seenEventIds.has(row.clientEventId)) continue;
        seenEventIds.add(row.clientEventId);
      }
      const reply = record(current[i + 1]);
      // Served: a stored helper reply that is not a safety line.
      if (reply.role !== "assistant" || reply.safetyRoute === true) continue;
      let check: HomeworkWorkCheck | null = storedWorkCheck(row.workCheck);
      if (!check) {
        check = classifyHomeworkTurn(row.content, {
          analysis: row.analysis && typeof row.analysis === "object" ? (row.analysis as { correctness?: unknown }) : null,
          expectedAnswer: input.item?.expectedAnswer ?? null,
          problemText: input.item?.text ?? null,
          choices: input.item?.choices ?? null,
          draft: input.draft,
        });
        if (check.kind !== "attempt" && reply.rung === "review_chat") {
          check = { v: HOMEWORK_WORK_CHECK_VERSION, kind: "attempt", basis: "submitted_answer" };
        }
      }
      if (check.kind === "attempt") {
        if (attemptShowsWork(row.content, check)) out.verifiedAttempts += 1;
      } else if (
        check.kind === "help" &&
        reply.consumesHint !== false &&
        row.intent !== "why" &&
        row.intent !== "another_way" &&
        (SOLUTION_REVEAL_HINT_RUNGS as readonly unknown[]).includes(reply.rung)
      ) {
        out.hintsServed += 1;
      }
    }
  } catch {
    // An unreadable transcript is no evidence.
    return { verifiedAttempts: 0, hintsServed: 0 };
  }
  return out;
}

/** A calculation in the learner's own words ("6 × 7", "240 / 4 = 60", "3 groups of 5"). */
const SHOWN_CALCULATION_RE = /\d\s*(?:[+\-×x*÷/=]|groups?\s+of|times|plus|minus|divided)\s*\d/i;

/**
 * LJ-D3: an attempt that shows work. The learner's saved work counts; a
 * typed turn counts when it carries a calculation or five words or more. A
 * bare answer, alone or in a short claim ("41", "I got 41", "is it B?"), is
 * an attempt for the ladder and the summary, but not for a reveal.
 */
export function attemptShowsWork(content: unknown, check: Pick<HomeworkWorkCheck, "basis">): boolean {
  if (check.basis === "saved_work") return true;
  const text = typeof content === "string" ? content.trim() : "";
  if (!text) return false;
  if (SHOWN_CALCULATION_RE.test(text)) return true;
  return (text.match(/\S+/g) ?? []).length >= 5;
}

/**
 * LJ WS5: ink turned in with a confirmed answer on the item's question as it
 * reads now (lib/homework-turn-in.ts, `runtimeState.turnIns`). Each is an
 * attempt with its work shown. Read here directly so this module does not
 * import the turn-in module (which imports this one).
 */
export function turnInAttempts(runtimeState: unknown, itemNumber: string, questionRevision: number | null | undefined): number {
  const list = record(record(runtimeState).turnIns)[itemNumber];
  if (!Array.isArray(list)) return 0;
  return list.filter((entry) => {
    const r = record(entry);
    return r.contract === "homework-turn-in/1" && (questionRevision == null || r.questionRevision === questionRevision);
  }).length;
}

export const addSolutionRevealEvidence = (a: SolutionRevealEvidence, b: SolutionRevealEvidence): SolutionRevealEvidence => ({
  verifiedAttempts: a.verifiedAttempts + b.verifiedAttempts,
  hintsServed: a.hintsServed + b.hintsServed,
});

// ── the decision ────────────────────────────────────────────────────────────

export type SolutionRevealState = "keep_going" | "available" | "revealed";
/** Why a reveal is not available. For logs and typed refusals; never sent as "what is missing". */
export type SolutionRevealReason = "unknown_item" | "policy_off" | "question_unconfirmed" | "no_verified_attempt" | "hints_not_used";

/** The adult policy as the decision reads it (lib/homework-reveal-policy.ts). Absent reads as off. */
export interface SolutionRevealPolicyInput {
  enabled: boolean;
}

export interface SolutionRevealDecision {
  state: SolutionRevealState;
  /** True when the reveal action would be accepted now. */
  available: boolean;
  reasons: SolutionRevealReason[];
}

/**
 * THE eligibility rule. Pure: the adult policy, the recognition item (stored
 * rows), the counted evidence (stored transcript) and whether a reveal is
 * already on record for this question. Nothing a client sends reaches it.
 * A reveal already made stays readable whatever the policy says now.
 */
export function decideSolutionReveal(input: {
  item: HomeworkItemRecognition | null;
  evidence: SolutionRevealEvidence;
  revealed: boolean;
  policy?: SolutionRevealPolicyInput | null;
}): SolutionRevealDecision {
  if (!input.item) return { state: "keep_going", available: false, reasons: ["unknown_item"] };
  if (input.revealed) return { state: "revealed", available: false, reasons: [] };
  const reasons: SolutionRevealReason[] = [];
  if (input.policy?.enabled !== true) reasons.push("policy_off");
  if (input.item.coachingBlocked) reasons.push("question_unconfirmed");
  if (!(input.evidence.verifiedAttempts >= 1)) reasons.push("no_verified_attempt");
  if (!(input.evidence.hintsServed >= SOLUTION_REVEAL_HINTS_REQUIRED)) reasons.push("hints_not_used");
  return reasons.length === 0
    ? { state: "available", available: true, reasons }
    : { state: "keep_going", available: false, reasons };
}

// ── the solution and how sure the service is of it ──────────────────────────

export const SOLUTION_VERIFICATIONS = ["key_match", "solver_verified", "cross_checked", "unverified", "not_applicable"] as const;
export type SolutionVerification = (typeof SOLUTION_VERIFICATIONS)[number];
export const SOLUTION_BASES = [
  "server_key",
  "deterministic_solver",
  "stored_answer_agreed",
  "independent_generation_agreed",
  "independent_generation_disagreed",
  "independent_check_unavailable",
  "open_task_example_approach",
] as const;
export type SolutionBasis = (typeof SOLUTION_BASES)[number];
export type SolutionAnswerKind = "single_answer" | "example_approach";
export type SolutionStepsBasis = "worked" | "method_explanation" | "answer_only" | "outline";

const BASES_OF: Record<SolutionVerification, readonly SolutionBasis[]> = {
  key_match: ["server_key"],
  solver_verified: ["deterministic_solver"],
  cross_checked: ["stored_answer_agreed", "independent_generation_agreed"],
  unverified: ["independent_generation_disagreed", "independent_check_unavailable"],
  not_applicable: ["open_task_example_approach"],
};

/**
 * The statement a screen can show beside a solution, so a learner is told
 * how far it was checked. `code` is stable; `text` is the English line (a
 * client may show its own wording for the code). An unverified solution is
 * never worded as checked.
 */
export const SOLUTION_VERIFICATION_STATEMENTS: Record<SolutionVerification, { code: string; text: string }> = {
  key_match: { code: "checked_against_answer_key", text: "This answer was checked against the answer key." },
  solver_verified: { code: "checked_by_solver", text: "This answer was checked by working it out again with a calculator." },
  cross_checked: {
    code: "cross_checked",
    text: "This answer was worked out twice and both times matched. It was not checked against an answer key.",
  },
  unverified: { code: "not_checked", text: "This solution has not been checked. Check it with your teacher or a grown-up." },
  not_applicable: {
    code: "example_approach",
    text: "This is one way to approach it, not the only answer. Use it to shape your own work.",
  },
};

/** The answer as the server holds it. Server-side only until a reveal shows it. */
export interface SolutionGroundTruth {
  source: "server_key" | "deterministic_solver";
  answer: string;
  solver?: string;
  /** The stored key and the deterministic solver disagreed; the solver's result is used. */
  keySolverConflict?: boolean;
}

/** The deterministic solver of @aivo/answer-withholding: one simple arithmetic expression. */
export const SOLUTION_SOLVER_ID = "answer-withholding/1:single-expression";

/**
 * Where a stored key must come from to be ground truth. The key the helper
 * stores today (`expected_answer` on an adapted row) is either derived by
 * the deterministic solver or PROPOSED BY THE ADAPTATION MODEL
 * (ai-svc `resolve_expected_answer`); no teacher's or item bank's key reaches
 * this path. A model's proposal is not ground truth, so a stored key counts
 * as one only when its row names one of these origins in
 * `expected_answer_source`. Nothing writes that field today: it is the place
 * an authoritative key is recognised when one exists.
 */
export const AUTHORITATIVE_KEY_SOURCES = ["teacher_key", "item_bank"] as const;

/** One item as the reveal reads it: the served text, its choices, the stored key and where the key came from. */
export interface SolutionItem {
  text?: string | null;
  expectedAnswer?: string | null;
  /** `expected_answer_source` of the stored row, when it has one. */
  expectedAnswerSource?: string | null;
  choices?: readonly string[] | null;
}

function sameAnswer(a: string, key: string, choices: readonly string[] | null | undefined): boolean {
  try {
    return learnerOfferedKey(a, { expectedAnswer: key, problemText: null, choices: choices ?? null });
  } catch {
    return false;
  }
}

/**
 * The ground truth of one item, when the server has one. Pure.
 *
 *   - a question that is exactly one arithmetic expression: the result of
 *     the deterministic solver (it computes; nothing is proposed). A stored
 *     key that disagrees with it is reported and not used;
 *   - a stored key of authoritative origin (`AUTHORITATIVE_KEY_SOURCES`);
 *   - otherwise none. A key the adaptation model proposed is NOT ground
 *     truth; see `solutionPriorAnswer`.
 */
export function solutionGroundTruth(item: SolutionItem): SolutionGroundTruth | null {
  const key = cleanExpectedAnswer(item.expectedAnswer);
  let solved: string | null = null;
  try {
    solved = deriveExpectedAnswer(item.text ?? null);
  } catch {
    solved = null;
  }
  if (solved) {
    const conflict = key !== null && !sameAnswer(solved, key, item.choices);
    return { source: "deterministic_solver", answer: solved, solver: SOLUTION_SOLVER_ID, ...(conflict ? { keySolverConflict: true } : {}) };
  }
  if (key && (AUTHORITATIVE_KEY_SOURCES as readonly string[]).includes(String(item.expectedAnswerSource ?? ""))) {
    return { source: "server_key", answer: key };
  }
  return null;
}

/**
 * The stored answer of an item that has no ground truth: the key the
 * adaptation model proposed. It is used as an INDEPENDENT CHECK of a solution
 * that was generated without it (agreement reads `cross_checked`, never
 * `key_match`), and it is never given to the generation. Null when the item
 * has ground truth or no stored key.
 */
export function solutionPriorAnswer(item: SolutionItem, groundTruth: SolutionGroundTruth | null): string | null {
  return groundTruth ? null : cleanExpectedAnswer(item.expectedAnswer);
}

const norm = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}\s/.%'-]/gu, " ").replace(/\s+/g, " ").trim();

/** The ground truth as a learner reads it: a choice is shown with its letter and its text. */
export function displayGroundTruth(answer: string, choices: readonly string[] | null | undefined): string {
  const raw = answer.trim();
  const options = cleanChoices(choices) ?? [];
  if (options.length === 0) return raw;
  const letter = /^\(?\s*([A-Za-z])\s*[).]?$/.exec(raw)?.[1]?.toUpperCase();
  let index = letter ? letter.charCodeAt(0) - 65 : -1;
  if (index < 0 || index >= options.length) index = options.findIndex((option) => norm(option) === norm(raw));
  return index >= 0 && index < options.length ? `${String.fromCharCode(65 + index)}) ${options[index]!.trim()}` : raw;
}

/**
 * Does the question have a single right answer? A question with ground truth
 * does. Without one, a question that asks for the learner's own extended
 * writing, opinion, design or creative work does not: its reveal is an
 * example approach (an outline), never the finished piece.
 *
 * The cues are English patterns on the question text. A question they miss is
 * treated as having a single answer, which is then cross-checked and labelled
 * honestly.
 */
const OPEN_TASK_RES: readonly RegExp[] = [
  /\b(?:write|compose|draft|create|design|invent|draw|sketch|build|plan|make\s+up|imagine)\b[^.?!]{0,80}\b(?:essay|paragraph|story|poem|letter|speech|report|narrative|song|poster|plan|experiment|model|argument|journal|reflection|summary|response|sentences?|script|presentation)\b/i,
  /\b(?:in\s+your\s+opinion|what\s+do\s+you\s+think|do\s+you\s+(?:agree|think)|how\s+do\s+you\s+feel|would\s+you\s+rather|your\s+(?:own\s+)?(?:opinion|view|idea|ideas|experience|favou?rite))\b/i,
  /\b(?:describe\s+a\s+time|tell\s+about\s+a\s+time|in\s+your\s+own\s+words|explain\s+your\s+(?:thinking|reasoning|choice))\b/i,
  /\b(?:essay|persuasive|argumentative|opinion\s+piece|creative\s+writing)\b/i,
  /\b(?:discuss|argue|justify|evaluate|critique|to\s+what\s+extent|compare\s+and\s+contrast)\b/i,
];

export function solutionAnswerKind(
  questionText: string | null | undefined,
  groundTruth: SolutionGroundTruth | null,
  priorAnswer: string | null = null,
): SolutionAnswerKind {
  // A question the server stored an answer for is treated as having one.
  if (groundTruth || priorAnswer) return "single_answer";
  const text = String(questionText ?? "");
  return OPEN_TASK_RES.some((re) => re.test(text)) ? "example_approach" : "single_answer";
}

// ── the operator setting ────────────────────────────────────────────────────

/**
 * `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION`. Decision LJ-D3: a reveal an
 * adult allowed shows only a solution the service checked, so the default
 * (unset) is the strictest setting:
 *
 *   unset, "", "ground_truth"                show only key_match or solver_verified (the default)
 *   "cross_checked"                           also show cross_checked
 *   "off", "none", "0", "false", "no"         an operator's explicit opt-out: show any solution,
 *                                             labelled with how far it was checked
 *
 * Any other value is an operator who meant to restrict and mistyped: it reads
 * as the strictest setting. Before LJ-D3 unset meant "always show".
 */
export const SOLUTION_REVEAL_REQUIREMENT_ENV = "AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION";
export type SolutionRevealRequirement = "none" | "cross_checked" | "ground_truth";

export function solutionRevealRequirement(env: Record<string, string | undefined> = process.env): SolutionRevealRequirement {
  const raw = String(env[SOLUTION_REVEAL_REQUIREMENT_ENV] ?? "").trim().toLowerCase();
  if (["off", "none", "0", "false", "no"].includes(raw)) return "none";
  return raw === "cross_checked" ? "cross_checked" : "ground_truth";
}

export function meetsSolutionRevealRequirement(verification: SolutionVerification, requirement: SolutionRevealRequirement): boolean {
  if (requirement === "none") return true;
  if (verification === "key_match" || verification === "solver_verified") return true;
  return requirement === "cross_checked" && verification === "cross_checked";
}

// ── reading what ai-svc returned ────────────────────────────────────────────

export interface SolutionStep {
  say: string;
  work: string | null;
}

/** A solution that passed this layer's own check. */
export interface CheckedSolution {
  answerKind: SolutionAnswerKind;
  steps: SolutionStep[];
  finalAnswer: string | null;
  stepsBasis: SolutionStepsBasis;
  verification: SolutionVerification;
  basis: SolutionBasis;
  promptVersion: string | null;
  model: string | null;
  checkerModel: string | null;
  checkerDistinct: boolean;
  generations: number | null;
  /** How ai-svc's reading-level check of the shown text ended. `above_level`: shown after one rewrite that was still above the learner's level. */
  readingLevel: SolutionReadingLevel | null;
}

export const SOLUTION_READING_LEVELS = ["pass", "rewrite", "above_level"] as const;
export type SolutionReadingLevel = (typeof SOLUTION_READING_LEVELS)[number];

export type SolutionRejection =
  | "contract_missing"
  | "contract_version"
  | "item_mismatch"
  | "answer_kind_mismatch"
  | "schema_violation"
  | "verification_inconsistent"
  | "prose_limit_exceeded";

/** The prose boundary, twin of services/ai-svc/src/ai_svc/services/homework_solution.py. */
export const SOLUTION_LIMITS = {
  maxSteps: 8,
  maxStepSayChars: 280,
  maxStepWorkChars: 160,
  maxFinalAnswerChars: 240,
  singleMaxStepSentences: 3,
  singleMaxFinalSentences: 2,
  outlineMaxSteps: 6,
  outlineMaxStepSentences: 2,
  outlineMaxStepWords: 45,
  outlineMaxNoteSentences: 1,
  outlineMaxTotalWords: 220,
} as const;

const sentences = (text: string): number => text.trim().split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim()).length;
const words = (text: string): number => (text.match(/\S+/g) ?? []).length;
const codePoints = (text: string): number => [...text].length;

function readSteps(raw: unknown): SolutionStep[] | null {
  if (!Array.isArray(raw) || raw.length > SOLUTION_LIMITS.maxSteps) return null;
  const steps: SolutionStep[] = [];
  for (const entry of raw) {
    const row = record(entry);
    const keys = Object.keys(row);
    if (keys.length !== 2 || !("say" in row) || !("work" in row)) return null;
    if (typeof row.say !== "string" || !row.say.trim() || codePoints(row.say) > SOLUTION_LIMITS.maxStepSayChars) return null;
    if (row.work !== null && (typeof row.work !== "string" || codePoints(row.work) > SOLUTION_LIMITS.maxStepWorkChars)) return null;
    steps.push({ say: row.say.trim(), work: typeof row.work === "string" && row.work.trim() ? row.work.trim() : null });
  }
  return steps;
}

/**
 * Read ai-svc's reply for one reveal, independently of ai-svc's own checks.
 * A solution is accepted only when it carries the contract version this build
 * understands, names the item and the kind this service asked for, fits the
 * schema and the prose limits, and claims a verification that is possible
 * for what this service knows:
 *
 *   - when this service holds the ground truth, the verification must be the
 *     one that ground truth gives, and the final answer that is stored and
 *     shown is THIS service's ground truth, never the text ai-svc returned;
 *   - without ground truth, `key_match` and `solver_verified` are impossible
 *     and are refused;
 *   - `stored_answer_agreed` is accepted only when this service holds a
 *     stored answer for the item AND its own comparison agrees. When it does
 *     not, the solution is still shown, as `unverified`.
 *
 * On success the object is rebuilt field by field. Never throws.
 */
export function readUpstreamSolution(
  upstream: unknown,
  expected: {
    itemId: string;
    answerKind: SolutionAnswerKind;
    groundTruth: SolutionGroundTruth | null;
    choices: readonly string[] | null;
    /** The stored answer that is not ground truth (`solutionPriorAnswer`), when there is one. */
    priorAnswer?: string | null;
  },
): { ok: true; solution: CheckedSolution } | { ok: false; code: SolutionRejection } {
  const body = record(upstream);
  if (Object.keys(body).length === 0) return { ok: false, code: "contract_missing" };
  if (body.schema_version !== SOLUTION_SCHEMA_VERSION) return { ok: false, code: "contract_version" };
  if (body.item_id !== expected.itemId) return { ok: false, code: "item_mismatch" };
  if (body.answer_kind !== expected.answerKind) return { ok: false, code: "answer_kind_mismatch" };
  const steps = readSteps(body.steps);
  if (!steps) return { ok: false, code: "schema_violation" };
  let verification = (SOLUTION_VERIFICATIONS as readonly unknown[]).includes(body.verification) ? (body.verification as SolutionVerification) : null;
  let basis = (SOLUTION_BASES as readonly unknown[]).includes(body.basis) ? (body.basis as SolutionBasis) : null;
  if (!verification || !basis || !BASES_OF[verification].includes(basis)) return { ok: false, code: "verification_inconsistent" };
  const stepsBasis = ["worked", "method_explanation", "answer_only", "outline"].includes(String(body.steps_basis))
    ? (body.steps_basis as SolutionStepsBasis)
    : null;
  if (!stepsBasis) return { ok: false, code: "schema_violation" };

  let finalAnswer: string | null;
  const truth = expected.groundTruth;
  if (truth) {
    const wanted: SolutionVerification = truth.source === "server_key" ? "key_match" : "solver_verified";
    if (verification !== wanted || stepsBasis === "outline") return { ok: false, code: "verification_inconsistent" };
    if (steps.length === 0 && stepsBasis !== "answer_only") return { ok: false, code: "schema_violation" };
    finalAnswer = displayGroundTruth(truth.answer, expected.choices);
  } else if (expected.answerKind === "example_approach") {
    if (verification !== "not_applicable" || stepsBasis !== "outline") return { ok: false, code: "verification_inconsistent" };
    if (body.final_answer !== null && body.final_answer !== undefined) return { ok: false, code: "schema_violation" };
    if (steps.length === 0) return { ok: false, code: "schema_violation" };
    finalAnswer = null;
  } else {
    if (verification !== "cross_checked" && verification !== "unverified") return { ok: false, code: "verification_inconsistent" };
    if (stepsBasis !== "worked" || steps.length === 0) return { ok: false, code: "schema_violation" };
    if (typeof body.final_answer !== "string" || !body.final_answer.trim() || codePoints(body.final_answer) > SOLUTION_LIMITS.maxFinalAnswerChars) {
      return { ok: false, code: "schema_violation" };
    }
    finalAnswer = body.final_answer.trim();
    if (basis === "stored_answer_agreed") {
      // This service's own comparison with the answer it stored.
      const prior = expected.priorAnswer ?? null;
      if (!prior) return { ok: false, code: "verification_inconsistent" };
      if (!sameAnswer(finalAnswer, prior, expected.choices)) {
        verification = "unverified";
        basis = "independent_generation_disagreed";
      }
    }
  }

  if (expected.answerKind === "example_approach") {
    const over =
      steps.length > SOLUTION_LIMITS.outlineMaxSteps ||
      steps.some((s) => sentences(s.say) > SOLUTION_LIMITS.outlineMaxStepSentences || words(s.say) > SOLUTION_LIMITS.outlineMaxStepWords) ||
      steps.some((s) => s.work !== null && sentences(s.work) > SOLUTION_LIMITS.outlineMaxNoteSentences) ||
      steps.reduce((n, s) => n + words(s.say) + words(s.work ?? ""), 0) > SOLUTION_LIMITS.outlineMaxTotalWords;
    if (over) return { ok: false, code: "prose_limit_exceeded" };
  } else if (
    steps.some((s) => sentences(s.say) > SOLUTION_LIMITS.singleMaxStepSentences) ||
    (finalAnswer !== null && !truth && sentences(finalAnswer) > SOLUTION_LIMITS.singleMaxFinalSentences)
  ) {
    return { ok: false, code: "prose_limit_exceeded" };
  }

  const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
  return {
    ok: true,
    solution: {
      answerKind: expected.answerKind,
      steps,
      finalAnswer,
      stepsBasis,
      verification,
      basis,
      promptVersion: text(body.prompt_version, 80),
      model: text(body.model, 80),
      checkerModel: text(body.checker_model, 80),
      checkerDistinct: body.checker_distinct === true,
      generations: typeof body.generations === "number" && Number.isFinite(body.generations) ? Math.max(0, Math.floor(body.generations)) : null,
      readingLevel: (SOLUTION_READING_LEVELS as readonly unknown[]).includes(body.readability_outcome) ? (body.readability_outcome as SolutionReadingLevel) : null,
    },
  };
}

/** `sha256:` + the digest of exactly what is shown: the steps and the final answer. */
export function solutionDigest(solution: Pick<CheckedSolution, "steps" | "finalAnswer">): string {
  return sha256(JSON.stringify({ steps: solution.steps.map((s) => [s.say, s.work]), finalAnswer: solution.finalAnswer }));
}

// ── the record (runtimeState.solutionReveals) and the transcript turn ───────

/** One reveal of one item at one question. Ids, codes, versions and a digest; never the text. */
export interface SolutionRevealRecord {
  v: 1;
  status: "pending" | "revealed";
  revealId: string;
  itemNumber: string;
  /** The C2 coaching item id of the item when the reveal was made. */
  itemId: string;
  questionRevision: number;
  /** The digest of the question's source: what "the question as it reads now" is compared by. */
  sourceDigest: string;
  reservedAt: string;
  revealedAt?: string;
  revealedBy?: HomeworkActor;
  verification?: SolutionVerification;
  basis?: SolutionBasis;
  answerKind?: SolutionAnswerKind;
  stepsBasis?: SolutionStepsBasis;
  solutionSchemaVersion?: string;
  promptVersion?: string | null;
  model?: string | null;
  checkerModel?: string | null;
  checkerDistinct?: boolean;
  generations?: number | null;
  readingLevel?: SolutionReadingLevel | null;
  solutionDigest?: string;
}

export function solutionRevealRecordsOf(runtimeState: unknown): SolutionRevealRecord[] {
  const items = record(record(record(runtimeState).solutionReveals).items);
  const out: SolutionRevealRecord[] = [];
  for (const list of Object.values(items)) {
    for (const entry of Array.isArray(list) ? list : []) {
      const row = record(entry);
      if (row.v !== 1 || typeof row.revealId !== "string" || typeof row.itemNumber !== "string") continue;
      if (typeof row.questionRevision !== "number" || typeof row.sourceDigest !== "string") continue;
      if (row.status !== "pending" && row.status !== "revealed") continue;
      out.push(row as unknown as SolutionRevealRecord);
    }
  }
  return out;
}

function withRecords(runtimeState: unknown, records: SolutionRevealRecord[]): Record<string, unknown> {
  const items: Record<string, SolutionRevealRecord[]> = {};
  for (const entry of records) (items[entry.itemNumber] ??= []).push(entry);
  return { ...record(runtimeState), solutionReveals: { v: SOLUTION_REVEAL_CONTRACT, items } };
}

/** `runtimeState` with the record written (replacing the record of the same reveal id). */
export function withSolutionRevealRecord(runtimeState: unknown, entry: SolutionRevealRecord): Record<string, unknown> {
  return withRecords(runtimeState, [...solutionRevealRecordsOf(runtimeState).filter((r) => r.revealId !== entry.revealId), entry]);
}

/** `runtimeState` without the record: a reservation whose reveal was not made is released. */
export function withoutSolutionRevealRecord(runtimeState: unknown, revealId: string): Record<string, unknown> {
  return withRecords(runtimeState, solutionRevealRecordsOf(runtimeState).filter((r) => r.revealId !== revealId));
}

/** `runtimeState` as a client reads it: the raw reveal ledger stays server-side (clients read `solutionReveal`). */
export function withoutSolutionRevealLedger(runtimeState: Record<string, unknown>): Record<string, unknown> {
  const { solutionReveals: _ledger, ...rest } = runtimeState;
  return rest;
}

export function newSolutionRevealReservation(item: HomeworkItemRecognition, now: Date): SolutionRevealRecord {
  return {
    v: 1,
    status: "pending",
    revealId: randomUUID(),
    itemNumber: item.itemNumber,
    itemId: item.questionId,
    questionRevision: item.revision,
    sourceDigest: item.sourceDigest,
    reservedAt: now.toISOString(),
  };
}

/** The stored transcript turn that holds the solution text. */
export function solutionRevealTurn(entry: SolutionRevealRecord, solution: CheckedSolution, at: string): Record<string, unknown> {
  return {
    role: SOLUTION_REVEAL_ROLE,
    revealId: entry.revealId,
    timestamp: at,
    problemNumber: entry.itemNumber,
    questionRevision: entry.questionRevision,
    itemId: entry.itemId,
    solution: {
      answerKind: solution.answerKind,
      steps: solution.steps.map((s) => ({ say: s.say, work: s.work })),
      finalAnswer: solution.finalAnswer,
    },
  };
}

/** A transcript without solution turns: what the chat history of a client and of the model is built from. */
export function withoutSolutionRevealTurns<T>(messages: readonly T[]): T[] {
  return messages.filter((m) => record(m).role !== SOLUTION_REVEAL_ROLE);
}

// ── across the learner's sessions on the assignment ─────────────────────────

/** One homework session row of this learner on the assignment. */
export interface SolutionRevealSessionRow {
  id: string;
  messages: unknown;
  runtimeState: unknown;
}

const isFresh = (entry: SolutionRevealRecord, now: Date): boolean => {
  const at = Date.parse(entry.reservedAt);
  return Number.isFinite(at) && now.getTime() - at < SOLUTION_REVEAL_PENDING_MS;
};

/** Is the record about the item's question as it reads now? (A question revision changes only with its source.) */
const sameQuestion = (entry: SolutionRevealRecord, item: HomeworkItemRecognition): boolean =>
  entry.itemNumber === item.itemNumber && entry.sourceDigest === item.sourceDigest;

/**
 * The reveal on record for an item's current question, in any of the rows: a
 * completed reveal first, else a reservation that is still in flight.
 */
export function findSolutionReveal(
  rows: readonly SolutionRevealSessionRow[],
  item: HomeworkItemRecognition,
  now: Date,
): { row: SolutionRevealSessionRow; record: SolutionRevealRecord } | null {
  let pending: { row: SolutionRevealSessionRow; record: SolutionRevealRecord } | null = null;
  for (const row of rows) {
    for (const entry of solutionRevealRecordsOf(row.runtimeState)) {
      if (!sameQuestion(entry, item)) continue;
      if (entry.status === "revealed") return { row, record: entry };
      if (!pending && isFresh(entry, now)) pending = { row, record: entry };
    }
  }
  return pending;
}

/** What a client (and an adult reading the session) is shown of a completed reveal. */
export interface RevealedSolutionView {
  revealId: string;
  sessionId: string;
  itemNumber: string;
  itemId: string;
  questionRevision: number;
  revealedAt: string | null;
  answerKind: SolutionAnswerKind;
  steps: SolutionStep[];
  finalAnswer: string | null;
  stepsBasis: SolutionStepsBasis;
  verification: SolutionVerification;
  basis: SolutionBasis;
  /** True for key_match, solver_verified and cross_checked. False for unverified and not_applicable. */
  checked: boolean;
  statement: { code: string; text: string };
  /** A revealed item earns no XP and no supported or independent demonstration. */
  credit: { xp: 0; demonstration: "none" };
  /** A reveal is a recorded action that the learner's parents and teachers can see. */
  visibleToAdults: true;
  solutionDigest: string | null;
}

/** The completed reveal as stored: the record joined with its transcript turn. Null when the turn is missing. */
export function revealedSolutionView(row: SolutionRevealSessionRow, entry: SolutionRevealRecord): RevealedSolutionView | null {
  if (entry.status !== "revealed" || !entry.verification || !entry.basis) return null;
  const turn = (Array.isArray(row.messages) ? row.messages : []).map(record).find((m) => m.role === SOLUTION_REVEAL_ROLE && m.revealId === entry.revealId);
  if (!turn) return null;
  const solution = record(turn.solution);
  const steps = readSteps(solution.steps) ?? [];
  return {
    revealId: entry.revealId,
    sessionId: row.id,
    itemNumber: entry.itemNumber,
    itemId: entry.itemId,
    questionRevision: entry.questionRevision,
    revealedAt: entry.revealedAt ?? null,
    answerKind: entry.answerKind ?? "single_answer",
    steps,
    finalAnswer: typeof solution.finalAnswer === "string" ? solution.finalAnswer : null,
    stepsBasis: entry.stepsBasis ?? "worked",
    verification: entry.verification,
    basis: entry.basis,
    checked: entry.verification === "key_match" || entry.verification === "solver_verified" || entry.verification === "cross_checked",
    statement: SOLUTION_VERIFICATION_STATEMENTS[entry.verification],
    credit: { xp: 0, demonstration: "none" },
    visibleToAdults: true,
    solutionDigest: entry.solutionDigest ?? null,
  };
}

/** One item's reveal block as a client reads it. Never why it is not available. */
export interface ClientSolutionRevealItem {
  itemNumber: string;
  itemId: string;
  questionRevision: number;
  state: SolutionRevealState;
  available: boolean;
  revealed?: RevealedSolutionView;
}

export interface SolutionRevealItemStatus {
  client: ClientSolutionRevealItem | null;
  decision: SolutionRevealDecision;
  evidence: SolutionRevealEvidence;
  /** The completed reveal for the item's current question, when there is one. */
  revealed: RevealedSolutionView | null;
  /** A reservation still in flight. */
  pending: SolutionRevealRecord | null;
}

/**
 * Everything the service knows about the reveal of one item, from stored
 * rows: the evidence over every session, the reveal on record, the decision
 * and the client block.
 */
export function solutionRevealItemStatus(input: {
  rows: readonly SolutionRevealSessionRow[];
  recognition: HomeworkRecognitionState | null;
  itemNumber: string;
  item?: HomeworkEvidenceItem | null;
  now: Date;
  /** LJ-D3: the learner's adult policy. Absent reads as off. */
  policy?: SolutionRevealPolicyInput | null;
}): SolutionRevealItemStatus {
  const rItem = input.recognition ? recognitionItemExact(input.recognition, input.itemNumber) : null;
  let evidence: SolutionRevealEvidence = { verifiedAttempts: 0, hintsServed: 0 };
  for (const row of input.rows) {
    evidence = addSolutionRevealEvidence(
      evidence,
      solutionRevealEvidence(row.messages, {
        itemNumber: input.itemNumber,
        recognition: input.recognition,
        item: input.item ?? null,
        draft: record(record(row.runtimeState).drafts)[input.itemNumber],
      }),
    );
    // Turned-in working on the question as it reads now is an attempt with work shown.
    evidence = { ...evidence, verifiedAttempts: evidence.verifiedAttempts + turnInAttempts(row.runtimeState, input.itemNumber, rItem?.revision) };
  }
  const found = rItem ? findSolutionReveal(input.rows, rItem, input.now) : null;
  const revealed = found && found.record.status === "revealed" ? revealedSolutionView(found.row, found.record) : null;
  const decision = decideSolutionReveal({ item: rItem, evidence, revealed: revealed !== null, policy: input.policy ?? null });
  return {
    evidence,
    decision,
    revealed,
    pending: found && found.record.status === "pending" ? found.record : null,
    client: rItem
      ? {
          itemNumber: rItem.itemNumber,
          itemId: rItem.questionId,
          questionRevision: rItem.revision,
          state: decision.state,
          available: decision.available,
          ...(revealed ? { revealed } : {}),
        }
      : null,
  };
}

/** `recognitionItem` answers the first item for a missing number; a reveal always names its item. */
function recognitionItemExact(state: HomeworkRecognitionState, itemNumber: string): HomeworkItemRecognition | null {
  return itemNumber ? recognitionItem(state, itemNumber) : null;
}

/** The `solutionReveal` block of session start, resume and state: every item of the assignment. */
export function solutionRevealBlock(input: {
  rows: readonly SolutionRevealSessionRow[];
  recognition: HomeworkRecognitionState | null;
  items: readonly HomeworkEvidenceItem[];
  now: Date;
  policy?: SolutionRevealPolicyInput | null;
}): { contract: typeof SOLUTION_REVEAL_CONTRACT; items: Record<string, ClientSolutionRevealItem> } {
  const items: Record<string, ClientSolutionRevealItem> = {};
  for (const rItem of input.recognition?.items ?? []) {
    const status = solutionRevealItemStatus({
      rows: input.rows,
      recognition: input.recognition,
      itemNumber: rItem.itemNumber,
      item: input.items.find((item) => String(item.itemNumber) === rItem.itemNumber) ?? null,
      now: input.now,
      policy: input.policy ?? null,
    });
    if (status.client) items[rItem.itemNumber] = status.client;
  }
  return { contract: SOLUTION_REVEAL_CONTRACT, items };
}

/** The item numbers whose current question has a completed reveal: the items that earn nothing (C1's fold). */
export function revealedItemNumbers(rows: readonly SolutionRevealSessionRow[], recognition: HomeworkRecognitionState | null): string[] {
  if (!recognition) return [];
  const out = new Set<string>();
  for (const row of rows) {
    for (const entry of solutionRevealRecordsOf(row.runtimeState)) {
      if (entry.status !== "revealed") continue;
      const item = recognitionItemExact(recognition, entry.itemNumber);
      if (item && sameQuestion(entry, item)) out.add(entry.itemNumber);
    }
  }
  return [...out];
}

/**
 * The reveal a turn on an item is coached under: the shown solution of THAT
 * item's current question, named by the item's current C2 id. Null for every
 * item with no completed reveal, so every other item stays fully guarded.
 */
export function authorizedSolutionFor(
  rows: readonly SolutionRevealSessionRow[],
  recognition: HomeworkRecognitionState | null,
  itemNumber: string | null,
  now: Date,
): { itemId: string; steps: string[]; finalAnswer: string | null } | null {
  if (!recognition || itemNumber === null) return null;
  const item = recognitionItemExact(recognition, itemNumber);
  const found = item ? findSolutionReveal(rows, item, now) : null;
  if (!item || !found || found.record.status !== "revealed") return null;
  const view = revealedSolutionView(found.row, found.record);
  if (!view) return null;
  return {
    itemId: item.questionId,
    steps: view.steps.map((s) => (s.work ? `${s.say} (${s.work})` : s.say)),
    finalAnswer: view.finalAnswer,
  };
}

/** What an adult-facing read lists about the reveals of one assignment. Ids, times and codes. */
export interface SolutionRevealSummaryEntry {
  sessionId: string;
  itemNumber: string;
  /** The question the solution was revealed for (its C2 id at the time) and its revision. */
  questionId: string;
  questionRevision: number;
  revealedAt: string | null;
  revealedBy: HomeworkActor | null;
  verification: SolutionVerification | null;
  /** False when the question has been corrected since: the reveal was for the earlier wording. */
  currentQuestion: boolean;
}

export function solutionRevealSummary(rows: readonly SolutionRevealSessionRow[], recognition: HomeworkRecognitionState | null): SolutionRevealSummaryEntry[] {
  const out: SolutionRevealSummaryEntry[] = [];
  for (const row of rows) {
    for (const entry of solutionRevealRecordsOf(row.runtimeState)) {
      if (entry.status !== "revealed") continue;
      const item = recognition ? recognitionItemExact(recognition, entry.itemNumber) : null;
      out.push({
        sessionId: row.id,
        itemNumber: entry.itemNumber,
        questionId: entry.itemId,
        questionRevision: entry.questionRevision,
        revealedAt: entry.revealedAt ?? null,
        revealedBy: entry.revealedBy ?? null,
        verification: entry.verification ?? null,
        currentQuestion: item ? sameQuestion(entry, item) : false,
      });
    }
  }
  return out.sort((a, b) => String(a.revealedAt).localeCompare(String(b.revealedAt)));
}

/** Log and audit fields of a reveal: ids, revisions, versions and codes only. */
export function solutionRevealLogFields(entry: SolutionRevealRecord): Record<string, unknown> {
  return {
    contract: SOLUTION_REVEAL_CONTRACT,
    revealId: entry.revealId,
    itemNumber: entry.itemNumber,
    itemId: entry.itemId,
    questionRevision: entry.questionRevision,
    verification: entry.verification ?? null,
    basis: entry.basis ?? null,
    answerKind: entry.answerKind ?? null,
    stepsBasis: entry.stepsBasis ?? null,
    solutionSchemaVersion: entry.solutionSchemaVersion ?? null,
    promptVersion: entry.promptVersion ?? null,
    model: entry.model ?? null,
    checkerModel: entry.checkerModel ?? null,
    checkerDistinct: entry.checkerDistinct ?? null,
    generations: entry.generations ?? null,
    readingLevel: entry.readingLevel ?? null,
    solutionDigest: entry.solutionDigest ?? null,
  };
}
