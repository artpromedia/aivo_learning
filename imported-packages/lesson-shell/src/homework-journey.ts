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
 * un-done drops back to "tried"). Help and tries only ever move a row
 * forward — a state never silently regresses because the learner asked for
 * less help later.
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

/** Pure reducer: the next state for one item given a real event. */
export function nextItemState(current: HomeworkItemState, event: HomeworkItemEvent): HomeworkItemState {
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
      return current === "done" ? "tried" : "seen";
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
  done: number;
  tried: number;
  gotHelp: number;
  savedForLater: number;
  notSeen: number;
}

export function summarizeItems(items: readonly HomeworkItemProgress[], total: number): HomeworkJourneySummary {
  const by = (s: HomeworkItemState) => items.filter((i) => i.state === s).length;
  return {
    total,
    done: by("done"),
    tried: by("tried") + by("got_help") + by("done"),
    gotHelp: items.filter((i) => i.state === "got_help" || i.hintStep > 0).length,
    savedForLater: by("saved_for_later"),
    notSeen: Math.max(0, total - items.filter((i) => i.state !== "not_seen").length),
  };
}
