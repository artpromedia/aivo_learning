/**
 * lessonShellSemantics — the canonical lesson-shell STATE CONTRACT the E2E
 * suite drives (mobile E2E state-contract response, WS1).
 *
 * WHY: run 33433327407's Android shard 3 waited on `"Step 1 of.*"` — copy the
 * MOBILE shell never renders (learner.lesson.stepOf's only consumer is the
 * web LessonShellClient) — and waited for it in the WELCOME state, before
 * lesson-start was ever tapped. Lifecycle assertions must ride stable
 * semantic identifiers, not translated visual copy, so the copy stays free to
 * change without breaking the lifecycle contract.
 *
 * THE CONTRACT: at any instant the stage exposes EXACTLY ONE semantic root,
 * `lesson-shell-<state>`, derived from the shared useLessonSession machine
 * (status × systemState × step.kind × feedback phase × break overlay) in the
 * SAME precedence order TutorStage dispatches its render branches — the root
 * can never disagree with what is on screen. Canonical states:
 *
 *   preparing          the prepare call is in flight
 *   welcome            the welcome card (Get Ready · Why this lesson? ·
 *                      lesson-start available)
 *   active             a non-welcome step is on stage, no feedback pending
 *   feedback           a scored step's verdict is showing (right/wrong/
 *                      support, or the Next CTA is armed)
 *   paused             the break overlay covers the step
 *   resume             the resume-offer card
 *   completing         the durable completion write is in flight
 *   completed          the server-confirmed completion card
 *   baseline-required / missing-brain / empty-curriculum /
 *   subscription-needed / weekly-limit-reached / tutor-unavailable …
 *                      the server prepare gates (systemState), hyphenated
 *   error-<code>       recoverable/terminal errors (prepare|answer|save|
 *                      complete)
 *
 * The ids are INVISIBLE (testID only — no visible test-only content) and are
 * asserted by .maestro/flows/learner-lesson-*.yaml. Unit tests
 * (lesson-shell-semantics.test.ts) prove each machine state emits exactly one
 * root.
 */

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
  /** Session error code when status === "error" (prepare | answer | save). */
  errorCode?: string | null;
}

/** `snake_case`/`camelCase` server states → hyphenated id segments. */
function segment(value: string): string {
  return value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");
}

/**
 * The canonical semantic STATE for a machine snapshot — exactly one, always.
 * Precedence mirrors TutorStage's render dispatch, so the root and the pixels
 * can never disagree.
 */
export function lessonShellSemanticState(s: LessonShellSemanticInput): string {
  switch (s.status) {
    case "loading":
      return "preparing";
    case "error":
      return `error-${segment(s.errorCode || "prepare")}`;
    case "systemState":
      return segment(s.systemState || "unavailable");
    case "resumeOffer":
      return "resume";
    case "saving":
      return "completing";
    case "completeError":
      return "error-complete";
    case "complete":
      return "completed";
    case "inStep": {
      if (s.onBreak) return "paused";
      if (s.stepKind === "welcome") return "welcome";
      const phase = s.phase ?? "idle";
      if (s.awaitingNext || (phase !== "idle" && phase !== "accepted")) return "feedback";
      return "active";
    }
    default:
      // Unreachable by type; fail HONESTLY visible rather than silently green.
      return "unknown";
  }
}

/** The full semantic root id (`lesson-shell-<state>`). */
export function lessonShellSemanticId(s: LessonShellSemanticInput): string {
  return `lesson-shell-${lessonShellSemanticState(s)}`;
}
