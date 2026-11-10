import { z } from "zod";

const name = z.string().regex(/^[a-z][a-zA-Z]{0,15}$/);
export const moduleExprSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("number"), value: z.number().int().min(-100).max(100) }).strict(),
  z.object({ type: z.literal("variable"), name }).strict(),
  z.object({ type: z.literal("field"), name }).strict(),
]);
const call = z.object({ op: z.literal("call"), name, args: z.array(moduleExprSchema).max(3), to: name }).strict();
export const moduleBodyOpSchema = z.discriminatedUnion("op", [
  call,
  z.object({ op: z.literal("add"), name, amount: z.number().int().min(-20).max(20) }).strict(),
  z.object({ op: z.literal("addField"), name, field: name }).strict(),
  z.object({ op: z.literal("print"), value: moduleExprSchema }).strict(),
  z.object({ op: z.literal("return"), value: moduleExprSchema }).strict(),
  z.object({ op: z.literal("write"), field: name, value: moduleExprSchema }).strict(),
]);
export const moduleProgramSchema = z.object({
  variables: z.record(name, z.number().int().min(-100).max(100)),
  object: z.record(name, z.number().int().min(-100).max(100)),
  procedures: z.array(z.object({ name, params: z.array(name).max(3), returns: z.enum(["number", "void"]), body: z.array(moduleBodyOpSchema).max(8) }).strict()).max(6),
  main: z.array(z.discriminatedUnion("op", [call, z.object({ op: z.literal("define"), name }).strict()])).max(12),
}).strict();
export type ModuleProgram = z.infer<typeof moduleProgramSchema>;
type Expr = z.infer<typeof moduleExprSchema>;
export interface ModuleSnapshot {
  variables: Record<string, number | null>; object: Record<string, number>;
  stack: { name: string; locals: Record<string, number | null> }[];
  calls: { name: string; args: number[]; binding: Record<string, number>; returned: number | null; complete: boolean }[];
  defined: string[]; console: number[]; returned: number | null; error: string | null; note: string;
}
export function moduleExprNotation(e: Expr): string { return e.type === "number" ? String(e.value) : e.type === "field" ? `object.${e.name}` : e.name; }
export function moduleOpNotation(op: ModuleProgram["main"][number] | z.infer<typeof moduleBodyOpSchema>): string {
  if (op.op === "define") return `define ${op.name}`;
  if (op.op === "call") return `${op.to} = ${op.name}(${op.args.map(moduleExprNotation).join(", ")})`;
  if (op.op === "add") return `${op.name} = ${op.name} + ${op.amount}`;
  if (op.op === "addField") return `${op.name} = ${op.name} + object.${op.field}`;
  if (op.op === "write") return `object.${op.field} = ${moduleExprNotation(op.value)}`;
  return `${op.op} ${moduleExprNotation(op.value)}`;
}
export function runModules(input: ModuleProgram, stepLimit = 120) {
  const p = moduleProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  if (new Set(p.procedures.map(f => f.name)).size !== p.procedures.length || p.procedures.some(f => new Set(f.params).size !== f.params.length)) throw new TypeError("Procedure and parameter names must be unique");
  const state: ModuleSnapshot = { variables: { ...p.variables }, object: { ...p.object }, stack: [], calls: [], defined: [], console: [], returned: null, error: null, note: "Read the caller, procedure bodies and interfaces before running." };
  const snapshot = (): ModuleSnapshot => ({ ...state, variables: { ...state.variables }, object: { ...state.object }, stack: state.stack.map(f => ({ ...f, locals: { ...f.locals } })), calls: state.calls.map(c => ({ ...c, args: [...c.args], binding: { ...c.binding } })), defined: [...state.defined], console: [...state.console] });
  const initial = snapshot(), trace: ModuleSnapshot[] = []; let steps = 0;
  const tick = () => { if (++steps > stepLimit) throw new RangeError("Procedure step limit reached"); };
  const emit = (note: string) => { state.note = note; trace.push(snapshot()); };
  const read = (e: Expr, env: Record<string, number | null>): number => {
    const value = e.type === "number" ? e.value : e.type === "field" ? state.object[e.name] : Object.hasOwn(env, e.name) ? env[e.name] : undefined;
    if (typeof value !== "number") throw new TypeError(`No numeric value for ${moduleExprNotation(e)}`);
    return value;
  };
  const invoke = (op: z.infer<typeof call>, env: Record<string, number | null>): number | null => {
    tick();
    const f = p.procedures.find(f => f.name === op.name);
    if (!f || !state.defined.includes(f.name)) throw new TypeError(`Call refused: ${op.name} is not defined`);
    if (f.params.length !== op.args.length) throw new TypeError(`Call refused: ${f.name} needs ${f.params.length} ${f.params.length === 1 ? "argument" : "arguments"}, got ${op.args.length}`);
    if (state.stack.length >= 8) throw new RangeError("Procedure call stack limit reached");
    const args = op.args.map(e => read(e, env)), binding = Object.fromEntries(f.params.map((n, i) => [n, args[i]!]));
    const frame = { name: f.name, locals: { ...binding } as Record<string, number | null> }, entry = { name: f.name, args, binding, returned: null as number | null, complete: false };
    state.stack.push(frame); state.calls.push(entry); emit(`Bind ${f.name}: ${Object.entries(binding).map(([n, v]) => `${n} = ${v}`).join(", ")}.`);
    let result: number | null = null;
    for (const body of f.body) {
      if (body.op === "call") { frame.locals[body.to] = invoke(body, frame.locals); continue; }
      tick();
      if (body.op === "add") frame.locals[body.name] = read({ type: "variable", name: body.name }, frame.locals) + body.amount;
      else if (body.op === "addField") frame.locals[body.name] = read({ type: "variable", name: body.name }, frame.locals) + read({ type: "field", name: body.field }, frame.locals);
      else if (body.op === "write") { if (!Object.hasOwn(state.object, body.field)) throw new TypeError(`Unknown object field ${body.field}`); state.object[body.field] = read(body.value, frame.locals); }
      else if (body.op === "print") state.console.push(read(body.value, frame.locals));
      else { result = read(body.value, frame.locals); emit(`${f.name}: return ${result}.`); break; }
      emit(`${f.name}: ${moduleOpNotation(body)}.`);
    }
    if ((f.returns === "number") !== (result !== null)) throw new TypeError(`Return contract mismatch in ${f.name}`);
    entry.returned = result; entry.complete = true; state.returned = result; state.stack.pop(); env[op.to] = result;
    emit(`Return to caller from ${f.name}: ${result ?? "none"}. Caller stores it in ${op.to}.`);
    return result;
  };
  try {
    for (const op of p.main) {
      if (op.op === "call") invoke(op, state.variables);
      else { tick(); if (!p.procedures.some(f => f.name === op.name)) throw new TypeError(`Unknown procedure ${op.name}`); if (!state.defined.includes(op.name)) state.defined.push(op.name); emit(`Define ${op.name}; its interface is now available.`); }
    }
  } catch (error) { state.error = error instanceof Error ? error.message : "Procedure stopped"; emit(state.error); }
  return { initial, trace, final: snapshot() };
}
