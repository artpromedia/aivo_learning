import { AttemptEvidenceSchema, StageCompletionReceiptSchema as CompletionReceiptSchema, LearnerSnapshotV1Schema, ScaffoldPatchV1Schema, WorkspaceDraftSchema } from "@aivo/tutor-surface-protocol";
import type { CommandStatus, CompletionReceipt, LearnerSnapshotV1, LessonRef, ScaffoldPatchV1, StageCommand, StageEvent, StagePhase, Verdict, Workspace, WorkspaceDraft } from "./events.js";
import { spatialDraftValid } from "./spatial.js";

export interface LearnerStageState {
  phase: StagePhase;
  snapshot: LearnerSnapshotV1 | null;
  deferredSnapshot: LearnerSnapshotV1 | null;
  draft: WorkspaceDraft | null;
  parkedDrafts: ReadonlyArray<{ ref: LessonRef; draft: WorkspaceDraft }>;
  pending: { command: StageCommand; status: CommandStatus } | null;
  outcome: { verdict: Verdict; receiptId: string; advance: boolean } | null;
  receiptIds: readonly string[];
  patchIds: readonly string[];
  patches: readonly ScaffoldPatchV1[];
  interactions: readonly string[];
  walkthroughIndex: number;
  walkthrough: NonNullable<ScaffoldPatchV1["walkthrough"]>;
  checkingVisible: boolean;
  recoveryAvailable: boolean;
  interruption: Extract<StageEvent, { type: "INTERRUPTED" }>["reason"] | null;
  announcementId: string | null;
  completionReceipt: CompletionReceipt | null;
}
export function initialLearnerStageState(): LearnerStageState {
  return { phase: "loading", snapshot: null, deferredSnapshot: null, draft: null, parkedDrafts: [], pending: null, outcome: null, receiptIds: [], patchIds: [], patches: [], interactions: [], walkthroughIndex: 0, walkthrough: [], checkingVisible: false, recoveryAvailable: false, interruption: null, announcementId: null, completionReceipt: null };
}
export function sameLessonRef(a: LessonRef | undefined | null, b: LessonRef | undefined | null): boolean {
  return !!a && !!b && a.sessionId === b.sessionId && a.problemId === b.problemId && a.revision === b.revision;
}
export function draftFitsWorkspace(draft: WorkspaceDraft, workspace: Workspace): boolean {
  if (draft.surfaceId !== workspace.surfaceId) return false;
  switch (draft.kind) {
    case "selection": return workspace.kind === "choices" && draft.ids.every((id) => workspace.options.some((option) => option.id === id));
    case "text": return workspace.kind === "text" && draft.value.length <= workspace.maxLength;
    case "spatial": return (workspace.kind === "spatial" || workspace.kind === "fraction-bar") && (!workspace.scene || spatialDraftValid(workspace.scene, draft));
    case "ink": return workspace.kind === "ink" && workspace.purpose === draft.purpose;
    case "speech": return workspace.kind === "speech" && workspace.audioPolicy === "permitted";
    case "registered-studio": return workspace.kind === "registered-studio" && workspace.rendererKey === draft.rendererKey;
  }
}
function mappedDraft(draft: WorkspaceDraft, patch: ScaffoldPatchV1, workspace: Workspace): WorkspaceDraft | null {
  const map = new Map(patch.draftMap?.map(({ from, to }) => [from, to]));
  if (draft.kind !== "selection" || workspace.kind !== "choices" || draft.ids.some((id) => !map.has(id))) return null;
  const next: WorkspaceDraft = { ...draft, surfaceId: workspace.surfaceId, ids: draft.ids.map((id) => map.get(id)!) };
  return draftFitsWorkspace(next, workspace) ? next : null;
}
function patchDraft(state: LearnerStageState, patch: ScaffoldPatchV1): WorkspaceDraft | null {
  if (!state.draft) return null;
  const workspace = patch.workspace ?? state.snapshot!.workspace;
  if (patch.draftPolicy === "park") return null;
  if (patch.draftPolicy === "map") return mappedDraft(state.draft, patch, workspace);
  return draftFitsWorkspace(state.draft, workspace) ? state.draft : null;
}
function applyPatch(state: LearnerStageState, patch: ScaffoldPatchV1, accepted: boolean): LearnerStageState {
  const snapshot = state.snapshot;
  if (!snapshot || snapshot.ref.sessionId !== patch.sessionId || snapshot.ref.problemId !== patch.problemId || snapshot.ref.revision !== patch.baseRevision || state.patchIds.includes(patch.patchId)) return state;
  const draft = patchDraft(state, patch);
  if (state.draft && !draft && !accepted) return { ...state, phase: "scaffolding", patches: [patch, ...state.patches.filter((p) => p.patchId !== patch.patchId)] };
  return {
    ...state, snapshot: { ...snapshot, ref: { ...snapshot.ref, revision: patch.revision }, ...(patch.prompt ? { prompt: patch.prompt } : {}), ...(patch.workspace ? { workspace: patch.workspace } : {}), ...(patch.narration ? { narration: patch.narration } : {}) },
    draft, parkedDrafts: state.draft && !draft ? [...state.parkedDrafts.slice(-7), { ref: snapshot.ref, draft: state.draft }] : state.parkedDrafts,
    phase: patch.walkthrough ? "walkthrough" : "working", walkthrough: patch.walkthrough ?? [], walkthroughIndex: 0,
    patches: state.patches.filter((p) => p.patchId !== patch.patchId), patchIds: [...state.patchIds.slice(-127), patch.patchId], announcementId: `${patch.decisionId}:${patch.revision}`,
  };
}
function settlePatches(state: LearnerStageState): LearnerStageState {
  if (state.pending || state.interactions.length || !state.patches.length) return state;
  const patch = state.patches[0];
  return applyPatch({ ...state, patches: state.patches.slice(1) }, patch, false);
}
export function reduceLearnerStage(state: LearnerStageState, event: StageEvent): LearnerStageState {
  const ref = state.snapshot?.ref;
  switch (event.type) {
    case "ACCOUNT_CHANGED": return initialLearnerStageState();
    case "SNAPSHOT_RECEIVED": {
      const parsed = LearnerSnapshotV1Schema.safeParse(event.snapshot);
      if (!parsed.success) return { ...state, phase: "recovering", recoveryAvailable: true, interruption: "conflict" };
      const snapshot = parsed.data;
      if (ref && snapshot.ref.sessionId !== ref.sessionId) return state;
      if (ref && snapshot.ref.revision < ref.revision) return state;
      if (ref && state.snapshot && snapshot.ref.revision === ref.revision && (snapshot.position < state.snapshot.position || (snapshot.position === state.snapshot.position && snapshot.ref.problemId !== ref.problemId))) return state;
      if (sameLessonRef(ref, snapshot.ref)) return state;
      if (state.pending) return { ...state, deferredSnapshot: snapshot, phase: "recovering", recoveryAvailable: true };
      const compatible = state.draft && ref?.problemId === snapshot.ref.problemId && draftFitsWorkspace(state.draft, snapshot.workspace);
      return { ...initialLearnerStageState(), snapshot, phase: compatible ? "working" : "prompting", draft: compatible ? state.draft : null, parkedDrafts: state.draft && !compatible && ref ? [...state.parkedDrafts.slice(-7), { ref, draft: state.draft }] : state.parkedDrafts, receiptIds: state.receiptIds, patchIds: state.patchIds };
    }
    case "DRAFT_UPDATED": {
      if (!sameLessonRef(ref, event.ref) || state.pending || state.outcome?.advance || state.interruption || !WorkspaceDraftSchema.safeParse(event.draft).success || !draftFitsWorkspace(event.draft, state.snapshot!.workspace)) return state;
      return { ...state, draft: event.draft, phase: "working", outcome: null };
    }
    case "ATTEMPT_SUBMITTED": {
      if (!sameLessonRef(ref, event.ref) || state.pending || state.outcome?.advance || state.interruption || !state.snapshot?.allowedActions.includes("submit") || !AttemptEvidenceSchema.safeParse(event.evidence).success || event.evidence.surfaceId !== state.snapshot.workspace.surfaceId) return state;
      const workspace = state.snapshot.workspace;
      const fits = event.evidence.kind === "selection" ? workspace.kind === "choices" && event.evidence.ids.every((id) => workspace.options.some((option) => option.id === id))
        : event.evidence.kind === "text" ? workspace.kind === "text" && event.evidence.value.length <= workspace.maxLength
        : event.evidence.kind === "ink-ref" ? workspace.kind === "ink" && workspace.purpose === "answer"
        : event.evidence.kind === "voice-ref" ? workspace.kind === "speech" && workspace.audioPolicy === "permitted"
        : ["spatial", "fraction-bar", "registered-studio"].includes(workspace.kind);
      if (!fits) return state;
      return { ...state, phase: "checking", checkingVisible: false, recoveryAvailable: false, outcome: null, pending: { command: { commandId: event.commandId, ref: event.ref, ...(event.authority ? { authority: event.authority } : {}), payload: { kind: "attempt", response: event.evidence } }, status: "queued" } };
    }
    case "COMMAND_RESTORED":
      if (ref?.sessionId !== event.command.ref.sessionId || state.pending) return state;
      return { ...state, pending: { command: event.command, status: event.status }, phase: "recovering", recoveryAvailable: true };
    case "COMMAND_STATUS_CHANGED":
      if (event.status === "acknowledged" && state.pending?.command.commandId === event.commandId && state.pending.command.payload.kind === "request-support") return { ...state, pending: null, phase: "working" };
      return state.pending?.command.commandId === event.commandId ? { ...state, pending: { ...state.pending, status: event.status } } : state;
    case "COMMAND_NOT_QUEUED":
      return state.pending?.command.commandId === event.commandId ? { ...state, pending: null, phase: "recovering", recoveryAvailable: true } : state;
    case "VERDICT_RECEIVED": {
      if (!sameLessonRef(state.pending?.command.ref, event.ref) || state.pending?.command.commandId !== event.commandId || state.pending.command.payload.kind !== "attempt" || state.receiptIds.includes(event.receiptId) || !event.receiptId) return state;
      if (!sameLessonRef(ref, event.ref)) return { ...state, phase: "prompting", pending: null, checkingVisible: false, recoveryAvailable: false, receiptIds: [...state.receiptIds.slice(-127), event.receiptId] };
      const next: LearnerStageState = { ...state, phase: event.verdict === "unreadable" ? "working" : "feedback", pending: null, outcome: { verdict: event.verdict, receiptId: event.receiptId, advance: event.advance === true && (event.verdict === "correct" || event.verdict === "accepted-unscored") }, receiptIds: [...state.receiptIds.slice(-127), event.receiptId], checkingVisible: false, recoveryAvailable: false, announcementId: event.receiptId };
      return state.deferredSnapshot ? reduceLearnerStage(next, { type: "SNAPSHOT_RECEIVED", snapshot: state.deferredSnapshot }) : settlePatches(next);
    }
    case "PATCH_RECEIVED": {
      const result = ScaffoldPatchV1Schema.safeParse(event.patch);
      if (!result.success || !ref) return state;
      const patch = result.data;
      if (patch.sessionId !== ref.sessionId || patch.problemId !== ref.problemId || patch.baseRevision !== ref.revision || state.patchIds.includes(patch.patchId) || state.patches.some((p) => p.patchId === patch.patchId)) return state;
      if (state.pending || state.interactions.length || state.interruption) return { ...state, patches: [...state.patches.slice(-15), patch] };
      return applyPatch(state, patch, false);
    }
    case "PATCH_ACCEPTED": {
      const patch = state.patches.find((p) => p.patchId === event.patchId);
      return patch && !state.pending && !state.interactions.length ? applyPatch(state, patch, true) : state;
    }
    case "INTERACTION_STARTED":
      return sameLessonRef(ref, event.ref) && !state.pending && !state.interactions.includes(event.interactionId) ? { ...state, interactions: [...state.interactions, event.interactionId] } : state;
    case "GESTURE_SETTLED":
      return sameLessonRef(ref, event.ref) ? settlePatches({ ...state, interactions: state.interactions.filter((id) => id !== event.gestureId) }) : state;
    case "COMPOSITION_SETTLED":
      return sameLessonRef(ref, event.ref) ? settlePatches({ ...state, interactions: state.interactions.filter((id) => id !== event.interactionId) }) : state;
    case "WALKTHROUGH_STEP_ADVANCED":
      return sameLessonRef(ref, event.ref) && state.phase === "walkthrough" && state.walkthrough[state.walkthroughIndex]?.cue.id === event.cueId && state.walkthroughIndex < state.walkthrough.length - 1 ? { ...state, walkthroughIndex: state.walkthroughIndex + 1 } : state;
    case "COMPLETION_REQUESTED":
      return sameLessonRef(ref, event.ref) && !state.pending && !state.interruption && state.outcome?.advance ? { ...state, phase: "completing", pending: { command: { commandId: event.completionOpId, ref: event.ref, payload: { kind: "complete", completionOpId: event.completionOpId } }, status: "queued" } } : state;
    case "COMPLETION_CONFIRMED":
      return state.pending?.command.payload.kind === "complete" && state.pending.command.payload.completionOpId === event.completionOpId && event.receipt.sessionId === ref?.sessionId && CompletionReceiptSchema.safeParse(event.receipt).success ? { ...state, phase: "complete", pending: null, completionReceipt: event.receipt, announcementId: event.receipt.completionId } : state;
    case "CHECKING_DELAY_ELAPSED":
      return state.pending?.command.commandId === event.commandId ? { ...state, checkingVisible: true } : state;
    case "RECOVERY_TIMEOUT":
      return state.pending?.command.commandId === event.commandId ? { ...state, phase: "recovering", recoveryAvailable: true } : state;
    case "INTERRUPTED": return { ...state, phase: "paused", interruption: event.reason, recoveryAvailable: true };
    case "RESUMED": return settlePatches({ ...state, phase: state.pending ? "recovering" : state.snapshot ? "working" : "loading", interruption: null });
    default: { const exhaustive: never = event; return exhaustive; }
  }
}
