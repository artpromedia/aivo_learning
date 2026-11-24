/**
 * C1 — what a homework session's completion is counted from.
 *
 * Before this module the completion route took `problemsAttempted` and
 * `problemsCompleted` from the request body, stored them, derived
 * `completionQuality` from them and returned `min(problemsCompleted * 10, 50)`
 * XP. Both numbers came from the device's own item rows, where a tap on
 * "mark done" was counted as an attempt, so five taps were worth fifty XP.
 *
 * WHAT THE SERVICE RECORDS, AND WHAT IT DOES NOT
 *
 *   "Check my thinking"   the client posts the learner's answer as a chat
 *                         turn (`POST …/session/:id/message`). The service
 *                         stores the learner turn stamped with the item it
 *                         resolved on the assignment (`problemNumber`), the
 *                         recognizer's verdict when there is one
 *                         (`analysis.correctness`), and the coach reply
 *                         stamped with the ladder rung it derived
 *                         (`rung: "review_chat"` when the learner submitted
 *                         work to review). A retried turn with the same
 *                         `clientEventId` is stored once.
 *   Draft work            `PATCH …/session/:id/state` stores the learner's
 *                         typed answer, picked choice and working notes per
 *                         item under `runtimeState.drafts`.
 *   "Mark done"           NOTHING reaches this service. The tap is an item
 *                         event in the client's own progress store; the only
 *                         trace here is the count the client posts when it
 *                         completes the session.
 *   The hint ladder       likewise client-side: opening a ladder step or the
 *                         teaching studio's example card is not recorded
 *                         here.
 *
 * THE EVIDENCE RULE
 *
 *   verified attempt      a learner turn bound to an item in which the
 *                         learner submitted their own work, followed by a
 *                         served coach reply (work event + review event). A
 *                         turn that got only the safety line, or no reply,
 *                         is not one. Right or wrong does not matter.
 *   revision              a later verified attempt on the same item whose
 *                         work differs from the attempt before it.
 *   supported             the service verified a submitted answer as correct
 *     demonstration       (recognizer verdict, or a match with the key it
 *                         holds) and it is not eligible as independent.
 *   independent           the FIRST verified attempt on an item, verified
 *     demonstration       correct, sent from the unassisted "attempt" phase,
 *                         before the helper served anything on that item.
 *                         Counted per item, so it is always evidence from a
 *                         different item than any supported success.
 *   nothing               a done tap, a turn that asks for help, a turn that
 *                         asks for the answer, and a draft that was never
 *                         submitted. Draft-only items are counted separately
 *                         and earn nothing.
 *
 * Because the hint ladder and the example card are not recorded here, the
 * service cannot prove on its own that an attempt was unassisted. It
 * therefore requires a positive signal (the turn's `studioPhase` is
 * "attempt") and otherwise counts a verified success as supported. A client
 * that does not send `studioPhase` never produces an independent
 * demonstration.
 *
 * XP is effort XP: `HOMEWORK_XP_PER_VERIFIED_ITEM` for each item with a
 * verified attempt, capped at `HOMEWORK_XP_CAP` — the amount and cap the
 * route already used, with the count changed from "marked done" to "verified
 * attempt". No weight is given to revisions, or to supported versus
 * independent work: no approved policy defines one. (engagement-svc's
 * `homework_completed` policy does weight independent above supported steps,
 * but it prices learning-svc's graded homework mode and is not applied here.)
 *
 * CR-F — A REVEALED SOLUTION EARNS NOTHING
 *
 *   The helper can show the worked solution of one question as a separate,
 *   recorded action (lib/homework-solution-reveal.ts), after the learner
 *   submitted their own attempt and used the hints. An item whose solution
 *   was revealed earns no XP and no supported or independent demonstration,
 *   whatever was submitted before or after the reveal: after it, the answer
 *   on the page is no longer evidence of the learner's own work. The
 *   attempts, revisions and help on that item stay in the counts as what
 *   happened, and `solutionsRevealed` says how many items it applies to.
 *
 * No model call, no network I/O, no learner text in the result: counts only.
 */
