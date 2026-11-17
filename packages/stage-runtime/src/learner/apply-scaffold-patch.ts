import type { ScaffoldPatchV1, Workspace, WorkspaceDraft } from "./events.js";
import type { LearnerStageState } from "./machine.js";
import { draftFitsWorkspace } from "./machine.js";

export function transferDraft(draft: WorkspaceDraft, patch: ScaffoldPatchV1, currentWorkspace: Workspace): { kind: "retained" | "mapped"; draft: WorkspaceDraft } | { kind: "parked"; reason: string } {
  const workspace = patch.workspace ?? currentWorkspace;
  const parked = { kind: "parked", reason: "incompatible-workspace" } as const;
  if (patch.draftPolicy === "park") return { kind: "parked", reason: "policy" };
  if (patch.draftPolicy === "retain") return draftFitsWorkspace(draft, workspace) ? { kind: "retained", draft } : parked;
  const map = new Map(patch.draftMap?.map(({ from, to }) => [from, to]));
  let next: WorkspaceDraft;
  if (draft.kind === "selection" && workspace.kind === "choices" && draft.ids.every((id) => map.has(id))) {
    next = { ...draft, surfaceId: workspace.surfaceId, ids: draft.ids.map((id) => map.get(id)!) };
  } else if (draft.kind === "selection" && (workspace.kind === "spatial" || workspace.kind === "fraction-bar") && draft.ids.every((id) => map.has(id))) {
    next = { kind: "spatial", surfaceId: workspace.surfaceId, operations: [{ kind: "order", objectIds: draft.ids.map((id) => map.get(id)!) }] };
  } else if (draft.kind === "spatial" && (workspace.kind === "spatial" || workspace.kind === "fraction-bar")) {
    const ids = draft.operations.flatMap((op) => op.kind === "order" ? op.objectIds : op.kind === "place" ? [op.objectId, op.targetId] : [op.objectId]);
    if (ids.some((id) => !map.has(id))) return parked;
    next = { ...draft, surfaceId: workspace.surfaceId, operations: draft.operations.map((op) => op.kind === "order" ? { ...op, objectIds: op.objectIds.map((id) => map.get(id)!) } : op.kind === "place" ? { ...op, objectId: map.get(op.objectId)!, targetId: map.get(op.targetId)! } : { ...op, objectId: map.get(op.objectId)! }) };
  } else return parked;
  return draftFitsWorkspace(next, workspace) ? { kind: "mapped", draft: next } : parked;
}

export function applyScaffoldPatch(state: LearnerStageState, patch: ScaffoldPatchV1, accepted: boolean): LearnerStageState {
  const snapshot = state.snapshot;
  if (!snapshot || snapshot.ref.sessionId !== patch.sessionId || snapshot.ref.problemId !== patch.problemId || snapshot.ref.revision !== patch.baseRevision || state.patchIds.includes(patch.patchId) || state.decisionIds.includes(patch.decisionId)) return state;
  const transfer = state.draft ? transferDraft(state.draft, patch, snapshot.workspace) : null;
  const draft = transfer && transfer.kind !== "parked" ? transfer.draft : null;
  if (state.draft && !draft && !accepted) return { ...state, phase: "scaffolding", support: { ...state.support, status: "offered" }, patches: [patch, ...state.patches.filter((p) => p.patchId !== patch.patchId)] };
  return {
    ...state, snapshot: { ...snapshot, ref: { ...snapshot.ref, revision: patch.revision }, ...(patch.prompt ? { prompt: patch.prompt } : {}), ...(patch.workspace ? { workspace: patch.workspace } : {}), ...(patch.narration ? { narration: patch.narration } : {}) },
    originalView: patch.workspace ? { ref: snapshot.ref, binding: { ...snapshot.ref, revision: patch.revision }, patchId: patch.patchId, workspace: snapshot.workspace, draft: state.draft, prompt: snapshot.prompt, narration: snapshot.narration, restorable: patch.originalViewRestorable === true } : patch.revision === patch.baseRevision ? state.originalView : null,
    restoreOriginalQueued: false,
    draft, parkedDrafts: state.draft && !draft ? [...state.parkedDrafts.slice(-7), { ref: snapshot.ref, draft: state.draft }] : state.parkedDrafts,
    phase: patch.walkthrough ? "walkthrough" : "working", walkthrough: patch.walkthrough ?? [], walkthroughIndex: 0, checkingVisible: false, recoveryAvailable: false,
    support: { ...state.support, status: patch.walkthrough ? "previewed" : "delivered" },
    activePatch: { patchId: patch.patchId, support: patch.support, provenance: patch.provenance, exposesAnswer: patch.exposesAnswer === true },
    recheckRequired: state.recheckRequired || patch.exposesAnswer === true,
    decisionIds: [...state.decisionIds.slice(-127), patch.decisionId],
    patches: state.patches.filter((p) => p.patchId !== patch.patchId && (patch.revision === patch.baseRevision || p.baseRevision !== patch.baseRevision)), patchIds: [...state.patchIds.slice(-127), patch.patchId], announcementId: `${patch.decisionId}:${patch.revision}`,
  };
}
