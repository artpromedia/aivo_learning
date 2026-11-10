import { describe, expect, it } from "vitest";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP, type PixelSpec } from "../../src/teaching/domains/pixel-topic-map.js";
import { TRACE_FOCUSES, TRACE_SCENARIOS, traceProgram, type TraceFocus } from "../../src/teaching/domains/pixel-trace-scenarios.js";
import { deriveTraceState, textTraceModelSchema, traceAnswer, traceClaimHolds, type TraceModel } from "../../src/teaching/domains/pixel-trace-model.js";
import { TRACE_MISCONCEPTIONS } from "../../src/teaching/domains/pixel-trace-generator.js";
import { runTextTrace } from "../../src/teaching/domains/pixel-text-trace.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const spec = (focus: TraceFocus): PixelSpec => ({ kind: "text_trace", focus, scenario: "shell-counter", gradeBand: "prek2" });
function generate(focus: TraceFocus = "memory-update", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment(spec(focus), { segmentId: `text-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return textTraceModelSchema.parse(segment!.model);
}
describe("text trace teaching", () => {
  it("implements all six mapped rows with deterministic bounded programs", () => {
    expect(PENDING_KINDS).not.toContain("text_trace");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "text_trace");
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      const segment = generatePixelSegment(row, { segmentId: row.skillId });
      expect(segment).toEqual(generatePixelSegment(row, { segmentId: row.skillId }));
      expect(isRenderableTeachingSegment(segment)).toBe(true);
      expect(textTraceModelSchema.safeParse(segment?.model).success).toBe(true);
    }
  });
  it.each(TRACE_FOCUSES)("%s derives every line pointer, variable, input and output without leaking a future task trace", focus => {
    const model = generate(focus);
    for (const b of [...model.beats, ...model.misconception.reteach]) {
      expect(b.state.derived).toEqual(deriveTraceState(b.state));
      const line = b.state.derived.currentLine;
      expect(b.state.derived.lines.filter(l => l.current).map(l => l.line)).toEqual(line ? [line] : []);
      for (const row of b.state.derived.trace) expect(row.line).toMatch(/^\d+$/);
    }
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.choices).toHaveLength(3);
      expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
      expect(task.choices[task.correct]!.label).toBe(traceAnswer(task.state));
      expect(task.choices[task.correct]!.feedback).toBeUndefined();
      expect(task.choices.filter(c => c.feedback)).toHaveLength(2);
      expect(task.state.derived.trace).toEqual([]);
      expect(task.state.derived.variables).toEqual([]);
      expect(task.state.derived.console).toEqual([]);
      expect(task.state.derived.currentLine).toBeNull();
      expect(task.state.derived).not.toHaveProperty("answer");
    }
    expect(model.beats.length).toBeGreaterThanOrEqual(2);
    expect(model.beats.length).toBeLessThanOrEqual(8);
    expect(model.beats.some(b => b.why)).toBe(true);
    expect(model.guided.state.program.inputs).not.toEqual(model.misconception.fresh.state.program.inputs);
    expect(traceAnswer(model.guided.state)).not.toBe(traceAnswer(model.misconception.fresh.state));
    expect(model.misconception.claimHolds).toBe(false);
    expect(model.misconception.claimHolds).toBe(traceClaimHolds(model.misconception.state, model.misconception.claim));
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1);
    expect(Object.keys(model).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("distinguishes assignment/comparison, old/new values, branch exclusivity and numeric text", () => {
    expect(runTextTrace(traceProgram(TRACE_SCENARIOS[0]!, "memory-update")).console).toEqual([3]);
    expect(runTextTrace(traceProgram(TRACE_SCENARIOS[0]!, "branch-path")).console).toEqual([4]);
    expect(runTextTrace(traceProgram(TRACE_SCENARIOS[0]!, "nested-rules")).console).toEqual([6]);
    expect(runTextTrace(traceProgram(TRACE_SCENARIOS[2]!, "value-types")).console).toEqual(["5"]);
    const types = generate("value-types");
    expect(types.guided.choices.map(c => c.label)).toContain('"3"');
    expect(types.guided.choices.map(c => c.label)).toContain("3");
    expect(TRACE_MISCONCEPTIONS).toEqual(["assignment-as-comparison", "read-before-update", "else-also-runs", "string-as-number"]);
  });
  it("rejects tampered teaching facts, claims, answers and future task state", () => {
    const edits: ((m: TraceModel) => void)[] = [
      m => { m.beats[1]!.state.derived.lines[0]!.notation = "print 99"; },
      m => { m.beats[1]!.state.derived.inputs[0] = "99"; },
      m => { m.beats[1]!.state.derived.currentLine = "99"; },
      m => { m.beats[1]!.state.derived.variables[0]!.value = "99"; },
      m => { m.beats.at(-1)!.state.derived.trace.at(-1)!.console = ["99"]; },
      m => { m.misconception.claimHolds = true; },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveTraceState(m.guided.state); },
      m => { m.misconception.fresh = structuredClone(m.guided); },
    ];
    for (const edit of edits) { const model = generate(); edit(model); expect(textTraceModelSchema.safeParse(model).success).toBe(false); }
  });
  it("honors avoid and fails closed on exhaustion, unknown content and interpreter errors", () => {
    const first = generate(), answer = traceAnswer(first.guided.state), next = generate("memory-update", new Set([answer]));
    expect(traceAnswer(next.guided.state)).not.toBe(answer);
    expect(traceAnswer(next.misconception.fresh.state)).not.toBe(answer);
    expect(generatePixelSegment(spec("memory-update"), { segmentId: "all", avoid: new Set(Array.from({ length: 30 }, (_, n) => String(n))) })).toBeNull();
    expect(generatePixelSegment({ ...spec("memory-update"), scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(runTextTrace({ instructions: [], inputs: [] })).toMatchObject({ trace: [], variables: {}, console: [] });
    expect(() => runTextTrace({ instructions: [{ op: "print", value: { type: "variable", name: "missing" } }], inputs: [] })).toThrow(/Undefined variable/);
    expect(() => runTextTrace(traceProgram(TRACE_SCENARIOS[0]!, "nested-rules"), 2)).toThrow(/limit/);
    expect(() => deriveTraceState({ ...first.guided.state, cursor: 200 })).toThrow();
  });
});
