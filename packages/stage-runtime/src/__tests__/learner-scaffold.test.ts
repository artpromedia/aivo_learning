import { describe, expect, it } from "vitest";
import { LEARNER_FRACTION_SNAPSHOT as snapshot, LEARNER_FRACTION_REPRESENTATION as representation, LEARNER_FRACTION_WALKTHROUGH as walkthrough, LEARNER_INTERACTION_FIXTURES } from "@aivo/tutor-surface-protocol";
import { createCommandJournal, createLearnerStageController, createStageEffects, initialLearnerStageState, reduceLearnerStage as reduce, transferDraft, type StageEvent, type ScaffoldPatchV1 } from "../learner/index.js";

const ref = snapshot.ref;
const draft = { kind: "selection" as const, surfaceId: snapshot.workspace.surfaceId, ids: ["left"] };
const hint: ScaffoldPatchV1 = { ...representation, patchId: "hint", decisionId: "hint-decision", workspace: undefined, draftPolicy: "retain", support: "hint" };
const ready = () => reduce(reduce(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot }), { type: "DRAFT_UPDATED", ref, draft });
const receive = (state: ReturnType<typeof ready>, patch = hint) => reduce(state, { type: "PATCH_RECEIVED", patch });

describe("scaffold continuity", () => {
  it("keeps active support navigation available while the learner edits a compatible answer", () => {
    const state = receive(ready(), { ...hint, support: "walkthrough", walkthrough: walkthrough.walkthrough });
    const edited = reduce(state, { type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft: { ...draft, ids: ["right"] } });
    expect(edited.phase).toBe("walkthrough");
    expect(reduce(edited, { type: "PRACTICE_REQUESTED", ref: edited.snapshot!.ref })).toMatchObject({ phase: "working", draft: { ids: ["right"] } });
    const offered = receive(ready(), representation);
    const retained = reduce(offered, { type: "DRAFT_UPDATED", ref, draft: { ...draft, ids: ["right"] } });
    expect(retained.phase).toBe("scaffolding");
    expect(reduce(retained, { type: "PRACTICE_REQUESTED", ref }).patches).toEqual([]);
  });
  it("lets a learner decline an offered view without changing their answer", () => {
    const offered = receive(ready(), representation);
    const kept = reduce(offered, { type: "PRACTICE_REQUESTED", ref });
    expect(kept.phase).toBe("working");
    expect(kept.patches).toEqual([]);
    expect(kept.snapshot).toBe(offered.snapshot);
    expect(kept.draft).toEqual(draft);
  });
  it("applies equal-revision advisory overlays once without consuming structural proposals", () => {
    const advisory = { ...hint, baseRevision: 0, revision: 0, provenance: { ...representation.provenance!, structural: false } };
    const state = receive(ready(), advisory);
    expect(state.snapshot?.ref).toEqual(ref);
    expect(state.patchIds).toEqual(["hint"]);
    expect(receive(state, advisory)).toBe(state);
    expect(receive(state, { ...advisory, patchId: "duplicate" })).toBe(state);
    expect(receive(state, representation).patches).toHaveLength(1);
    const interacting = reduce(ready(), { type: "INTERACTION_STARTED", ref, interactionId: "g", kind: "gesture" });
    const queued = receive(receive(interacting, advisory), representation);
    const settled = reduce(queued, { type: "GESTURE_SETTLED", ref, gestureId: "g", outcome: "cancelled" });
    expect(settled.snapshot?.ref.revision).toBe(0);
    expect(settled.patches.map((p) => p.patchId)).toEqual([representation.patchId]);
  });
  it("deduplicates patch and decision IDs and rejects late/cross-scope patches", () => {
    const state = receive(ready());
    for (const patch of [hint, { ...hint, patchId: "duplicate-decision", baseRevision: 1, revision: 2 }, { ...hint, patchId: "late", decisionId: "late" }, { ...hint, sessionId: "other" }, { ...hint, problemId: "other" }]) expect(receive(state, patch)).toBe(state);
  });
  it("rejects conflicting structural decisions on a queued base", () => {
    const interacting = reduce(ready(), { type: "INTERACTION_STARTED", ref, interactionId: "drag", kind: "gesture" });
    const queued = receive(interacting, representation);
    expect(receive(queued, { ...representation, patchId: "second", decisionId: "second" })).toBe(queued);
  });
  it.each(["composition", "ink", "speech", "drag"] as const)("queues through %s brackets", (kind) => {
    const [start, end] = LEARNER_INTERACTION_FIXTURES[kind];
    const state = receive(reduce(ready(), start), hint);
    expect(state.snapshot?.ref).toEqual(ref);
    expect(reduce(state, end).snapshot?.ref.revision).toBe(1);
  });
  it("queues during a submitted draft and preserves authoritative outcome and position", () => {
    let state = reduce(ready(), { type: "ATTEMPT_SUBMITTED", ref, commandId: "attempt", evidence: draft });
    state = receive(state);
    expect(state.snapshot?.ref.revision).toBe(0);
    state = reduce(state, { type: "VERDICT_RECEIVED", ref, commandId: "attempt", receiptId: "retry", verdict: "retry", advance: false });
    expect(state.snapshot?.position).toBe(snapshot.position);
    expect(state.outcome).toEqual({ verdict: "retry", receiptId: "retry", advance: false });
    expect(state.snapshot?.ref.revision).toBe(1);
  });
  it("parks, ref-checks acceptance and restores only compatible same-problem work", () => {
    let state = receive(ready(), { ...walkthrough, baseRevision: 0, revision: 1, workspace: undefined, draftPolicy: "park" });
    expect(reduce(state, { type: "REPRESENTATION_ACCEPTED", ref: { ...ref, problemId: "other" }, patchId: walkthrough.patchId })).toBe(state);
    state = reduce(state, { type: "REPRESENTATION_ACCEPTED", ref, patchId: walkthrough.patchId });
    expect(state.parkedDrafts).toEqual([{ ref, draft }]);
    const practiced = reduce(state, { type: "PRACTICE_REQUESTED", ref: state.snapshot!.ref });
    expect(practiced.draft).toEqual(draft);
    expect(practiced.recheckRequired).toBe(true);
    expect(practiced.outcome).toBeNull();
    const incompatible = { ...state, snapshot: { ...state.snapshot!, workspace: representation.workspace! } };
    expect(reduce(incompatible, { type: "PRACTICE_REQUESTED", ref: incompatible.snapshot!.ref }).parkedDrafts).toEqual(state.parkedDrafts);
    const foreign = { ...state, parkedDrafts: [{ ref: { ...ref, problemId: "other" }, draft }] };
    expect(reduce(foreign, { type: "PRACTICE_REQUESTED", ref: foreign.snapshot!.ref }).draft).toBeNull();
  });
  it("requires explicit complete mappings for selection and fraction-bar semantics", () => {
    const mapPatch = { ...representation, draftPolicy: "map" as const, draftMap: [{ from: "left", to: "bar-left" }] };
    expect(transferDraft(draft, mapPatch, snapshot.workspace)).toEqual({ kind: "mapped", draft: { kind: "spatial", surfaceId: "equal-bars", operations: [{ kind: "order", objectIds: ["bar-left"] }] } });
    const spatial = { kind: "spatial" as const, surfaceId: "old-bars", operations: [{ kind: "set-value" as const, objectId: "left", value: 3 }] };
    expect(transferDraft(spatial, mapPatch, representation.workspace!).kind).toBe("mapped");
    expect(transferDraft(spatial, { ...mapPatch, draftMap: [] }, representation.workspace!).kind).toBe("parked");
    expect(transferDraft({ ...draft, ids: [] }, mapPatch, snapshot.workspace).kind).toBe("mapped");
  });
  it("ignores stale narration cue IDs for next and previous", () => {
    let state = receive({ ...ready(), draft: null }, { ...walkthrough, baseRevision: 0, revision: 1 });
    const current = state.snapshot!.ref;
    const stale: StageEvent = { type: "WALKTHROUGH_STEP_ADVANCED", ref: current, cueId: "old" };
    expect(reduce(state, stale)).toBe(state);
    state = reduce(state, { ...stale, cueId: "align-cue" });
    expect(state.walkthroughIndex).toBe(1);
    expect(reduce(state, { type: "WALKTHROUGH_STEP_RETREATED", ref: current, cueId: "align-cue" })).toBe(state);
    expect(reduce(state, { type: "WALKTHROUGH_STEP_RETREATED", ref: current, cueId: "inspect-cue" }).walkthroughIndex).toBe(0);
    const replaced = receive(state, { ...hint, baseRevision: 1, revision: 2, narration: { cueRevision: 2, cues: [{ id: "new", text: "Try again.", lang: "en" }] } });
    expect(replaced.walkthrough).toEqual([]);
  });
  it("debounces help, scopes unavailable receipts and retains work", () => {
    const request: StageEvent = { type: "SUPPORT_REQUESTED", ref, commandId: "help", reason: "required-support" };
    const state = reduce(ready(), request);
    expect(reduce(state, { ...request, commandId: "again" })).toBe(state);
    const unavailable: StageEvent = { type: "SUPPORT_UNAVAILABLE", ref, commandId: "help", reason: "required-support-unmet", practiceOnly: true };
    expect(reduce(state, { ...unavailable, commandId: "other" })).toBe(state);
    const next = reduce(state, unavailable);
    expect(next.support).toEqual({ status: "unavailable", reason: "required-support-unmet", practiceOnly: true });
    expect(next.draft).toBe(state.draft);
    expect(next.snapshot).toBe(state.snapshot);
    expect(next.outcome).toBe(state.outcome);
    expect(reduce(receive(ready(), representation), request).pending).toBeNull();
  });
  it("prioritizes required access but does not interrupt composition", () => {
    let state = reduce(ready(), { type: "SUPPORT_REQUESTED", ref, commandId: "required", reason: "required-support" });
    state = reduce({ ...state, pending: null }, { type: "INTERACTION_STARTED", ref, interactionId: "ime", kind: "composition" });
    state = receive(state);
    const access = { ...hint, patchId: "access", decisionId: "access", support: "access" as const };
    state = receive(state, access);
    expect(state.patches.map((p) => p.patchId)).toEqual(["access", "hint"]);
    expect(state.snapshot?.ref).toEqual(ref);
    expect(reduce(state, { type: "COMPOSITION_SETTLED", ref, interactionId: "ime" }).activePatch?.patchId).toBe("access");
  });
  it("reconciles lost support acknowledgements with the same ID and applies only once", async () => {
    const controller = createLearnerStageController();
    controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
    controller.dispatch({ type: "SUPPORT_REQUESTED", ref, commandId: "lost-help", reason: "learner-help" });
    const command = controller.getSnapshot().pending!.command;
    const ids: string[] = [];
    const journal = createCommandJournal({ scope: { accountId: "a", tenantId: "t", learnerId: "l", sessionId: ref.sessionId }, now: Date.now });
    const effects = createStageEffects({ journal, dispatch: controller.dispatch, online: () => true, isScopeActive: () => true,
      clock: { now: Date.now, random: () => 0, setTimeout: () => 0, clearTimeout: () => {} },
      authority: { execute: async (sent) => { ids.push(sent.commandId); throw new Error("lost ack"); }, reconcile: async (sent) => { ids.push(sent.commandId); return { kind: "support", commandId: sent.commandId, patch: hint }; } },
    });
    expect(await effects.run(command)).toBe(false);
    expect(controller.getSnapshot().pending?.status).toBe("receipt-uncertain");
    expect(await effects.run(command, true)).toBe(true);
    expect(ids).toEqual(["lost-help", "lost-help"]);
    expect(controller.getSnapshot().patchIds).toEqual(["hint"]);
    controller.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    expect(controller.getSnapshot().patchIds).toEqual(["hint"]);
    await effects.dispose();
  });
});
