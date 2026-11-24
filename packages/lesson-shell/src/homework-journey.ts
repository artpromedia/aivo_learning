/**
 * Homework journey contract — W3 (Aivo redesign): per-item working states
 * and the seven-step help ladder, shared by web and mobile so both surfaces
 * and any service implementation speak one language.
 *
 * Two design invariants live here as structure, not discipline:
 *
 *  1. THE LADDER NEVER CONTAINS THE ANSWER. Steps 1–6 are thinking moves
 *     over the learner's REAL problem (re-read, list knowns, restate the
 *     ask, picture it, try the first step, look at a similar example) and
 *     step 7 reviews the learner's own attempt with the tutor. There is no
 *     rung whose content is a solution, so "the direct answer is never
 *     given before step 7" holds by construction — and at step 7 it still
 *     isn't "given": it is worked through in the contextual chat.
 *
 *  2. ITEM STATES DESCRIBE WHAT ACTUALLY HAPPENED. A problem is "tried"
 *     only after a real check, "got_help" only after real help opened,
 *     "done" only when the learner marks it done. Nothing infers a state
 *     the learner didn't earn.
 *
 *  3. "DONE" IS A SELF-REPORT, NEVER AN ATTEMPT (C1). Marking a problem
 *     done says "I finished this" — often on paper, where nothing here can
 *     see the work. It is counted as a self-report and nothing else: it does
 *     not make the row "tried", un-doing it does not make the row "tried",
 *     and it earns no reward. Attempts, revisions and effort rewards come
 *     from the work and review events the service recorded
 *     (`HomeworkCompletionEvidence`, below).
 */

// ---------------------------------------------------------------------------
// Per-item working states (W3 §5.9/§5.10; W6 item-state ledger row)
// ---------------------------------------------------------------------------

export const HOMEWORK_ITEM_STATES = [
  /** Never opened in the workspace. */
  "not_seen",
  /** Opened, no attempt checked yet. */
  "seen",
  /** At least one answer checked (right or not). */
  "tried",
  /** Help was really opened here (ladder step shown or chat turn sent). */
  "got_help",
  /** The learner marked it done. */
  "done",
  /** Deliberately parked to come back to. */
  "saved_for_later",
] as const;
export type HomeworkItemState = (typeof HOMEWORK_ITEM_STATES)[number];

export function isHomeworkItemState(v: string): v is HomeworkItemState {
  return (HOMEWORK_ITEM_STATES as readonly string[]).includes(v);
}

/**
 * Legal transitions. `done` and `saved_for_later` are learner decisions and
 * always reversible (coming back from "saved for later" re-opens as "seen";
 * un-done drops back to "tried" only when the row really recorded a check,
 * otherwise to "seen" — a done tap is a self-report, not a try). Help and
 * tries only ever move a row forward — a state never silently regresses
 * because the learner asked for less help later.
 */
const ORDER: Record<HomeworkItemState, number> = {
  not_seen: 0,
  seen: 1,
  tried: 2,
  got_help: 3,
  done: 4,
  saved_for_later: 4,
};

export type HomeworkItemEvent =
  | { type: "opened" }
  | { type: "checked" }
  | { type: "help_opened" }
  | { type: "marked_done" }
  | { type: "saved_for_later" }
  | { type: "reopened" };

/** What the row's recorded history says, for the transitions that depend on it. */
export interface HomeworkItemHistory {
  /**
   * True when a `checked` event was recorded on this row at some point.
   * Omitted (or false) means no check is on record: the row is treated as
   * never tried, whatever state a done tap put it in.
   */
  hasCheck?: boolean;
}

/** Pure reducer: the next state for one item given a real event. */
export function nextItemState(
  current: HomeworkItemState,
  event: HomeworkItemEvent,
  history: HomeworkItemHistory = {},
): HomeworkItemState {
  switch (event.type) {
    case "opened":
      return current === "not_seen" ? "seen" : current === "saved_for_later" ? "seen" : current;
    case "checked":
      return ORDER[current] >= ORDER.tried && current !== "saved_for_later" ? current : "tried";
    case "help_opened":
      return current === "done" ? current : "got_help";
    case "marked_done":
      return "done";
    case "saved_for_later":
      return "saved_for_later";
    case "reopened":
      // C1: un-doing a row returns it to "tried" only if a check was really
      // recorded. A row that went opened → done comes back as "seen".
      return current === "done" && history.hasCheck === true ? "tried" : "seen";
  }
}

