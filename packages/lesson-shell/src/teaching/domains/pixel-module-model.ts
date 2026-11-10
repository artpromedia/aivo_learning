import { z } from "zod";
import { moduleProgramSchema, runModules, moduleOpNotation } from "./pixel-modules.js";
import { MODULE_FOCUSES } from "./pixel-module-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const env = z.record(z.number().nullable());
const snapshot = z.object({ variables: env, object: z.record(z.number()), stack: z.array(z.object({ name: z.string(), locals: env }).strict()), calls: z.array(z.object({ name: z.string(), args: z.array(z.number()), binding: z.record(z.number()), returned: z.number().nullable(), complete: z.boolean() }).strict()), defined: z.array(z.string()), console: z.array(z.number()), returned: z.number().nullable(), error: z.string().nullable(), note: z.string() }).strict();
export const MODULE_ASKS = ["returned", "caller", "object", "contrast", "error"] as const;
export const MODULE_CLAIMS = ["print-is-return", "parameter-mutates-caller", "bad-call-allowed"] as const;
export const moduleStateSchema = z.object({ module: z.literal("contract"), program: moduleProgramSchema, cursor: z.number().int().min(0).max(250), derived: z.object({
  program: z.array(z.string()), interfaces: z.array(z.string()), snapshot, trace: z.array(snapshot), bindings: z.array(z.string()), stack: z.array(z.string()), returnLabel: z.string(),
}).strict() }).strict();
export type ModuleState = z.infer<typeof moduleStateSchema>;
export type ModuleModel = PixelModel<ModuleState, typeof MODULE_ASKS[number], typeof MODULE_CLAIMS[number], typeof MODULE_FOCUSES[number]>;
export function deriveModuleState(state: Omit<ModuleState, "derived">): ModuleState["derived"] {
  const run = runModules(state.program); if (state.cursor > run.trace.length) throw new RangeError("Cursor beyond procedure trace");
  const trace = run.trace.slice(0, state.cursor), current = trace.at(-1) ?? run.initial;
  return { program: [...state.program.procedures.flatMap(p => [`${p.name}(${p.params.join(", ")}) → ${p.returns}`, ...p.body.map(op => "  " + moduleOpNotation(op))]), ...state.program.main.map(moduleOpNotation)],
    interfaces: [...state.program.procedures.map(p => `${p.name}(${p.params.join(", ")}) → ${p.returns}; defined=${current.defined.includes(p.name)}`), ...state.program.main.flatMap(op => op.op === "call" ? [`caller → ${op.name}`] : []), ...state.program.procedures.flatMap(p => p.body.flatMap(op => op.op === "call" ? [`${p.name} → ${op.name}`] : []))], snapshot: current, trace, returnLabel: current.calls.some(c => c.complete) ? String(current.returned ?? "none") : "",
    bindings: current.calls.map(c => `${c.name}(${Object.entries(c.binding).map(([n, v]) => `${n}=${v}`).join(", ")}) → ${c.complete ? c.returned ?? "none" : "·"}`),
    stack: current.stack.map(f => `${f.name}: ${JSON.stringify(f.locals)}`) };
}
export function moduleAnswer(state: ModuleState, ask: ModuleModel["guided"]["ask"]): string {
  const r = runModules(state.program).final;
  if (ask === "error") return r.error ?? "Call accepted";
  if (ask === "caller") return String(r.variables.input);
  if (ask === "object") return String(r.object.total);
  if (ask === "contrast") return `print ${r.console.length ? r.console.join(", ") : "none"}; return ${r.returned ?? "none"}`;
  return String(r.returned ?? "none");
}
export function moduleClaimHolds(state: ModuleState, claim: ModuleModel["misconception"]["claim"]): boolean {
  const r = runModules(state.program).final;
  if (claim.type === "bad-call-allowed") return r.error === null;
  if (claim.type === "print-is-return") return r.console.length > 0 && r.returned === r.console.at(-1);
  return r.variables.input !== state.program.variables.input;
}
export const moduleContractModelSchema = pixelModelSchemaForKind<typeof moduleStateSchema, [...typeof MODULE_ASKS], [...typeof MODULE_CLAIMS], [...typeof MODULE_FOCUSES]>("module_contract", {
  state: moduleStateSchema, asks: [...MODULE_ASKS], claims: [...MODULE_CLAIMS], focuses: [...MODULE_FOCUSES], derive: deriveModuleState, answer: moduleAnswer, claim: moduleClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.bindings.length === 0 && s.derived.snapshot.calls.length === 0 && s.derived.snapshot.returned === null && s.derived.snapshot.console.length === 0 && s.derived.snapshot.error === null,
});
