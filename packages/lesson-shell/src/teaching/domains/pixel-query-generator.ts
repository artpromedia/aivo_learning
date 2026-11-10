import { queryProgramSchema, runDataQuery, type QueryProgram } from "./pixel-data-query.js";
import { dataQueryModelSchema, deriveQueryState, queryAnswer, queryClaimHolds, type QueryState, type QueryModel } from "./pixel-query-model.js";
import { QUERY_FOCUSES, QUERY_SCENARIOS, queryProgram, type QueryFocus, type QueryScenario } from "./pixel-query-scenarios.js";
import { pixelChoicePosition } from "./pixel-copy.js";
import { normalizePixelAnswer } from "./pixel-grid-generator.js";
import type { PixelSpec } from "./pixel-topic-map.js";

const copy: Record<QueryFocus, { title: string; rule: string; prompt: string }> = {
  "collection-counts": { title: "Show a collection two ways", rule: "Count each valid item once. Each bar shows that count.", prompt: "Which counts belong beside these bars?" },
  "sorted-table": { title: "Organize a data table", rule: "Remove missing and repeated records. Sort by value, then select the item names.", prompt: "Which item names appear in the sorted table?" },
  "chart-counts": { title: "Back a chart with counts", rule: "A chart must use computed counts. Keep every group in the table.", prompt: "Which counts support this chart?" },
  "clean-table": { title: "Clean a collected table", rule: "A missing value is not zero. A repeated record is not another observation.", prompt: "Which item names remain after cleaning?" },
  "filter-table": { title: "Explore a data question", rule: "Clean the table first. Keep values at or above the query boundary.", prompt: "Which item names meet the query condition?" },
  "group-summary": { title: "Compare grouped measurements", rule: "Join matching groups. Average only valid observations, counting each item once.", prompt: "What is the mean value for each group?" },
  "measurement-check": { title: "Check a measurement plan", rule: "Check item identity and missing measurements before making a summary.", prompt: "Which data problems must be resolved before analysis?" },
};
export function queryState(program: QueryProgram, cursor = 0): QueryState {
  const raw = { query: "table" as const, program, cursor }; return { ...raw, derived: deriveQueryState(raw) };
}
type QueryMisconception = "reverse-order" | "skip-sort" | "wrong-boundary" | "ignore-filter" | "ignore-duplicates" | "ignore-missing" | "duplicate-is-observation" | "null-is-zero" | "chart-is-data";
export function queryCounterfactuals(program: QueryProgram, focus: QueryFocus): { program: QueryProgram; misconception: QueryMisconception; feedback: string }[] {
  const clone = () => queryProgramSchema.parse(program);
  const a = clone(), b = clone();
  let names: [QueryMisconception, QueryMisconception], feedback: [string, string];
  if (focus === "sorted-table") {
    a.ops[1] = { op: "sort", field: "value", descending: true }; b.ops.splice(1, 1);
    names = ["reverse-order", "skip-sort"]; feedback = ["That reverses the value order.", "That keeps collection order instead of sorting values."];
  } else if (focus === "filter-table") {
    const filter = program.ops[1]; if (filter?.op !== "filter") throw new TypeError("Missing filter");
    a.ops[1] = { ...filter, minimum: filter.minimum + 2 }; b.ops.splice(1, 1);
    names = ["wrong-boundary", "ignore-filter"]; feedback = ["That changes the query boundary.", "That skips the filter condition."];
  } else if (focus === "measurement-check") {
    a.ops.unshift({ op: "clean", missing: "keep", duplicates: "drop" }); b.ops.unshift({ op: "clean", missing: "drop", duplicates: "keep" });
    names = ["ignore-duplicates", "ignore-missing"]; feedback = ["That hides the duplicate record before checking.", "That hides the missing measurement before checking."];
  } else if (focus === "clean-table") {
    a.ops[0] = { op: "clean", missing: "drop", duplicates: "keep" }; b.ops[0] = { op: "clean", missing: "zero", duplicates: "drop" };
    names = ["duplicate-is-observation", "null-is-zero"]; feedback = ["That keeps the duplicate item.", "That invents zero for a missing measurement."];
  } else if (focus === "group-summary") {
    a.ops[0] = { op: "clean", missing: "zero", duplicates: "drop" }; b.ops[0] = { op: "clean", missing: "drop", duplicates: "keep" };
    names = ["null-is-zero", "duplicate-is-observation"]; feedback = ["That invents zero and changes the mean.", "That counts a duplicate measurement twice."];
  } else {
    a.ops[0] = { op: "clean", missing: "drop", duplicates: "keep" };
    b.rows = b.rows.filter(r => r.group === b.rows[0]!.group);
    names = ["duplicate-is-observation", "chart-is-data"]; feedback = ["That counts a duplicate item twice.", "That drops a group to change the chart."];
  }
  return [a, b].map((p, i) => ({ program: p, misconception: names[i]!, feedback: feedback[i]! }));
}
function taskFor(s: QueryScenario, focus: QueryFocus, segmentId: string, id: string): QueryModel["guided"] {
  const program = queryProgram(s, focus), state = queryState(program), actual = queryAnswer(state), correct = pixelChoicePosition(segmentId, id);
  const choices: { label: string; feedback?: string }[] = queryCounterfactuals(program, focus).map(c => ({ label: queryAnswer(queryState(c.program)), feedback: `${c.feedback} Follow the table and query.` }));
  choices.splice(correct, 0, { label: actual });
  return { id, state, ask: "result", prompt: copy[focus].prompt, choices, correct, hints: [copy[focus].rule], right: `Yes. The query gives ${actual}. ${copy[focus].rule}` };
}
function claimFor(s: QueryScenario, focus: QueryFocus) {
  const type: QueryModel["misconception"]["claim"]["type"] = focus === "group-summary" || focus === "measurement-check" ? "null-is-zero" : focus === "clean-table" ? "duplicate-is-observation" : "chart-is-data";
  const program = queryProgram(s, type === "null-is-zero" ? "group-summary" : "collection-counts");
  const before = queryProgramSchema.parse(program);
  if (type === "null-is-zero") before.ops = [{ op: "clean", missing: "zero", duplicates: "drop" }, { op: "group", metric: "mean", missing: "zero" }];
  else if (type === "duplicate-is-observation") before.ops[0] = { op: "clean", missing: "drop", duplicates: "keep" };
  else before.rows = before.rows.filter(r => r.group !== before.rows[0]!.group);
  const prompt = type === "null-is-zero" ? "Replacing a missing measurement with zero leaves the mean unchanged. Is that true?"
    : type === "duplicate-is-observation" ? "Counting a repeated item again leaves the chart unchanged. Is that true?"
    : "Dropping a group leaves the chart supported by the whole collection. Is that true?";
  return { type, program, before, prompt };
}
export function generateDataQueryModel(spec: PixelSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): QueryModel | null {
  if (!QUERY_FOCUSES.includes(spec.focus as QueryFocus) || !QUERY_SCENARIOS.some(s => s.id === spec.scenario)) return null;
  const focus = spec.focus as QueryFocus, c = copy[focus], excluded = new Set([...avoid].map(normalizePixelAnswer));
  const pool = [...QUERY_SCENARIOS].sort((a, b) => Number(b.id === spec.scenario) - Number(a.id === spec.scenario));
  for (const demo of pool) {
    const program = queryProgram(demo, focus), run = runDataQuery(program), claim = claimFor(demo, focus), bad = runDataQuery(claim.before), good = runDataQuery(claim.program);
    const outputs = [run, bad, good].flatMap(r => r.trace.flatMap(t => t.result === null ? [] : [t.result]));
    if (outputs.some(v => excluded.has(normalizePixelAnswer(v)))) continue;
    for (const a of pool.filter(s => s.id !== demo.id)) for (const b of pool.filter(s => s.id !== demo.id && s.id !== a.id)) {
      const guided = taskFor(a, focus, segmentId, "query-guided"), fresh = taskFor(b, focus, segmentId, "query-fresh");
      if ([guided, fresh].some(t => t.choices.some(v => excluded.has(normalizePixelAnswer(v.label))))) continue;
      const feedback = `The changed table gives ${bad.final.result}. The original query gives ${good.final.result}.`;
      const model: QueryModel = { kind: "data_query", family: "C09", focus, construct: c.title,
        beats: Array.from({ length: run.trace.length + 1 }, (_, cursor) => ({ id: `query-model-${cursor}`, state: queryState(program, cursor), caption: cursor === 0 ? c.rule : `The query gives ${run.trace[cursor - 1]!.result}.`, ...(cursor === run.trace.length ? { why: c.rule } : {}) })),
        guided, misconception: { id: "query-check", prompt: claim.prompt, state: queryState(claim.program), claim: { type: claim.type, params: {} }, claimHolds: queryClaimHolds(queryState(claim.program), { type: claim.type, params: {} }), feedbackYes: feedback, feedbackNo: `Right. ${feedback}`,
          reteach: [{ id: "query-before", state: queryState(claim.before, bad.trace.length), caption: `Changed data gives ${bad.final.result}.` }, { id: "query-after", state: queryState(claim.program, good.trace.length), caption: `Original data gives ${good.final.result}.`, why: "Keep data, query and chart linked. These are synthetic observations, not evidence about a real population." }], fresh } };
      const parsed = dataQueryModelSchema.safeParse(model); if (parsed.success) return parsed.data;
    }
  }
  return null;
}
