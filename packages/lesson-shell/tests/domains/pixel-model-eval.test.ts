import { describe, expect, it } from "vitest";
import { runModelEval, evalCounterfactuals, evalProgramSchema } from "../../src/teaching/domains/pixel-model-eval.js";
import { EVAL_FOCUSES, EVAL_SCENARIOS, evalProgram, type EvalFocus } from "../../src/teaching/domains/pixel-eval-scenarios.js";
import { evalModelSchema, deriveEvalState, evalAnswer, evalClaimHolds, type EvalModel } from "../../src/teaching/domains/pixel-eval-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const fixture = EVAL_SCENARIOS[0]!;
function generate(focus: EvalFocus = "validation-adjust", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "model_eval", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "eval-" + focus, avoid });
  expect(isRenderableTeachingSegment(segment), focus).toBe(true); return evalModelSchema.parse(segment!.model);
}
describe("tiny deterministic model experiments", () => {
  it("fits mean and ordinary least squares from training observations and computes independent numeric errors", () => {
    const mean = runModelEval(evalProgram(fixture, "chart-guess")), line = runModelEval(evalProgram(fixture, "observed-line"));
    expect(mean.final.result).toBe("lab: test MAE 7; next 4");
    expect(line.final.result).toBe("lab: test MAE 0; next 14");
    expect(line.final.facts[0]!.outcome).toBe("y=2x+0");
    expect(line.final.predictions).toEqual([{ id: "lab-test-0", predicted: 10, observed: 10 }, { id: "lab-test-1", predicted: 12, observed: 12 }]);
    expect(line.final.claimSupported).toBe(true); expect(line.final.facts.some(f => f.outcome.includes("fixture rows only"))).toBe(true);
    const p = evalProgram(fixture, "observed-line"); p.train.forEach(r => { r.x = 1; });
    expect(runModelEval(p).final.facts[0]!.outcome).toBe("y=0x+4");
  });
  it("selects with validation rather than first-candidate or test feedback and records all versions and partitions", () => {
    const p = evalProgram(fixture, "validation-adjust"), result = runModelEval(p);
    expect(result.final.selected).toBe("lab-fit-1"); expect(result.final.result).toBe("lab: test 3/4; TP0 TN3 FP0 FN1");
    expect(result.final.metrics).toMatchObject([{ split: "train", count: 3, correct: 2 }, { split: "validation", count: 2, correct: 2 }, { split: "test", count: 4, accuracy: 0.75 }]);
    expect(result.final.facts).toContainEqual({ subject: "data and model versions", outcome: "lab-data-v1; lab-model-v1" });
    p.test.forEach(r => { r.y = 1 - r.y; });
    const changed = runModelEval(p); expect(changed.final.selected).toBe(result.final.selected); expect(changed.trace.slice(0, 2)).toEqual(result.trace.slice(0, 2));
    expect(changed.final.metrics[2]!.correct).toBe(1);
    p.report = "first-candidate"; expect(runModelEval(p).final.selected).toBe("lab-fit-0");
  });
  it("exposes training overfit, derives confusion counts and flags test reuse even with perfect memorization", () => {
    const p = evalProgram(fixture, "learned-decision"), clean = runModelEval(p);
    expect(clean.final.metrics[0]!.accuracy).toBe(1); expect(clean.final.metrics[2]).toMatchObject({ accuracy: 0, fp: 3, fn: 1 });
    p.report = "leak-test"; const leaked = runModelEval(p);
    expect(leaked.final.metrics[2]!.accuracy).toBe(1); expect(leaked.final.leaked).toBe(4); expect(leaked.final.claimSupported).toBe(false); expect(leaked.final.result).toContain("invalid reuse");
  });
  it("makes class imbalance visible instead of equating a high overall fraction with rare-class success", () => {
    const p = evalProgram(EVAL_SCENARIOS[3]!, "heldout-evidence"), result = runModelEval(p);
    expect(result.final.metrics[2]).toMatchObject({ correct: 6, count: 7, accuracy: 0.857, tp: 0, tn: 6, fp: 0, fn: 1 }); expect(result.final.claimSupported).toBe(false);
    p.report = "majority-only"; const filtered = runModelEval(p);
    expect(filtered.final.metrics[2]).toMatchObject({ split: "filtered", accuracy: 1, count: 6 }); expect(filtered.final.claimSupported).toBe(false);
    p.test.forEach(r => { r.y = 1; }); expect(runModelEval(p).final.metrics[2]).toMatchObject({ count: 0, accuracy: null });
  });
  it("identifies a declared learned stage, not an input sensor or fixed output action", () => {
    const p = evalProgram(fixture, "learned-decision");
    expect(runModelEval(p).final.result).toBe("lab: learned lab-model; test 0/4");
    expect(evalCounterfactuals(p).map(c => runModelEval(c.program).final.result)).toEqual(["lab: learned lab-sensor,lab-model,lab-action; test 0/4", "lab: learned lab-action; test 0/4"]);
  });
  it("fits a genuine threshold and uses stable identity tie-breaking for nearest neighbours", () => {
    const p = evalProgram(fixture, "validation-adjust"); p.candidates = [{ id: "boundary", kind: "threshold", value: 0 }];
    p.train = [{ id: "low", x: 0, y: 0 }, { id: "high", x: 4, y: 1 }];
    expect(runModelEval(p).final.facts[0]!.outcome).toBe("x >= 2");
    p.candidates[0]!.kind = "nearest"; p.test = [{ id: "tie", x: 2, y: 1 }];
    const a = runModelEval(p); p.train.reverse(); expect(runModelEval(p)).toEqual(a); expect(a.final.predictions[0]!.predicted).toBe(1);
  });
  it("rejects empty partitions, overlapping identities, unknown statements, malformed labels and executable input", () => {
    const p = evalProgram(fixture, "heldout-evidence");
    for (const split of ["train", "validation", "test"] as const) expect(evalProgramSchema.safeParse({ ...p, [split]: [] }).success).toBe(false);
    expect(evalProgramSchema.safeParse({ ...p, test: p.train }).success).toBe(false);
    expect(evalProgramSchema.safeParse({ ...p, claim: "the model understands the world" }).success).toBe(false);
    expect(evalProgramSchema.safeParse({ ...p, synthetic: false }).success).toBe(false);
    expect(evalProgramSchema.safeParse({ ...p, candidates: [{ id: "code", kind: "eval", value: "2+2" }] }).success).toBe(false);
    p.train[0]!.y = 2; expect(() => runModelEval(p)).toThrow(/binary/);
    p.train[0]!.y = NaN; expect(() => runModelEval(p)).toThrow();
  });
  it("is bounded, deterministic, non-mutating and snapshots do not alias", () => {
    const p = evalProgram(fixture, "validation-adjust"), before = JSON.stringify(p), result = runModelEval(p);
    expect(runModelEval(p)).toEqual(result); expect(JSON.stringify(p)).toBe(before);
    expect(() => runModelEval(p, 1)).toThrow(/budget/); expect(() => runModelEval(p, 0)).toThrow(/budget/);
    result.final.facts[0]!.outcome = "edited"; expect(result.trace[0]!.facts[0]!.outcome).not.toBe("edited");
  });
});
describe("model-evaluation teaching", () => {
  it("implements all six concrete rows without removing human review of broader claims", () => {
    expect(PENDING_KINDS).not.toContain("model_eval"); const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "model_eval"); expect(rows).toHaveLength(6);
    for (const row of rows) expect(isRenderableTeachingSegment(generatePixelSegment(row, { segmentId: row.skillId })), row.skillId).toBe(true);
  });
  it.each(EVAL_FOCUSES)("%s recomputes revealed evidence, hides future outputs and changes fresh observations and answers", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveEvalState(s));
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]); expect(t.state.derived.snapshot).toMatchObject({ result: null, facts: [], metrics: [], predictions: [], selected: null, claimSupported: null, leaked: 0 });
      expect(t.choices[t.correct]!.label).toBe(evalAnswer(t.state));
      expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(evalCounterfactuals(t.state.program).map(c => runModelEval(c.program).final.result));
    }
    expect(m.guided.state.program.train).not.toEqual(m.misconception.fresh.state.program.train); expect(evalAnswer(m.guided.state)).not.toBe(evalAnswer(m.misconception.fresh.state));
    expect(m.misconception.claimHolds).toBe(false); expect(evalClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    const avoid = new Set([evalAnswer(m.guided.state).toUpperCase()]); expect(evalAnswer(generate(focus, avoid).guided.state)).not.toBe(evalAnswer(m.guided.state));
    expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("rejects tampered model parameters, evidence, choices, claims, exposed task results and unchanged fresh tasks", () => {
    const edits: ((m: EvalModel) => void)[] = [m => { m.beats[1]!.state.derived.snapshot.facts[0]!.outcome = "invented"; }, m => { m.beats[3]!.state.derived.snapshot.metrics[2]!.accuracy = 1; }, m => { m.beats[3]!.state.derived.snapshot.predictions[0]!.predicted = 50; }, m => { m.beats[3]!.state.derived.snapshot.claimSupported = true; }, m => { m.guided.state.cursor = 3; m.guided.state.derived = deriveEvalState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(evalModelSchema.safeParse(m).success).toBe(false); }
  });
  it("honours scored-answer avoidance and fails closed for unknown or exhausted workbenches", () => {
    const m = generate(), answer = evalAnswer(m.guided.state), lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(evalAnswer(generate("validation-adjust", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    const spec = { kind: "model_eval" as const, focus: "validation-adjust", scenario: fixture.id, gradeBand: "68" as const };
    expect(generatePixelSegment({ ...spec, focus: "unknown" }, { segmentId: "unknown" })).toBeNull(); expect(generatePixelSegment({ ...spec, scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment(spec, { segmentId: "exhausted", avoid: new Set(EVAL_SCENARIOS.map(s => runModelEval(evalProgram(s, "validation-adjust")).final.result!)) })).toBeNull();
  });
});
