import { fitStageScale, STAGE_WIDTH, STAGE_HEIGHT } from "@aivo/stage-engine/geometry";
import { speechAlternativeEvidence } from "./speech-alternatives.js";
import { SpatialMoveSchema, type SpatialMove, type SpatialScene, type SemanticOperation, type WorkspaceDraft, type Workspace, type AttemptEvidence } from "@aivo/tutor-surface-protocol";
import type { StageIdentity } from "./events.js";
export type { SpatialMove, SpatialScene };
export const SPATIAL_MOTION = { dragThreshold: 8, magnet: 16, pressMs: 90, releaseMaxMs: 220, representationMs: 180, stiffness: 320, damping: 32, mass: 1, easing: "cubic-bezier(.2,.8,.2,1)" } as const;
/** Damped spring remainder; both renderers use the same constants and 220ms cutoff. */
export function releaseSpringRemainder(milliseconds: number): number {
  if (milliseconds >= SPATIAL_MOTION.releaseMaxMs) return 0;
  const seconds = Math.max(0, milliseconds) / 1000;
  const decay = SPATIAL_MOTION.damping / (2 * SPATIAL_MOTION.mass);
  const frequency = Math.sqrt(SPATIAL_MOTION.stiffness / SPATIAL_MOTION.mass - decay * decay);
  return Math.exp(-decay * seconds) * (Math.cos(frequency * seconds) + decay / frequency * Math.sin(frequency * seconds));
}
export interface ContentBounds { left: number; top: number; width: number; height: number }
export function contentTransform(bounds: ContentBounds): ContentBounds {
  const scale = fitStageScale(bounds.width, bounds.height);
  const width = STAGE_WIDTH * scale, height = STAGE_HEIGHT * scale;
  return { left: bounds.left + (bounds.width - width) / 2, top: bounds.top + (bounds.height - height) / 2, width, height };
}
export function normalizedPoint(x: number, y: number, bounds: ContentBounds) {
  return { x: Math.max(0, Math.min(1, (x - bounds.left) / Math.max(1, bounds.width))), y: Math.max(0, Math.min(1, (y - bounds.top) / Math.max(1, bounds.height))) };
}
export function dragActivated(start: { x: number; y: number }, end: { x: number; y: number }) { return Math.hypot(end.x - start.x, end.y - start.y) >= SPATIAL_MOTION.dragThreshold; }
export function eligibleTarget(scene: SpatialScene, objectId: string, targetId: string) {
  const object = scene.objects.find((o) => o.id === objectId), target = scene.targets.find((t) => t.id === targetId);
  if (!object || !target || object.targetClass !== target.targetClass) return false;
  if (object.fraction && target.fraction && object.fraction.numerator * target.fraction.denominator !== target.fraction.numerator * object.fraction.denominator) return false;
  // A place-value trade is an explicit equivalent bundle, not a changed quantity.
  return !object.placeValue || !target.placeValue || object.placeValue === target.placeValue;
}
export function snapTarget(scene: SpatialScene, objectId: string, point: { x: number; y: number }, bounds: ContentBounds): SpatialScene["targets"][number] | null {
  let best: { target: SpatialScene["targets"][number]; distance: number } | null = null;
  for (const target of scene.targets) {
    if (!eligibleTarget(scene, objectId, target.id)) continue;
    let gap = Infinity;
    for (const other of scene.targets) {
      if (other.id === target.id) continue;
      const dx = Math.max(0, target.x - other.x - other.width, other.x - target.x - target.width) * bounds.width;
      const dy = Math.max(0, target.y - other.y - other.height, other.y - target.y - target.height) * bounds.height;
      gap = Math.min(gap, Math.hypot(dx, dy));
    }
    const margin = Math.min(SPATIAL_MOTION.magnet, gap / 2);
    const dx = Math.max(target.x - point.x, 0, point.x - target.x - target.width) * bounds.width;
    const dy = Math.max(target.y - point.y, 0, point.y - target.y - target.height) * bounds.height;
    const distance = Math.hypot(dx, dy);
    if (distance <= margin && (!best || distance < best.distance)) best = { target, distance };
  }
  return best?.target ?? null; // declaration order resolves exact ties
}
export function semanticMove(scene: SpatialScene, stage: StageIdentity, active: StageIdentity, move: SpatialMove, operations: readonly SemanticOperation[]): readonly SemanticOperation[] | null {
  const parsed = SpatialMoveSchema.safeParse(move);
  if (!parsed.success || stage.sessionId !== active.sessionId || stage.problemId !== active.problemId || stage.revision !== active.revision || !eligibleTarget(scene, move.objectId, move.targetId)) return null;
  if (operations.some((op) => op.kind === "place" && op.operationId === move.operationId)) return operations;
  if (operations.length >= 256) return null;
  return [...operations, { kind: "place", objectId: move.objectId, targetId: move.targetId, operationId: move.operationId }];
}
/** Replay supports sequence swaps, preserving all objects and stable source names. */
export function replaySpatial(scene: SpatialScene, operations: readonly SemanticOperation[]) {
  const positions = new Map(scene.objects.map((o) => [o.id as string, { ...o.home, targetId: null as string | null }]));
  const seen = new Set<string>();
  for (const op of operations) {
    if (op.kind !== "place" || !eligibleTarget(scene, op.objectId, op.targetId) || (op.operationId && seen.has(op.operationId))) continue;
    if (op.operationId) seen.add(op.operationId);
    const target = scene.targets.find((t) => t.id === op.targetId)!;
    const previous = positions.get(op.objectId)!;
    if (scene.representation === "sequence_board" || scene.representation === "prism_faces") {
      const occupant = [...positions].find(([id, p]) => id !== op.objectId && p.targetId === target.id);
      if (occupant) positions.set(occupant[0], previous);
    }
    positions.set(op.objectId, { x: target.x + target.width / 2, y: target.y + target.height / 2, targetId: target.id });
  }
  return positions;
}
export function spatialDraftValid(scene: SpatialScene, draft: WorkspaceDraft | null) {
  return draft?.kind === "spatial" && draft.operations.every((op) => op.kind === "place" && eligibleTarget(scene, op.objectId, op.targetId));
}
export function stageDraftEvidence(workspace: Workspace, draft: WorkspaceDraft | null): AttemptEvidence | null {
  if (!draft || draft.surfaceId !== workspace.surfaceId) return null;
  if (workspace.kind === "speech") return speechAlternativeEvidence(workspace, draft);
  if (draft.kind === "selection" && workspace.kind === "choices" && draft.ids.length && draft.ids.every((id) => workspace.options.some((o) => o.id === id))) return { kind: "selection", surfaceId: draft.surfaceId, ids: draft.ids };
  if (draft.kind !== "spatial" || (workspace.kind !== "spatial" && workspace.kind !== "fraction-bar") || !workspace.scene || !spatialDraftValid(workspace.scene, draft)) return null;
  if (workspace.scene.answer && (!draft.answerText?.trim() || draft.answerText.length > workspace.scene.answer.maxLength)) return null;
  if (workspace.scene.answer?.format === "number" && !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(draft.answerText!.trim())) return null;
  if (!workspace.scene.answer && !draft.operations.length) return null;
  return { kind: "manipulation", surfaceId: draft.surfaceId, operations: draft.operations, ...(draft.answerText !== undefined ? { answerText: draft.answerText } : {}) };
}
export interface SpatialCuePort { announce(operationId: string, text: string): void; haptic?(operationId: string): void; audio?(operationId: string): void }
export interface SpatialEffectPreferences { audio: boolean; haptics: boolean; quiet: boolean; assistive: boolean }
export function createPlacementEffects(port: SpatialCuePort, preferences: SpatialEffectPreferences) {
  const seen = new Set<string>();
  return (operationId: string, text: string) => {
    if (seen.has(operationId)) return;
    seen.add(operationId); port.announce(operationId, text);
    if (preferences.quiet || preferences.assistive) return;
    if (preferences.haptics) port.haptic?.(operationId);
    if (preferences.audio) port.audio?.(operationId);
  };
}
