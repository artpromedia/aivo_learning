import type { LearnerSurfaceSpec, TutorSurfaceCommand } from "./types.js";

/**
 * Scratch pad command builder. The tutor requests a scratch pad activity by
 * mode + template from the shared @aivo/scratch-pad registries (carried in
 * commandPayload — additive, so legacy `background`-only consumers keep
 * working). Recognition policy defaults to "assistive": recognition may help
 * the tutor, but a low-confidence read can never mark the learner wrong.
 */
export interface ScratchpadCommandInput {
  id: string;
  surfaceId: string;
  reason: string;
  prompt: string;
  altText: string;
  background?: "blank" | "grid" | "lined" | "dot";
  /** Scratch pad mode from the shared registry (e.g. "math_grid"). */
  scratchPadMode?: string;
  /** Template from the shared registry (e.g. "number_practice"). */
  scratchPadTemplate?: string;
  /** none | assistive | scored | human_review */
  recognitionPolicy?: string;
  /** Evidence the tutor expects to see (plain text, shown to reviewers). */
  expectedEvidence?: string[];
  /** high | moderate | light | independent */
  supportLevel?: string;
  skillId?: string;
  targetStandard?: string;
  maxTimeSeconds?: number;
  expectedLearnerAction?: string;
  profileAdaptationRationale?: string;
}

export function buildScratchpadCommand(input: ScratchpadCommandInput): TutorSurfaceCommand {
  const surface: LearnerSurfaceSpec = {
    id: input.surfaceId,
    type: "scratchpad",
    prompt: input.prompt,
    accessibility: {
      altText: input.altText,
      reduceMotionSafe: true,
      keyboardAlternative: true,
    },
    scratchpad: { enabled: true },
    capture: {
      inkStrokes: true,
      captureInk: true,
      ...(input.scratchPadMode ? { scratchPadMode: input.scratchPadMode } : {}),
      ...(input.scratchPadTemplate ? { scratchPadTemplate: input.scratchPadTemplate } : {}),
    },
  };
  return {
    id: input.id,
    commandType: "open_scratchpad",
    surfaceId: input.surfaceId,
    reason: input.reason,
    expectedLearnerAction: input.expectedLearnerAction ?? "show_work",
    profileAdaptationRationale: input.profileAdaptationRationale,
    surface,
    commandPayload: {
      background: input.background ?? "grid",
      ...(input.scratchPadMode ? { scratchPadMode: input.scratchPadMode } : {}),
      ...(input.scratchPadTemplate ? { scratchPadTemplate: input.scratchPadTemplate } : {}),
      recognitionPolicy: input.recognitionPolicy ?? "assistive",
      ...(input.expectedEvidence?.length ? { expectedEvidence: input.expectedEvidence } : {}),
      ...(input.supportLevel ? { supportLevel: input.supportLevel } : {}),
      ...(input.skillId ? { skillId: input.skillId } : {}),
      ...(input.targetStandard ? { targetStandard: input.targetStandard } : {}),
      ...(input.maxTimeSeconds ? { maxTimeSeconds: input.maxTimeSeconds } : {}),
    },
  };
}
