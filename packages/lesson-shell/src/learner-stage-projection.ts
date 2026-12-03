import { LearnerSnapshotV1Schema, LearnerStageEnvelopeSchema, LessonRefSchema, SpatialSceneSchema, TextCueSchema, WorkspaceSchema, type SpatialScene, type LearnerStageCapabilities, type LearnerStageEnvelope, type Workspace } from "@aivo/tutor-surface-protocol";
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
const CHOICE_STEP_KINDS: ReadonlySet<string> = new Set(["mcq", "guided", "reflect"]);
const snapshotField = LearnerSnapshotV1Schema.shape;
const cueField = TextCueSchema.shape;
/** What a stage snapshot takes from the step itself, as `projectLearnerStage` serves it. */
interface StagePresentation {
  workspace: Workspace;
  promptText: string;
  /** The modelled utterance's language (B05 speechTarget), for a speak step that names one. */
  speechLocale?: string;
}
/**
 * Builds every snapshot field that comes from the step and checks each with the protocol schema
 * `LearnerStageEnvelopeSchema` applies to it: the step id (`ref.problemId`, `skillId`), the prompt
 * cue's id and text, a speak step's language, and the workspace with its surface id and option
 * labels. Null when the step cannot be staged for these capabilities. `isLearnerStageStep` and
 * `projectLearnerStage` both read this, so the predicate cannot accept a step the projection
 * refuses. A compiled id the protocol refuses (`uf-explain~say`), or learner- or OCR-supplied
 * homework text its plain-text rule refuses ("the data: 2, 4, 6", "3<x"), leaves the step to the
 * lesson shell.
 */
function buildStagePresentation(step: ClientStep, capabilities: LearnerStageCapabilities | null): StagePresentation | null {
  const scene = learnerSpatialScene(step);
  const speech = !scene && isLearnerStageSpeechStep(step, capabilities);
  if (scene && (!capabilities?.spatialWorkspaceV1 || !capabilities.inputKinds.includes("manipulation"))) return null;
  if (!scene && !speech && (step.scene || step.domainTask || step.teaching || step.teachingModel || !CHOICE_STEP_KINDS.has(step.kind) || (step.choices?.length ?? 0) < 2)) return null;
  const promptText = step.prompt || step.id;
  const speechLocale = speech && step.speechTarget?.lang ? step.speechTarget.lang : undefined;
  if (!LessonRefSchema.shape.problemId.safeParse(step.id).success || !snapshotField.skillId.safeParse(step.id).success) return null;
  if (!cueField.id.safeParse(`${step.id}:prompt`).success || !cueField.text.safeParse(promptText).success) return null;
  if (speechLocale !== undefined && !(snapshotField.locale.safeParse(speechLocale).success && cueField.lang.safeParse(speechLocale).success)) return null;
  const surfaceId = `${step.id}:${scene ? "spatial" : speech ? "speech" : "choices"}`;
  const choices = step.choices ?? [];
  const indexes = step.reduced?.length ? step.reduced : choices.map((_, index) => index);
  const workspace: Workspace = speech ? { kind: "speech", surfaceId, audioPolicy: "permitted" } : scene ? { kind: "spatial", surfaceId, sceneId: scene.sceneId, transferKey: scene.sceneId, scene } : {
    kind: "choices", surfaceId,
    options: indexes.filter((index) => index >= 0 && index < choices.length).map((index) => ({ id: `option:${index}`, label: choices[index].t })),
  };
  return WorkspaceSchema.safeParse(workspace).success ? { workspace, promptText, ...(speechLocale === undefined ? {} : { speechLocale }) } : null;
}
/**
 * The web hook asks again on every render with the same step and capabilities objects (both are
 * hook state), so the schema checks run once per step. This relies on steps never being edited in
 * place: a lesson revision replaces the step objects it changes.
 */
const presentations = new WeakMap<ClientStep, { capabilities: LearnerStageCapabilities | null; value: StagePresentation | null }>();
function stagePresentation(step: ClientStep | null | undefined, capabilities?: LearnerStageCapabilities | null): StagePresentation | null {
  if (!step) return null;
  const held = presentations.get(step);
  if (held && held.capabilities === (capabilities ?? null)) return held.value;
  const value = buildStagePresentation(step, capabilities ?? null);
  presentations.set(step, { capabilities: capabilities ?? null, value });
  return value;
}
/**
 * Whether the learner stage, not the lesson shell, presents this step. True exactly when
 * `projectLearnerStage` returns a snapshot for this step and these capabilities, provided the caller
 * passes what the step does not supply: valid capabilities with scoped attempt receipts, renderer
 * version 1, and a valid session id, plan version, position and locale.
 */
export function isLearnerStageStep(step: ClientStep | null | undefined, capabilities?: LearnerStageCapabilities | null): boolean {
  return stagePresentation(step, capabilities) !== null;
}
export function projectLearnerStage(input: {
  sessionId: string; step: ClientStep; planVersion: number; locale: string;
  capabilities: LearnerStageCapabilities; rendererVersion?: number; stepIndex?: number;
}): LearnerStageEnvelope {
  const unsupported = { kind: "unsupported", reason: "capability", compatibleFallback: "lesson-shell" } as const;
  if (input.rendererVersion !== undefined && input.rendererVersion !== 1) return { ...unsupported, reason: "renderer" };
  if (!input.capabilities.scopedAttemptReceipts) return { ...unsupported, reason: "receipt" };
  const presentation = stagePresentation(input.step, input.capabilities);
  if (!presentation) return unsupported;
  // The modelled utterance's language governs voice and capture (B05 speechTarget); the server scores it.
  const locale = presentation.speechLocale ?? input.locale;
  const value: LearnerStageEnvelope = {
    kind: "snapshot", capabilities: input.capabilities,
    snapshot: {
      version: 1, ref: { sessionId: input.sessionId, problemId: input.step.id, revision: input.planVersion }, position: input.stepIndex ?? 0,
      skillId: input.step.id, locale,
      prompt: [{ id: `${input.step.id}:prompt`, text: presentation.promptText, lang: locale }],
      workspace: presentation.workspace, allowedActions: ["submit", "help", "replay", "break", "exit"],
    },
  };
  const parsed = LearnerStageEnvelopeSchema.safeParse(value);
  return parsed.success ? parsed.data : unsupported;
}
