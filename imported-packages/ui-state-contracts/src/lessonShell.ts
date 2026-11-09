/**
 * Lesson-shell UI-state contract (design/e2e-state-contracts docs 02 + 09).
 *
 * Server truth stays in @aivo/lesson-shell (`PrepareLessonResponse.status`);
 * this module names the CLIENT lifecycle around it so web (`data-state` +
 * `data-testid`), mobile (`testID`) and the E2E suites all speak the same
 * vocabulary. Display copy lives in i18n catalogs and may change freely —
 * a state is never inferred from copy.
 */

export const LESSON_SHELL_UI_STATES = [
  "preparing",
  "welcome",
  "step",
  "feedback",
  "reflection",
  "speech",
  "movement",
  "paused",
  "reconnecting",
  "completing",
  "completed",
  "baseline-required",
  "profile-missing",
  "service-unavailable",
  "offline",
  "error-recoverable",
  "error-terminal",
  // Remaining prepare gates render via LessonStateScreen — same root-id rule.
  "subscription-needed",
  "weekly-limit-reached",
  "empty-curriculum",
  "learner-inactive",
] as const;

export type LessonShellUiState = (typeof LESSON_SHELL_UI_STATES)[number];

export type PrepareStatus =
  | "ready"
  | "resume"
  | "baseline_required"
  | "missing_brain"
  | "empty_curriculum"
  | "subscription_needed"
  | "weekly_limit_reached"
  | "tutor_unavailable"
  | "learner_inactive"
  | "content_variant_unavailable"
  /** A required support cannot be delivered on this device/task (recoverable; no session was created). */
  | "support_unavailable"
  /**
   * The bank cannot measure the learner's enrolled grade, so no baseline can
   * start: a lesson IS served (like "ready") at the enrolled grade's entry
   * level, placement deferred until the bank covers the grade.
   */
  | "placement_deferred";

/** prepare.status → initial UI state ("resume" lands on welcome with the resume offer). */
export function uiStateForPrepareStatus(status: PrepareStatus): LessonShellUiState {
  switch (status) {
    case "ready":
    case "resume":
    case "placement_deferred": // a served lesson, not a gate card
      return "welcome";
    case "baseline_required":
      return "baseline-required";
    case "missing_brain":
      return "profile-missing";
    case "tutor_unavailable":
    case "content_variant_unavailable":
    case "support_unavailable":
      return "service-unavailable";
    case "subscription_needed":
      return "subscription-needed";
    case "weekly_limit_reached":
      return "weekly-limit-reached";
    case "empty_curriculum":
      return "empty-curriculum";
    case "learner_inactive":
      return "learner-inactive";
  }
}

export type LessonShellEvent =
  | { type: "PREPARE_START" }
  | { type: "PREPARE_OK"; status: PrepareStatus }
  | { type: "START_LESSON" }
  | { type: "RESUME_KEEP_GOING" }
  | { type: "RESUME_START_FRESH" }
  | { type: "ANSWER_SUBMITTED"; clientEventId: string }
  | { type: "NEXT" }
  | { type: "HINT" }
  | { type: "BREAK_REQUESTED" }
  | { type: "RESUME" }
  | { type: "MOVE_DONE" }
  | { type: "MOVE_SKIPPED" }
  | { type: "RECORDING_DONE" }
  | { type: "TYPED_FALLBACK" }
  | { type: "TRANSPORT_LOST" }
  | { type: "TRANSPORT_UP" }
  | { type: "RETRY" }
  | { type: "ONLINE" }
  | { type: "SUMMARY_OK" }
  | { type: "DONE" }
  | { type: "NEXT_LESSON" };

/**
 * Invariant W1: the step counter exists in the DOM only after START_LESSON —
 * welcome shows the roadmap with zero fill and no numerals. These are the
 * post-start states in which the counter renders (doc 02 SC column).
 */
export function stepCounterAllowed(started: boolean, s: LessonShellUiState): boolean {
  if (!started) return false;
  return (
    s === "step" ||
    s === "feedback" ||
    s === "reflection" ||
    s === "speech" ||
    s === "movement" ||
    s === "reconnecting" ||
    s === "error-recoverable"
  );
}

