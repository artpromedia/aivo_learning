import type { UiProgram } from "./pixel-ui-events.js";
export const UI_FOCUSES = ["choose-tool", "two-inputs", "action-state", "request-success", "request-error", "request-recovery", "label-access", "focus-path", "colour-feedback"] as const;
export type UiFocus = typeof UI_FOCUSES[number];
export const UI_SCENARIOS = [
  { id: "oak-interface", topic: "oak", initial: 2, amount: 1 },
  { id: "moon-interface", topic: "moon", initial: 5, amount: 2 },
  { id: "reef-interface", topic: "reef", initial: 9, amount: 3 },
  { id: "kite-interface", topic: "kite", initial: 14, amount: 4 },
  { id: "pond-interface", topic: "pond", initial: 20, amount: 5 },
  { id: "bell-interface", topic: "bell", initial: 27, amount: 6 },
] as const;
export type UiScenario = typeof UI_SCENARIOS[number];
export function uiProgram(s: UiScenario, focus: UiFocus): UiProgram {
  const controls = ["Add", "Save", "Draw"].map((verb, i) => ({ name: `${verb} ${s.topic}`, label: `${verb} ${s.topic}`, focus: i, keyboard: true, handler: i }));
  const p: UiProgram = { topic: s.topic, surface: "counter", initial: s.initial, feedback: "text", showError: true,
    views: { draw: `Picture of ${s.topic}`, write: `Words for ${s.topic}`, blank: `Blank canvas: ${s.topic}` },
    responses: { loading: `Saving ${s.topic}…`, success: `Saved ${s.topic}`, error: `Could not save ${s.topic}` }, controls,
    handlers: [[{ op: "add", amount: s.amount }, { op: "render" }], [{ op: "request" }, { op: "render" }], [{ op: "mode", value: "draw" }, { op: "render" }]],
    actions: [{ op: "dispatch", control: 0, via: "pointer" }] };
  if (focus === "choose-tool") { p.surface = "editor"; p.actions = [{ op: "dispatch", control: 2, via: "pointer" }]; }
  if (focus === "two-inputs") p.actions.push({ op: "dispatch", control: 0, via: "keyboard" });
  if (focus.startsWith("request") || focus === "colour-feedback") {
    p.surface = "request"; p.actions = [{ op: "dispatch", control: 1, via: "pointer" }, { op: "respond", outcome: focus === "request-success" ? "success" : "error" }];
  }
  if (focus === "label-access") { p.controls[0]!.label = ""; p.actions = [{ op: "audit" }]; }
  if (focus === "request-recovery") p.actions.push({ op: "dispatch", control: 1, via: "keyboard" }, { op: "respond", outcome: "success" });
  if (focus === "focus-path") { p.controls[1]!.focus = 2; p.controls[2]!.focus = 1; p.actions = [{ op: "audit" }]; }
  if (focus === "colour-feedback") { p.feedback = "colour"; p.actions.push({ op: "audit" }); }
  return p;
}
