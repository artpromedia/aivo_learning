import { runDebugBench, type DebugBench } from "./pixel-debug-bench.js";
import { debugAnswer, debugClaimHolds, debugTestModelSchema, deriveDebugState, type DebugAsk, type DebugModel, type DebugState } from "./pixel-debug-model.js";
import { DEBUG_FOCUSES, DEBUG_SCENARIOS, debugFixture, type DebugFocus, type DebugScenario } from "./pixel-debug-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const askFor: Record<DebugFocus, DebugAsk> = { "find-mismatch": "failing-test", "minimal-repair": "minimal-fix", "next-check": "next-check", "isolate-cause": "minimal-fix" };
export const DEBUG_MISCONCEPTIONS = ["two-changes-at-once", "one-test-proves-correct", "symptom-not-cause"] as const;
function stateFor(s: DebugScenario, visibility: DebugState["visibility"], activeRepair: number | null = null): DebugState {
  const data: DebugBench = { program: debugFixture(s), rule: { limit: s.limit, boost: s.boost }, repairs: [
    { edits: [{ op: "condition-limit", value: s.limit + 1 }] },
    { edits: [{ op: "add-output", value: s.boost }] },
    { edits: [{ op: "condition-limit", value: s.limit + 1 }, { op: "add-output", value: 0 }] },
  ], plans: [[0, 1, 2], [1], [0, 2]] };
  const raw = { bench: "debug" as const, data, activeRepair, visibility };
  return { ...raw, derived: deriveDebugState(raw) };
}
function taskFor(s: DebugScenario, focus: DebugFocus, segmentId: string, id: string): DebugModel["guided"] {
  const ask = askFor[focus], state = stateFor(s, ask === "next-check" ? "inputs" : "compare"), run = runDebugBench(state.data), answer = debugAnswer(state, ask);
  let choices: DebugModel["guided"]["choices"];
  if (ask === "failing-test") choices = run.caseLabels.filter(label => label !== answer).map(label => {
    const i = run.caseLabels.indexOf(label), row = state.derived.cases[i]!;
    return { label, feedback: `For ${label}, expected and actual both show ${row.actual}. Check the input whose two values differ.` };
  });
  else if (ask === "minimal-fix") choices = run.repairs.filter(r => r.label !== answer).map(r => ({ label: r.label, feedback: r.changes > 1
    ? `That changes ${r.changes} places at once. This input boundary needs just one condition change. Then rerun every test.`
    : `That changes the print line, not the boundary rule. It keeps only ${r.kept} of the ${run.oldPassing} earlier matching tests.` }));
  else choices = run.plans.filter(p => p.label !== answer).map(p => ({ label: p.label, feedback: p.label === run.plans[1]!.label
    ? "That checks only the repaired input. The earlier matching inputs also need checks, so we do not lose their behavior."
    : "That checks only the earlier matching inputs. It misses the input at the boundary where the bug appeared." }));
  const correct = pixelChoicePosition(segmentId, id); choices.splice(correct, 0, { label: answer });
  const prompt = ask === "failing-test" ? "Compare expected and actual. Which input shows the bug?" : ask === "minimal-fix" ? "Choose one change that fixes the bug. Keep all earlier matching tests working." : "After trying a repair, which checks cover the bug and all earlier matching inputs?";
  return { id, state, ask, prompt: `${s.subject}. ${prompt}`, choices, correct,
    hints: [ask === "failing-test" ? "A matching test is one clue, not proof that every input works." : ask === "minimal-fix" ? "Change the cause in the condition, not the output symptom. Try one change at a time." : "Check the boundary again. Rerun the old checks too."], right: `Yes. ${answer.replace(/\.$/, "")}. We checked the program and the test rule.` };
}
export function generateDebugTestModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): DebugModel | null {
  if (spec.kind !== "debug_test" || !DEBUG_FOCUSES.includes(spec.focus as DebugFocus) || !DEBUG_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as DebugFocus, excluded = new Set([...avoid].map(normalizePixelAnswer));
  const scenarios = [...DEBUG_SCENARIOS.filter(s => s.id === spec.scenario), ...DEBUG_SCENARIOS.filter(s => s.id !== spec.scenario)];
  const candidates = scenarios.map(s => ({ s, task: taskFor(s, focus, segmentId, "guided") }));
  for (const demo of scenarios) {
    const before = stateFor(demo, "results"), run = runDebugBench(before.data), repaired = stateFor(demo, "results", run.minimal);
    const exposed = [...run.outputs, ...run.caseLabels, ...run.repairs.map(r => r.label), ...run.plans.map(p => p.label), ...repaired.derived.cases.flatMap(c => [c.expected, c.actual ?? ""])];
    if (exposed.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
    for (const guided of candidates) for (const fresh of candidates) {
      if (new Set([demo.id, guided.s.id, fresh.s.id]).size !== 3) continue;
      if ([guided.task, fresh.task].some(t => excluded.has(normalizePixelAnswer(t.choices[t.correct]!.label)))) continue;
      const mismatch = before.derived.cases.find(c => c.passed === false)!;
      const feedback = `For ${mismatch.label}, expected is ${mismatch.expected}, but actual is ${mismatch.actual}. One matching test did not catch this bug.`;
      const model: DebugModel = { kind: "debug_test", family: "C06", focus, construct: focus === "isolate-cause" ? "Troubleshoot a toy simulation, one cause at a time" : focus === "next-check" ? "Choose a complete next check" : "Find a bug and keep old behavior",
        beats: [
          { id: "debug-rule", state: stateFor(demo, "inputs"), caption: `Our helper checks a ${demo.subject}. ${before.derived.requirement}` },
          { id: "debug-compare", state: stateFor(demo, "compare"), caption: "Compare expected and actual for every input. Do not stop at the first match." },
          { id: "debug-mismatch", state: before, caption: feedback, why: "A test checks one input. Other inputs can still expose a bug." },
          { id: "debug-repair", state: repaired, caption: `Use ${run.repairs[run.minimal]!.label}. All ${repaired.derived.summary!.total} tests now match.`, why: `This changes one condition. It keeps all ${run.oldPassing} earlier matching tests working.` },
          { id: "debug-recheck", state: repaired, caption: `Next: ${run.plans.find(p => p.complete)!.label} Check the repaired input and the old ones together.` },
        ], guided: guided.task,
        misconception: { id: "debug-claim", prompt: "One test matches, so this program works for all shown inputs. Is that true?", state: before, claim: { type: "one-match-is-enough", params: {} }, claimHolds: debugClaimHolds(before), feedbackYes: feedback, feedbackNo: `Right. ${feedback}`,
          reteach: [{ id: "debug-before", state: before, caption: feedback }, { id: "debug-after", state: repaired, caption: `One condition change fixes ${mismatch.label}. All ${run.oldPassing} earlier matching tests still work.`, why: "The output line was a symptom. Fix the condition that chose the wrong path, then check all inputs again." }],
          fresh: taskFor(fresh.s, focus, segmentId, "fresh") }, themes: [{ variant: "plain", label: "Helper", nouns: {} }, { variant: "space", label: "Robot", nouns: { helper: "robot" } }],
      };
      const parsed = debugTestModelSchema.safeParse(model);
      if (parsed.success) return parsed.data;
    }
  }
  return null;
}