/** One item's persisted working row (device- and service-agnostic shape). */
export interface HomeworkItemProgress {
  /** Zero-based index into the assignment's adapted problems. */
  itemIndex: number;
  state: HomeworkItemState;
  /** Highest help-ladder step really shown for this item (0 = none). */
  hintStep: number;
  updatedAt: string;
  /**
   * Number of events the server has applied to this item (B07). Absent from
   * servers that predate it. A client compares it with the revision in each
   * event acknowledgement to know which of its events the row reflects.
   */
  revision?: number;
  /**
   * Number of `checked` events recorded on this row (C1). The state alone
   * cannot say whether a "done" or "got_help" row was ever checked, so the
   * count is carried next to it. Absent from stores that predate it: such a
   * row counts as tried only while its state is "tried".
   */
  checks?: number;
}

/** True when the row's recorded history includes a check (see `checks`). */
export function hasRecordedCheck(row: Pick<HomeworkItemProgress, "state" | "checks">): boolean {
  return (typeof row.checks === "number" && row.checks > 0) || row.state === "tried";
}

/**
 * Pure row reducer: apply one real event to an item's row (a missing row is
 * "not_seen"). The state moves through `nextItemState`, the ladder height
 * only ever rises, and `checks` counts the `checked` events applied.
 * `revision` is left to the store that owns it.
 */
export function applyHomeworkItemEvent(
  row: HomeworkItemProgress | undefined,
  itemIndex: number,
  event: HomeworkItemEvent,
  opts: { hintStep?: number; at?: string } = {},
): HomeworkItemProgress {
  const priorChecks = typeof row?.checks === "number" && row.checks > 0 ? Math.floor(row.checks) : 0;
  const current = row?.state ?? "not_seen";
  return {
    ...(row ?? {}),
    itemIndex,
    state: nextItemState(current, event, { hasCheck: priorChecks > 0 || current === "tried" }),
    hintStep: Math.max(row?.hintStep ?? 0, opts.hintStep ?? 0),
    updatedAt: opts.at ?? new Date().toISOString(),
    checks: priorChecks + (event.type === "checked" ? 1 : 0),
  };
}

/**
 * Server acknowledgement for one item event (B07). `eventId` echoes the
 * client event id (null when the client sent none, in which case a retry is
 * NOT deduplicated). `revision` is the row revision this event produced;
 * `replayed` is true when the id had already been applied and this response
 * is the recorded result, not a second application.
 */
export interface HomeworkItemEventAck {
  eventId: string | null;
  revision: number;
  state: HomeworkItemState;
  replayed: boolean;
}

// ---------------------------------------------------------------------------
// The seven-step help ladder (W3 §6)
// ---------------------------------------------------------------------------

export const HOMEWORK_HINT_STEPS = 7;

/**
 * The ladder's structural moves. `kind` tells the renderer what each step
 * truthfully is:
 *  - "reread"      → re-present the item's own text (the content IS the
 *                    problem — nothing is generated);
 *  - "prompt"      → an authored thinking prompt (subject-agnostic, can
 *                    never contain this problem's answer);
 *  - "scaffold"    → the assignment's own per-problem scaffolding line,
 *                    when the adapt pipeline authored one — a step with no
 *                    scaffolding SKIPS this rung rather than inventing one;
 *  - "review_chat" → opens the contextual chat to review the learner's own
 *                    attempt with the tutor.
 */
export interface HomeworkHintStepSpec {
  step: number;
  /** i18n key suffix under the homework helper namespace (name + prompt copy). */
  key: string;
  kind: "reread" | "prompt" | "scaffold" | "review_chat";
}

