import { z } from "zod";

const value = z.union([z.string().min(1).max(16), z.number().int().min(0).max(255), z.boolean()]);
const name = z.string().regex(/^[a-z]{1,16}$/), bits = z.array(z.union([z.literal(0), z.literal(1)])).min(1).max(8);
export const codebookSchema = z.array(z.object({ symbol: z.string().length(1), bits }).strict()).min(1).max(8);
export const structureOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("read"), name, index: z.number().int().min(0).max(7) }).strict(),
  z.object({ op: z.literal("write"), name, index: z.number().int().min(0).max(7), value }).strict(),
  z.object({ op: z.literal("push"), name, value }).strict(), z.object({ op: z.literal("pop"), name }).strict(),
  z.object({ op: z.literal("enqueue"), name, value }).strict(), z.object({ op: z.literal("dequeue"), name }).strict(),
  z.object({ op: z.literal("clear"), name }).strict(), z.object({ op: z.literal("contents"), name }).strict(),
  z.object({ op: z.literal("copy"), from: name, to: name, mode: z.enum(["value", "reference"]) }).strict(),
  z.object({ op: z.literal("put"), key: name, value }).strict(), z.object({ op: z.literal("lookup"), key: z.string().min(1).max(16) }).strict(),
  z.object({ op: z.literal("bits"), bits }).strict(), z.object({ op: z.literal("encode"), symbol: z.string().length(1), codebook: codebookSchema }).strict(),
]);
export const structureProgramSchema = z.object({
  initial: z.object({ lists: z.array(z.object({ name, values: z.array(value).max(8) }).strict()).max(6), dictionary: z.array(z.object({ key: name, value }).strict()).max(8) }).strict(),
  ops: z.array(structureOpSchema).max(16),
}).strict();
export type StructureProgram = z.infer<typeof structureProgramSchema>;
export type StructureOp = z.infer<typeof structureOpSchema>;
export type StructureValue = z.infer<typeof value>;
export interface StructureSnapshot {
  lists: { name: string; storage: string; cells: { index: number; value: string }[] }[];
  dictionary: { key: string; value: string }[];
  output: string | null;
  bitRows: { bit: number; place: number; contribution: number }[];
}
export function structureOpNotation(op: StructureOp): string {
  switch (op.op) {
    case "read": return `read ${op.name}[${op.index}]`;
    case "write": return `${op.name}[${op.index}] = ${JSON.stringify(op.value)}`;
    case "push": case "enqueue": return `${op.op} ${op.name} ${JSON.stringify(op.value)}`;
    case "pop": case "dequeue": case "clear": case "contents": return `${op.op} ${op.name}`;
    case "copy": return `copy ${op.from} to ${op.to} (${op.mode})`;
    case "put": return `put ${JSON.stringify(op.key)} = ${JSON.stringify(op.value)}`;
    case "lookup": return `lookup ${JSON.stringify(op.key)}`;
    case "bits": return `unsigned bits ${op.bits.join("")}`;
    case "encode": return `encode ${JSON.stringify(op.symbol)}: ${op.codebook.map(e => `${e.symbol}=${e.bits.join("")}`).join(", ")}`;
  }
}
export function runStructures(input: StructureProgram, stepLimit = 200) {
  const program = structureProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  let steps = 0;
  const tick = () => { if (++steps > stepLimit) throw new RangeError("Structure step limit exceeded"); };
  const refs = new Map<string, number>(), heap: StructureValue[][] = [], dictionary = new Map<string, StructureValue>();
  for (const list of program.initial.lists) { tick(); if (refs.has(list.name)) throw new TypeError("List names must be unique"); refs.set(list.name, heap.length); heap.push([...list.values]); }
  for (const entry of program.initial.dictionary) { tick(); if (dictionary.has(entry.key)) throw new TypeError("Initial dictionary keys must be unique"); dictionary.set(entry.key, entry.value); }
  const get = (name: string) => { const ref = refs.get(name); if (ref === undefined) throw new TypeError("Unknown list"); return heap[ref]!; };
  const measure = (input: number[]) => input.map((bit, i) => { tick(); const place = 2 ** (input.length - i - 1); return { bit, place, contribution: bit * place }; });
  const snapshot = (output: string | null, bitRows: StructureSnapshot["bitRows"]): StructureSnapshot => ({
    lists: [...refs].map(([name, index]) => ({ name, storage: `M${index + 1}`, cells: heap[index]!.map((v, index) => ({ index, value: JSON.stringify(v) })) })),
    dictionary: [...dictionary].map(([key, v]) => ({ key, value: JSON.stringify(v) })), output, bitRows,
  });
  const initial = snapshot(null, []), trace: { notation: string; state: StructureSnapshot }[] = [];
  for (const op of program.ops) {
    tick(); let output: string | null = null, bitRows: StructureSnapshot["bitRows"] = [];
    if (op.op === "read" || op.op === "write") {
      const list = get(op.name); if (op.index >= list.length) throw new RangeError("List index out of bounds");
      if (op.op === "read") output = JSON.stringify(list[op.index]); else list[op.index] = op.value;
    } else if (op.op === "push" || op.op === "enqueue") { const list = get(op.name); if (list.length >= 8) throw new RangeError("List capacity exceeded"); list.push(op.value); }
    else if (op.op === "pop" || op.op === "dequeue") { const list = get(op.name); output = list.length ? JSON.stringify(op.op === "pop" ? list.pop() : list.shift()) : "∅"; }
    else if (op.op === "clear") get(op.name).length = 0;
    else if (op.op === "contents") output = JSON.stringify(get(op.name));
    else if (op.op === "copy") {
      if (refs.has(op.to) || refs.size >= 6) throw new RangeError("Copy needs a new list name and space");
      const source = get(op.from);
      if (op.mode === "reference") refs.set(op.to, refs.get(op.from)!); else { refs.set(op.to, heap.length); heap.push([...source]); }
    } else if (op.op === "put") { if (!dictionary.has(op.key) && dictionary.size >= 8) throw new RangeError("Dictionary capacity exceeded"); dictionary.set(op.key, op.value); }
    else if (op.op === "lookup") output = dictionary.has(op.key) ? JSON.stringify(dictionary.get(op.key)) : "∅";
    else if (op.op === "bits") { bitRows = measure(op.bits); output = String(bitRows.reduce((sum, row) => sum + row.contribution, 0)); }
    else {
      const width = op.codebook[0]!.bits.length;
      if (new Set(op.codebook.map(e => e.symbol)).size !== op.codebook.length || new Set(op.codebook.map(e => e.bits.join(""))).size !== op.codebook.length || op.codebook.some(e => e.bits.length !== width)) throw new TypeError("Codebook needs unique symbols, unique codes and a fixed width");
      const entry = op.codebook.find(e => { tick(); return e.symbol === op.symbol; });
      if (!entry) throw new TypeError("Symbol missing from codebook");
      bitRows = measure(entry.bits); output = entry.bits.join("");
    }
    trace.push({ notation: structureOpNotation(op), state: snapshot(output, bitRows) });
  }
  return { initial, trace, final: trace.at(-1)?.state ?? initial, steps };
}
