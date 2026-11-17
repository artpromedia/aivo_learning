import { describe, expect, it, vi } from "vitest";
import { CAPABILITY_MATRIX, READ_ALOUD_CAPTURE_STATUS, resolveStageEligibility, stageCapabilityAdapter } from "../learner/capability-matrix.js";
import { createStagePerformanceReporter, parsePerfEvent, type PerfEvent } from "../learner/telemetry.js";
const facts = { flagEnabled: true, surface: "next-web" as const, clientSupported: true, scopeApproved: true, contentSupported: true, rendererVersion: 1 };
const event: PerfEvent = { schema: 1, surface: "next-web", runtime: "learner-stage-v1", deviceClass: "tablet", network: "online", name: "input-ack", elapsedMs: 23, result: "ok" };
describe("release contracts", () => {
  it("fails closed at every gate with stable reason precedence", () => {
    for (const [input, reason] of [[{ flagEnabled: false }, "flag"], [{ clientSupported: false }, "client"], [{ scopeApproved: false }, "scope"], [{ contentSupported: false }, "content"], [{ rendererVersion: 2 }, "version"]] as const) expect(resolveStageEligibility({ ...facts, ...input })).toEqual({ state: "fallback", reason });
    expect(resolveStageEligibility({ ...facts, flagEnabled: undefined as unknown as boolean })).toEqual({ state: "fallback", reason: "flag" });
    expect(resolveStageEligibility({ ...facts, surface: "watch" as typeof facts.surface })).toEqual({ state: "fallback", reason: "client" });
  });
  it.each(["next-web", "ios-tablet", "android-tablet"] as const)("keeps advanced capabilities unproven on %s", (surface) => {
    expect(resolveStageEligibility({ ...facts, surface })).toEqual({ state: "enabled", player: "learner-stage-v1", capabilities: ["core", "scaffold", "recognition"] });
    for (const capability of ["ink", "spatial", "speech-eval"] as const) {
      expect(CAPABILITY_MATRIX[surface][capability]).toBe("device-proof-pending");
      expect(resolveStageEligibility({ ...facts, surface, requiredCapabilities: [capability] })).toEqual({ state: "fallback", reason: "client" });
    }
    expect(READ_ALOUD_CAPTURE_STATUS).toBe("not-enabled");
    expect(resolveStageEligibility({ ...facts, surface, readAloudPlaybackServed: true })).toMatchObject({ capabilities: ["core", "read-aloud", "scaffold", "recognition"] });
  });
  it("intersects rather than promotes negotiated inputs", () => {
    const installed = { version: 1 as const, rendererVersions: [1 as const], inputKinds: ["selection", "ink-ref", "voice-ref", "manipulation"] as const, responseModes: ["tap", "pen", "voice"] as const, scopedAttemptReceipts: true, scopedCompletionReceipts: false, spatialWorkspaceV1: true };
    const negotiated = { ...installed, inputKinds: [...installed.inputKinds], responseModes: [...installed.responseModes] };
    expect(stageCapabilityAdapter(negotiated, resolveStageEligibility(facts))).toMatchObject({ inputKinds: ["selection"], responseModes: ["tap"], spatialWorkspaceV1: false, scopedCompletionReceipts: false });
    expect(stageCapabilityAdapter(negotiated, { state: "fallback", reason: "scope" })).toBeNull();
  });
});
describe("anonymous performance phases", () => {
  it("validates the closed wire schema and bounds/quantizes timings", () => {
    expect(parsePerfEvent({ ...event, elapsedMs: 100000 })).toEqual({ ...event, elapsedMs: 60000 });
    expect(parsePerfEvent(event)?.elapsedMs).toBe(20);
    for (const value of [null, {}, { ...event, schema: 2 }, { ...event, surface: "unknown" }, { ...event, result: "private" }, { ...event, elapsedMs: NaN }, { ...event, elapsedMs: -1 }]) expect(parsePerfEvent(value)).toBeNull();
    for (const key of ["learnerId", "tenantId", "answer", "transcript", "audio", "points", "profile", "ip"]) expect(parsePerfEvent({ ...event, [key]: "private" })).toBeNull();
  });
  it("samples once per phase, dedupes timings/results, bounds memory and never queues denied consent", () => {
    const send = vi.fn(); let consented = false; const random = vi.fn(() => .25);
    const reporter = createStagePerformanceReporter({ consent: () => consented, send, random, sampleRate: .5 });
    expect(reporter.report(event, "phase")).toBe(false);
    consented = true;
    expect(reporter.report(event, "phase")).toBe(true);
    expect(reporter.report({ ...event, elapsedMs: 90, result: "retry" }, "phase")).toBe(false);
    expect(send).toHaveBeenCalledExactlyOnceWith({ ...event, elapsedMs: 20 });
    consented = false; expect(reporter.report(event, "new")).toBe(false);
    expect(random).toHaveBeenCalledTimes(1);
    const bounded = createStagePerformanceReporter({ consent: () => true, send, sampleRate: 1, random: () => 0 });
    for (let i = 0; i < 128; i++) expect(bounded.report(event, String(i))).toBe(true);
    expect(bounded.report(event, "overflow")).toBe(false);
  });
  it("does not resample a dropped phase or propagate sink/consent failures", async () => {
    const send = vi.fn(); const random = vi.fn().mockReturnValueOnce(.9).mockReturnValue(0);
    const reporter = createStagePerformanceReporter({ consent: () => true, send, random, sampleRate: .5 });
    expect(reporter.report(event, "one")).toBe(false); expect(reporter.report(event, "one")).toBe(false);
    expect(random).toHaveBeenCalledTimes(1); expect(send).not.toHaveBeenCalled();
    expect(createStagePerformanceReporter({ consent: () => { throw Error(); }, send }).report(event, "x")).toBe(false);
    expect(createStagePerformanceReporter({ consent: () => true, send: () => { throw Error(); }, random: () => 0 }).report(event, "x")).toBe(false);
    createStagePerformanceReporter({ consent: () => true, send: () => Promise.reject(Error()), random: () => 0 }).report(event, "x");
    await Promise.resolve();
    for (const sampleRate of [0, -1, NaN, 2]) expect(createStagePerformanceReporter({ consent: () => true, send, sampleRate }).report(event, "x")).toBe(false);
  });
});
