/**
 * Pure, zero-dependency model for lesson regulation supports (AG2-3 / SE-17):
 * - First-then strip (`first_then`)
 * - Non-pressuring visual timer (`visual_timer`)
 *
 * Kept React-free and DOM-free so React Native can import
 * `@aivo/learner-ui/regulation-supports` without pulling web React into the
 * native bundle.
 *
 * Both supports are STRICTLY opt-in from the learner's projected profile
 * (Devin's DV2-4 shell projection on `renderProfile` / `support_context`).
 * Neither support ever renders when absent, and the visual timer NEVER fails,
 * locks, or penalizes a step when elapsed time passes a planned duration.
 */

export interface RegulationSupportSource {
  /** Projected regulation support tokens from DV2-4 (e.g. `["first_then", "visual_timer"]`). */
  regulationSupports?: readonly string[] | null;
  /** Optional direct boolean projection for first-then strip. */
  firstThen?: boolean | null;
  /** Optional direct boolean projection for visual timer. */
  visualTimer?: boolean | null;
  /** Existing RenderProfile learner-facing support chips (checked only for explicit tokens). */
  supports?: readonly string[] | null;
}

export interface ResolvedRegulationSupports {
  showFirstThen: boolean;
  showVisualTimer: boolean;
}

const FIRST_THEN_TOKENS = new Set([
  "first_then",
  "first-then",
  "first then",
  "first/then",
  "firstthen",
  "first-then board",
  "first–then board",
  "first then board",
  "first-then strip",
  "first then strip",
]);

const VISUAL_TIMER_TOKENS = new Set([
  "visual_timer",
  "visual-timer",
  "visual timer",
  "visualtimer",
  "time timer",
  "a visual timer",
]);

function normalizeSupportToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Decide whether the lesson shell should show the first-then strip and/or the
 * non-pressuring visual timer. Off by default unless explicitly requested by
 * the learner's profile / DV2-4 shell projection.
 */
export function resolveRegulationSupports(
  source?: RegulationSupportSource | null,
): ResolvedRegulationSupports {
  if (!source) {
    return { showFirstThen: false, showVisualTimer: false };
  }

  let showFirstThen = source.firstThen === true;
  let showVisualTimer = source.visualTimer === true;

  const lists: Array<readonly string[] | null | undefined> = [
    source.regulationSupports,
    source.supports,
  ];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item !== "string") continue;
      const norm = normalizeSupportToken(item);
      if (FIRST_THEN_TOKENS.has(norm)) showFirstThen = true;
      if (VISUAL_TIMER_TOKENS.has(norm)) showVisualTimer = true;
    }
  }

  // Respect explicit boolean opt-out if a direct flag is explicitly `false`.
  if (source.firstThen === false) showFirstThen = false;
  if (source.visualTimer === false) showVisualTimer = false;

  return { showFirstThen, showVisualTimer };
}

export interface FirstThenCopy {
  first: string;
  then: string;
}

export const KNOWN_LESSON_STAGES = new Set([
  "ready",
  "learn",
  "guided",
  "practice",
  "show",
  "reflect",
]);

/**
 * Safely validate a step's `stage` token against the known lesson stages before
 * looking up a message key (`stages.<stage>`), protecting cached or legacy
 * lessons whose steps may omit `stage`.
 */
export function normalizeLessonStage(stage: unknown): string | null {
  return typeof stage === "string" && KNOWN_LESSON_STAGES.has(stage) ? stage : null;
}

/**
 * Find the next subsequent step whose valid `stage` differs from the current
 * step's stage, so consecutive steps in the same stage do not display
 * identical First and Then words.
 */
export function findNextDistinctStage(
  steps: ReadonlyArray<{ stage?: unknown }>,
  currentIndex: number,
  currentStage: string | null,
): string | null {
  for (let i = currentIndex + 1; i < steps.length; i += 1) {
    const candidate = normalizeLessonStage(steps[i]?.stage);
    if (candidate && candidate !== currentStage) {
      return candidate;
    }
  }
  return null;
}

