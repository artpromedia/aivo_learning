import type { EvalProgram } from "./pixel-model-eval.js";

export const EVAL_FOCUSES = ["chart-guess", "next-trial", "validation-adjust", "observed-line", "learned-decision", "heldout-evidence"] as const;
export type EvalFocus = typeof EVAL_FOCUSES[number];
export const EVAL_SCENARIOS = [
  { id: "lab-workbench", prefix: "lab", offset: 0, count: 3 },
  { id: "pond-workbench", prefix: "pond", offset: 2, count: 4 },
  { id: "dune-workbench", prefix: "dune", offset: 4, count: 5 },
  { id: "glen-workbench", prefix: "glen", offset: 6, count: 6 },
] as const;
export type EvalScenario = typeof EVAL_SCENARIOS[number];
export function evalProgram(s: EvalScenario, focus: EvalFocus): EvalProgram {
  const id = (x: string) => `${s.prefix}-${x}`, classify = ["validation-adjust", "learned-decision", "heldout-evidence"].includes(focus);
  const rows = (split: string, data: number[][]) => data.map(([x, y], i) => ({ id: id(`${split}-${i}`), x: x! + s.offset, y: classify ? y! : y! + s.offset }));
  return { synthetic: true, caseId: s.prefix, dataVersion: id("data-v1"), modelVersion: id("model-v1"),
    task: focus === "chart-guess" ? "guess" : focus === "next-trial" ? "next" : focus === "observed-line" ? "relationship" : focus === "validation-adjust" ? "adjust" : focus === "learned-decision" ? "pipeline" : "challenge",
    train: rows("train", classify ? [[0, 0], [4, 1], [8, 0]] : [[0, 0], [2, 4], [4, 8]]),
    validation: rows("valid", classify ? [[3, 0], [5, 0]] : [[1, 2], [3, 6]]),
    test: rows("test", classify ? [...Array.from({ length: s.count }, (_, i) => [3 + i / 10, 0]), [0.4, 1]] : [[5, 10], [6, 12]]),
    candidates: (focus === "validation-adjust" ? ["nearest", "threshold"] : [focus === "heldout-evidence" ? "majority" : focus === "learned-decision" ? "nearest" : focus === "chart-guess" ? "mean" : "line"]).map((kind, i) => ({ id: id(`fit-${i}`), kind: kind as EvalProgram["candidates"][number]["kind"], value: 0 })),
    probe: 7 + s.offset, pipeline: [{ id: id("sensor"), kind: "input" }, { id: id("model"), kind: "model" }, { id: id("action"), kind: "output" }], claim: "all-test-match", report: "held-out" };
}
