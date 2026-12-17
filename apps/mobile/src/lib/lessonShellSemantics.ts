/**
 * lessonShellSemantics — the mobile face of the shared lesson-shell state
 * contract (design/e2e-state-contracts docs 02 + 09; mobile E2E WS1).
 *
 * WHY: run 33433327407's Android shard 3 waited on `"Step 1 of.*"` — copy the
 * MOBILE shell never renders — and waited for it in the WELCOME state, before
 * lesson-start was ever tapped. Lifecycle assertions must ride stable
 * semantic identifiers, not translated visual copy.
 *
 * THE CONTRACT is @aivo/ui-state-contracts (`deriveLessonShellUiState`) — the
 * SAME derivation the web LessonShellClient mounts as `data-state`; mobile
 * `testID` ≡ web `data-testid`, string-for-string. This module is that
 * derivation's dependency-free twin: the mobile app consumes workspace
 * packages by babel/metro alias only (no bare npm deps), and the node-runner
 * unit battery resolves no aliases — so, exactly like RecoveryCard's
 * recovery-kind-parity contract, the logic lives here WITHOUT imports and
 * `lesson-shell-semantics.test.ts` proves it byte-identical to the package
 * over the ENTIRE input space. Editing one side without the other fails CI.
 *
 * At any instant the stage exposes EXACTLY ONE state root,
 * `lesson-root-<state>`, inside the constant `lesson-shell-root` container.
 * Canonical states (doc 02): preparing · welcome (the resume offer is a
 * welcome variant carrying lesson-resume-offer) · step · feedback ·
 * reflection · speech · movement · paused · reconnecting · completing ·
 * completed · the prepare gates (baseline-required, profile-missing,
 * service-unavailable, offline, subscription-needed, weekly-limit-reached,
 * empty-curriculum, learner-inactive) · error-recoverable · error-terminal.
 *
 * The ids are INVISIBLE (testID only — no visible test-only content) and are
 * asserted by .maestro/flows/learner-lesson-*.yaml.
 */

export type LessonShellUiState =
  | "preparing"
  | "welcome"
  | "step"
  | "feedback"
  | "reflection"
  | "speech"
  | "movement"
  | "paused"
  | "reconnecting"
  | "completing"
  | "completed"
  | "baseline-required"
  | "profile-missing"
  | "service-unavailable"
  | "offline"
  | "error-recoverable"
  | "error-terminal"
  | "subscription-needed"
  | "weekly-limit-reached"
  | "empty-curriculum"
  | "learner-inactive";

/** The inputs the derivation reads — a projection of useLessonSession. */
export interface LessonShellSemanticInput {
  status:
    | "loading"
    | "systemState"
    | "resumeOffer"
    | "inStep"
    | "saving"
    | "complete"
    | "completeError"
    | "error";
  /** Server prepare gate (PrepareLessonResponse.status) when status === "systemState". */
  systemState?: string | null;
  /** Current step kind when status === "inStep". */
  stepKind?: string | null;
  /** Per-step feedback phase (idle | right | wrong | support | accepted). */
  phase?: string | null;
  /** The scored step's Next CTA is armed — feedback is on screen. */
  awaitingNext?: boolean;
  /** The break overlay covers the step. */
  onBreak?: boolean;
  /** The shared hook's navigator.onLine mirror (loss mid-step ⇒ reconnecting). */
  online?: boolean;
  /** Session error code when status === "error" (prepare | answer | save). */
  errorCode?: string | null;
}

/** prepare.status → gate state (doc 02 mapping — parity-pinned to the package). */
function gateState(status: string): LessonShellUiState {
  switch (status) {
    case "baseline_required":
      return "baseline-required";
    case "missing_brain":
      return "profile-missing";
    case "subscription_needed":
      return "subscription-needed";
    case "weekly_limit_reached":
      return "weekly-limit-reached";
    case "empty_curriculum":
      return "empty-curriculum";
    case "learner_inactive":
      return "learner-inactive";
    case "tutor_unavailable":
    case "content_variant_unavailable":
    case "support_unavailable":
    default:
      return "service-unavailable";
  }
}

/**
 * The canonical semantic STATE for a machine snapshot — exactly one, always,
 * and the same one the web shell stamps as `data-state`.
 */
export function lessonShellSemanticState(s: LessonShellSemanticInput): LessonShellUiState {
  const online = s.online ?? true;
  switch (s.status) {
    case "loading":
      return online ? "preparing" : "offline";
    case "systemState":
      return gateState(s.systemState || "tutor_unavailable");
    case "resumeOffer":
      return "welcome"; // the resume offer is a welcome variant (lesson-resume-offer)
    case "saving":
      return "completing";
    case "complete":
      return "completed";
    case "completeError":
      return "error-recoverable"; // the summary retries with the same client_event_id
    case "error":
      if (!online) return "offline";
      return (s.errorCode || "prepare") === "prepare" ? "service-unavailable" : "error-recoverable";
    case "inStep": {
      if (s.onBreak) return "paused";
      if (s.errorCode) return "error-recoverable"; // failed post keeps the step + retries idempotently
      if (s.stepKind === "welcome") return "welcome";
      if (!online) return "reconnecting"; // banner over the live step, never a swap
      const phase = s.phase ?? "idle";
      if (s.awaitingNext || (phase !== "idle" && phase !== "accepted")) return "feedback";
      if (s.stepKind === "speak") return "speech";
      if (s.stepKind === "move") return "movement";
      if (s.stepKind === "reflect" || s.stepKind === "exit") return "reflection";
      return "step";
    }
    default:
      // Unreachable by type; fail HONESTLY visible rather than silently green.
      return "error-terminal";
  }
}

/** The full state-root id (`lesson-root-<state>`, doc 09). */
export function lessonShellSemanticId(s: LessonShellSemanticInput): string {
  return `lesson-root-${lessonShellSemanticState(s)}`;
}

/**
 * Invariant W1: the step/stage counter may exist in the DOM only after
 * START_LESSON (welcome IS step 0), and only in the in-context states.
 */
export function lessonShellCounterAllowed(s: LessonShellSemanticInput): boolean {
  const started =
    s.status === "loading" || s.status === "systemState" || s.status === "resumeOffer"
      ? false
      : s.status !== "inStep" || s.stepKind !== "welcome";
  if (!started) return false;
  const state = lessonShellSemanticState(s);
  return (
    state === "step" ||
    state === "feedback" ||
    state === "reflection" ||
    state === "speech" ||
    state === "movement" ||
    state === "reconnecting" ||
    state === "error-recoverable"
  );
}

/**
 * Whether the current step owns its own submission surface (`StepActivity` via
 * `session.answer`) rather than delegating to `LearnerStageWorkspace` /
 * `stagePresentation.submit()`. When true, the shell's feedback banner and
 * `lesson-next` advance control MUST render even when `stagePresentation` is
 * eligible — otherwise a generated `studioTask` or `activity` step enters
 * `lesson-root-feedback` with `stage-submit` permanently disabled and no way
 * to advance (Mobile E2E run 49981263730).
 */
export function stepUsesShellFeedbackAndNext(
  stagePresentationEligible: boolean,
  step: { subjectResponseKind?: unknown; studioTask?: unknown; activity?: unknown } | null | undefined,
): boolean {
  if (!stagePresentationEligible) return true;
  return Boolean(step?.subjectResponseKind || step?.studioTask || step?.activity);
}