import { learnerOfferedKey } from "@aivo/answer-withholding";
import { learnerSubmittedAnswer } from "./answer-withholding.js";
import { isAnswerRequest } from "./answer-requests.js";

/** Same string as `HOMEWORK_COMPLETION_EVIDENCE_VERSION` in @aivo/lesson-shell. */
export const HOMEWORK_COMPLETION_EVIDENCE_VERSION = "homework-completion-evidence/1" as const;
export const HOMEWORK_XP_PER_VERIFIED_ITEM = 10;
export const HOMEWORK_XP_CAP = 50;
/** Version of the stamp written on a learner turn at message time. */
export const HOMEWORK_WORK_CHECK_VERSION = 1 as const;

/** XP for a number of items with a verified attempt. */
export function homeworkEffortXp(verifiedItems: number): number {
  const n = Number.isFinite(verifiedItems) ? Math.max(0, Math.floor(verifiedItems)) : 0;
  return Math.min(n * HOMEWORK_XP_PER_VERIFIED_ITEM, HOMEWORK_XP_CAP);
}

/**
 * The wire shape of `evidence` on the completion response and of
 * `homework_sessions.completion_evidence`. Structurally identical to
 * `HomeworkCompletionEvidence` in @aivo/lesson-shell (tutor-svc does not
 * depend on that package; tests/c1-homework-completion-evidence.test.ts reads
 * this object through the shared reader to keep the two in step).
 */
export interface HomeworkCompletionEvidence {
  version: string;
  basis: "server_events" | "legacy_self_report";
  totalItems: number;
  selfReportedDone: number | null;
  selfReportedAttempted: number | null;
  verifiedAttempts: number | null;
  verifiedAttemptEvents: number | null;
  revisions: number | null;
  revisionEvents: number | null;
  supportedDemonstrations: number | null;
  independentDemonstrations: number | null;
  itemsWithHelp: number | null;
  draftOnlyItems: number | null;
  answerRequests: number | null;
  /**
   * CR-F: items whose worked solution was revealed (a separate, recorded
   * action). They earn no XP and no demonstration. Null on a session
   * completed before the field existed.
   */
  solutionsRevealed: number | null;
  xpEarned: number;
}

/** One problem of the assignment, as the route resolves it (key stays server-side). */
export interface HomeworkEvidenceItem {
  itemNumber: string;
  text?: string | null;
  expectedAnswer?: string | null;
  choices?: readonly string[] | null;
}

export type HomeworkTurnKind = "attempt" | "answer_request" | "help";

/**
 * What the service decided about one learner turn, written on the stored
 * turn as `workCheck` when the turn is recorded. It carries no learner text
 * and nothing about whether the work was right: the transcript is readable
 * by the client, so correctness is worked out at completion, not stored here.
 */
export interface HomeworkWorkCheck {
  v: typeof HOMEWORK_WORK_CHECK_VERSION;
  kind: HomeworkTurnKind;
  /** Why an attempt was recognised; absent for the other kinds. */
  basis?: "submitted_answer" | "saved_work";
}

function fold(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The quotation marks the localized "check my thinking" sentences put around
 * the learner's answer. Apostrophes are left out on purpose: "don't" and
 * "it's" are not quotations.
 */
const QUOTE_CHARS = String.raw`"“”„‟«»‹›「」『』`;
const QUOTE = `[${QUOTE_CHARS}]`;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The quoted passages of a turn, trimmed (`“1789”` → `1789`). */
function quotedPassages(text: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`${QUOTE}\\s*([^${QUOTE_CHARS}]{1,400}?)\\s*${QUOTE}`, "gu");
  for (const m of text.matchAll(re)) {
    const passage = (m[1] ?? "").trim();
    if (passage) out.push(passage);
  }
  return out;
}

/**
 * The learner's saved draft for one item (`runtimeState.drafts[item]`), as
 * the pieces of work it holds: the typed answer, the text of the picked
 * choice, the working notes and (C18) the confirmed work saved through the
 * durable work contract. Empty and missing pieces are dropped.
 */
