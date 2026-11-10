import { runModules, type ModuleProgram } from "./pixel-modules.js";
import { moduleAnswer, moduleClaimHolds, moduleContractModelSchema, deriveModuleState, type ModuleState, type ModuleModel } from "./pixel-module-model.js";
import { MODULE_FOCUSES, MODULE_SCENARIOS, moduleProgram, type ModuleFocus, type ModuleScenario } from "./pixel-module-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<ModuleFocus, { title: string; rule: string; prompt: string; ask: ModuleModel["guided"]["ask"] }> = {
  "procedure-return": { title: "Bind a value and return a result", rule: "Bind the argument to the local parameter. Follow its changes, then send the return value to the caller.", prompt: "What number does the procedure return to the caller?", ask: "returned" },
  "parameter-copy": { title: "Keep caller and parameter separate", rule: "A numeric argument is copied into the parameter. Changing that local value does not change the caller's input.", prompt: "After this call, what number remains in the caller's input variable?", ask: "caller" },
  "print-return": { title: "Separate console output from a return", rule: "Print sends a number to the console. Only return sends a number back to the caller. A void procedure returns none.", prompt: "Which pair describes the printed output and the value returned to the caller?", ask: "contrast" },
  "argument-count": { title: "Check a procedure interface", rule: "The call must supply exactly as many arguments as the interface has parameters. A missing argument is not silently filled in.", prompt: "Does this call run, or what exact interface refusal does it report?", ask: "error" },
  "define-before-call": { title: "Make a procedure available before calling", rule: "In this teaching language, define makes a procedure available. A call before that instruction is refused.", prompt: "Does this call run, or what exact definition refusal does it report?", ask: "error" },
  "component-chain": { title: "Connect components through returns", rule: "The outer procedure calls the helper through its interface. The helper returns a value; the outer procedure changes it and returns again.", prompt: "What number returns from the outer procedure after both components finish?", ask: "returned" },
  "object-method": { title: "Trace an explicit object-state change", rule: "This method adds the input to the object's total, then writes the new field explicitly. Its local parameter is separate from the caller's input.", prompt: "What number is stored in object.total after this method call?", ask: "object" },
  "reuse-procedure": { title: "Reuse a procedure with a new argument", rule: "Both calls use the same procedure body. Each call binds its own argument and returns its own result.", prompt: "What number does the second call return? Follow its new argument, not the first call's value.", ask: "returned" },
};
function stateFor(program: ModuleProgram, cursor = 0): ModuleState { const state = { module: "contract" as const, program, cursor }; return { ...state, derived: deriveModuleState(state) }; }
function taskFor(s: ModuleScenario, focus: ModuleFocus, segmentId: string, id: string): ModuleModel["guided"] {
  const program = moduleProgram(s, focus), state = stateFor(program), c = copy[focus], actual = moduleAnswer(state, c.ask), correct = pixelChoicePosition(segmentId, id);
  let wrong: { label: string; feedback: string }[];
  const choice = (label: string, why: string) => ({ label, feedback: `${why} Here the call gives ${actual}, not ${label}.` });
  const returned = moduleAnswer(stateFor(moduleProgram(s, "procedure-return")), "returned");
  if (focus === "print-return") wrong = [choice(`print ${returned}; return ${returned}`, "That treats print as return. This procedure has no return instruction."), choice(`print none; return ${returned}`, "That replaces print with return. The actual instruction writes to the console.")];
  else if (focus === "argument-count" || focus === "define-before-call") {
    const other = moduleAnswer(stateFor(moduleProgram(s, focus === "argument-count" ? "define-before-call" : "argument-count")), "error");
    wrong = [choice("Call accepted", "That ignores the required interface or definition check before the procedure body can run."), choice(other, focus === "argument-count" ? "The definition has already run. The call has zero arguments for one parameter." : "This call supplies one argument. Its problem is that define has not run yet.")];
  } else if (focus === "parameter-copy") wrong = [choice(returned, "That copies a local parameter change back into the caller's input."), choice(String(s.input + 2 * s.amount), "That applies the local addition twice to the caller. The caller's input is never assigned by this procedure.")];
  else if (focus === "object-method") wrong = [choice(String(s.total), "That ignores the explicit object field write in this call."), choice(String(s.input), "That replaces the object total with only the caller's input, skipping the addition.")];
  else wrong = [choice(String(s.input), "That returns the original argument without following the local changes."), choice(focus === "component-chain" || focus === "reuse-procedure" ? returned : "none", focus === "component-chain" ? "That stops at the helper's return and skips the outer component's addition." : focus === "reuse-procedure" ? "That repeats the first call's result instead of binding the second call's new argument." : "That ignores the explicit return instruction in this call.")];
  wrong.splice(correct, 0, { label: actual, feedback: "" });
  const choices = wrong.map((c, i) => i === correct ? { label: c.label } : c);
  return { id, state, ask: c.ask, prompt: c.prompt, correct, choices, hints: [c.rule], right: `Yes. The call gives ${actual}. ${c.rule}` };
}
function misconception(s: ModuleScenario, focus: ModuleFocus) {
  const badFocus: ModuleFocus = focus === "print-return" ? focus : focus === "argument-count" || focus === "define-before-call" ? focus : "parameter-copy";
  const program = moduleProgram(s, badFocus), fixed = moduleProgram(s, "procedure-return"), r = runModules(program).final, good = runModules(fixed).final;
  const type: ModuleModel["misconception"]["claim"]["type"] = badFocus === "print-return" ? "print-is-return" : badFocus === "parameter-copy" ? "parameter-mutates-caller" : "bad-call-allowed";
  const prompt = type === "print-is-return" ? "This print instruction also returns its number to the caller. Is that true here?" : type === "parameter-mutates-caller" ? "Changing this numeric parameter also changes the caller's input. Is that true here?" : "This call can ignore the definition or argument count rule and run normally. Is that true here?";
  const feedback = type === "print-is-return" ? `The console prints ${r.console.join(", ")}, but the call returns none. Replacing print with return sends ${good.returned} to the caller.` : type === "parameter-mutates-caller" ? `The local parameter becomes ${r.returned}. The caller's input remains ${r.variables.input}; the call does not assign to it.` : `${r.error}. After correcting the call order and argument list, the procedure returns ${good.returned}.`;
  return { program, fixed, type, prompt, feedback };
}
export function generateModuleContractModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): ModuleModel | null {
  if (!MODULE_FOCUSES.includes(spec.focus as ModuleFocus) || !MODULE_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as ModuleFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...MODULE_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = moduleProgram(demo, focus), run = runModules(program), claim = misconception(demo, focus), bad = runModules(claim.program), fixed = runModules(claim.fixed);
    const exposed = [moduleAnswer(stateFor(program), c.ask), ...[run, bad, fixed].flatMap(r => r.trace.flatMap(s => [...(s.error ? [s.error] : []), s.returned === null ? "none" : String(s.returned), ...s.console.map(String), ...s.calls.filter(c => c.complete).map(c => String(c.returned ?? "none"))]))];
    if (exposed.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
    for (const guided of pool.filter(s => s.id !== demo.id)) for (const fresh of pool.filter(s => s.id !== demo.id && s.id !== guided.id)) {
      const g = taskFor(guided, focus, segmentId, "guided"), f = taskFor(fresh, focus, segmentId, "fresh");
      if (g.choices[g.correct]!.label === f.choices[f.correct]!.label || [g, f].some(t => t.choices.some(c => excluded.has(normalizePixelAnswer(c.label))))) continue;
      const cursors = [...new Set([0, 1, Math.floor(run.trace.length / 2), Math.max(1, run.trace.length - 1), run.trace.length])].sort((a, b) => a - b);
      const before = stateFor(claim.program, claim.type === "parameter-mutates-caller" ? Math.min(3, bad.trace.length) : bad.trace.length), after = stateFor(claim.fixed, fixed.trace.length);
      const model: ModuleModel = { kind: "module_contract", family: "C07", focus, construct: c.title,
        beats: cursors.map((cursor, i) => { const state = stateFor(program, cursor); return { id: `module-model-${i}`, state, caption: cursor === 0 ? c.rule : state.derived.snapshot.note, ...(i === cursors.length - 1 ? { why: c.rule } : {}) }; }), guided: g,
        misconception: { id: "module-check", prompt: claim.prompt, state: stateFor(claim.program), claim: { type: claim.type, params: {} }, claimHolds: moduleClaimHolds(stateFor(claim.program), { type: claim.type, params: {} }), feedbackYes: claim.feedback, feedbackNo: `Right. ${claim.feedback}`,
          reteach: [{ id: "module-before", state: before, caption: claim.feedback }, { id: "module-after", state: after, caption: `This procedure now returns ${after.derived.snapshot.returned}. Caller input is ${after.derived.snapshot.variables.input}.`, why: "Only explicit assignments change caller or object state. Printing, binding and returning are different actions." }], fresh: f },
        themes: [{ variant: "plain", label: "Plain example", nouns: {} }, { variant: "space", label: "Space helper", nouns: { procedure: "mission procedure" } }] };
      const parsed = moduleContractModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