/** Stable ids (doc 09). Mobile testID ≡ web data-testid, string-for-string. */
export const LESSON_IDS = {
  root: "lesson-shell-root", // constant container; carries data-state on web
  rootFor: (s: LessonShellUiState) => `lesson-root-${s}` as const,
  live: "lesson-live",
  start: "lesson-start",
  next: "lesson-next",
  exit: "lesson-exit",
  stepCounter: "lesson-step-counter", // ABSENT until START_LESSON (Invariant W1)
  roadmap: "lesson-roadmap",
  resumeOffer: "lesson-resume-offer",
  resumeKeep: "lesson-resume-keep-going",
  resumeFresh: "lesson-resume-start-fresh",
  supportHint: "lesson-support-hint",
  supportAnotherWay: "lesson-support-another-way",
  supportReadAloud: "lesson-support-read-aloud",
  supportBreak: "lesson-support-break",
  supportAsk: "lesson-support-ask-tutor",
  speakRecord: "lesson-speak-record",
  methodSwitch: "lesson-method-switch",
  methodSheet: "lesson-method-sheet",
  speechUnavailable: "lesson-speech-unavailable",
  moveDone: "lesson-move-done",
  moveSkip: "lesson-move-skip",
  breakResume: "lesson-break-resume",
  reconnectBanner: "lesson-reconnect-banner",
  reconnectRetry: "lesson-reconnect-retry",
  gateBaselineStart: "lesson-gate-baseline-start",
  gateBack: "lesson-gate-back",
  gateRetry: "lesson-gate-retry",
  gateRefresh: "lesson-gate-refresh",
  errorRetry: "lesson-error-retry",
  terminalRestart: "lesson-terminal-restart",
  terminalHome: "lesson-terminal-home",
  completeDone: "lesson-complete-done",
  completeNext: "lesson-complete-next",
  preparingSlow: "lesson-preparing-slow",
} as const;

/**
 * The render-relevant snapshot both platforms' `useLessonSession` hooks expose.
 * Field names follow the web hook (`LessonShellStatus`, `StepPhase`); mobile
 * feeds the identical shape. The derivation below is THE one place the
 * status/phase/kind soup becomes a semantic state — web `data-state` and
 * mobile `testID` may never disagree because they call the same function.
 */
export interface LessonSessionSnapshot {
  status:
    | "loading"
    | "systemState"
    | "resumeOffer"
    | "inStep"
    | "saving"
    | "complete"
    | "completeError"
    | "error";
  /** PrepareLessonResponse gate status when status === "systemState". */
  systemState: Exclude<PrepareStatus, "ready" | "resume"> | null;
  stepKind: string | null;
  phase: "idle" | "right" | "wrong" | "support" | "accepted";
  awaitingNext: boolean;
  onBreak: boolean;
  /** navigator.onLine mirror; transport loss mid-step renders as reconnecting. */
  online: boolean;
  errorCode: "prepare" | "save" | "answer" | null;
  /** Terminal-classified failures (session expiry, schema-invalid script). */
  errorTerminal?: boolean;
}

export function deriveLessonShellUiState(m: LessonSessionSnapshot): LessonShellUiState {
  switch (m.status) {
    case "loading":
      return m.online ? "preparing" : "offline";
    case "systemState":
      return uiStateForPrepareStatus(m.systemState ?? "tutor_unavailable");
    case "resumeOffer":
      return "welcome"; // resume is a welcome variant (lesson-resume-offer mounts inside)
    case "saving":
      return "completing";
    case "complete":
      return "completed";
    case "completeError":
      return "error-recoverable"; // the summary retries with the same client_event_id
    case "error":
      if (m.errorTerminal) return "error-terminal";
      if (!m.online) return "offline";
      // A failed prepare (both transport paths) is the service gate — and an
      // error with no code can only have come from the prepare path, whose
      // retry re-runs prepare. Failed answer/save posts keep the step and
      // retry idempotently.
      return m.errorCode === "answer" || m.errorCode === "save" ? "error-recoverable" : "service-unavailable";
    case "inStep":
      if (m.onBreak) return "paused";
      // A failed answer/save post keeps the step on stage and retries with the
      // same client_event_id — the recoverable error IS an in-step state.
      if (m.errorCode) return "error-recoverable";
      if (m.stepKind === "welcome") return "welcome";
      if (!m.online) return "reconnecting"; // banner over the live step, never a swap
      if (m.awaitingNext || (m.phase !== "idle" && m.phase !== "accepted")) return "feedback";
      if (m.stepKind === "speak") return "speech";
      if (m.stepKind === "move") return "movement";
      if (m.stepKind === "reflect" || m.stepKind === "exit") return "reflection";
      return "step";
  }
}

/**
 * Invariant W1 as observed from a session snapshot: the lesson has started
 * once the learner is past the welcome step (welcome IS step 0 on both
 * platforms — there is no separate started flag in the hooks).
 */
export function lessonStarted(m: LessonSessionSnapshot): boolean {
  if (m.status === "loading" || m.status === "systemState" || m.status === "resumeOffer") return false;
  if (m.status === "inStep") return m.stepKind !== "welcome";
  // saving/complete/completeError/error keep their context: past welcome.
  return true;
}

/**
 * Live-region politeness per state (doc 06: one write-only region per surface).
 * `null` means the state announces through its own content, not the region.
 */
export function announcementRole(
  s: LessonShellUiState,
): "status" | "alert" | "alert-assertive" | null {
  switch (s) {
    case "error-terminal":
      return "alert-assertive";
    case "preparing":
    case "reconnecting":
    case "completing":
    case "offline":
      return "status";
    case "baseline-required":
    case "profile-missing":
    case "service-unavailable":
    case "error-recoverable":
    case "subscription-needed":
    case "weekly-limit-reached":
    case "empty-curriculum":
    case "learner-inactive":
      return "alert";
    case "welcome":
    case "step":
    case "feedback":
    case "reflection":
    case "speech":
    case "movement":
    case "paused":
    case "completed":
      return null;
  }
}
