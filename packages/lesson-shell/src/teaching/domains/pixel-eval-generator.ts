import { runModelEval, evalCounterfactuals, type EvalProgram, type EvalMisconception } from "./pixel-model-eval.js";
import { evalModelSchema, deriveEvalState, evalAnswer, evalClaimHolds, type EvalModel, type EvalState } from "./pixel-eval-model.js";
import { EVAL_FOCUSES, EVAL_SCENARIOS, evalProgram, type EvalFocus, type EvalScenario } from "./pixel-eval-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<EvalFocus, { title: string; rule: string; prompt: string }> = {
  "chart-guess": { title: "Make a bounded chart guess", rule: "Find the average of the observed numbers. A guess is not a promise.", prompt: "What average prediction and new-row error does this model compute?" },
  "next-trial": { title: "Predict a next trial", rule: "Fit a line to the training observations. Check new trials before trusting its predictions.", prompt: "What next prediction and held-out error does the fitted line compute?" },
  "validation-adjust": { title: "Adjust after checking output", rule: "Compare candidates on validation rows. Keep test rows separate until the final check.", prompt: "Which test results follow after choosing with validation evidence?" },
  "observed-line": { title: "Model an observed relationship", rule: "Fit coefficients from observed training pairs. A fitted relationship is not proof of a cause.", prompt: "What prediction and held-out error follow from these fitted coefficients?" },
  "learned-decision": { title: "Locate the learned decision", rule: "The model stage calculates predictions from examples. Sensors and fixed actions do not learn or understand.", prompt: "Where is the learned prediction made, and what do independent test rows show?" },
  "heldout-evidence": { title: "Challenge a model with evidence", rule: "Count both classes, including missed rare cases. Training results do not establish success on new data.", prompt: "What do the complete held-out counts show about this synthetic model?" },
};
const feedback: Record<EvalMisconception, string> = {
  "fit-is-test": "That reports training matches instead of independent test evidence.",
  "test-leak": "That trains on test observations. The model check is contaminated even if matches increase.",
  "ignore-minority": "That drops the rare class instead of checking every test row.",
  "skip-validation": "That keeps the first model without comparing validation results.",
  "all-is-ai": "That labels fixed input and output stages as learned decisions.",
  "action-is-ai": "That mistakes the fixed action for the learned prediction.",
  "constant-guess": "That uses a constant instead of fitting the stated model.",
  "wrong-fit": "That fits a different kind of model to the same training rows.",
};
export function evalState(program: EvalProgram, cursor = 0): EvalState {
  const raw = { evaluation: "workbench" as const, program, cursor }; return { ...raw, derived: deriveEvalState(raw) };
}
function taskFor(s: EvalScenario, focus: EvalFocus, segmentId: string, id: string): EvalModel["guided"] {
  const program = evalProgram(s, focus), state = evalState(program), actual = evalAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = evalCounterfactuals(program).map(c => ({ label: runModelEval(c.program).final.result!, feedback: `${feedback[c.misconception]} Follow the workbench rules.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The workbench gives ${actual}. ${copy[focus].rule}` };
}
export function generateModelEvalModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): EvalModel | null {
  if (!EVAL_FOCUSES.includes(spec.focus as EvalFocus) || !EVAL_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as EvalFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...EVAL_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = evalProgram(demo, focus), run = runModelEval(program), changed = evalCounterfactuals(program)[0]!, bad = runModelEval(changed.program);
    if ([run, bad].some(r => r.trace.some(t => t.result !== null && excluded.has(normalizePixelAnswer(t.result))))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "eval-guided"), fresh = taskFor(b, focus, segmentId, "eval-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const state = evalState(program), explanation = `${feedback[changed.misconception]} The changed workbench gives ${bad.final.result}. The original gives ${run.final.result}.`;
      const model: EvalModel = { kind: "model_eval", family: "C12", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `eval-model-${cursor}`, state: evalState(program, cursor), caption: cursor === 0 ? `Workbench only. ${c.rule}` : `Workbench trace: ${run.trace[cursor - 1]!.event}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "eval-check", prompt: `${feedback[changed.misconception]} Would that change leave the simulated result unchanged?`, state, claim: { type: "ignore-evaluation", params: {} }, claimHolds: evalClaimHolds(state, { type: "ignore-evaluation", params: {} }), feedbackYes: explanation, feedbackNo: `Right. ${explanation}`,
          reteach: [{ id: "eval-changed", state: evalState(changed.program, bad.trace.length), caption: `Changed workbench: ${bad.final.result}.` }, { id: "eval-original", state: evalState(program, run.trace.length), caption: `Original workbench: ${run.final.result}.`, why: "Fixture observations only. Predictions are not verified facts about the world. Models do not think or want outcomes." }], fresh } };
      const parsed = evalModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