export const HOMEWORK_HINT_LADDER: readonly HomeworkHintStepSpec[] = [
  { step: 1, key: "readTogether", kind: "reread" },
  { step: 2, key: "whatWeKnow", kind: "prompt" },
  { step: 3, key: "whatItAsks", kind: "prompt" },
  { step: 4, key: "seePicture", kind: "prompt" },
  { step: 5, key: "firstStep", kind: "prompt" },
  { step: 6, key: "similarExample", kind: "scaffold" },
  { step: 7, key: "reviewTogether", kind: "review_chat" },
];

/**
 * The ladder steps actually available for one problem: step 6 exists only
 * when the problem carries real scaffolding (never invented client-side).
 */
export function ladderForProblem(hasScaffolding: boolean): readonly HomeworkHintStepSpec[] {
  return hasScaffolding ? HOMEWORK_HINT_LADDER : HOMEWORK_HINT_LADDER.filter((s) => s.kind !== "scaffold");
}

// ---------------------------------------------------------------------------
// Journey-level summary (completion screen; real counts only)
// ---------------------------------------------------------------------------

export interface HomeworkJourneySummary {
  total: number;
  /**
   * Rows the learner marked done. A SELF-REPORT (the same number as
   * `selfReportedDone`; kept under this name for existing callers). It is
   * never an attempt and never earns a reward on its own.
   */
  done: number;
  /** Rows the learner marked done — "finished on paper", unverified. */
  selfReportedDone: number;
  /**
   * Rows whose recorded history includes a check. A done tap or opened help
   * alone is not a try. This is the DEVICE's view of check requests; the
   * verified count is `HomeworkCompletionEvidence.verifiedAttempts`.
   */
  tried: number;
  gotHelp: number;
  savedForLater: number;
  notSeen: number;
}

export function summarizeItems(items: readonly HomeworkItemProgress[], total: number): HomeworkJourneySummary {
  const by = (s: HomeworkItemState) => items.filter((i) => i.state === s).length;
  const selfReportedDone = by("done");
  return {
    total,
    done: selfReportedDone,
    selfReportedDone,
    tried: items.filter(hasRecordedCheck).length,
    gotHelp: items.filter((i) => i.state === "got_help" || i.hintStep > 0).length,
    savedForLater: by("saved_for_later"),
    notSeen: Math.max(0, total - items.filter((i) => i.state !== "not_seen").length),
  };
}

// ---------------------------------------------------------------------------
// Completion evidence (C1) — what the SERVICE verified when a session ended
// ---------------------------------------------------------------------------

/**
 * The completion response of the homework session
 * (`POST /api/tutors/homework/session/:sessionId/complete`) carries this
 * object as `evidence`. Every count in it is derived by the service from the
 * work and review events it recorded itself; the two `selfReported*` numbers
 * are the only values that come from the client, and they are stored as a
 * self-report and used for nothing else.
 *
 * Vocabulary (one item = one problem of the assignment):
 *
 *   self-reported done     the learner marked it done ("finished on paper").
 *   verified attempt       the learner submitted their own work on the item
 *                          and the service served a review of it. Right or
 *                          wrong makes no difference: it is effort.
 *   revision               a later verified attempt on the same item whose
 *                          work differs from the one before it.
 *   supported              the service verified the work as correct, and
 *     demonstration        help or an earlier review had been served on that
 *                          item first.
 *   independent            the FIRST verified attempt on an item was
 *     demonstration        verified correct before any help was served on
 *                          that item. It is separate evidence: a supported
 *                          success never becomes independent.
 *
 * A done tap, an opened hint, a chat turn that only asks for help and a
 * request for the answer are none of these.
 */
export const HOMEWORK_COMPLETION_EVIDENCE_VERSION = "homework-completion-evidence/1" as const;

/**
 * Effort XP: the amount and cap the completion route has always used
 * (ten per item, fifty per session), now counted over items with a verified
 * attempt instead of items marked done. No weight was added for revisions or
 * for supported versus independent work: there is no approved policy for
 * one, so the existing award is preserved.
 */
export const HOMEWORK_XP_PER_VERIFIED_ITEM = 10;
export const HOMEWORK_XP_CAP = 50;

