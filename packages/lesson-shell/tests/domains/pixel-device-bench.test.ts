import { describe, expect, it } from "vitest";
import { runDeviceBench, deviceCounterfactuals, deviceProgramSchema } from "../../src/teaching/domains/pixel-device-bench.js";
import { DEVICE_FOCUSES, DEVICE_SCENARIOS, deviceProgram } from "../../src/teaching/domains/pixel-device-scenarios.js";
import { deviceBenchModelSchema, deriveDeviceState, deviceAnswer } from "../../src/teaching/domains/pixel-device-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import type { Lesson } from "../../src/types.js";

const fixture = DEVICE_SCENARIOS[0]!;
function model(focus = "sensor-control", avoid?: ReadonlySet<string>) { return deviceBenchModelSchema.parse(generatePixelSegment({ kind: "device_bench", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "device-" + focus, avoid })!.model); }
describe("simulated device interpreter", () => {
  it("calibrates, clamps, detects old samples and safely stops without claiming physical evidence", () => {
    const p = deviceProgram(fixture, "sensor-control"), r = runDeviceBench(p);
    expect(r.final.ticks.map(t => [t.raw, t.calibrated, t.age, t.requested, t.output, t.state])).toEqual([[6, 4, 0, 4, 3, "drive"], [4, 2, 0, 8, 3, "drive"], [4, 2, 1, 8, 3, "drive"], [4, 2, 4, 0, 0, "safe-stop"]]);
    expect(r.final.result).toBe("lab: simulated x=9, y=0; stale 1; saturated 3");
    expect(r.trace.every(s => s.simulated && s.ticks.every(t => t.simulated))).toBe(true);
    expect(deviceCounterfactuals(p).map(c => runDeviceBench(c.program).final.result)).toEqual(["lab: simulated x=12, y=0; stale 1; saturated 4", "lab: simulated x=6, y=0; stale 1; saturated 2"]);
  });
  it("converts reversed sensor directions to the world axis rather than treating frames as interchangeable", () => {
    const p = deviceProgram(fixture, "everyday-controller"); expect(runDeviceBench(p).final.result).toBe("lab: simulated x=0, y=-9; stale 1; saturated 3");
    expect(deviceCounterfactuals(p).map(c => runDeviceBench(c.program).final.result)).toEqual(["lab: simulated x=0, y=9; stale 1; saturated 3", "lab: simulated x=0, y=-20; stale 1; saturated 0"]);
  });
  it("decodes actual input bits and traces them through calibration to bounded actuator output", () => {
    const p = deviceProgram(fixture, "bit-actuator"); expect(runDeviceBench(p).final.ticks.map(t => t.raw)).toEqual([3, 4, 4, 4]);
    expect(deviceCounterfactuals(p).map(c => runDeviceBench(c.program).final.result)).toEqual(["lab: simulated x=3, y=0; stale 1; saturated 3", "lab: simulated x=26, y=0; stale 1; saturated 0"]);
  });
  it("holds within the deadband, clamps negative requests, and allows an age exactly at the limit", () => {
    const p = deviceProgram(fixture, "sensor-control"); p.samples = p.samples.slice(0, 1); p.target = 4; p.deadband = 1;
    expect(runDeviceBench(p).final.ticks[0]).toMatchObject({ state: "hold", output: 0, saturated: false });
    p.target = -5; expect(runDeviceBench(p).final.ticks[0]).toMatchObject({ state: "drive", requested: -18, output: -3, saturated: true });
    p.samples[0]!.time = 1; expect(runDeviceBench(p).final.ticks[0]!.stale).toBe(false); p.samples[0]!.time = 2; expect(runDeviceBench(p).final.ticks[0]!.state).toBe("safe-stop");
  });
  it("rejects empty, malformed, non-simulated, inconsistent, future and unordered data", () => {
    const p = deviceProgram(fixture, "sensor-control");
    for (const bad of [{ ...p, samples: [] }, { ...p, simulated: false }, { ...p, physicalEvidence: true }, { ...p, limit: 0 }, { ...p, samples: [{ time: 0, sampledAt: 1, reading: { type: "analog", value: 3 } }] }, { ...p, samples: [...p.samples].reverse() }, { ...p, samples: [{ time: 0, sampledAt: 0, reading: { type: "bits", bits: [0, 2, 0, 1] } }] }]) expect(deviceProgramSchema.safeParse(bad).success).toBe(false);
    p.samples[2]!.reading = { type: "analog", value: 8 }; expect(() => runDeviceBench(p)).toThrow(/consistent/);
  });
  it("is deterministic, bounded, read-only and returns independent snapshots", () => {
    const p = deviceProgram(fixture, "sensor-control"), before = JSON.stringify(p), r = runDeviceBench(p);
    expect(runDeviceBench(p)).toEqual(r); expect(JSON.stringify(p)).toBe(before); r.final.ticks[0]!.x = 999; expect(r.trace[0]!.ticks[0]!.x).toBe(3);
    expect(() => runDeviceBench(p, 1)).toThrow(/budget/); expect(() => runDeviceBench(p, 0)).toThrow(/budget/);
  });
});
describe("device-bench teaching", () => {
  it.each(DEVICE_FOCUSES)("%s computes all states and three distinct choices while hiding future runs", focus => {
    const m = model(focus); expect(model(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveDeviceState(s));
    for (const t of [m.guided, m.misconception.fresh]) { expect(t.state.derived.snapshot).toEqual(runDeviceBench(t.state.program).initial); expect(t.state.derived.trace).toEqual([]); expect(t.choices[t.correct]!.label).toBe(deviceAnswer(t.state)); expect(new Set(t.choices.map(c => c.label)).size).toBe(3); expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(deviceCounterfactuals(t.state.program).map(c => runDeviceBench(c.program).final.result)); }
    expect(m.guided.state.program.target).not.toBe(m.misconception.fresh.state.program.target); expect(deviceAnswer(m.guided.state)).not.toBe(deviceAnswer(m.misconception.fresh.state)); expect(m.misconception.claimHolds).toBe(false);
    const avoid = new Set([deviceAnswer(m.guided.state).toUpperCase()]); expect(deviceAnswer(model(focus, avoid).guided.state)).not.toBe(deviceAnswer(m.guided.state));
  });
  it("rejects tampered sensor facts, coordinates, saturation, claims, answers and exposed future results", () => {
    for (const field of ["raw", "calibrated", "age", "requested", "output", "x", "y"] as const) { const m = model(); m.beats[1]!.state.derived.snapshot.ticks[0]![field] += 1; expect(deviceBenchModelSchema.safeParse(m).success).toBe(false); }
    const m = model(); m.beats[1]!.state.derived.snapshot.ticks[0]!.saturated = false; expect(deviceBenchModelSchema.safeParse(m).success).toBe(false);
    const exposed = model(); exposed.guided.state.cursor = 4; exposed.guided.state.derived = deriveDeviceState(exposed.guided.state); expect(deviceBenchModelSchema.safeParse(exposed).success).toBe(false);
    const claim = model(); claim.misconception.claimHolds = true; expect(deviceBenchModelSchema.safeParse(claim).success).toBe(false);
    const answer = model(); answer.guided.correct = (answer.guided.correct + 1) % 3; expect(deviceBenchModelSchema.safeParse(answer).success).toBe(false);
  });
  it("honours scored answers, fails closed for unknown/exhausted fixtures and leaves no pending kind", () => {
    expect(PENDING_KINDS).toEqual([]); const m = model(), answer = deviceAnswer(m.guided.state);
    const lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(deviceAnswer(model("sensor-control", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    const spec = { kind: "device_bench" as const, focus: "sensor-control", scenario: fixture.id, gradeBand: "68" as const };
    expect(generatePixelSegment({ ...spec, focus: "unknown" }, { segmentId: "unknown" })).toBeNull(); expect(generatePixelSegment({ ...spec, scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment(spec, { segmentId: "exhausted", avoid: new Set(DEVICE_SCENARIOS.map(s => runDeviceBench(deviceProgram(s, "sensor-control")).final.result!)) })).toBeNull();
  });
});
