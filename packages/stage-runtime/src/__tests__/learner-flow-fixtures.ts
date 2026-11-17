import { LEARNER_STAGE_PARITY_SNAPSHOT as snapshot, LEARNER_STAGE_PARITY_PATCH as patch, learnerSpatialParitySnapshot } from "@aivo/tutor-surface-protocol";
import type { AttemptEvidence, LearnerSnapshotV1, StageEvent, WorkspaceDraft } from "../learner/events.js";
import { createLearnerStageController } from "../learner/effects.js";
import { stageDraftEvidence } from "../learner/spatial.js";

export const completion = { completionId: "e815b08e-9504-4b58-a336-93864d6d4220", sessionId: snapshot.ref.sessionId, completedAt: "2026-11-17T12:00:00Z", masteryStatus: "practice-completed" as const };
const choice = { kind: "selection" as const, surfaceId: snapshot.workspace.surfaceId, ids: ["option:0"] };
function attempt(view: LearnerSnapshotV1, draft: WorkspaceDraft, evidence: AttemptEvidence): StageEvent[] {
  return [
    { type: "SNAPSHOT_RECEIVED", snapshot: view },
    { type: "DRAFT_UPDATED", ref: view.ref, draft },
    { type: "ATTEMPT_SUBMITTED", ref: view.ref, commandId: "fixture-attempt", evidence },
    { type: "COMMAND_STATUS_CHANGED", commandId: "fixture-attempt", status: "sending" },
    { type: "CHECKING_DELAY_ELAPSED", commandId: "fixture-attempt" },
    { type: "VERDICT_RECEIVED", ref: view.ref, commandId: "fixture-attempt", verdict: "correct", receiptId: "fixture-receipt", advance: true },
  ];
}
const numeric = learnerSpatialParitySnapshot("fraction-bar");
const numericDraft: WorkspaceDraft = { kind: "spatial", surfaceId: numeric.workspace.surfaceId, operations: [{ kind: "place", objectId: "half", targetId: "fourths" }], answerText: "2" };
const ink: LearnerSnapshotV1 = { ...snapshot, workspace: { kind: "ink", surfaceId: "ink-surface", templateId: "numeric-answer", purpose: "answer" } };
const inkDraft: WorkspaceDraft = { kind: "ink", surfaceId: "ink-surface", purpose: "answer", attemptId: "immutable-ink", digest: "b".repeat(64) };
export const FLOW_TRACES: Readonly<Record<string, readonly StageEvent[]>> = {
  choice: attempt(snapshot, choice, choice),
  numeric: attempt(numeric, numericDraft, stageDraftEvidence(numeric.workspace, numericDraft)!),
  ink: attempt(ink, inkDraft, { kind: "ink-ref", surfaceId: "ink-surface", attemptId: "immutable-ink", digest: "b".repeat(64) }),
  "speech-unavailable": [
    { type: "SNAPSHOT_RECEIVED", snapshot: { ...snapshot, workspace: { kind: "speech", surfaceId: "speech", audioPolicy: "alternative-required", alternateSurfaceId: snapshot.workspace.surfaceId }, fallbackWorkspace: snapshot.workspace } },
    { type: "INTERRUPTED", reason: "offline" }, { type: "RESUMED" },
    ...attempt({ ...snapshot, ref: { ...snapshot.ref, revision: 1 } }, choice, choice),
  ],
  scaffold: [
    ...attempt(snapshot, choice, choice).slice(0, 3),
    { type: "PATCH_RECEIVED", patch },
    { type: "VERDICT_RECEIVED", ref: snapshot.ref, commandId: "fixture-attempt", verdict: "retry", receiptId: "retry-receipt" },
    { type: "ATTEMPT_SUBMITTED", ref: { ...snapshot.ref, revision: 1 }, commandId: "scaffold-attempt", evidence: choice },
    { type: "VERDICT_RECEIVED", ref: { ...snapshot.ref, revision: 1 }, commandId: "scaffold-attempt", verdict: "correct", receiptId: "scaffold-receipt", advance: true },
  ],
  recognition: [
    ...attempt(snapshot, choice, choice),
    { type: "COMPLETION_REQUESTED", ref: snapshot.ref, completionOpId: "complete-once" },
    { type: "COMPLETION_CONFIRMED", completionOpId: "complete-once", receipt: completion },
    { type: "COMPLETION_CONFIRMED", completionOpId: "complete-once", receipt: completion },
  ],
};
export function fixtureEvidence(view: LearnerSnapshotV1, draft: WorkspaceDraft | null): AttemptEvidence | null {
  if (draft?.kind === "ink" && draft.purpose === "answer") return { kind: "ink-ref", surfaceId: draft.surfaceId, attemptId: draft.attemptId, digest: draft.digest };
  return stageDraftEvidence(view.workspace, draft);
}
export function flowRecorder() {
  const controller = createLearnerStageController();
  const events: StageEvent[] = [];
  const commands = new Map<string, NonNullable<ReturnType<typeof controller.getSnapshot>["pending"]>["command"]>();
  return { ...controller, events, commands,
    dispatch(event: StageEvent) {
      events.push(event); controller.dispatch(event);
      const command = controller.getSnapshot().pending?.command;
      if (command) commands.set(command.commandId, command);
    },
  };
}
