import { LearnerStageEnvelopeSchema, LessonRefSchema, SpatialSceneSchema, type SpatialScene, type LearnerStageCapabilities, type LearnerStageEnvelope, type Workspace } from "@aivo/tutor-surface-protocol";
import type { ClientStep } from "./types.js";

export const LEARNER_STAGE_CAPABILITIES: LearnerStageCapabilities = {
  version: 1, rendererVersions: [1], inputKinds: ["selection", "text", "voice-ref"],
  responseModes: ["tap", "type", "voice", "aac", "switch", "partner", "look"],
  scopedAttemptReceipts: true, scopedCompletionReceipts: false,
};
export const LEARNER_SPATIAL_TASK_SCHEMA = "learner-spatial@v1";
/** Served content only. No generated task, answer key or inferred representation. */
export function learnerSpatialScene(step: ClientStep | null | undefined): SpatialScene | null {
  if (step?.domainTask?.schema !== LEARNER_SPATIAL_TASK_SCHEMA) return null;
  const scene = SpatialSceneSchema.safeParse(step.domainTask.payload.scene);
  return scene.success ? scene.data : null;
}
/** A plain speak step is served as a stage speech surface only to a client that declares voice-ref receipts. */
export function isLearnerStageSpeechStep(step: ClientStep | null | undefined, capabilities?: LearnerStageCapabilities | null): boolean {
  if (!step || step.kind !== "speak" || step.scene || step.domainTask || step.teaching || step.teachingModel) return false;
  return !!capabilities?.inputKinds.includes("voice-ref") && !!step.prompt?.trim();
}
type StageSurface = "spatial" | "speech" | "choices";
const stageId = LessonRefSchema.shape.problemId;
/**
 * The snapshot names the step from its id: `ref.problemId` and `skillId` are the id itself, the
 * prompt cue is `<id>:prompt` and the workspace is `<id>:<surface>`. A compiled id the protocol
 * refuses, such as `uf-explain~say`, can never be staged, so the lesson shell keeps the step.
 */
function stageAddressable(stepId: string, surface: StageSurface): boolean {
  return [stepId, `${stepId}:prompt`, `${stepId}:${surface}`].every((id) => stageId.safeParse(id).success);
}
export function isLearnerStageStep(step: ClientStep | null | undefined, capabilities?: LearnerStageCapabilities | null): boolean {
  if (!step) return false;
  if (learnerSpatialScene(step)) return stageAddressable(step.id, "spatial");
  if (isLearnerStageSpeechStep(step, capabilities)) return stageAddressable(step.id, "speech");
  if (step.scene || step.domainTask || step.teaching || step.teachingModel) return false;
  return ["mcq", "guided", "reflect"].includes(step.kind) && (step.choices?.length ?? 0) >= 2 && stageAddressable(step.id, "choices");
}
export function projectLearnerStage(input: {
  sessionId: string; step: ClientStep; planVersion: number; locale: string;
  capabilities: LearnerStageCapabilities; rendererVersion?: number; stepIndex?: number;
}): LearnerStageEnvelope {
  const unsupported = { kind: "unsupported", reason: "capability", compatibleFallback: "lesson-shell" } as const;
  if (input.rendererVersion !== undefined && input.rendererVersion !== 1) return { ...unsupported, reason: "renderer" };
  if (!input.capabilities.scopedAttemptReceipts) return { ...unsupported, reason: "receipt" };
  if (!isLearnerStageStep(input.step, input.capabilities)) return unsupported;
  const speech = isLearnerStageSpeechStep(input.step, input.capabilities);
  const scene = learnerSpatialScene(input.step);
  if (scene && (!input.capabilities.spatialWorkspaceV1 || !input.capabilities.inputKinds.includes("manipulation"))) return unsupported;
  const surfaceId = `${input.step.id}:${scene ? "spatial" : speech ? "speech" : "choices"}`;
  const indexes = input.step.reduced?.length ? input.step.reduced : (input.step.choices ?? []).map((_, index) => index);
  // The modelled utterance's language governs voice and capture (B05 speechTarget); the server scores it.
  const locale = speech && input.step.speechTarget?.lang ? input.step.speechTarget.lang : input.locale;
  const workspace: Workspace = speech ? { kind: "speech", surfaceId, audioPolicy: "permitted" } : scene ? { kind: "spatial", surfaceId, sceneId: scene.sceneId, transferKey: scene.sceneId, scene } : {
    kind: "choices", surfaceId,
    options: indexes.filter((index) => index >= 0 && index < input.step.choices!.length).map((index) => ({ id: `option:${index}`, label: input.step.choices![index].t })),
  };
  const value: LearnerStageEnvelope = {
    kind: "snapshot", capabilities: input.capabilities,
    snapshot: {
      version: 1, ref: { sessionId: input.sessionId, problemId: input.step.id, revision: input.planVersion }, position: input.stepIndex ?? 0,
      skillId: input.step.id, locale,
      prompt: [{ id: `${input.step.id}:prompt`, text: input.step.prompt || input.step.id, lang: locale }],
      workspace, allowedActions: ["submit", "help", "replay", "break", "exit"],
    },
  };
  const parsed = LearnerStageEnvelopeSchema.safeParse(value);
  return parsed.success ? parsed.data : unsupported;
}
