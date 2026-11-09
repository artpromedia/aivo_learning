/**
 * Learner adaptation resolver.
 *
 * Maps the learner's profile slice to render-ready canvas adaptations.
 * Subscription plan is deliberately NOT an input: if a learner can access a
 * subject/tutor at all, the scratch pad personalizes identically on Free,
 * Pro, Premium, and Enterprise.
 */
import type {
  ScratchPadAdaptation,
  ScratchPadGuideLevel,
  ScratchPadLearnerProfile,
  ScratchPadModeDefinition,
  ScratchPadTemplateDefinition,
  ScratchPadToolId,
} from "./types.js";

export const DEFAULT_AUTOSAVE_INTERVAL_MS = 4000;

/** Tools kept when the profile asks for a reduced toolbar. */
const ESSENTIAL_TOOLS: ScratchPadToolId[] = ["pencil", "eraser", "undo", "redo"];

const RTL_LOCALES = new Set(["ar", "he", "fa", "ur"]);

function guideLevelForSupport(profile: ScratchPadLearnerProfile): ScratchPadGuideLevel {
  if (profile.guideLevel) return profile.guideLevel;
  switch (profile.motorSupportLevel) {
    case "high":
      return "model_and_trace";
    case "moderate":
      return "trace";
    case "light":
      return "dotted";
    default:
      return profile.ageTier === "K_2" ? "start_dot_only" : "freeform";
  }
}

export function resolveAdaptation(
  profile: ScratchPadLearnerProfile,
  mode: ScratchPadModeDefinition,
  template: ScratchPadTemplateDefinition,
): ScratchPadAdaptation {
  const youngLearner = profile.ageTier === "K_2";
  const highSupport =
    profile.motorSupportLevel === "high" || profile.motorSupportLevel === "moderate";

  // Larger canvas scale + glyphs for young learners and high motor support.
  const canvasScale = youngLearner || highSupport ? 1.25 : 1;
  const glyphScale = youngLearner ? 1.5 : highSupport ? 1.25 : 1;

  const baseSpacing = template.guideSpacing ?? 48;
  const lineSpacing = Math.round(baseSpacing * (youngLearner ? 1.5 : highSupport ? 1.25 : 1));

  const guideLevel = mode.handwritingPractice ? guideLevelForSupport(profile) : "freeform";

  const visibleTools = profile.fewerTools
    ? mode.tools.filter((t) => ESSENTIAL_TOOLS.includes(t) || t === "clear")
    : mode.tools.filter((t) => template.allowedTools.includes(t));

  const locale = (profile.locale ?? "en").toLowerCase().split(/[-_]/)[0];

  return {
    canvasScale,
    lineSpacing,
    guideThickness: highSupport || youngLearner ? 3 : 2,
    glyphScale,
    gridSize: Math.round((template.guideSpacing ?? 32) * (youngLearner ? 1.5 : 1)),
    strokeWidth: youngLearner || highSupport ? 6 : 4,
    highContrast: profile.highContrast ?? false,
    reducedMotion: profile.reducedMotion ?? false,
    leftHandedLayout: profile.dominantHand === "left",
    palmRejection: profile.preferredInput === "pen" || highSupport,
    touchTargetPx: profile.largerTargets || youngLearner ? 56 : 44,
    visibleTools: visibleTools.length > 0 ? visibleTools : [...ESSENTIAL_TOOLS],
    guideLevel,
    showStartDot: guideLevel !== "freeform",
    showDirectionArrows: guideLevel === "model_and_trace" || guideLevel === "trace",
    stepByStep: highSupport || profile.simplifiedPrompts === true,
    audioInstructions: profile.audioInstructions ?? youngLearner,
    simplifiedPrompt: profile.simplifiedPrompts ?? false,
    breakReminderMinutes: profile.breakRemindersMinutes ?? null,
    maxTaskSeconds: profile.extendedTime ? null : null,
    autosaveIntervalMs: DEFAULT_AUTOSAVE_INTERVAL_MS,
    alternatives: mode.accessibilityAlternatives,
    rtl: RTL_LOCALES.has(locale),
  };
}

/**
 * Extended-time policy: a learner with extendedTime never gets a hard cap;
 * otherwise the tutor-requested cap applies with a floor so no task is
 * impossibly short.
 */
export function resolveTaskTimeLimit(
  profile: ScratchPadLearnerProfile,
  requestedMaxSeconds: number | undefined,
): number | null {
  if (!requestedMaxSeconds) return null;
  if (profile.extendedTime) return null;
  return Math.max(60, requestedMaxSeconds);
}