export function savedDraftWork(draft: unknown, choices?: readonly string[] | null): string[] {
  if (!draft || typeof draft !== "object") return [];
  const d = draft as Record<string, unknown>;
  const out: string[] = [];
  for (const key of ["answerText", "workNotes"] as const) {
    const v = d[key];
    if (typeof v === "string" && v.trim()) out.push(v.trim());
  }
  const pick =
    typeof d.selectedChoiceIndex === "number"
      ? d.selectedChoiceIndex
      : typeof d.selectedIndex === "number"
        ? d.selectedIndex
        : null;
  if (pick !== null && Number.isInteger(pick) && pick >= 0) {
    const choice = Array.isArray(choices) ? choices[pick] : undefined;
    if (typeof choice === "string" && choice.trim()) out.push(choice.trim());
  }
  // C18: the learner's confirmed work on the item's current question (typed
  // steps, edits and confirmed ink / photo readings), supplied by
  // lib/homework-work.ts. Each piece is work the same way a typed answer is.
  if (Array.isArray(d.confirmedWork)) {
    for (const piece of d.confirmedWork) {
      if (typeof piece === "string" && piece.trim()) out.push(piece.trim());
    }
  }
  return out;
}

/** True when the draft holds any work at all (typed, noted, or a picked choice). */
export function draftHasWork(draft: unknown): boolean {
  if (!draft || typeof draft !== "object") return false;
  const d = draft as Record<string, unknown>;
  if (typeof d.answerText === "string" && d.answerText.trim()) return true;
  if (typeof d.workNotes === "string" && d.workNotes.trim()) return true;
  if (Array.isArray(d.confirmedWork) && d.confirmedWork.some((p) => typeof p === "string" && p.trim())) return true;
  const pick = typeof d.selectedChoiceIndex === "number" ? d.selectedChoiceIndex : d.selectedIndex;
  return typeof pick === "number" && Number.isInteger(pick) && pick >= 0;
}

/**
 * True when the turn carries the learner's own saved work for the item: the
 * whole turn is the saved work, or the turn quotes it. This is what makes a
 * check recognisable in every language and for every way of answering
 * (typing, dictation, a choice picked by touch, switch or AAC): the
 * localized "check my thinking" sentence quotes the draft, whatever words
 * surround it. A turn that only mentions the same words outside a quotation
 * ("help me with question 4" next to a draft of "4") is not a submission.
 */
export function turnCarriesSavedWork(
  text: string | null | undefined,
  draft: unknown,
  choices?: readonly string[] | null,
): boolean {
  if (typeof text !== "string" || !text.trim()) return false;
  const turn = fold(text);
  for (const piece of savedDraftWork(draft, choices)) {
    const work = fold(piece);
    if (!work) continue;
    if (turn === work) return true;
    try {
      if (new RegExp(`${QUOTE}\\s*${escapeRegExp(work)}\\s*${QUOTE}`, "u").test(turn)) return true;
    } catch {
      // An unbuildable pattern proves nothing; fall through.
    }
  }
  return false;
}

export interface HomeworkTurnContext {
  /** The recognizer's result stored on the turn (`analysis`), when there is one. */
  analysis?: { correctness?: unknown } | null;
  expectedAnswer?: string | null;
  problemText?: string | null;
  choices?: readonly string[] | null;
  /** `runtimeState.drafts[item]` as stored when the turn is classified. */
  draft?: unknown;
}

/**
 * Decide what one learner turn is. An attempt is a turn in which the learner
 * submits their own work: the rule that already moves the help ladder to
 * "review" (`learnerSubmittedAnswer`), or a turn that carries the item's
 * saved draft. A request to be given the answer is never an attempt, even
 * when a draft exists; everything else is a request for help. Never throws.
 */
