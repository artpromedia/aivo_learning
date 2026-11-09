import { z } from "zod";

const text = z.string().min(1).max(40);
export const uiHandlerOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), amount: z.number().int().min(1).max(9) }).strict(),
  z.object({ op: z.literal("mode"), value: z.enum(["draw", "write", "blank"]) }).strict(),
  z.object({ op: z.literal("request") }).strict(), z.object({ op: z.literal("render") }).strict(),
]);
export const uiActionSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("dispatch"), control: z.number().int().min(0).max(3), via: z.enum(["pointer", "keyboard"]) }).strict(),
  z.object({ op: z.literal("respond"), outcome: z.enum(["success", "error"]) }).strict(),
  z.object({ op: z.literal("audit") }).strict(),
]);
export const uiProgramSchema = z.object({
  topic: text, surface: z.enum(["counter", "editor", "request"]), initial: z.number().int().min(0).max(50),
  feedback: z.enum(["text", "colour"]), showError: z.boolean(),
  views: z.object({ draw: text, write: text, blank: text }).strict(),
  responses: z.object({ loading: text, success: text, error: text }).strict(),
  controls: z.array(z.object({ name: text, label: z.string().max(40), focus: z.number().int().min(0).max(3), keyboard: z.boolean(), handler: z.number().int().min(0).max(3) }).strict()).min(1).max(4),
  handlers: z.array(z.array(uiHandlerOpSchema).max(6)).min(1).max(4),
  actions: z.array(uiActionSchema).max(12),
}).strict();
export type UiProgram = z.infer<typeof uiProgramSchema>;
export interface UiSnapshot {
  count: number; mode: "draw" | "write" | "blank"; status: "idle" | "loading" | "success" | "error";
  preview: string; event: string | null; handler: number | null; note: string;
  checks: string[] | null; focusPath: string[]; auditGood: boolean | null;
}
export function uiOpNotation(op: z.infer<typeof uiHandlerOpSchema>): string { return op.op === "add" ? `count = count + ${op.amount}` : op.op === "mode" ? `mode = "${op.value}"` : op.op === "request" ? "request(fixture)" : "render(state)"; }
export function uiActionNotation(op: z.infer<typeof uiActionSchema>): string { return op.op === "dispatch" ? `dispatch(control[${op.control}], ${op.via})` : op.op === "respond" ? `respond(fixture, ${op.outcome})` : "audit(labels, keyboard, focus, feedback)"; }
export function runUiEvents(input: UiProgram, stepLimit = 120) {
  const p = uiProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  const state: UiSnapshot = { count: p.initial, mode: "write", status: "idle", preview: "", event: null, handler: null, note: "This is a fixture simulation, not a live app or network request.", checks: null, focusPath: [], auditGood: null };
  const message = () => p.surface === "counter" ? `${p.topic}: ${state.count}` : p.surface === "editor" ? p.views[state.mode] : state.status === "idle" ? `Ready: ${p.topic}` : p.responses[state.status];
  state.preview = message();
  const snapshot = (): UiSnapshot => ({ ...state, checks: state.checks && [...state.checks], focusPath: [...state.focusPath] });
  const initial = snapshot(), trace: UiSnapshot[] = []; let steps = 0;
  const emit = (note: string) => { if (++steps > stepLimit) throw new RangeError("UI step limit reached"); state.note = note; trace.push(snapshot()); };
  const render = () => { if (!(state.status === "error" && !p.showError)) state.preview = p.feedback === "colour" ? "●" : message(); emit(`Render feedback: ${state.preview}.`); };
  for (const action of p.actions) {
    if (action.op === "dispatch") {
      const control = p.controls[action.control];
      if (!control) throw new TypeError("Unknown control");
      if (action.via === "keyboard" && !control.keyboard) throw new TypeError(`${control.name} does not support keyboard activation`);
      state.event = `${control.name}: ${action.via}`; state.handler = null; emit(`Action: ${state.event}.`);
      const handler = p.handlers[control.handler]; if (!handler) throw new TypeError("Unknown event handler");
      state.handler = control.handler; emit(`Run handler for ${control.name}.`);
      for (const op of handler) {
        if (op.op === "render") { render(); continue; }
        if (op.op === "add") state.count += op.amount;
        else if (op.op === "mode") state.mode = op.value;
        else { if (state.status === "loading") throw new TypeError("A request is already loading"); state.status = "loading"; }
        emit(`State change: ${uiOpNotation(op)}.`);
      }
    } else if (action.op === "respond") {
      if (state.status !== "loading") throw new TypeError("A fixture response needs a loading request");
      state.event = `fixture: ${action.outcome}`; state.handler = null; emit(`Response event: ${action.outcome}.`);
      state.status = action.outcome; emit(`Request state: ${state.status}.`); render();
    } else {
      const issues: string[] = [];
      for (const c of p.controls) { if (!c.label.trim()) issues.push(`${c.name} needs a label.`); if (!c.keyboard) issues.push(`${c.name} needs keyboard access.`); }
      const ordered = p.controls.map((c, i) => ({ ...c, index: i })).sort((a, b) => a.focus - b.focus);
      state.focusPath = ordered.map(c => c.name);
      if (new Set(p.controls.map(c => c.focus)).size !== p.controls.length || ordered.some((c, i) => c.index !== i)) issues.push(`Focus order for ${p.topic}: ${state.focusPath.join(" → ")}.`);
      if (p.feedback === "colour") issues.push(`Feedback for ${p.topic} needs words, not only colour.`);
      state.checks = issues; state.auditGood = issues.length === 0; emit(issues.length ? issues.join(" ") : `Labels, keys and focus order work for ${p.topic}.`);
    }
  }
  return { initial, trace, final: snapshot() };
}
