import type { ScaffoldPatchV1 } from "@aivo/tutor-surface-protocol";
import type { StageEvent } from "./events.js";
import type { LearnerStageState } from "./machine.js";

export type SupportTimingPhase = "received" | "applied" | "visible" | "announced";
export interface SupportTimingSample { phase: SupportTimingPhase; support: ScaffoldPatchV1["support"]; ms: number }

export function createSupportTiming(now: () => number, record: (sample: SupportTimingSample) => void) {
  let binding = "";
  let started: number | undefined;
  const patches = new Map<string, { support: ScaffoldPatchV1["support"]; started?: number; applied?: number; sent: Set<SupportTimingPhase> }>();
  const emit = (patchId: string, phase: SupportTimingPhase, at: number) => {
    const patch = patches.get(patchId);
    const start = phase === "announced" ? patch?.applied : patch?.started;
    if (!patch || start === undefined || !Number.isFinite(at - start) || patch.sent.has(phase) || at < start) return;
    patch.sent.add(phase);
    try { record({ phase, support: patch.support, ms: at - start }); } catch { /* telemetry never breaks the lesson */ }
  };
  return {
    timestamp: now,
    observe(before: LearnerStageState, event: StageEvent, after: LearnerStageState, receivedAt = now()) {
      const ref = after.snapshot?.ref;
      const nextBinding = ref ? JSON.stringify([ref.sessionId, ref.problemId]) : "";
      if (binding !== nextBinding || (event.type === "SNAPSHOT_RECEIVED" && before.snapshot?.ref.revision !== ref?.revision)) {
        binding = nextBinding; started = undefined; patches.clear();
      }
      const at = now();
      if (event.type === "VERDICT_RECEIVED" && after.outcome?.receiptId === event.receiptId && event.verdict === "retry") started = receivedAt;
      if (event.type === "SUPPORT_REQUESTED" && after.pending?.command.commandId === event.commandId && before.pending !== after.pending) started = receivedAt;
      if (event.type === "PATCH_RECEIVED" && (after.patchIds.includes(event.patch.patchId) || after.patches.some((p) => p.patchId === event.patch.patchId))) {
        if (!patches.has(event.patch.patchId)) {
          if (patches.size >= 32) patches.delete(patches.keys().next().value!);
          patches.set(event.patch.patchId, { support: event.patch.support, started, sent: new Set() });
        }
        emit(event.patch.patchId, "received", receivedAt);
      }
      const patch = after.activePatch;
      if (patch && !before.patchIds.includes(patch.patchId) && after.patchIds.includes(patch.patchId)) {
        const timing = patches.get(patch.patchId);
        if (timing) { timing.applied = at; emit(patch.patchId, "applied", at); }
      }
    },
    visible(patchId: string) { if (patches.get(patchId)?.applied !== undefined) emit(patchId, "visible", now()); },
    announced(patchId: string) { emit(patchId, "announced", now()); },
  };
}
export type SupportTiming = ReturnType<typeof createSupportTiming>;