export function classifyHomeworkTurn(text: string, ctx: HomeworkTurnContext = {}): HomeworkWorkCheck {
  const keyCtx = {
    expectedAnswer: ctx.expectedAnswer ?? null,
    problemText: ctx.problemText ?? null,
    choices: ctx.choices ?? null,
  };
  let submitted = false;
  try {
    submitted = learnerSubmittedAnswer(text, { analysis: ctx.analysis ?? null, ...keyCtx });
  } catch {
    submitted = false;
  }
  if (submitted) {
    return { v: HOMEWORK_WORK_CHECK_VERSION, kind: "attempt", basis: "submitted_answer" };
  }
  if (isAnswerRequest(text, keyCtx)) {
    return { v: HOMEWORK_WORK_CHECK_VERSION, kind: "answer_request" };
  }
  if (turnCarriesSavedWork(text, ctx.draft, ctx.choices)) {
    return { v: HOMEWORK_WORK_CHECK_VERSION, kind: "attempt", basis: "saved_work" };
  }
  return { v: HOMEWORK_WORK_CHECK_VERSION, kind: "help" };
}

/**
 * True when the turn offers the key the service holds (or derives) for the
 * item, by the shared validator's own rule (`learnerOfferedKey`: the key is
 * the learner's one candidate). The check sentence names the question number
 * next to the answer ("My answer for question 2 is: “1789”"), which reads as
 * two candidates, so the answer is also judged on its own when the turn
 * quotes exactly one passage. Never throws.
 */
function offeredKey(text: string, item: HomeworkEvidenceItem | undefined): boolean {
  if (!item) return false;
  const keyCtx = {
    expectedAnswer: item.expectedAnswer ?? null,
    problemText: item.text ?? null,
    choices: item.choices ?? null,
  };
  const quoted = [...new Set(quotedPassages(text))];
  const candidates = quoted.length === 1 ? [text, quoted[0]!] : [text];
  return candidates.some((candidate) => {
    try {
      return learnerOfferedKey(candidate, keyCtx);
    } catch {
      return false;
    }
  });
}

export function storedWorkCheck(value: unknown): HomeworkWorkCheck | null {
  if (!value || typeof value !== "object") return null;
  const w = value as Record<string, unknown>;
  if (w.v !== HOMEWORK_WORK_CHECK_VERSION) return null;
  if (w.kind !== "attempt" && w.kind !== "answer_request" && w.kind !== "help") return null;
  return {
    v: HOMEWORK_WORK_CHECK_VERSION,
    kind: w.kind,
    ...(w.basis === "submitted_answer" || w.basis === "saved_work" ? { basis: w.basis } : {}),
  };
}

/** Per-item counts behind the summary. No learner text. */
export interface HomeworkItemEvidence {
  itemNumber: string;
  verifiedAttempts: number;
  revisions: number;
  helpReplies: number;
  answerRequests: number;
  demonstration: "none" | "supported" | "independent";
  hasDraft: boolean;
  /** CR-F: the item's worked solution was revealed; it earns nothing. */
  solutionRevealed: boolean;
}

/** Bucket for turns recorded while the assignment had no numbered problem. */
const UNNUMBERED = "";

function clampCount(value: unknown, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(Math.max(0, Math.floor(value)), max);
}

/**
 * Fold a stored homework session into its completion evidence.
 *
 * `messages` is `homework_sessions.messages`, `drafts` is
 * `runtimeState.drafts`, `items` are the assignment's problems. The two
 * `selfReported` numbers are what the client posted; they are copied into
 * the result (clamped to the number of problems) and used for nothing else.
 * `revealedItems` (CR-F) are the item numbers whose worked solution was
 * revealed to this learner for the question as it reads now, in any session
 * on the assignment: read from the service's own reveal records, never from
 * a request.
 */
