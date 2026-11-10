import { z } from "zod";
import { uiProgramSchema, uiOpNotation, uiActionNotation, runUiEvents } from "./pixel-ui-events.js";
import { UI_FOCUSES } from "./pixel-ui-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";
const snapshot = z.object({ count: z.number(), mode: z.enum(["draw", "write", "blank"]), status: z.enum(["idle", "loading", "success", "error"]), preview: z.string(), event: z.string().nullable(), handler: z.number().nullable(), note: z.string(), checks: z.array(z.string()).nullable(), focusPath: z.array(z.string()), auditGood: z.boolean().nullable() }).strict();
export const UI_ASKS = ["preview", "checks", "focus"] as const;
export const UI_CLAIMS = ["no-state-needed", "error-hidden", "colour-accessible"] as const;
export const uiStateSchema = z.object({ ui: z.literal("events"), program: uiProgramSchema, cursor: z.number().int().min(0).max(120), derived: z.object({ program: z.array(z.string()), controls: uiProgramSchema.shape.controls, snapshot, trace: z.array(snapshot) }).strict() }).strict();
export type UiState = z.infer<typeof uiStateSchema>;
export type UiModel = PixelModel<UiState, typeof UI_ASKS[number], typeof UI_CLAIMS[number], typeof UI_FOCUSES[number]>;
export function deriveUiState(s: Omit<UiState, "derived">): UiState["derived"] {
  const r = runUiEvents(s.program); if (s.cursor > r.trace.length) throw new RangeError("Cursor beyond UI trace");
  const trace = r.trace.slice(0, s.cursor);
  return { program: [...Object.entries(s.program.views).map(([k, v]) => `view.${k} = ${JSON.stringify(v)}`), ...Object.entries(s.program.responses).map(([k, v]) => `fixture.${k} = ${JSON.stringify(v)}`), ...s.program.handlers.flatMap((h, i) => [`handler[${i}]`, ...h.map(uiOpNotation)]), ...s.program.actions.map(uiActionNotation)], controls: s.program.controls, snapshot: trace.at(-1) ?? r.initial, trace };
}
export function uiAnswer(s: UiState, ask: UiModel["guided"]["ask"]): string {
  const r = runUiEvents(s.program).final;
  if (ask === "focus") return r.focusPath.join(" → ");
  if (ask === "checks") { if (r.checks === null) throw new TypeError("The program needs an audit"); return r.checks.join(" ") || `No access issues for ${s.program.topic}.`; }
  return r.preview;
}
export function uiClaimHolds(s: UiState, c: UiModel["misconception"]["claim"]): boolean {
  const r = runUiEvents(s.program);
  if (c.type === "no-state-needed") return r.final.preview !== r.initial.preview;
  if (c.type === "error-hidden") return r.final.preview === s.program.responses.loading;
  return r.final.auditGood === true;
}
export const uiEventFlowModelSchema = pixelModelSchemaForKind<typeof uiStateSchema, [...typeof UI_ASKS], [...typeof UI_CLAIMS], [...typeof UI_FOCUSES]>("ui_event_flow", {
  state: uiStateSchema, asks: [...UI_ASKS], claims: [...UI_CLAIMS], focuses: [...UI_FOCUSES], derive: deriveUiState, answer: uiAnswer, claim: uiClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.event === null && s.derived.snapshot.checks === null && s.derived.snapshot.focusPath.length === 0 && s.derived.snapshot.auditGood === null,
});
