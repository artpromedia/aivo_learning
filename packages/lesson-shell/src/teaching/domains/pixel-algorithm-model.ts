import { z } from "zod";
import { ALGORITHM_COUNT_RULE, algorithmProgramSchema, algorithmNotation, runAlgorithms, type AlgorithmSnapshot } from "./pixel-algorithms.js";
import { ALGORITHM_FOCUSES } from "./pixel-algorithm-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const snapshotSchema = z.object({
  records: algorithmProgramSchema.shape.records, active: z.array(z.number()), range: z.object({ low: z.number(), high: z.number() }).strict().nullable(),
  frames: z.array(z.object({ index: z.number(), returned: z.number().nullable() }).strict()),
  comparisons: z.number(), orderChecks: z.number(), swaps: z.number(), calls: z.number(), returns: z.number(), operations: z.number(), result: z.string().nullable(), selected: z.string().nullable(), note: z.string(),
  runs: z.array(z.object({ algorithm: z.string(), comparisons: z.number(), orderChecks: z.number(), swaps: z.number(), operations: z.number(), result: z.string() }).strict()),
}).strict();
export const ALGORITHM_ASKS = ["result", "comparisons", "search-counts"] as const;
export const ALGORITHM_CLAIMS = ["binary-any-order", "swaps-are-comparisons", "missing-base-zero", "greedy-is-global"] as const;
export const algorithmStateSchema = z.object({ algorithm: z.literal("trace"), program: algorithmProgramSchema, cursor: z.number().int().min(0).max(201), derived: z.object({
  program: z.array(z.string()), snapshot: snapshotSchema, trace: z.array(snapshotSchema), stack: z.array(z.string()), countingRule: z.string(), usesNextReward: z.boolean(), cells: z.array(z.object({ index: z.number(), label: z.string(), key: z.number(), next: z.number(), active: z.boolean() }).strict()),
}).strict() }).strict();
export type AlgorithmState = z.infer<typeof algorithmStateSchema>;
export type AlgorithmModel = PixelModel<AlgorithmState, typeof ALGORITHM_ASKS[number], typeof ALGORITHM_CLAIMS[number], typeof ALGORITHM_FOCUSES[number]>;
export function deriveAlgorithmState(state: Omit<AlgorithmState, "derived">): AlgorithmState["derived"] {
  const run = runAlgorithms(state.program);
  if (state.cursor > run.trace.length) throw new RangeError("Cursor beyond algorithm trace");
  const trace = run.trace.slice(0, state.cursor);
  const snapshot = trace.at(-1) ?? run.initial;
  return { program: state.program.ops.map(algorithmNotation), snapshot, trace, stack: snapshot.frames.map(frame => `sum(${frame.index}) → ${frame.returned ?? "·"}`), countingRule: ALGORITHM_COUNT_RULE, usesNextReward: state.program.ops.some(op => op.op === "choose"), cells: snapshot.records.map((item, index) => ({ ...item, index, active: snapshot.active.includes(index) })) };
}
export function searchCounts(snapshot: AlgorithmSnapshot): string {
  if (snapshot.runs.length !== 2) throw new TypeError("Counts need two algorithm runs");
  return `linear ${snapshot.runs[0]!.comparisons}; binary ${snapshot.runs[1]!.comparisons}`;
}
export function algorithmAnswer(state: AlgorithmState, ask: AlgorithmModel["guided"]["ask"]): string {
  const final = runAlgorithms(state.program).final;
  if (ask === "comparisons") return String(final.comparisons);
  if (ask === "search-counts") return searchCounts(final);
  if (final.result === null) throw new TypeError("Algorithm has no result");
  return final.result;
}
export function algorithmClaimHolds(state: AlgorithmState, claim: AlgorithmModel["misconception"]["claim"]): boolean {
  const p = state.program, final = runAlgorithms(p).final;
  if (claim.type === "swaps-are-comparisons") return final.comparisons === final.swaps;
  if (claim.type === "missing-base-zero") return runAlgorithms({ ...p, ops: [{ op: "sum", baseCase: false }] }).final.result === "0";
  if (claim.type === "greedy-is-global") return runAlgorithms({ ...p, ops: [{ op: "choose", horizon: "one" }] }).final.selected === runAlgorithms({ ...p, ops: [{ op: "choose", horizon: "two" }] }).final.selected;
  const op = p.ops.find(op => op.op === "binary"); if (op?.op !== "binary") throw new TypeError("Claim needs binary search");
  return runAlgorithms({ ...p, ops: [{ ...op, requireSorted: false }] }).final.result === runAlgorithms({ ...p, ops: [{ op: "linear", target: op.target }] }).final.result;
}
export const algorithmTraceModelSchema = pixelModelSchemaForKind<typeof algorithmStateSchema, [...typeof ALGORITHM_ASKS], [...typeof ALGORITHM_CLAIMS], [...typeof ALGORITHM_FOCUSES]>("algorithm_trace", {
  state: algorithmStateSchema, asks: [...ALGORITHM_ASKS], claims: [...ALGORITHM_CLAIMS], focuses: [...ALGORITHM_FOCUSES], derive: deriveAlgorithmState, answer: algorithmAnswer, claim: algorithmClaimHolds,
  choiceStateSafe: state => state.cursor === 0 && state.derived.trace.length === 0 && state.derived.snapshot.result === null && state.derived.snapshot.runs.length === 0 && state.derived.snapshot.comparisons === 0 && state.derived.snapshot.operations === 0,
});
