import { z } from "zod";
import { queryProgramSchema, queryRowSchema, queryNotation, runDataQuery } from "./pixel-data-query.js";
import { QUERY_FOCUSES } from "./pixel-query-scenarios.js";
import { pixelModelSchemaForKind, type PixelModel } from "./pixel-schema.js";

const group = z.object({ group: z.string(), value: z.number() }).strict();
const snapshot = z.object({ rows: z.array(queryRowSchema), groups: z.array(group), chart: z.array(group), issues: z.array(z.string()), result: z.string().nullable(), operation: z.string().nullable() }).strict();
export const QUERY_CLAIMS = ["null-is-zero", "duplicate-is-observation", "chart-is-data"] as const;
export const queryStateSchema = z.object({ query: z.literal("table"), program: queryProgramSchema, cursor: z.number().int().min(0).max(8), derived: z.object({ code: z.array(z.string()), snapshot, trace: z.array(snapshot) }).strict() }).strict();
export type QueryState = z.infer<typeof queryStateSchema>;
export type QueryModel = PixelModel<QueryState, "result", typeof QUERY_CLAIMS[number], typeof QUERY_FOCUSES[number]>;
export function deriveQueryState(s: Omit<QueryState, "derived">): QueryState["derived"] {
  const r = runDataQuery(s.program);
  if (s.cursor > r.trace.length) throw new RangeError("Cursor beyond query trace");
  const trace = r.trace.slice(0, s.cursor);
  return { code: s.program.ops.map(queryNotation), snapshot: trace.at(-1) ?? r.initial, trace };
}
export function queryAnswer(s: QueryState): string {
  const result = runDataQuery(s.program).final.result;
  if (result === null) throw new TypeError("Query needs an output");
  return result;
}
export function queryClaimHolds(s: QueryState, c: QueryModel["misconception"]["claim"]): boolean {
  const p = queryProgramSchema.parse(s.program), expected = runDataQuery(p).final.result;
  if (c.type === "null-is-zero") p.ops = [{ op: "clean", missing: "zero", duplicates: "drop" }, { op: "group", metric: "mean", missing: "zero" }];
  else if (c.type === "duplicate-is-observation") p.ops = [{ op: "clean", missing: "drop", duplicates: "keep" }, { op: "group", metric: "count", missing: "exclude" }, { op: "chart" }];
  else p.rows = p.rows.filter(r => r.group !== p.rows[0]!.group);
  return expected === runDataQuery(p).final.result;
}
export const dataQueryModelSchema = pixelModelSchemaForKind<typeof queryStateSchema, ["result"], [...typeof QUERY_CLAIMS], [...typeof QUERY_FOCUSES]>("data_query", {
  state: queryStateSchema, asks: ["result"], claims: [...QUERY_CLAIMS], focuses: [...QUERY_FOCUSES], derive: deriveQueryState, answer: queryAnswer, claim: queryClaimHolds,
  choiceStateSafe: s => s.cursor === 0 && s.derived.trace.length === 0 && s.derived.snapshot.result === null && s.derived.snapshot.groups.length === 0 && s.derived.snapshot.chart.length === 0 && s.derived.snapshot.issues.length === 0,
});
