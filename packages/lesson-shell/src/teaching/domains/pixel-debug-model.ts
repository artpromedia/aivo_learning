import { z } from "zod";
import { debugBenchSchema, debugProgramLines, runDebugBench, applyDebugRepair } from "./pixel-debug-bench.js";
import { runDebugTests } from "./pixel-debug-test.js";
import { outputNotation } from "./pixel-trace-model.js";
import { DEBUG_FOCUSES } from "./pixel-debug-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

export const DEBUG_ASKS = ["failing-test", "minimal-fix", "next-check"] as const;
export type DebugAsk = typeof DEBUG_ASKS[number];
export const debugStateSchema = z.object({ bench: z.literal("debug"), data: debugBenchSchema, activeRepair: z.number().int().min(0).max(2).nullable(), visibility: z.enum(["inputs", "compare", "results"]), derived: z.object({
  requirement: z.string(), lines: z.array(z.string()),
  cases: z.array(z.object({ label: z.string(), expected: z.string(), actual: z.string().nullable(), passed: z.boolean().nullable() }).strict()),
  repairs: z.array(z.object({ label: z.string(), changes: z.number() }).strict()), plans: z.array(z.string()),
  summary: z.object({ matching: z.number(), total: z.number(), earlierKept: z.number().nullable() }).strict().nullable(),
}).strict() }).strict();
export type DebugState = z.infer<typeof debugStateSchema>;
export type DebugModel = PixelModel<DebugState, DebugAsk, "one-match-is-enough", typeof DEBUG_FOCUSES[number]>;
export function deriveDebugState(state: Omit<DebugState, "derived">): DebugState["derived"] {
  const run = runDebugBench(state.data), active = state.activeRepair === null ? null : run.repairs[state.activeRepair]!;
  const program = state.activeRepair === null ? state.data.program : applyDebugRepair(state.data.program, state.data.repairs[state.activeRepair]!);
  const result = active?.result ?? run.base;
  return { requirement: run.requirement, lines: debugProgramLines(program.instructions),
    cases: result.cases.map((c, i) => ({ label: run.caseLabels[i]!, expected: outputNotation(c.expected), actual: state.visibility === "inputs" ? null : c.error ?? outputNotation(c.actual), passed: state.visibility === "results" ? c.passed : null })),
    repairs: run.repairs.map(r => ({ label: r.label, changes: r.changes })), plans: run.plans.map(p => p.label),
    summary: state.visibility === "results" ? { matching: result.passed, total: result.total, earlierKept: active?.kept ?? null } : null,
  };
}
export function debugAnswer(state: DebugState, ask: DebugAsk): string {
  const run = runDebugBench(state.data);
  if (ask === "failing-test") {
    const wrong = run.base.cases.map((c, i) => ({ c, i })).filter(({ c }) => !c.passed);
    if (wrong.length !== 1) throw new TypeError("Task needs one failing test");
    return run.caseLabels[wrong[0]!.i]!;
  }
  if (ask === "minimal-fix") return run.repairs[run.minimal]!.label;
  const plans = run.plans.filter(p => p.complete);
  if (plans.length !== 1) throw new TypeError("Task needs one complete check plan");
  return plans[0]!.label;
}
export function debugClaimHolds(state: DebugState): boolean { return runDebugTests(state.data.program).cases.every(c => c.passed); }
export const debugTestModelSchema = pixelModelSchemaForKind<typeof debugStateSchema, [...typeof DEBUG_ASKS], ["one-match-is-enough"], [...typeof DEBUG_FOCUSES]>("debug_test", {
  state: debugStateSchema, asks: [...DEBUG_ASKS], claims: ["one-match-is-enough"], focuses: [...DEBUG_FOCUSES], derive: deriveDebugState, answer: debugAnswer, claim: debugClaimHolds,
  choiceStateSafe: state => state.activeRepair === null && state.visibility !== "results" && state.derived.summary === null && state.derived.cases.every(c => c.passed === null),
});
