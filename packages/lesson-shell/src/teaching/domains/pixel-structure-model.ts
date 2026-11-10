import { z } from "zod";
import { runStructures, structureProgramSchema, structureOpNotation } from "./pixel-structures.js";
import { STRUCTURE_FOCUSES } from "./pixel-structure-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const snapshotSchema = z.object({
  lists: z.array(z.object({ name: z.string(), storage: z.string(), cells: z.array(z.object({ index: z.number(), value: z.string() }).strict()) }).strict()),
  dictionary: z.array(z.object({ key: z.string(), value: z.string() }).strict()), output: z.string().nullable(),
  bitRows: z.array(z.object({ bit: z.number(), place: z.number(), contribution: z.number() }).strict()),
}).strict();
export const STRUCTURE_CLAIMS = ["index-one", "stack-first", "queue-newest", "lookup-by-value", "copy-shares", "bits-equal", "same-key-meaning"] as const;
export const structureStateSchema = z.object({ structure: z.literal("store"), program: structureProgramSchema, cursor: z.number().int().min(0).max(16), derived: z.object({
  snapshot: snapshotSchema,
  operations: z.array(z.object({ notation: z.string(), current: z.boolean() }).strict()),
  trace: z.array(z.object({ notation: z.string(), state: snapshotSchema }).strict()),
  bitInputs: z.array(z.object({ bit: z.number(), place: z.number() }).strict()),
  codebooks: z.array(z.array(z.object({ symbol: z.string(), bits: z.string(), value: z.number() }).strict())),
}).strict() }).strict();
export type StructureState = z.infer<typeof structureStateSchema>;
export type StructureModel = PixelModel<StructureState, "output", typeof STRUCTURE_CLAIMS[number], typeof STRUCTURE_FOCUSES[number]>;
export function deriveStructureState(state: Omit<StructureState, "derived">): StructureState["derived"] {
  const run = runStructures(state.program);
  if (state.cursor > run.trace.length) throw new RangeError("Cursor beyond structure operations");
  const trace = run.trace.slice(0, state.cursor), first = state.program.ops[0];
  return { snapshot: trace.at(-1)?.state ?? run.initial, trace, operations: state.program.ops.map((op, i) => ({ notation: structureOpNotation(op), current: state.cursor === i + 1 })),
    bitInputs: first?.op === "bits" ? first.bits.map((bit, i) => ({ bit, place: 2 ** (first.bits.length - i - 1) })) : [],
    codebooks: state.program.ops.flatMap(op => op.op === "encode" ? [op.codebook.map(entry => ({ symbol: entry.symbol, bits: entry.bits.join(""), value: entry.bits.reduce<number>((sum, bit) => sum * 2 + bit, 0) }))] : []),
  };
}
export function structureAnswer(state: StructureState): string {
  const output = runStructures(state.program).final.output;
  if (output === null) throw new TypeError("Task needs an output operation");
  return output;
}
export function structureClaimHolds(state: StructureState, claim: StructureModel["misconception"]["claim"]): boolean {
  const initial = state.program.initial, first = initial.lists[0];
  const run = (ops: StructureState["program"]["ops"]) => runStructures({ initial, ops }).final.output;
  if (claim.type === "index-one") return run([{ op: "read", name: first!.name, index: 1 }]) === run([{ op: "read", name: first!.name, index: 0 }]);
  if (claim.type === "stack-first") return run([{ op: "pop", name: first!.name }]) === run([{ op: "read", name: first!.name, index: 0 }]);
  if (claim.type === "queue-newest") return run([{ op: "dequeue", name: first!.name }]) === run([{ op: "pop", name: first!.name }]);
  if (claim.type === "lookup-by-value") return run([{ op: "lookup", key: String(initial.dictionary[0]!.value) }]) === run([{ op: "lookup", key: initial.dictionary[0]!.key }]);
  if (claim.type === "copy-shares") return structureAnswer(state) === run(state.program.ops.map(op => op.op === "copy" ? { ...op, mode: "reference" } : op));
  if (claim.type === "bits-equal") { const op = state.program.ops[0]; if (op?.op !== "bits") throw new TypeError("Claim needs bits"); return structureAnswer(state) === String(op.bits.filter(b => b === 1).length); }
  const encoded = runStructures(state.program).trace.filter((_, i) => state.program.ops[i]!.op === "encode");
  if (encoded.length !== 2) throw new TypeError("Claim needs two codebooks");
  return encoded[0]!.state.output === encoded[1]!.state.output;
}
export const dataStructureModelSchema = pixelModelSchemaForKind<typeof structureStateSchema, ["output"], [...typeof STRUCTURE_CLAIMS], [...typeof STRUCTURE_FOCUSES]>("data_structure", {
  state: structureStateSchema, asks: ["output"], claims: [...STRUCTURE_CLAIMS], focuses: [...STRUCTURE_FOCUSES], derive: deriveStructureState, answer: structureAnswer, claim: structureClaimHolds,
  choiceStateSafe: state => state.cursor === 0 && state.derived.snapshot.output === null && state.derived.trace.length === 0 && state.derived.snapshot.bitRows.length === 0,
});
