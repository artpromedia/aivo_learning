import type { LearnerWorkArtifactRef, KResponseMode } from "@aivo/lesson-shell/client";
import type { ScratchPadCanvasSnapshot, ScratchPadObject, ScratchPadStroke } from "@aivo/scratch-pad";
import type { ScratchPadSessionDetail } from "@/lib/contracts/types";
import type { KStep } from "./kModel";

export interface KCaptureDraft {
  baseRevision: number;
  artifactRef: LearnerWorkArtifactRef | null;
  responseMode: KResponseMode | null;
}

export function captureDraftForStep(value: unknown, step: KStep): KCaptureDraft {
  if (!value || typeof value !== "object") return { baseRevision: 0, artifactRef: null, responseMode: null };
  const record = value as Record<string, unknown>;
  const revision = Number.isInteger(record.revision) && Number(record.revision) >= 0 ? Number(record.revision) : 0;
  if (record.taskId !== step.taskId || record.taskVersion !== step.taskVersion || !record.work || typeof record.work !== "object") {
    return { baseRevision: revision, artifactRef: null, responseMode: null };
  }
  const work = record.work as Record<string, unknown>;
  const responseMode = typeof work.responseMode === "string" ? work.responseMode as KResponseMode : null;
  const artifactRef = work.artifactRef && typeof work.artifactRef === "object"
    ? work.artifactRef as LearnerWorkArtifactRef
    : null;
  return { baseRevision: revision, artifactRef, responseMode };
}

export function snapshotFromScratchPadDetail(detail: ScratchPadSessionDetail): ScratchPadCanvasSnapshot {
  return {
    strokes: detail.pages.flatMap((page) => page.strokesJson as ScratchPadStroke[]),
    objects: detail.pages.flatMap((page) => page.objectsJson as ScratchPadObject[]),
  };
}

export function newKAttemptKey(): string {
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `k.${id}`;
}
