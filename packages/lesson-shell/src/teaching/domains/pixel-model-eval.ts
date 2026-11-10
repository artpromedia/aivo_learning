import { z } from "zod";

const name = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const row = z.object({ id: name, x: z.number().finite().min(-20).max(20), y: z.number().finite().min(-50).max(50) }).strict();
const candidate = z.object({ id: name, kind: z.enum(["mean", "line", "constant", "threshold", "nearest", "majority"]), value: z.number().finite().min(-50).max(50) }).strict();
export const evalProgramSchema = z.object({
  synthetic: z.literal(true), caseId: name, dataVersion: name, modelVersion: name,
  task: z.enum(["guess", "next", "adjust", "relationship", "pipeline", "challenge"]),
  train: z.array(row).min(1).max(8), validation: z.array(row).min(1).max(8), test: z.array(row).min(1).max(8),
  candidates: z.array(candidate).min(1).max(3), probe: z.number().finite().min(-20).max(20),
  pipeline: z.array(z.object({ id: name, kind: z.enum(["input", "model", "output"]) }).strict()).min(1).max(6),
  claim: z.literal("all-test-match"), report: z.enum(["held-out", "training-report", "leak-test", "majority-only", "first-candidate", "whole-pipeline", "output-only"]),
}).strict().superRefine((p, ctx) => {
  const rows = [...p.train, ...p.validation, ...p.test], classify = (k: string) => ["threshold", "nearest", "majority"].includes(k);
  if (new Set(rows.map(r => r.id)).size !== rows.length) ctx.addIssue({ code: "custom", message: "Row identities must be disjoint across train, validation and test" });
  if (new Set(p.candidates.map(m => m.id)).size !== p.candidates.length || new Set(p.pipeline.map(s => s.id)).size !== p.pipeline.length || !p.pipeline.some(s => s.kind === "model")) ctx.addIssue({ code: "custom", message: "Unique candidates and pipeline stages including a model required" });
  if (p.candidates.some(m => classify(m.kind) !== classify(p.candidates[0]!.kind)) || classify(p.candidates[0]!.kind) && rows.some(r => r.y !== 0 && r.y !== 1)) ctx.addIssue({ code: "custom", message: "Use one task type and binary classification labels" });
  if (["adjust", "pipeline", "challenge"].includes(p.task) !== classify(p.candidates[0]!.kind)) ctx.addIssue({ code: "custom", message: "Candidate type must match experiment" });
});
export type EvalProgram = z.infer<typeof evalProgramSchema>;
type Row = EvalProgram["train"][number];
type Candidate = EvalProgram["candidates"][number];
export const evalMetricSchema = z.object({ split: z.enum(["train", "validation", "test", "filtered"]), count: z.number().int().min(0), correct: z.number().int().min(0), accuracy: z.number().finite().nullable(), mae: z.number().finite().nullable(), tp: z.number().int().min(0), tn: z.number().int().min(0), fp: z.number().int().min(0), fn: z.number().int().min(0) }).strict();
export const evalSnapshotSchema = z.object({ result: z.string().nullable(), event: z.string().nullable(), facts: z.array(z.object({ subject: z.string(), outcome: z.string() }).strict()).max(24), metrics: z.array(evalMetricSchema).max(3), predictions: z.array(z.object({ id: z.string(), predicted: z.number().finite(), observed: z.number().finite() }).strict()).max(8), selected: z.string().nullable(), claimSupported: z.boolean().nullable(), leaked: z.number().int().min(0) }).strict();
export type EvalSnapshot = z.infer<typeof evalSnapshotSchema>;
export function runModelEval(value: EvalProgram, budget = 4096) {
  const p = evalProgramSchema.parse(value);
  if (!Number.isInteger(budget) || budget < 1 || budget > 16384) throw new RangeError("Invalid model work budget");
  let work = 0;
  const tick = () => { if (++work > budget) throw new RangeError("Model work budget exhausted"); };
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const classify = ["threshold", "nearest", "majority"].includes(p.candidates[0]!.kind);
  const training = p.report === "leak-test" ? [...p.train, ...p.test] : p.train;
  const fit = (c: Candidate) => {
    const meanX = training.reduce((s, r) => { tick(); return s + r.x; }, 0) / training.length;
    const meanY = training.reduce((s, r) => { tick(); return s + r.y; }, 0) / training.length;
    let slope = 0, intercept = meanY, boundary = 0, direction = 1;
    if (c.kind === "line") {
      const denominator = training.reduce((s, r) => { tick(); return s + (r.x - meanX) ** 2; }, 0);
      slope = denominator === 0 ? 0 : training.reduce((s, r) => { tick(); return s + (r.x - meanX) * (r.y - meanY); }, 0) / denominator;
      intercept = meanY - slope * meanX;
    }
    if (c.kind === "threshold") {
      const xs = [...new Set(training.map(r => r.x))].sort((a, b) => a - b), boundaries = [xs[0]! - 1, ...xs.slice(1).map((x, i) => (x + xs[i]!) / 2), xs.at(-1)! + 1];
      let best = Infinity;
      for (const b of boundaries) for (const d of [1, -1]) {
        const errors = training.reduce((s, r) => { tick(); return s + Number(Number(d === 1 ? r.x >= b : r.x < b) !== r.y); }, 0);
        if (errors < best) { best = errors; boundary = b; direction = d; }
      }
    }
    const predict = (x: number) => {
      tick();
      if (c.kind === "constant") return c.value;
      if (c.kind === "line") return intercept + slope * x;
      if (c.kind === "mean") return meanY;
      if (c.kind === "majority") return Number(meanY > 0.5);
      if (c.kind === "threshold") return Number(direction === 1 ? x >= boundary : x < boundary);
      const nearest = [...training].sort((a, b) => { tick(); return Math.abs(a.x - x) - Math.abs(b.x - x) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
      return nearest[0]!.y;
    };
    return { id: c.id, predict, summary: c.kind === "line" ? `y=${round(slope)}x+${round(intercept)}` : c.kind === "threshold" ? `x ${direction === 1 ? ">=" : "<"} ${boundary}` : c.kind === "nearest" ? `${training.length} training neighbours; identity tie break` : `${c.kind} ${round(c.kind === "constant" ? c.value : c.kind === "majority" ? Number(meanY > 0.5) : meanY)}` };
  };
  const evaluate = (model: ReturnType<typeof fit>, rows: Row[], split: z.infer<typeof evalMetricSchema>["split"]) => {
    let correct = 0, totalError = 0, tp = 0, tn = 0, fp = 0, fn = 0;
    const predictions = rows.map(r => {
      const y = model.predict(r.x); if (Math.abs(y - r.y) < 1e-9) correct++; totalError += Math.abs(y - r.y);
      if (classify) { if (y === 1 && r.y === 1) tp++; else if (y === 0 && r.y === 0) tn++; else if (y === 1) fp++; else fn++; }
      return { id: r.id, predicted: round(y), observed: r.y };
    });
    return { metric: { split, count: rows.length, correct, accuracy: classify && rows.length ? round(correct / rows.length) : null, mae: !classify && rows.length ? round(totalError / rows.length) : null, tp, tn, fp, fn }, predictions };
  };
  const initial: EvalSnapshot = { result: null, event: null, facts: [], metrics: [], predictions: [], selected: null, claimSupported: null, leaked: 0 }, state = structuredClone(initial), trace: EvalSnapshot[] = [];
  const emit = (event: string) => { tick(); state.event = event; trace.push(structuredClone(state)); };
  const models = p.candidates.map(fit);
  state.facts = models.map(m => ({ subject: m.id, outcome: m.summary })); state.leaked = training.filter(r => p.test.some(t => t.id === r.id)).length;
  emit("fit training rows only unless explicitly contaminated");
  const validation = models.map(m => evaluate(m, p.validation, "validation"));
  let index = 0;
  if (p.report !== "first-candidate") validation.forEach((v, i) => { if (classify ? v.metric.correct > validation[index]!.metric.correct : v.metric.mae! < validation[index]!.metric.mae!) index = i; });
  const model = models[index]!; state.selected = model.id; state.metrics = [validation[index]!.metric];
  state.facts.push(...validation.map((v, i) => ({ subject: `validation ${models[i]!.id}`, outcome: classify ? `${v.metric.correct}/${v.metric.count}` : `MAE ${v.metric.mae}` })));
  emit("select by validation; ties keep candidate order");
  const split = p.report === "training-report" ? "train" : p.report === "majority-only" ? "filtered" : "test";
  const rows = split === "train" ? p.train : split === "filtered" ? p.test.filter(r => r.y === 0) : p.test;
  const checked = evaluate(model, rows, split), fullTest = evaluate(model, p.test, "test");
  state.metrics = [evaluate(model, p.train, "train").metric, validation[index]!.metric, checked.metric]; state.predictions = checked.predictions;
  state.claimSupported = state.leaked === 0 && split === "test" && fullTest.metric.correct === p.test.length;
  const stages = p.pipeline.filter(s => p.report === "whole-pipeline" || s.kind === (p.report === "output-only" ? "output" : "model")).map(s => s.id);
  state.facts.push({ subject: "fixture claim: all test predictions match", outcome: state.claimSupported ? "supported on these fixture rows only" : "not supported by independent fixture checks" }, { subject: "scope", outcome: "No real-world truth, causality, intent or certification follows from this toy check." }, { subject: "data and model versions", outcome: `${p.dataVersion}; ${p.modelVersion}` });
  const m = checked.metric, prefix = state.leaked ? "invalid reuse; " : "";
  state.result = `${p.caseId}: ${prefix}${p.task === "pipeline" ? `learned ${stages.join(",")}; ${split} ${m.correct}/${m.count}` : classify ? `${split} ${m.correct}/${m.count}; TP${m.tp} TN${m.tn} FP${m.fp} FN${m.fn}` : `${split} MAE ${m.mae}; next ${round(model.predict(p.probe))}`}`;
  emit("check held-out observations; predictions are not outside facts");
  return { initial, trace, final: structuredClone(state), work };
}
export type EvalMisconception = "fit-is-test" | "test-leak" | "ignore-minority" | "skip-validation" | "all-is-ai" | "action-is-ai" | "constant-guess" | "wrong-fit";
export function evalCounterfactuals(p: EvalProgram): { misconception: EvalMisconception; program: EvalProgram }[] {
  const x = structuredClone(p), y = structuredClone(p);
  let names: [EvalMisconception, EvalMisconception];
  if (["guess", "next", "relationship"].includes(p.task)) {
    x.candidates = [{ id: p.candidates[0]!.id, kind: "constant", value: 0 }]; y.candidates = [{ id: p.candidates[0]!.id, kind: p.candidates[0]!.kind === "mean" ? "line" : "mean", value: 0 }]; names = ["constant-guess", "wrong-fit"];
  } else if (p.task === "pipeline") { x.report = "whole-pipeline"; y.report = "output-only"; names = ["all-is-ai", "action-is-ai"]; }
  else if (p.task === "adjust") { x.report = "first-candidate"; y.report = "leak-test"; names = ["skip-validation", "test-leak"]; }
  else { x.report = "training-report"; y.report = "majority-only"; names = ["fit-is-test", "ignore-minority"]; }
  return [{ misconception: names[0], program: x }, { misconception: names[1], program: y }];
}
