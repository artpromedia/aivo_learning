import { runTextTrace, type TextProgram } from "./pixel-text-trace.js";
import { bothBranches, comparisonProgram, deriveTraceState, outputNotation, textTraceModelSchema, traceAnswer, traceClaimHolds, type TraceClaim, type TraceModel, type TraceState } from "./pixel-trace-model.js";
import { TRACE_FOCUSES, TRACE_SCENARIOS, traceProgram, type TraceFocus, type TraceScenario } from "./pixel-trace-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const titles: Record<TraceFocus, string> = { "memory-update": "Change a memory box", "branch-path": "Follow just one path", "value-types": "Keep text and numbers distinct", "nested-rules": "Follow rules inside rules", "control-choice": "Repeat a fixed count, then check a rule" };
export const TRACE_MISCONCEPTIONS = ["assignment-as-comparison", "read-before-update", "else-also-runs", "string-as-number"] as const;
function stateFor(scenario: TraceScenario, focus: TraceFocus, cursor = 0): TraceState {
  const raw = { language: "tiny" as const, program: traceProgram(scenario, focus), cursor };
  return { ...raw, derived: deriveTraceState(raw) };
}
export function traceDistractors(program: TextProgram, focus: TraceFocus): { label: string; feedback: string }[] {
  const output = (p: TextProgram) => outputNotation(runTextTrace(p).console);
  if (focus === "value-types") return [
    { label: output({ ...program, inputs: [Number(program.inputs![0])] }), feedback: `That treats the quoted input as a number. Here the input is ${JSON.stringify(program.inputs![0])}, with quotes. The equality test is false, so only else prints.` },
    { label: output(bothBranches(program)), feedback: "That prints both paths. The text and number are not equal here. Only the else path runs." },
  ];
  const old = output({ ...program, instructions: program.instructions.filter((_, i) => i !== 1) });
  return [
    focus === "memory-update" ? { label: output(comparisonProgram(program)), feedback: "That uses = as a comparison. Here = stores the new sum in stars. The print line reads that new value, not true or false." } : { label: output(bothBranches(program)), feedback: "That runs else as well as the chosen path. Each if here chooses one path only. The extra updates change the output." },
    { label: old, feedback: `That skips the first update to stars. The stars = stars + ${program.instructions[1]?.op === "set" && program.instructions[1].value.type === "binary" && program.instructions[1].value.right.type === "literal" ? program.instructions[1].value.right.value : ""} line runs before the later lines read stars.` },
  ];
}
function taskFor(scenario: TraceScenario, focus: TraceFocus, segmentId: string, id: string, young: boolean): TraceModel["guided"] {
  const state = stateFor(scenario, focus), answer = traceAnswer(state), correct = pixelChoicePosition(segmentId, id), choices: TraceModel["guided"]["choices"] = [...traceDistractors(state.program, focus)];
  choices.splice(correct, 0, { label: answer });
  return { id, state, ask: "output", prompt: young ? "Read the input. Run each line in order. What will print?" : "Using the shown input, run this program in order. What will the output console contain? Quotes mark text; · separates outputs.", choices, correct,
    hints: [focus === "value-types" ? "Quotes mark text. Equal text and a number are different types here." : young ? "= puts a new value in the box. Read that value on the next line." : "Read the current variable value. Assignment replaces it; each if chooses one branch."], right: `Yes. This program prints ${answer}.` };
}
export function generateTextTraceModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): TraceModel | null {
  if (spec.kind !== "text_trace" || !TRACE_FOCUSES.includes(spec.focus as TraceFocus) || !TRACE_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as TraceFocus, young = spec.gradeBand === "prek2" || spec.gradeBand === "35", excluded = new Set([...avoid].map(normalizePixelAnswer));
  const scenarios = [...TRACE_SCENARIOS.filter(s => s.id === spec.scenario), ...TRACE_SCENARIOS.filter(s => s.id !== spec.scenario)];
  const candidates = scenarios.map(scenario => { const state = stateFor(scenario, focus); return { scenario, state, result: runTextTrace(state.program), answer: traceAnswer(state) }; });
  for (const demo of candidates) {
    const values = [demo.answer, ...demo.result.trace.flatMap(r => [...r.console, ...Object.values(r.variables)].map(v => JSON.stringify(v)))];
    if (values.some(value => excluded.has(normalizePixelAnswer(value)))) continue;
    for (const guided of candidates) for (const fresh of candidates) {
      if (new Set([demo.scenario.id, guided.scenario.id, fresh.scenario.id]).size !== 3 || guided.answer === fresh.answer || [guided.answer, fresh.answer].some(a => excluded.has(normalizePixelAnswer(a)))) continue;
      const cursors = [...new Set([0, 1, 2, demo.result.trace.length - 1, demo.result.trace.length])];
      const explanation = focus === "value-types" ? "Quotes change the type. Text does not become a number just because the characters look like digits." : focus === "control-choice" ? "Repeat runs a fixed count. The if inside checks the current value each time." : focus === "nested-rules" ? "The outer rule chooses a path first. Only a rule on that path can run." : focus === "branch-path" ? "Only one path runs. Else does not run after a true branch." : young ? "= changes the box. The next line uses its new value." : "Assignment stores the sum. It is not the equality comparison ==.";
      const beats = cursors.map((cursor, i) => { const state = stateFor(demo.scenario, focus, cursor); return { id: `trace-model-${i}`, state,
        caption: i === 0 ? young ? "Our helper reads one line at a time. Start with the input." : "Our helper follows this tiny teaching language. Read the input first; then follow the line pointer." : cursor === demo.result.trace.length ? `The output is ${demo.answer}.` : `Line ${state.derived.currentLine} has run. Read the memory boxes before the next line.`, ...(i === 2 ? { why: explanation } : {}) }; });
      const claim: TraceClaim = focus === "memory-update" ? "assign-compares" : focus === "value-types" ? "string-is-number" : "else-also-runs";
      const before = stateFor(demo.scenario, focus, focus === "memory-update" ? 1 : 2), after = stateFor(demo.scenario, focus, focus === "memory-update" ? 2 : demo.result.trace.length);
      const wrong = traceDistractors(demo.state.program, focus)[0]!;
      const feedback = focus === "memory-update" ? `The first value in stars is ${before.derived.variables.find(v => v.name === "stars")!.value}. After assignment it is ${after.derived.variables.find(v => v.name === "stars")!.value}, not true or false.` : focus === "value-types" ? `The input is text ${JSON.stringify(demo.state.program.inputs![0])}. The target is a number. They are not equal. Only else prints ${demo.answer}.` : `This program prints ${demo.answer}. Running both paths would print ${wrong.label}. Each if chooses one path.`;
      const model: TraceModel = { kind: "text_trace", family: "C03", focus, construct: titles[focus], beats,
        guided: taskFor(guided.scenario, focus, segmentId, "guided", young),
        misconception: { id: "trace-claim", prompt: focus === "memory-update" ? "The = line compares values and stores true or false. Is that true here?" : focus === "value-types" ? "This quoted input is equal to the target number. Is that true here?" : "After the true path, else also runs. Is that true here?", state: before, claim: { type: claim, params: {} }, claimHolds: traceClaimHolds(before, { type: claim, params: {} }), feedbackYes: feedback, feedbackNo: `Right. ${feedback}`,
          reteach: [{ id: "trace-before", state: before, caption: "Pause here. Read the current memory boxes." }, { id: "trace-after", state: after, caption: feedback, why: explanation }], fresh: taskFor(fresh.scenario, focus, segmentId, "fresh", young) },
        themes: [{ variant: "plain", label: "Helper", nouns: {} }, { variant: "space", label: "Robot", nouns: { helper: "robot" } }],
      };
      const parsed = textTraceModelSchema.safeParse(model);
      if (parsed.success) return parsed.data;
    }
  }
  return null;
}
