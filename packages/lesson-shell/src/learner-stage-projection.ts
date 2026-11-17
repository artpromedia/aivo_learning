import { LearnerStageEnvelopeSchema, SpatialSceneSchema, type SpatialScene, type LearnerStageCapabilities, type LearnerStageEnvelope, type Workspace } from "@aivo/tutor-surface-protocol";
import type { ClientStep } from "./types.js";

export const LEARNER_STAGE_CAPABILITIES: LearnerStageCapabilities = {
  version: 1, rendererVersions: [1], inputKinds: ["selection", "text"],
  responseModes: ["tap", "type", "aac", "switch", "partner", "look"],
  scopedAttemptReceipts: true, scopedCompletionReceipts: false,
};
export const LEARNER_SPATIAL_TASK_SCHEMA = "learner-spatial@v1";
/** Served content only. No generated task, answer key or inferred representation. */
export function learnerSpatialScene(step: ClientStep | null | undefined): SpatialScene | null {
  if (step?.domainTask?.schema !== LEARNER_SPATIAL_TASK_SCHEMA) return null;
  const scene = SpatialSceneSchema.safeParse(step.domainTask.payload.scene);
  return scene.success ? scene.data : null;
}
export function isLearnerStageStep(step: ClientStep | null | undefined): boolean {
  if (learnerSpatialScene(step)) return true;
  if (!step || step.scene || step.domainTask || step.teaching || step.teachingModel) return false;
  return ["mcq", "guided", "reflect"].includes(step.kind) && (step.choices?.length ?? 0) >= 2;
}
export function projectLearnerStage(input: {
  sessionId: string; step: ClientStep; planVersion: number; locale: string;
  capabilities: LearnerStageCapabilities; rendererVersion?: number; stepIndex?: number;
}): LearnerStageEnvelope {
  const unsupported = { kind: "unsupported", reason: "capability", compatibleFallback: "lesson-shell" } as const;
  if (input.rendererVersion !== undefined && input.rendererVersion !== 1) return { ...unsupported, reason: "renderer" };
  if (!input.capabilities.scopedAttemptReceipts) return { ...unsupported, reason: "receipt" };
  if (!isLearnerStageStep(input.step)) return unsupported;
  const scene = learnerSpatialScene(input.step);
  if (scene && (!input.capabilities.spatialWorkspaceV1 || !input.capabilities.inputKinds.includes("manipulation"))) return unsupported;
  const surfaceId = `${input.step.id}:${scene ? "spatial" : "choices"}`;
  const indexes = input.step.reduced?.length ? input.step.reduced : (input.step.choices ?? []).map((_, index) => index);
  const workspace: Workspace = scene ? { kind: "spatial", surfaceId, sceneId: scene.sceneId, transferKey: scene.sceneId, scene } : {
    kind: "choices", surfaceId,
    options: indexes.filter((index) => index >= 0 && index < input.step.choices!.length).map((index) => ({ id: `option:${index}`, label: input.step.choices![index].t })),
  };
  const value: LearnerStageEnvelope = {
    kind: "snapshot", capabilities: input.capabilities,
    snapshot: {
      version: 1, ref: { sessionId: input.sessionId, problemId: input.step.id, revision: input.planVersion }, position: input.stepIndex ?? 0,
      skillId: input.step.id, locale: input.locale,
      prompt: [{ id: `${input.step.id}:prompt`, text: input.step.prompt || input.step.id, lang: input.locale }],
      workspace, allowedActions: ["submit", "help", "replay", "break", "exit"],
    },
  };
  const parsed = LearnerStageEnvelopeSchema.safeParse(value);
  return parsed.success ? parsed.data : unsupported;
}
