import { describe, expect, it } from "vitest";
import { runAlgorithms, type AlgorithmProgram } from "../../src/teaching/domains/pixel-algorithms.js";
import { ALGORITHM_FOCUSES, ALGORITHM_SCENARIOS, algorithmProgram, type AlgorithmFocus } from "../../src/teaching/domains/pixel-algorithm-scenarios.js";
import { algorithmAnswer, algorithmClaimHolds, algorithmTraceModelSchema, deriveAlgorithmState, type AlgorithmModel } from "../../src/teaching/domains/pixel-algorithm-model.js";
import { algorithmDistractors } from "../../src/teaching/domains/pixel-algorithm-generator.js";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const fixture = ALGORITHM_SCENARIOS[0]!;
function generate(focus: AlgorithmFocus = "linear-search", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "algorithm_trace", focus, scenario: fixture.id, gradeBand: "912" }, { segmentId: `algorithm-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return algorithmTraceModelSchema.parse(segment!.model);
}
describe("bounded algorithm interpreter", () => {
  it("keeps labels with keys, separates comparison/swap counts and snapshots without mutation", () => {
    const program = algorithmProgram(fixture, "sort-count"), original = JSON.stringify(program), run = runAlgorithms(program);
    expect(run.final.records.map(r => [r.label, r.key])).toEqual([["oak", 2], ["rose", 4], ["moss", 6], ["fern", 8]]);
    expect(run.final).toMatchObject({ comparisons: 6, swaps: 2, operations: 8 });
    expect(run.trace[0]!.records.map(r => r.key)).toEqual([2, 8, 4, 6]);
    expect(JSON.stringify(program)).toBe(original); expect(runAlgorithms(program)).toEqual(run);
  });
  it("counts target comparisons independently of preflight ordering checks on the same input", () => {
    const run = runAlgorithms(algorithmProgram(fixture, "compare-search"));
    expect(run.final.runs).toMatchObject([{ comparisons: 3, orderChecks: 0, operations: 3 }, { comparisons: 2, orderChecks: 3, operations: 5 }]);
    expect(run.final).toMatchObject({ comparisons: 5, orderChecks: 3, operations: 8 });
    expect(new Set(run.final.runs.map(r => r.result)).size).toBe(1);
    expect(run.trace.some(r => r.range?.low === 2 && r.range?.high === 3)).toBe(true);
  });
  it("shows a reachable counterexample to unsafe binary search for every fixture", () => {
    for (const scenario of ALGORITHM_SCENARIOS) {
      const program = algorithmProgram(scenario, "binary-precondition"), op = program.ops[0];
      if (op?.op !== "binary") throw new Error("Expected binary search");
      const guarded = runAlgorithms(program), unsafe = runAlgorithms({ ...program, ops: [{ ...op, requireSorted: false }] }), linear = runAlgorithms({ ...program, ops: [{ op: "linear", target: op.target }] });
      expect(guarded.final.result).toMatch(/^Order issue:/); expect(guarded.final.comparisons).toBe(0); expect(guarded.final.orderChecks).toBe(1);
      expect(unsafe.final.result).toBe("Not found"); expect(unsafe.final.comparisons).toBeGreaterThan(0);
      expect(linear.final.result).toMatch(/^Found/); expect(linear.final.result).not.toBe(unsafe.final.result);
    }
  });
  it("models recursive frames, base-case return, unwinding and a missing-base stop, never an invented zero", () => {
    const program = algorithmProgram(fixture, "recursive-sum"), run = runAlgorithms(program);
    expect(run.final).toMatchObject({ result: "20", calls: 5, returns: 5, operations: 10, frames: [] });
    expect(Math.max(...run.trace.map(r => r.frames.length))).toBe(5);
    expect(run.trace.some(r => r.frames.at(-1)?.returned === 0)).toBe(true);
    expect(run.trace.some(r => r.frames.length === 2 && r.frames.at(-1)?.returned === 18)).toBe(true);
    const broken = runAlgorithms({ ...program, ops: [{ op: "sum", baseCase: false }] });
    expect(broken.error).toContain("Call stack limit"); expect(broken.final.result).toBe("Stopped: no answer"); expect(broken.final.returns).toBe(0);
    expect(runAlgorithms(program, 2)).toMatchObject({ error: "Algorithm step limit reached", final: { result: "Stopped: no answer", operations: 2 } });
  });
  it("makes a concrete one-turn strategy without claiming a two-turn optimum", () => {
    const program = algorithmProgram(fixture, "greedy-move"), immediate = runAlgorithms(program), longer = runAlgorithms({ ...program, ops: [{ op: "choose", horizon: "two" }] });
    expect(immediate.final).toMatchObject({ selected: "fern", result: "Choose fern (reward 8)", comparisons: 3 });
    expect(longer.final).toMatchObject({ selected: "oak", result: "Choose oak (total 101)" });
  });
  it("handles empty inputs, missing targets, ties and invalid data or budgets", () => {
    const empty: AlgorithmProgram = { records: [], ops: [{ op: "linear", target: 0 }] };
    expect(runAlgorithms(empty).final.result).toBe("Not found");
    expect(runAlgorithms({ ...empty, ops: [{ op: "binary", target: 0, requireSorted: true }] }).final.result).toBe("Not found");
    expect(runAlgorithms({ ...empty, ops: [{ op: "sort" }] }).final.result).toBe("[]");
    expect(runAlgorithms({ ...empty, ops: [{ op: "sum", baseCase: true }] }).final.result).toBe("0");
    expect(runAlgorithms({ ...empty, ops: [{ op: "choose", horizon: "one" }] }).final.result).toBe("No moves");
    const records = [{ label: "a", key: 1, next: 0 }, { label: "b", key: 1, next: 0 }];
    expect(runAlgorithms({ records, ops: [{ op: "sort" }] }).final.result).toBe('["a","b"]');
    expect(runAlgorithms({ records, ops: [{ op: "choose", horizon: "one" }] }).final.selected).toBe("a");
    expect(() => runAlgorithms({ records: [records[0]!, records[0]!], ops: empty.ops })).toThrow(/unique/);
    expect(() => runAlgorithms({ ...empty, ops: [] })).toThrow(); expect(() => runAlgorithms(empty, 0)).toThrow(/limit/);
  });
});
describe("algorithm teaching", () => {
  it("implements all seven mapped rows", () => {
    expect(PENDING_KINDS).not.toContain("algorithm_trace"); const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "algorithm_trace"); expect(rows).toHaveLength(7);
    for (const row of rows) { const segment = generatePixelSegment(row, { segmentId: row.skillId }); expect(isRenderableTeachingSegment(segment)).toBe(true); expect(algorithmTraceModelSchema.safeParse(segment?.model).success).toBe(true); }
  });
  it.each(ALGORITHM_FOCUSES)("%s is deterministic, engine-checked, unscored, answer-safe and fresh", focus => {
    const model = generate(focus); expect(generate(focus)).toEqual(model);
    for (const state of [...model.beats.map(b => b.state), ...model.misconception.reteach.map(b => b.state), model.misconception.state]) expect(state.derived).toEqual(deriveAlgorithmState(state));
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.state.cursor).toBe(0); expect(task.state.derived.trace).toEqual([]); expect(task.state.derived.stack).toEqual([]);
      expect(task.state.derived.snapshot).toMatchObject({ comparisons: 0, swaps: 0, operations: 0, result: null, selected: null, frames: [], runs: [] });
      expect(task.choices[task.correct]!.label).toBe(algorithmAnswer(task.state, task.ask));
      expect(task.choices[task.correct]!.feedback).toBeUndefined(); expect(task.choices.filter(c => c.feedback)).toEqual(algorithmDistractors(task.state.program, focus));
      expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
    }
    expect(model.misconception.claimHolds).toBe(false); expect(algorithmClaimHolds(model.misconception.state, model.misconception.claim)).toBe(false);
    expect(model.misconception.reteach[0]!.state).not.toEqual(model.misconception.reteach[1]!.state);
    expect(model.guided.state.program).not.toEqual(model.misconception.fresh.state.program);
    expect(algorithmAnswer(model.guided.state, model.guided.ask)).not.toBe(algorithmAnswer(model.misconception.fresh.state, model.misconception.fresh.ask));
    expect(model.beats.length).toBeGreaterThanOrEqual(2); expect(model.beats.length).toBeLessThanOrEqual(8); expect(model.beats.some(b => b.why)).toBe(true);
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1); expect(Object.keys(model).join(" ")).not.toMatch(/score|mastery|evidence/);
    const avoided = generate(focus, new Set([algorithmAnswer(model.guided.state, model.guided.ask)]));
    expect(algorithmAnswer(avoided.guided.state, avoided.guided.ask)).not.toBe(algorithmAnswer(model.guided.state, model.guided.ask));
    expect(algorithmAnswer(avoided.misconception.fresh.state, avoided.misconception.fresh.ask)).not.toBe(algorithmAnswer(model.guided.state, model.guided.ask));
  });
  it("rejects altered records, indices, counters, stack frames, ranges, traces, answers and future task facts", () => {
    const edits: ((m: AlgorithmModel) => void)[] = [
      m => { m.beats[0]!.state.derived.cells[0]!.key = 99; }, m => { m.beats[0]!.state.derived.cells[0]!.index = 5; },
      m => { m.beats[0]!.state.derived.stack = ["sum(99) → 0"]; },
      m => { m.beats[1]!.state.derived.snapshot.comparisons = 99; }, m => { m.beats[1]!.state.derived.trace[0]!.note = "Invented result"; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveAlgorithmState(m.guided.state); },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; },
      m => { m.misconception.fresh = structuredClone(m.guided); },
    ];
    for (const edit of edits) { const model = generate(); edit(model); expect(algorithmTraceModelSchema.safeParse(model).success).toBe(false); }
    const stack = generate("recursive-sum"); stack.beats[2]!.state.derived.snapshot.frames[0]!.returned = 99; expect(algorithmTraceModelSchema.safeParse(stack).success).toBe(false);
    const binary = generate("binary-search"), beat = binary.beats.find(b => b.state.derived.snapshot.range); beat!.state.derived.snapshot.range!.low = 99; expect(algorithmTraceModelSchema.safeParse(binary).success).toBe(false);
  });
  it("fails closed on unknown content and exhausted avoidance", () => {
    expect(generatePixelSegment({ kind: "algorithm_trace", focus: "unknown", scenario: fixture.id, gradeBand: "912" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ kind: "algorithm_trace", focus: "recursive-sum", scenario: fixture.id, gradeBand: "912" }, { segmentId: "avoid-base", avoid: new Set(["0"]) })).toBeNull();
    expect(generatePixelSegment({ kind: "algorithm_trace", focus: "binary-search", scenario: fixture.id, gradeBand: "912" }, { segmentId: "avoid-counterexample", avoid: new Set(["Not found"]) })).toBeNull();
  });
});
