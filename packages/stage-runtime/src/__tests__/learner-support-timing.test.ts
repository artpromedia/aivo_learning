import { describe, expect, it, vi } from "vitest";
import { LEARNER_FRACTION_SNAPSHOT as snapshot, LEARNER_FRACTION_REPRESENTATION as representation, type ScaffoldPatchV1 } from "@aivo/tutor-surface-protocol";
import { createLearnerStageController, createSupportTiming, type SupportTimingSample } from "../learner/index.js";

const ref = snapshot.ref;
const hint: ScaffoldPatchV1 = { ...representation, workspace: undefined, support: "hint", draftPolicy: "retain" };
function setup() {
  let time = 0;
  const samples: SupportTimingSample[] = [];
  const timing = createSupportTiming(() => time, (sample) => samples.push(sample));
  const controller = createLearnerStageController(timing);
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  const request = () => controller.dispatch({ type: "SUPPORT_REQUESTED", ref, commandId: "request", reason: "learner-help" });
  const acknowledge = () => controller.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: "request", status: "acknowledged" });
  return { ...controller, timing, samples, request, acknowledge, at: (value: number) => { time = value; } };
}
describe("support delivery timing", () => {
  it("measures received/applied/visible from the request, and announce from application, once", () => {
    const s = setup(); s.at(10); s.request(); s.at(60); s.acknowledge();
    s.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    s.at(80); s.timing.visible(hint.patchId); s.at(100); s.timing.announced(hint.patchId);
    s.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    s.timing.visible(hint.patchId); s.timing.announced(hint.patchId);
    expect(s.samples).toEqual([
      { phase: "received", support: "hint", ms: 50 }, { phase: "applied", support: "hint", ms: 50 },
      { phase: "visible", support: "hint", ms: 70 }, { phase: "announced", support: "hint", ms: 40 },
    ]);
  });
  it("includes interaction/acceptance delay without confusing receipt with application", () => {
    const s = setup(); s.request(); s.acknowledge();
    s.dispatch({ type: "DRAFT_UPDATED", ref, draft: { kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["left"] } });
    s.at(20); s.dispatch({ type: "PATCH_RECEIVED", patch: representation });
    s.timing.visible(representation.patchId); s.timing.announced(representation.patchId);
    expect(s.samples.map((v) => v.phase)).toEqual(["received"]);
    s.at(200); s.dispatch({ type: "REPRESENTATION_ACCEPTED", ref, patchId: representation.patchId });
    s.at(250); s.timing.visible(representation.patchId); s.timing.announced(representation.patchId);
    expect(s.samples.map((v) => v.ms)).toEqual([20, 200, 250, 50]);
  });
  it("keeps the original start through same-ID retry and excludes invalid/unavailable receipts", () => {
    const s = setup(); s.request(); s.at(100);
    s.dispatch({ type: "RECOVERY_TIMEOUT", commandId: "request" });
    s.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: "request", status: "sending" });
    s.request();
    s.dispatch({ type: "PATCH_RECEIVED", patch: { ...hint, sessionId: "wrong" } });
    s.timing.visible("missing"); s.timing.announced("missing");
    expect(s.samples).toEqual([]);
    s.at(300); s.acknowledge(); s.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    expect(s.samples.map((v) => v.ms)).toEqual([300, 300]);
    const unavailable = setup(); unavailable.request();
    unavailable.dispatch({ type: "SUPPORT_UNAVAILABLE", ref, commandId: "request", reason: "material-unavailable", practiceOnly: false });
    expect(unavailable.samples).toEqual([]);
  });
  it("uses an accepted retry/error receipt when there was no support request", () => {
    const s = setup();
    s.dispatch({ type: "ATTEMPT_SUBMITTED", ref, commandId: "attempt", evidence: { kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: ["left"] } });
    s.at(10); s.dispatch({ type: "VERDICT_RECEIVED", ref, commandId: "attempt", verdict: "retry", receiptId: "wrong" });
    s.at(40); s.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    expect(s.samples.map((v) => v.ms)).toEqual([30, 30]);
  });
  it("has no invented request latency for unsolicited support and clears superseded bindings", () => {
    const s = setup(); s.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    s.at(10); s.timing.announced(hint.patchId);
    expect(s.samples).toEqual([{ phase: "announced", support: "hint", ms: 10 }]);
    s.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: { ...snapshot, ref: { ...ref, revision: 2 } } });
    s.timing.visible(hint.patchId); s.timing.announced(hint.patchId);
    expect(s.samples).toHaveLength(1);
  });
  it("does not let telemetry failure break state transitions", () => {
    const record = vi.fn(() => { throw new Error("sink unavailable"); });
    const controller = createLearnerStageController(createSupportTiming(() => 0, record));
    controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
    controller.dispatch({ type: "SUPPORT_REQUESTED", ref, commandId: "request", reason: "learner-help" });
    controller.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: "request", status: "acknowledged" });
    controller.dispatch({ type: "PATCH_RECEIVED", patch: hint });
    expect(controller.getSnapshot().activePatch?.patchId).toBe(hint.patchId);
    expect(record).toHaveBeenCalledTimes(2);
  });
});
