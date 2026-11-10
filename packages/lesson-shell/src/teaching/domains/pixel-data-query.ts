import { z } from "zod";

const name = z.string().min(1).max(20);
export const queryRowSchema = z.object({ id: name, group: name, value: z.number().int().min(0).max(100).nullable() }).strict();
export const queryOpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("clean"), missing: z.enum(["drop", "zero", "keep"]), duplicates: z.enum(["drop", "keep"]) }).strict(),
  z.object({ op: z.literal("filter"), minimum: z.number().int().min(0).max(100) }).strict(),
  z.object({ op: z.literal("sort"), field: z.enum(["id", "value"]), descending: z.boolean() }).strict(),
  z.object({ op: z.literal("select"), field: z.enum(["id", "group", "value"]) }).strict(),
  z.object({ op: z.literal("group"), metric: z.enum(["count", "total", "mean"]), missing: z.enum(["exclude", "zero"]) }).strict(),
  z.object({ op: z.literal("join"), matches: z.array(z.object({ group: name, label: name }).strict()).max(8) }).strict(),
  z.object({ op: z.literal("chart") }).strict(),
  z.object({ op: z.literal("validate") }).strict(),
]);
export const queryProgramSchema = z.object({
  provenance: z.object({ source: name, version: z.literal(1), synthetic: z.literal(true) }).strict(),
  rows: z.array(queryRowSchema).max(12), ops: z.array(queryOpSchema).max(8),
}).strict();
export type QueryProgram = z.infer<typeof queryProgramSchema>;
export type QueryRow = z.infer<typeof queryRowSchema>;
export interface QuerySnapshot {
  rows: QueryRow[]; groups: { group: string; value: number }[]; chart: { group: string; value: number }[];
  issues: string[]; result: string | null; operation: string | null;
}
export function queryNotation(op: QueryProgram["ops"][number]): string {
  return JSON.stringify(op);
}
export function runDataQuery(input: QueryProgram, budget = 512) {
  const p = queryProgramSchema.parse(input);
  if (!Number.isInteger(budget) || budget < 1 || budget > 4096) throw new RangeError("Invalid query budget");
  let work = 0;
  const tick = (n = 1) => { work += n; if (work > budget) throw new RangeError("Query budget exhausted"); };
  const state: QuerySnapshot = { rows: p.rows.map(r => ({ ...r })), groups: [], chart: [], issues: [], result: null, operation: null };
  const snapshot = (): QuerySnapshot => ({ ...state, rows: state.rows.map(r => ({ ...r })), groups: state.groups.map(r => ({ ...r })), chart: state.chart.map(r => ({ ...r })), issues: [...state.issues] });
  const initial = snapshot(), trace: QuerySnapshot[] = [];
  let grouped = false, terminal = false;
  const rowText = () => state.rows.map(r => `${r.id}:${r.group}:${r.value === null ? "null" : r.value}`).join("; ") || "∅";
  for (const op of p.ops) {
    tick(1 + state.rows.length);
    if (terminal || (grouped && op.op !== "chart")) throw new TypeError("Invalid operation after a summary");
    state.operation = queryNotation(op);
    if (op.op === "clean") {
      const seen = new Set<string>();
      state.rows = state.rows.filter(r => {
        if (op.missing === "drop" && r.value === null) return false;
        if (op.duplicates === "drop" && seen.has(r.id)) return false;
        seen.add(r.id); return true;
      }).map(r => ({ ...r, value: r.value === null && op.missing === "zero" ? 0 : r.value }));
      state.result = rowText();
    } else if (op.op === "filter") {
      state.rows = state.rows.filter(r => r.value !== null && r.value >= op.minimum); state.result = rowText();
    } else if (op.op === "sort") {
      state.rows.sort((a, b) => {
        tick();
        if (op.field === "value") {
          if (a.value === null || b.value === null) return a.value === b.value ? a.id.localeCompare(b.id, "en") : a.value === null ? 1 : -1;
          return (a.value - b.value) * (op.descending ? -1 : 1) || a.id.localeCompare(b.id, "en");
        }
        return a.id.localeCompare(b.id, "en") * (op.descending ? -1 : 1);
      }); state.result = rowText();
    } else if (op.op === "select") {
      state.result = state.rows.map(r => String(r[op.field])).join(", ") || "∅"; terminal = true;
    } else if (op.op === "join") {
      state.rows = state.rows.flatMap(r => {
        tick(op.matches.length);
        return op.matches.filter(m => m.group === r.group).map(m => ({ ...r, group: m.label }));
      });
      if (state.rows.length > 24) throw new RangeError("Join row limit reached");
      state.result = rowText();
    } else if (op.op === "group") {
      const groups = new Map<string, number[]>();
      for (const r of state.rows) {
        if (r.value === null && op.missing === "exclude") continue;
        const values = groups.get(r.group) ?? []; values.push(r.value ?? 0); groups.set(r.group, values);
      }
      state.groups = [...groups].sort(([a], [b]) => a.localeCompare(b, "en")).map(([group, values]) => {
        const total = values.reduce((a, b) => a + b, 0);
        return { group, value: op.metric === "count" ? values.length : op.metric === "total" ? total : Math.round(total / values.length * 100) / 100 };
      });
      grouped = true; state.result = state.groups.map(r => `${r.group}: ${r.value}`).join("; ") || "∅";
    } else if (op.op === "chart") {
      if (!grouped) throw new TypeError("A chart needs computed groups");
      state.chart = state.groups.map(r => ({ ...r })); terminal = true;
    } else {
      const seen = new Set<string>(); state.issues = [];
      for (const r of state.rows) {
        if (seen.has(r.id)) state.issues.push(`duplicate ${r.id}`);
        if (r.value === null) state.issues.push(`missing ${r.id}`);
        seen.add(r.id);
      }
      state.result = state.issues.join("; ") || "∅"; terminal = true;
    }
    trace.push(snapshot());
  }
  return { initial, trace, final: snapshot(), work };
}
