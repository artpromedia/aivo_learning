import { z } from "zod";

export const ALGORITHM_COUNT_RULE = "Operations count key comparisons, order checks, swaps, calls and returns. A finishing or stopping note adds no operation. Counters accumulate; completed runs separate them.";

const itemSchema = z.object({ label: z.string().min(1).max(12), key: z.number().int().min(0).max(99), next: z.number().int().min(0).max(99) }).strict();
export const algorithmOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("linear"), target: z.number().int().min(0).max(99) }).strict(),
  z.object({ op: z.literal("binary"), target: z.number().int().min(0).max(99), requireSorted: z.boolean() }).strict(),
  z.object({ op: z.literal("sort") }).strict(), z.object({ op: z.literal("sum"), baseCase: z.boolean() }).strict(),
  z.object({ op: z.literal("choose"), horizon: z.enum(["one", "two"]) }).strict(),
]);
export const algorithmProgramSchema = z.object({ records: z.array(itemSchema).max(6), ops: z.array(algorithmOpSchema).min(1).max(2) }).strict();
export type AlgorithmProgram = z.infer<typeof algorithmProgramSchema>;
export type AlgorithmOp = z.infer<typeof algorithmOpSchema>;
export interface AlgorithmSnapshot {
  records: z.infer<typeof itemSchema>[];
  active: number[];
  range: { low: number; high: number } | null;
  frames: { index: number; returned: number | null }[];
  comparisons: number; orderChecks: number; swaps: number; calls: number; returns: number; operations: number;
  result: string | null; selected: string | null;
  note: string;
  runs: { algorithm: string; comparisons: number; orderChecks: number; swaps: number; operations: number; result: string }[];
}
export function algorithmNotation(op: AlgorithmOp): string {
  if (op.op === "linear") return `linear search(key=${op.target})`;
  if (op.op === "binary") return `binary search(key=${op.target}, order check=${op.requireSorted})`;
  if (op.op === "sort") return "adjacent-pair sort(key)";
  if (op.op === "sum") return `recursive sum(keys, base case=${op.baseCase})`;
  return op.horizon === "one" ? "choose largest immediate reward" : "choose largest two-turn total";
}
export function runAlgorithms(input: AlgorithmProgram, stepLimit = 200) {
  const program = algorithmProgramSchema.parse(input);
  if (!Number.isInteger(stepLimit) || stepLimit < 1 || stepLimit > 1000) throw new RangeError("Invalid step limit");
  if (new Set(program.records.map(r => r.label)).size !== program.records.length) throw new TypeError("Record labels must be unique");
  const state: AlgorithmSnapshot = { records: program.records.map(r => ({ ...r })), active: [], range: null, frames: [], comparisons: 0, orderChecks: 0, swaps: 0, calls: 0, returns: 0, operations: 0, result: null, selected: null, note: "Read the input and the operation before running it.", runs: [] };
  const snapshot = (): AlgorithmSnapshot => ({ ...state, records: state.records.map(r => ({ ...r })), active: [...state.active], range: state.range && { ...state.range }, frames: state.frames.map(f => ({ ...f })), runs: state.runs.map(r => ({ ...r })) });
  const initial = snapshot(), trace: AlgorithmSnapshot[] = [];
  type Action = "comparisons" | "orderChecks" | "swaps" | "calls" | "returns";
  const action = (kind: Action, note: string, change: () => void) => {
    if (state.operations >= stepLimit) throw new RangeError("Algorithm step limit reached");
    state.operations++; state[kind]++; change(); state.note = note; trace.push(snapshot());
  };
  const found = (index: number) => `Found ${state.records[index]!.label} at index ${index}`;
  let error: string | null = null;
  try {
    for (const op of program.ops) {
      const start = { comparisons: state.comparisons, orderChecks: state.orderChecks, swaps: state.swaps, operations: state.operations };
      state.active = []; state.range = null; state.frames = []; state.result = null; state.selected = null;
      if (op.op === "linear") {
        for (let i = 0; i < state.records.length; i++) {
          action("comparisons", `Compare key ${state.records[i]!.key} with target ${op.target}.`, () => { state.active = [i]; });
          if (state.records[i]!.key === op.target) { state.result = found(i); break; }
        }
        state.result ??= "Not found";
      } else if (op.op === "binary") {
        if (op.requireSorted) for (let i = 1; i < state.records.length; i++) {
          action("orderChecks", `Order check: is ${state.records[i - 1]!.key} ≤ ${state.records[i]!.key}?`, () => { state.active = [i - 1, i]; });
          if (state.records[i - 1]!.key > state.records[i]!.key) { state.result = `Order issue: ${state.records[i - 1]!.key} > ${state.records[i]!.key}`; break; }
        }
        if (state.result === null) {
          let low = 0, high = state.records.length - 1;
          while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            action("comparisons", `Compare middle key ${state.records[mid]!.key} with target ${op.target}.`, () => { state.active = [mid]; state.range = { low, high }; });
            if (state.records[mid]!.key === op.target) { state.result = found(mid); break; }
            if (state.records[mid]!.key < op.target) low = mid + 1; else high = mid - 1;
          }
          state.result ??= "Not found";
        }
      } else if (op.op === "sort") {
        for (let end = state.records.length - 1; end > 0; end--) for (let i = 0; i < end; i++) {
          action("comparisons", `Compare adjacent keys ${state.records[i]!.key} and ${state.records[i + 1]!.key}.`, () => { state.active = [i, i + 1]; });
          if (state.records[i]!.key > state.records[i + 1]!.key) action("swaps", "Swap this out-of-order pair. A swap is not another comparison.", () => { const left = state.records[i]!; state.records[i] = state.records[i + 1]!; state.records[i + 1] = left; });
        }
        state.result = JSON.stringify(state.records.map(r => r.label));
      } else if (op.op === "sum") {
        let index = 0;
        while (true) {
          if (state.frames.length >= 16) throw new RangeError("Call stack limit reached; no answer was returned");
          action("calls", `Call sum from index ${index}.`, () => { state.frames.push({ index, returned: null }); state.active = index < state.records.length ? [index] : []; });
          if (op.baseCase && index === state.records.length) break;
          index++;
        }
        let total = 0;
        while (state.frames.length) {
          const frame = state.frames.at(-1)!;
          const returned = frame.index === state.records.length ? 0 : state.records[frame.index]!.key + total;
          action("returns", `Return ${returned} from sum at index ${frame.index}.`, () => { frame.returned = returned; state.active = frame.index < state.records.length ? [frame.index] : []; });
          total = returned; state.frames.pop();
        }
        state.result = String(total);
      } else {
        if (!state.records.length) state.result = "No moves";
        else {
          let best = 0;
          const reward = (i: number) => state.records[i]!.key + (op.horizon === "two" ? state.records[i]!.next : 0);
          state.selected = state.records[best]!.label;
          for (let i = 1; i < state.records.length; i++) {
            action("comparisons", `Compare rewards ${reward(i)} and ${reward(best)}.`, () => { state.active = [best, i]; });
            if (reward(i) > reward(best)) best = i;
            state.selected = state.records[best]!.label;
          }
          state.result = `Choose ${state.records[best]!.label} (${op.horizon === "one" ? "reward" : "total"} ${reward(best)})`;
        }
      }
      state.runs.push({ algorithm: algorithmNotation(op), comparisons: state.comparisons - start.comparisons, orderChecks: state.orderChecks - start.orderChecks, swaps: state.swaps - start.swaps, operations: state.operations - start.operations, result: state.result! });
      state.note = `Finished: ${state.result}.`; state.active = []; state.frames = []; trace.push(snapshot());
    }
  } catch (cause) {
    if (!(cause instanceof RangeError)) throw cause;
    error = cause.message; state.result = "Stopped: no answer"; state.note = error; trace.push(snapshot());
  }
  return { initial, trace, final: snapshot(), error };
}
