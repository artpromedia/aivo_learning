import { uiProgramSchema, runUiEvents, type UiProgram } from "./pixel-ui-events.js";
import { uiAnswer, uiClaimHolds, uiEventFlowModelSchema, deriveUiState, type UiState, type UiModel } from "./pixel-ui-model.js";
import { UI_FOCUSES, UI_SCENARIOS, uiProgram, type UiFocus, type UiScenario } from "./pixel-ui-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<UiFocus, { title: string; rule: string; prompt: string; ask: UiModel["guided"]["ask"] }> = {
  "choose-tool": { title: "Pick the picture tool", rule: "Use the picture tool for a drawing. Its handler changes the view state before rendering.", prompt: "After the Draw action, which view is shown?", ask: "preview" },
  "two-inputs": { title: "Use a pointer or a key", rule: "Both actions use the same handler. Each activation changes count once, then renders feedback.", prompt: "What feedback appears after one pointer action and one keyboard action?", ask: "preview" },
  "action-state": { title: "Follow an action through state", rule: "An action runs a handler. The handler changes state. Render reads that state to show feedback.", prompt: "What feedback appears after the action and handler finish?", ask: "preview" },
  "request-success": { title: "Show a fixture request result", rule: "The request starts loading. The fixture response changes it to success. Render shows that new state.", prompt: "What feedback appears after the success fixture responds?", ask: "preview" },
  "request-error": { title: "Show a request error too", rule: "A request can reach an error state. Render must show the error, not leave the old loading message.", prompt: "What feedback appears after the error fixture responds?", ask: "preview" },
  "request-recovery": { title: "Recover after a request error", rule: "Show the first error. A new action starts another request. Its success response can replace the error with new feedback.", prompt: "What feedback appears after the retry receives its success response?", ask: "preview" },
  "label-access": { title: "Name each control", rule: "A visible control needs an accessible label and keyboard access. An empty label leaves its purpose unnamed.", prompt: "Which accessibility issue does the fixture check report?", ask: "checks" },
  "focus-path": { title: "Inspect the keyboard focus path", rule: "Focus follows the numeric focus positions. Compare that path with the controls' displayed order.", prompt: "Which control path does keyboard focus follow, from first to last?", ask: "focus" },
  "colour-feedback": { title: "Use words as well as colour", rule: "A colour mark alone does not name success or error. Include a meaningful text message in feedback.", prompt: "Which feedback accessibility issue does this fixture check report?", ask: "checks" },
};
function stateFor(program: UiProgram, cursor = 0): UiState { const raw = { ui: "events" as const, program, cursor }; return { ...raw, derived: deriveUiState(raw) }; }
function taskFor(s: UiScenario, focus: UiFocus, segmentId: string, id: string): UiModel["guided"] {
  const program = uiProgram(s, focus), state = stateFor(program), c = copy[focus], actual = uiAnswer(state, c.ask), correct = pixelChoicePosition(segmentId, id);
  const clone = () => uiProgramSchema.parse(program), answer = (p: UiProgram) => uiAnswer(stateFor(p), c.ask);
  const phrase = (value: string) => value.replace(/[.!?]+$/, "");
  const choice = (label: string, why: string) => ({ label, feedback: `${why} Here output is ${phrase(actual)}, not ${phrase(label)}.` });
  let wrong: { label: string; feedback: string }[];
  if (focus === "choose-tool") { const blank = clone(); blank.handlers[2] = [{ op: "mode", value: "blank" }, { op: "render" }]; wrong = [choice(runUiEvents(program).initial.preview, "That keeps the old view. The Draw action changes mode before render."), choice(answer(blank), "That selects a blank canvas instead of the picture tool's mode.")]; }
  else if (focus === "action-state" || focus === "two-inputs") { const once = clone(); once.actions = [{ op: "dispatch", control: 0, via: "pointer" }]; const none = clone(); none.handlers[0] = [{ op: "render" }]; wrong = [choice(focus === "two-inputs" ? answer(once) : answer(none), focus === "two-inputs" ? "That counts only one activation. Both actions run the handler." : "That renders unchanged state. This handler first adds to count."), choice(focus === "two-inputs" ? answer(none) : answer({ ...once, actions: [...once.actions, ...once.actions] }), focus === "two-inputs" ? "That ignores both state updates." : "That runs the handler twice, but there is only one action.")]; }
  else if (focus.startsWith("request")) { const pending = clone(); pending.actions = pending.actions.slice(0, focus === "request-recovery" ? 3 : 1); const other = clone(); if (focus === "request-recovery") other.actions = other.actions.slice(0, 2); else other.actions[1] = { op: "respond", outcome: focus === "request-success" ? "error" : "success" }; wrong = [choice(answer(pending), "That keeps loading after the response has arrived. The response changes request state."), choice(answer(other), focus === "request-recovery" ? "That keeps the first error feedback after the retry's success response." : "That uses the opposite response. Follow this fixture's actual outcome.")]; }
  else if (focus === "focus-path") { const ordered = clone(), reversed = clone(); ordered.controls.forEach((c, i) => { c.focus = i; }); reversed.controls.forEach((c, i) => { c.focus = reversed.controls.length - i - 1; }); wrong = [choice(answer(ordered), "That assumes displayed order is focus order. Read the actual numeric focus positions."), choice(answer(reversed), "That reverses the full path. Sort the focus positions from smallest to largest.")]; }
  else { const good = uiProgram(s, "label-access"); good.controls[0]!.label = good.controls[0]!.name; const other = uiProgram(s, focus === "label-access" ? "colour-feedback" : "label-access"); wrong = [choice(answer(good), "That skips the accessibility check's unmet requirement."), choice(answer(other), focus === "label-access" ? "This fixture uses text feedback. Its actual problem is the unnamed control." : "The control labels are present. The actual problem is feedback using only a colour mark.")]; }
  wrong.splice(correct, 0, { label: actual, feedback: "" });
  return { id, state, ask: c.ask, prompt: c.prompt, correct, choices: wrong.map((v, i) => i === correct ? { label: v.label } : v), hints: [c.rule], right: `Yes. Output is ${phrase(actual)}. ${c.rule}` };
}
function misconception(s: UiScenario, focus: UiFocus) {
  let program: UiProgram, before: UiProgram, fixed: UiProgram, type: UiModel["misconception"]["claim"]["type"], prompt: string, feedback: string;
  if (focus.startsWith("request")) {
    program = uiProgram(s, "request-error"); fixed = program; before = { ...program, showError: false }; type = "error-hidden";
    prompt = "An error response can never appear in the app's feedback. Is that true here?";
    feedback = `The error fixture changes request state. Feedback says ${runUiEvents(fixed).final.preview}, not ${runUiEvents(before).final.preview}.`;
  } else if (["label-access", "focus-path", "colour-feedback"].includes(focus)) {
    program = uiProgram(s, "colour-feedback"); before = program; fixed = { ...program, feedback: "text" }; type = "colour-accessible";
    prompt = "Only a colour mark is enough to make this result accessible. Is that true here?";
    feedback = `The check finds: ${runUiEvents(program).final.checks!.join(" ")} Text feedback names the result: ${runUiEvents(fixed).final.preview}.`;
  } else {
    fixed = uiProgram(s, focus === "choose-tool" ? focus : "action-state"); program = uiProgramSchema.parse(fixed); program.handlers = program.handlers.map(h => h.filter(op => op.op === "render")); before = program; type = "no-state-needed";
    prompt = "A handler that changes no state will still change this view. Is that true here?";
    feedback = `No state change leaves ${runUiEvents(program).final.preview}. A state update then render shows ${runUiEvents(fixed).final.preview}.`;
  }
  return { program, before, fixed, type, prompt, feedback };
}
export function generateUiEventFlowModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): UiModel | null {
  if (!UI_FOCUSES.includes(spec.focus as UiFocus) || !UI_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as UiFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer)), pool = [...UI_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = uiProgram(demo, focus), run = runUiEvents(program), claim = misconception(demo, focus), bad = runUiEvents(claim.before), fixed = runUiEvents(claim.fixed);
    const exposed = [uiAnswer(stateFor(program), c.ask), ...[run, bad, fixed].flatMap(r => r.trace.flatMap(s => [s.preview, ...(s.checks ?? []), ...(s.focusPath.length ? [s.focusPath.join(" → ")] : [])]))];
    if (exposed.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const g = taskFor(a, focus, segmentId, "guided"), f = taskFor(b, focus, segmentId, "fresh");
      if (g.choices[g.correct]!.label === f.choices[f.correct]!.label || [g, f].some(t => t.choices.some(c => excluded.has(normalizePixelAnswer(c.label))))) continue;
      const cursors = [...new Set([0, 1, Math.floor(run.trace.length / 2), Math.max(1, run.trace.length - 1), run.trace.length])].sort((a, b) => a - b), after = stateFor(claim.fixed, fixed.trace.length);
      const model: UiModel = { kind: "ui_event_flow", family: "C08", focus, construct: c.title,
        beats: cursors.map((cursor, i) => { const state = stateFor(program, cursor); return { id: `ui-model-${i}`, state, caption: cursor === 0 ? c.rule : state.derived.snapshot.note, ...(i === cursors.length - 1 ? { why: c.rule } : {}) }; }), guided: g,
        misconception: { id: "ui-check", prompt: claim.prompt, state: stateFor(claim.program), claim: { type: claim.type, params: {} }, claimHolds: uiClaimHolds(stateFor(claim.program), { type: claim.type, params: {} }), feedbackYes: claim.feedback, feedbackNo: `Right. ${claim.feedback}`,
          reteach: [{ id: "ui-before", state: stateFor(claim.before, bad.trace.length), caption: claim.feedback }, { id: "ui-after", state: after, caption: `With the state and feedback rules restored: ${after.derived.snapshot.preview}.`, why: "Handlers change state. Render reads that state. A request response here is fixture data, not live internet." }], fresh: f },
        themes: [{ variant: "plain", label: "Plain example", nouns: {} }, { variant: "space", label: "Space helper", nouns: { handler: "mission handler" } }] };
      const parsed = uiEventFlowModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
