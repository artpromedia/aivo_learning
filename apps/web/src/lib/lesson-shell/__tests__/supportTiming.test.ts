import { beforeEach, expect, it, vi } from "vitest";
import { LEARNER_FRACTION_SNAPSHOT as snapshot, LEARNER_FRACTION_REPRESENTATION as representation } from "@aivo/tutor-surface-protocol";
import { createLearnerStageController } from "@aivo/stage-runtime/learner";
import { trackLearnerEvent, validateLearnerEventBatch } from "@/lib/learner-analytics";
import { createLearnerSupportTiming, supportLatencyBucket } from "../supportTiming";

vi.mock("@/lib/learner-analytics", async (original) => ({ ...await original(), trackLearnerEvent: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
it("does not emit disabled-pilot timing while retaining the same observer", () => {
  let enabled = true;
  const timing = createLearnerSupportTiming(() => enabled);
  const controller = createLearnerStageController(timing);
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  controller.dispatch({ type: "SUPPORT_REQUESTED", ref: snapshot.ref, commandId: "request", reason: "learner-help" });
  controller.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: "request", status: "acknowledged" });
  enabled = false;
  controller.dispatch({ type: "PATCH_RECEIVED", patch: representation });
  timing.visible(representation.patchId);
  expect(trackLearnerEvent).not.toHaveBeenCalled();
  enabled = true;
  timing.announced(representation.patchId);
  expect(trackLearnerEvent).toHaveBeenCalledTimes(1);
  expect(trackLearnerEvent).toHaveBeenCalledWith("scaffold_first_step_announced", expect.objectContaining({ support: "representation" }));
});
it("uses the existing privacy-validated telemetry contract with only support kind and bucketed latency", () => {
  const timing = createLearnerSupportTiming();
  const controller = createLearnerStageController(timing);
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  controller.dispatch({ type: "SUPPORT_REQUESTED", ref: snapshot.ref, commandId: "private-request", reason: "learner-help" });
  controller.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId: "private-request", status: "acknowledged" });
  controller.dispatch({ type: "PATCH_RECEIVED", patch: representation });
  timing.visible(representation.patchId); timing.announced(representation.patchId);
  const calls = vi.mocked(trackLearnerEvent).mock.calls;
  expect(calls).toHaveLength(4);
  expect(calls.map(([name]) => name)).toEqual(["scaffold_patch_received", "scaffold_patch_applied", "scaffold_patch_visible", "scaffold_first_step_announced"]);
  for (const [, props] of calls) expect(Object.keys(props!).sort()).toEqual(["latency", "support"]);
  const events = calls.map(([name, props], index) => ({ name, props, at: "2026-08-29T12:00:00.000Z", idempotencyKey: `timing_000${index}` }));
  expect(validateLearnerEventBatch({ schemaVersion: 1, surface: "web", events }).ok).toBe(true);
  for (const props of [{ support: "learner-name", latency: "lt_50ms" }, { support: "hint", latency: 42 }, { support: "hint", latency: "lt_50ms", requestId: "private" }]) {
    expect(validateLearnerEventBatch({ schemaVersion: 1, surface: "web", events: [{ ...events[0], props }] }).ok).toBe(false);
  }
  expect(JSON.stringify(calls)).not.toMatch(/private-request|p06-run|fraction-compare|fraction-bars/);
});
it("has subsecond and two-second buckets without exporting raw milliseconds", () => {
  expect([0, 49, 50, 100, 250, 500, 1000, 1999, 2000, 5000].map(supportLatencyBucket)).toEqual([
    "lt_50ms", "lt_50ms", "lt_100ms", "lt_250ms", "lt_500ms", "lt_1s", "lt_2s", "lt_2s", "lt_5s", "gte_5s",
  ]);
});