export function foldHomeworkCompletionEvidence(input: {
  messages: unknown;
  items: readonly HomeworkEvidenceItem[];
  drafts?: unknown;
  selfReported?: { done?: unknown; attempted?: unknown };
  revealedItems?: Iterable<string> | null;
}): { evidence: HomeworkCompletionEvidence; items: HomeworkItemEvidence[]; completionQuality: number } {
  const messages = Array.isArray(input.messages) ? input.messages : [];
  const drafts =
    input.drafts && typeof input.drafts === "object" ? (input.drafts as Record<string, unknown>) : {};
  const itemByNumber = new Map<string, HomeworkEvidenceItem>();
  for (const item of input.items) itemByNumber.set(String(item.itemNumber), item);
  const revealed = new Set<string>();
  for (const itemNumber of input.revealedItems ?? []) revealed.add(String(itemNumber));

  interface ItemState extends HomeworkItemEvidence {
    lastWork: string | null;
  }
  const states = new Map<string, ItemState>();
  const stateFor = (key: string): ItemState => {
    let st = states.get(key);
    if (!st) {
      st = {
        itemNumber: key,
        verifiedAttempts: 0,
        revisions: 0,
        helpReplies: 0,
        answerRequests: 0,
        demonstration: "none",
        hasDraft: false,
        solutionRevealed: revealed.has(key),
        lastWork: null,
      };
      states.set(key, st);
    }
    return st;
  };

  const seenEventIds = new Set<string>();
  for (let i = 0; i < messages.length; i += 1) {
    const turn = messages[i];
    if (!turn || typeof turn !== "object") continue;
    const row = turn as Record<string, unknown>;
    if (row.role !== "user" || typeof row.content !== "string" || !row.content.trim()) continue;
    // A repeated event id is one event, however many times it was stored.
    if (typeof row.clientEventId === "string" && row.clientEventId) {
      if (seenEventIds.has(row.clientEventId)) continue;
      seenEventIds.add(row.clientEventId);
    }
    const next = messages[i + 1];
    const reply =
      next && typeof next === "object" && (next as Record<string, unknown>).role === "assistant"
        ? (next as Record<string, unknown>)
        : null;
    // Work with no served review is not verified: a safety line is not a
    // review, and a turn the helper never answered was never reviewed.
    if (!reply || reply.safetyRoute === true) continue;

    const stamped = row.problemNumber ?? reply.problemNumber;
    const key = stamped == null ? UNNUMBERED : String(stamped);
    const item = itemByNumber.get(key);
    const st = stateFor(key);

    const analysis =
      row.analysis && typeof row.analysis === "object" ? (row.analysis as { correctness?: unknown }) : null;
    let check = storedWorkCheck(row.workCheck);
    if (!check) {
      // A turn recorded before the stamp existed: the reply's rung is the
      // service's own record that it reviewed submitted work; otherwise
      // classify from what is stored now.
      check = classifyHomeworkTurn(row.content, {
        analysis,
        expectedAnswer: item?.expectedAnswer ?? null,
        problemText: item?.text ?? null,
        choices: item?.choices ?? null,
        draft: drafts[key],
      });
      if (check.kind !== "attempt" && reply.rung === "review_chat") {
        check = { v: HOMEWORK_WORK_CHECK_VERSION, kind: "attempt", basis: "submitted_answer" };
      }
    }

    if (check.kind === "answer_request") {
      st.answerRequests += 1;
      continue;
    }
    if (check.kind === "help") {
      st.helpReplies += 1;
      continue;
    }

    const supportedBefore = st.helpReplies > 0 || st.answerRequests > 0 || st.verifiedAttempts > 0;
    const work = fold(row.content);
    if (st.verifiedAttempts > 0 && work !== st.lastWork) st.revisions += 1;
    st.verifiedAttempts += 1;
    st.lastWork = work;

    // Verified correct: the recognizer said so, or the learner offered the
    // key the service holds and the recognizer did not say otherwise.
    const correct =
      analysis?.correctness === true || (analysis?.correctness !== false && offeredKey(row.content, item));
    // CR-F: no demonstration on an item whose solution was revealed,
    // whether the work came before the reveal or after it.
    if (correct && st.demonstration === "none" && !st.solutionRevealed) {
      st.demonstration = !supportedBefore && row.studioPhase === "attempt" ? "independent" : "supported";
    }
  }

  for (const [key, draft] of Object.entries(drafts)) {
    if (draftHasWork(draft)) stateFor(String(key)).hasDraft = true;
  }

  const perItem = [...states.values()].map(({ lastWork: _lastWork, ...rest }) => rest);
  const count = (pred: (s: HomeworkItemEvidence) => boolean) => perItem.filter(pred).length;
  const sum = (pick: (s: HomeworkItemEvidence) => number) => perItem.reduce((n, s) => n + pick(s), 0);

  const totalItems = input.items.length;
  const selfMax = totalItems > 0 ? totalItems : 500;
  const verifiedAttempts = count((s) => s.verifiedAttempts > 0);
  // CR-F: effort XP is counted over items with a verified attempt whose
  // solution was NOT revealed. The attempt itself stays in `verifiedAttempts`.
  const xpEarned = homeworkEffortXp(count((s) => s.verifiedAttempts > 0 && !s.solutionRevealed));
  const solutionsRevealed = [...revealed].filter((key) => itemByNumber.has(key)).length;
  const evidence: HomeworkCompletionEvidence = {
    version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
    basis: "server_events",
    totalItems,
    selfReportedDone: clampCount(input.selfReported?.done, selfMax),
    selfReportedAttempted: clampCount(input.selfReported?.attempted, selfMax),
    verifiedAttempts,
    verifiedAttemptEvents: sum((s) => s.verifiedAttempts),
    revisions: count((s) => s.revisions > 0),
    revisionEvents: sum((s) => s.revisions),
    supportedDemonstrations: count((s) => s.demonstration === "supported"),
    independentDemonstrations: count((s) => s.demonstration === "independent"),
    itemsWithHelp: count((s) => s.helpReplies > 0 || s.answerRequests > 0),
    draftOnlyItems: count((s) => s.hasDraft && s.verifiedAttempts === 0),
    answerRequests: sum((s) => s.answerRequests),
    solutionsRevealed,
    xpEarned,
  };
  // Share of the assignment the learner verifiably worked on (0–1, two places).
  const share = totalItems > 0 ? Math.min(1, verifiedAttempts / totalItems) : verifiedAttempts > 0 ? 1 : 0;
  return { evidence, items: perItem, completionQuality: Math.round(share * 100) / 100 };
}