/**
 * Derive calm "First / Then" labels for the current lesson step.
 * Never displays the exact same word for both First and Then.
 */
export function deriveFirstThenCopy(args: {
  currentLabel: string;
  nextLabel?: string | null;
  fallbackFirstLabel?: string;
  fallbackThenLabel: string;
}): FirstThenCopy {
  const trimmedFallbackThen = args.fallbackThenLabel.trim() || "Finish and celebrate";
  const trimmedFallbackFirst = args.fallbackFirstLabel?.trim() || "This step";
  const safeFirstFallback =
    trimmedFallbackFirst.toLowerCase() !== trimmedFallbackThen.toLowerCase()
      ? trimmedFallbackFirst
      : "This step";
  const first = args.currentLabel.trim() || safeFirstFallback;
  const candidateThen = args.nextLabel?.trim() || "";
  const then =
    candidateThen && candidateThen.toLowerCase() !== first.toLowerCase()
      ? candidateThen
      : trimmedFallbackThen.toLowerCase() !== first.toLowerCase()
        ? trimmedFallbackThen
        : "All done";
  return { first, then };
}

export type VisualTimerMode = "elapsed" | "remaining";

export interface VisualTimerDisplayState {
  mode: VisualTimerMode;
  displaySeconds: number;
  clockText: string;
  /** 0..1 fill ratio when `plannedSeconds` is provided; `null` for open-ended elapsed mode. */
  progressRatio: number | null;
  /** True when elapsed time has reached or passed `plannedSeconds` (calm note only; never fails). */
  overPlanned: boolean;
}

export function formatClockSeconds(totalSeconds: number): string {
  const clamped = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

/**
 * Compute calm visual timer state.
 * - `"elapsed"` shows time spent (`0:00`, `0:01`, ...).
 * - `"remaining"` (when `plannedSeconds > 0`) gently counts down to `0:00` and
 *   stays at `0:00` with `overPlanned: true` — it NEVER fails or locks the step.
 */
export function computeVisualTimerState(args: {
  elapsedSeconds: number;
  plannedSeconds?: number | null;
  mode: VisualTimerMode;
}): VisualTimerDisplayState {
  const elapsed = Number.isFinite(args.elapsedSeconds)
    ? Math.max(0, Math.floor(args.elapsedSeconds))
    : 0;
  const planned =
    typeof args.plannedSeconds === "number" &&
    Number.isFinite(args.plannedSeconds) &&
    args.plannedSeconds > 0
      ? Math.floor(args.plannedSeconds)
      : null;

  const effectiveMode: VisualTimerMode =
    args.mode === "remaining" && planned !== null ? "remaining" : "elapsed";

  const overPlanned = planned !== null && elapsed >= planned;
  const displaySeconds =
    effectiveMode === "remaining" && planned !== null
      ? Math.max(0, planned - elapsed)
      : elapsed;

  const progressRatio =
    planned !== null
      ? effectiveMode === "remaining"
        ? Math.max(0, Math.min(1, (planned - elapsed) / planned))
        : Math.max(0, Math.min(1, elapsed / planned))
      : null;

  return {
    mode: effectiveMode,
    displaySeconds,
    clockText: formatClockSeconds(displaySeconds),
    progressRatio,
    overPlanned,
  };
}

export interface RegulationSupportLabels {
  stripLabel: string;
  first: string;
  then: string;
  thenFinish: string;
  timerLabel: string;
  elapsedLabel: string;
  remainingLabel: string;
  noRushNote: string;
  switchToRemaining: string;
  switchToElapsed: string;
}

export const DEFAULT_REGULATION_SUPPORT_LABELS: RegulationSupportLabels = {
  stripLabel: "First, then",
  first: "First",
  then: "Then",
  thenFinish: "Finish and celebrate",
  timerLabel: "Visual timer",
  elapsedLabel: "Time on this step",
  remainingLabel: "Time left",
  noRushNote: "Take your time. This step stays open.",
  switchToRemaining: "Show time left",
  switchToElapsed: "Show time spent",
};