/** XP for a number of items with a verified attempt. */
export function homeworkEffortXp(verifiedItems: number): number {
  const n = Number.isFinite(verifiedItems) ? Math.max(0, Math.floor(verifiedItems)) : 0;
  return Math.min(n * HOMEWORK_XP_PER_VERIFIED_ITEM, HOMEWORK_XP_CAP);
}

/**
 * `server_events`       counted from the service's own work/review records.
 * `legacy_self_report`  a session completed before those records were used:
 *                       its stored numbers are the client's counts, kept as
 *                       history. Verified counts are unknown (null) and its
 *                       XP is the amount it was originally given.
 */
export type HomeworkEvidenceBasis = "server_events" | "legacy_self_report";

export interface HomeworkCompletionEvidence {
  version: string;
  basis: HomeworkEvidenceBasis;
  /** Problems on the assignment when the session ended. */
  totalItems: number;
  /** Items the client reported as marked done; null when it reported none. */
  selfReportedDone: number | null;
  /** Items the client reported as tried; null when it reported none. */
  selfReportedAttempted: number | null;
  /** Items with at least one verified attempt. */
  verifiedAttempts: number | null;
  /** Verified attempts in total (several on one item all count here). */
  verifiedAttemptEvents: number | null;
  /** Items with at least one revision. */
  revisions: number | null;
  /** Revisions in total. */
  revisionEvents: number | null;
  /** Items whose work was verified correct with help served first. */
  supportedDemonstrations: number | null;
  /** Items whose first verified attempt was verified correct with no help. */
  independentDemonstrations: number | null;
  /** Items on which the helper served help that was not a review of work. */
  itemsWithHelp: number | null;
  /** Items with saved draft work that was never submitted for review. */
  draftOnlyItems: number | null;
  /** Learner turns that asked to be given the answer. They earn nothing. */
  answerRequests: number | null;
  /**
   * Items whose worked solution was revealed (a separate, recorded action,
   * offered only after the learner's own attempt and the hints). A revealed
   * item earns no XP and no supported or independent demonstration. Null
   * (or absent) from a service or a stored completion that predates it.
   */
  solutionsRevealed?: number | null;
  /** XP this completion earned; the same number as the response's `xpEarned`. */
  xpEarned: number;
}

function countOrNull(value: unknown): number | null | undefined {
  if (value === null) return null;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;
}

/**
 * Read `evidence` from a completion response. Returns null when the service
 * sent none (a service that predates C1) or sent something this contract does
 * not recognise — a caller then shows no verified counts rather than guessing.
 */
export function readHomeworkCompletionEvidence(raw: unknown): HomeworkCompletionEvidence | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.version !== "string" || !r.version.startsWith("homework-completion-evidence/")) return null;
  if (r.basis !== "server_events" && r.basis !== "legacy_self_report") return null;
  const totalItems = countOrNull(r.totalItems);
  const xpEarned = countOrNull(r.xpEarned);
  if (typeof totalItems !== "number" || typeof xpEarned !== "number") return null;
  const optional = (key: string): number | null => countOrNull(r[key]) ?? null;
  return {
    version: r.version,
    basis: r.basis,
    totalItems,
    selfReportedDone: optional("selfReportedDone"),
    selfReportedAttempted: optional("selfReportedAttempted"),
    verifiedAttempts: optional("verifiedAttempts"),
    verifiedAttemptEvents: optional("verifiedAttemptEvents"),
    revisions: optional("revisions"),
    revisionEvents: optional("revisionEvents"),
    supportedDemonstrations: optional("supportedDemonstrations"),
    independentDemonstrations: optional("independentDemonstrations"),
    itemsWithHelp: optional("itemsWithHelp"),
    draftOnlyItems: optional("draftOnlyItems"),
    answerRequests: optional("answerRequests"),
    // Only when the service sent it: an evidence object from before the field
    // existed reads back exactly as it was written.
    ...(r.solutionsRevealed !== undefined ? { solutionsRevealed: optional("solutionsRevealed") } : {}),
    xpEarned,
  };
}
