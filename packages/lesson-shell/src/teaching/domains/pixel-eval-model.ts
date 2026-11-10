import { z } from "zod";
import { evalProgramSchema, evalSnapshotSchema, runModelEval, evalCounterfactuals } from "./pixel-model-eval.js";
import { EVAL_FOCUSES } from "./pixel-eval-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const evalStateSchema = z.object({ evaluation: z.literal("workbench"), program: evalProgramSchema, cursor: z.number().int().min(0).max(7), derived: z.object({ snapshot: evalSnapshotSchema, trace: z.array(evalSnapshotSchema).max(7) }).strict() }).strict();
export type EvalState = z.infer<typeof evalStateSchema>;
export type EvalModel = PixelModel<EvalState, "result", "ignore-evaluation", typeof EVAL_FOCUSES[number]>;
export function deriveEvalState(s: Omit<EvalState, "derived">): EvalState["derived"] {
  const run = runModelEval(s.program);
  if (s.cursor > run.trace.length) throw new RangeError("Cursor beyond model trace");
  const trace = run.trace.slice(0, s.cursor); return { snapshot: trace.at(-1) ?? run.initial, trace };
}
export function evalAnswer(s: EvalState): string { return runModelEval(s.program).final.result!; }
export function evalClaimHolds(s: EvalState, _claim: EvalModel["misconception"]["claim"]): boolean {
  return evalAnswer(s) === runModelEval(evalCounterfactuals(s.program)[0]!.program).final.result;
}
export const evalModelSchema = pixelModelSchemaForKind<typeof evalStateSchema, ["result"], ["ignore-evaluation"], [...typeof EVAL_FOCUSES]>("model_eval", {
  state: evalStateSchema, asks: ["result"], claims: ["ignore-evaluation"], focuses: [...EVAL_FOCUSES], derive: deriveEvalState, answer: evalAnswer, claim: evalClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.facts.length === 0 && s.derived.snapshot.event === null,
});
