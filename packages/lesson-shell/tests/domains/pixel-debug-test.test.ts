import { describe, expect, it } from "vitest";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP, type PixelSpec } from "../../src/teaching/domains/pixel-topic-map.js";
import { DEBUG_FOCUSES, DEBUG_SCENARIOS, debugFixture, type DebugFocus } from "../../src/teaching/domains/pixel-debug-scenarios.js";
import { debugAnswer, debugClaimHolds, debugTestModelSchema, deriveDebugState, type DebugModel } from "../../src/teaching/domains/pixel-debug-model.js";
import { applyDebugRepair, runDebugBench } from "../../src/teaching/domains/pixel-debug-bench.js";
import { DEBUG_MISCONCEPTIONS } from "../../src/teaching/domains/pixel-debug-generator.js";
import { runDebugTests } from "../../src/teaching/domains/pixel-debug-test.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const spec = (focus: DebugFocus): PixelSpec => ({ kind: "debug_test", focus, scenario: "shell-check", gradeBand: "prek2" });
function generate(focus: DebugFocus = "minimal-repair", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment(spec(focus), { segmentId: `debug-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return debugTestModelSchema.parse(segment!.model);
}
describe("debug test teaching", () => {
  it("implements all eight mapped rows with deterministic renderable programs and fixtures", () => {
    expect(PENDING_KINDS).not.toContain("debug_test");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "debug_test");
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      const segment = generatePixelSegment(row, { segmentId: row.skillId });
      expect(segment).toEqual(generatePixelSegment(row, { segmentId: row.skillId }));
      expect(isRenderableTeachingSegment(segment)).toBe(true);
      expect(debugTestModelSchema.safeParse(segment?.model).success).toBe(true);
    }
  });
  it.each(DEBUG_FOCUSES)("%s derives all comparisons, patch labels, test counts and regression facts", focus => {
    const model = generate(focus);
    for (const state of [...model.beats.map(b => b.state), ...model.misconception.reteach.map(b => b.state), model.misconception.state, model.guided.state, model.misconception.fresh.state]) expect(state.derived).toEqual(deriveDebugState(state));
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.choices).toHaveLength(3);
      expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
      expect(task.choices[task.correct]!.label).toBe(debugAnswer(task.state, task.ask));
      expect(task.choices[task.correct]!.feedback).toBeUndefined();
      expect(task.choices.filter(c => c.feedback)).toHaveLength(2);
      expect(task.state.activeRepair).toBeNull();
      expect(task.state.derived.summary).toBeNull();
      expect(task.state.derived.cases.every(c => c.passed === null)).toBe(true);
      if (task.ask === "next-check") expect(task.state.derived.cases.every(c => c.actual === null)).toBe(true);
      expect(task.state.derived).not.toHaveProperty("minimal");
      expect(task.state.derived.repairs.every(r => !Object.hasOwn(r, "result"))).toBe(true);
    }
    expect(model.beats).toHaveLength(5);
    expect(model.beats.some(b => b.why)).toBe(true);
    expect(model.guided.state.data.program.cases).not.toEqual(model.misconception.fresh.state.data.program.cases);
    expect(model.guided.choices[model.guided.correct]!.label).not.toBe(model.misconception.fresh.choices[model.misconception.fresh.correct]!.label);
    expect(model.misconception.claimHolds).toBe(false);
    expect(model.misconception.claimHolds).toBe(debugClaimHolds(model.misconception.state));
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1);
    expect(Object.keys(model).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("one minimal condition repair preserves every old match; symptom and two-change repairs are not the answer", () => {
    const model = generate(), data = model.guided.state.data, original = JSON.stringify(data), run = runDebugBench(data);
    expect(run.base.cases.map(c => c.passed)).toEqual([true, false, true]);
    expect(run.oldPassing).toBe(2);
    expect(run.repairs[run.minimal]).toMatchObject({ changes: 1, kept: 2, result: { passed: 3, total: 3 } });
    expect(run.repairs[1]).toMatchObject({ changes: 1, kept: 0, result: { passed: 1 } });
    expect(run.repairs[2]).toMatchObject({ changes: 2, kept: 2, result: { passed: 3 } });
    expect(run.plans.map(p => p.complete)).toEqual([true, false, false]);
    expect(JSON.stringify(data)).toBe(original);
    expect(DEBUG_MISCONCEPTIONS).toEqual(["two-changes-at-once", "one-test-proves-correct", "symptom-not-cause"]);
  });
  it("rejects tampered expectations, actuals, counts, claims, answers and exposed repairs", () => {
    const edits: ((m: DebugModel) => void)[] = [
      m => { m.beats[1]!.state.data.program.cases[0]!.expected = [99]; },
      m => { m.beats[1]!.state.derived.cases[0]!.actual = "99"; },
      m => { m.beats[2]!.state.derived.summary!.matching = 3; },
      m => { m.beats[3]!.state.derived.summary!.earlierKept = 0; },
      m => { m.guided.state.derived.repairs[0]!.label = "print 99"; },
      m => { m.misconception.claimHolds = true; },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.guided.state.activeRepair = 0; m.guided.state.derived = deriveDebugState(m.guided.state); },
      m => { m.guided.state.visibility = "results"; m.guided.state.derived = deriveDebugState(m.guided.state); },
      m => { m.misconception.fresh = structuredClone(m.guided); },
    ];
    for (const edit of edits) { const model = generate(); edit(model); expect(debugTestModelSchema.safeParse(model).success).toBe(false); }
  });
  it("honors avoidance and fails closed on unknown, exhausted, empty and invalid data", () => {
    const first = generate(), answer = first.guided.choices[first.guided.correct]!.label, next = generate("minimal-repair", new Set([answer]));
    expect(next.guided.choices[next.guided.correct]!.label).not.toBe(answer);
    expect(next.misconception.fresh.choices[next.misconception.fresh.correct]!.label).not.toBe(answer);
    expect(generatePixelSegment(spec("minimal-repair"), { segmentId: "all", avoid: new Set(Array.from({ length: 50 }, (_, n) => String(n))) })).toBeNull();
    expect(generatePixelSegment({ ...spec("minimal-repair"), scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(() => runDebugTests({ instructions: [], cases: [] })).toThrow();
    expect(runDebugTests({ instructions: [], cases: [{ id: "empty", inputs: [], expected: [] }] })).toMatchObject({ passed: 1, total: 1 });
    expect(runDebugTests(debugFixture(DEBUG_SCENARIOS[0]!), 2).cases.every(c => c.error?.includes("limit"))).toBe(true);
    const data = first.guided.state.data;
    expect(() => applyDebugRepair(data.program, { edits: [{ op: "condition-limit", value: 4 }, { op: "condition-limit", value: 5 }] })).toThrow(/distinct/);
    expect(() => runDebugBench({ ...data, plans: [[99], [1], [2]] })).toThrow();
    expect(() => runDebugBench({ ...data, repairs: [data.repairs[0]!, data.repairs[0]!, data.repairs[0]!] })).toThrow(/one minimal/);
  });
});