/**
 * The evidence object for a session completed before C1 (no stored
 * `completion_evidence`). Its counters are the client's numbers, so they are
 * reported as self-reports; verified counts are unknown (null). `xpEarned` is
 * the amount that completion was originally given, by the rule in force then
 * — it is reported, not recomputed or reduced.
 */
export function legacyHomeworkCompletionEvidence(row: {
  problemsAttempted?: unknown;
  problemsCompleted?: unknown;
  totalItems: number;
}): HomeworkCompletionEvidence {
  const done = Number(row.problemsCompleted ?? 0);
  const attempted = Number(row.problemsAttempted ?? 0);
  const selfReportedDone = Number.isFinite(done) ? Math.max(0, Math.floor(done)) : 0;
  return {
    version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
    basis: "legacy_self_report",
    totalItems: row.totalItems,
    selfReportedDone,
    selfReportedAttempted: Number.isFinite(attempted) ? Math.max(0, Math.floor(attempted)) : 0,
    verifiedAttempts: null,
    verifiedAttemptEvents: null,
    revisions: null,
    revisionEvents: null,
    supportedDemonstrations: null,
    independentDemonstrations: null,
    itemsWithHelp: null,
    draftOnlyItems: null,
    answerRequests: null,
    solutionsRevealed: null,
    xpEarned: homeworkEffortXp(selfReportedDone),
  };
}

/** Read a stored `completion_evidence` value; null when absent or not this contract's. */
export function storedHomeworkCompletionEvidence(value: unknown): HomeworkCompletionEvidence | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.basis !== "server_events" || typeof v.version !== "string") return null;
  if (typeof v.xpEarned !== "number" || !Number.isFinite(v.xpEarned)) return null;
  return value as HomeworkCompletionEvidence;
}
