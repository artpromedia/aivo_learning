import type { QueryProgram } from "./pixel-data-query.js";

export const QUERY_FOCUSES = ["collection-counts", "sorted-table", "chart-counts", "clean-table", "filter-table", "group-summary", "measurement-check"] as const;
export type QueryFocus = typeof QUERY_FOCUSES[number];
export const QUERY_SCENARIOS = [
  { id: "garden-table", group: "oak", other: "pine", prefix: "a", amount: 2 },
  { id: "pond-table", group: "frog", other: "newt", prefix: "b", amount: 4 },
  { id: "shore-table", group: "shell", other: "stone", prefix: "c", amount: 6 },
  { id: "sky-table", group: "kite", other: "cloud", prefix: "d", amount: 8 },
] as const;
export type QueryScenario = typeof QUERY_SCENARIOS[number];
export function queryProgram(s: QueryScenario, focus: QueryFocus): QueryProgram {
  const rows = [
    { id: s.prefix + "3", group: s.group, value: s.amount },
    { id: s.prefix + "1", group: s.other, value: s.amount + 4 },
    { id: s.prefix + "2", group: s.group, value: s.amount + 2 },
    { id: s.prefix + "4", group: s.group, value: null },
    { id: s.prefix + "3", group: s.group, value: s.amount },
  ];
  const clean: QueryProgram["ops"][number] = { op: "clean", missing: "drop", duplicates: "drop" };
  const ops: QueryProgram["ops"] = focus === "clean-table" ? [clean, { op: "select", field: "id" }]
    : focus === "sorted-table" ? [clean, { op: "sort", field: "value", descending: false }, { op: "select", field: "id" }]
    : focus === "filter-table" ? [clean, { op: "filter", minimum: s.amount + 2 }, { op: "select", field: "id" }]
    : focus === "measurement-check" ? [{ op: "validate" }]
    : focus === "group-summary" ? [clean, { op: "join", matches: [{ group: s.group, label: s.group }, { group: s.other, label: s.other }] }, { op: "group", metric: "mean", missing: "exclude" }]
    : [clean, { op: "group", metric: "count", missing: "exclude" }, { op: "chart" }];
  return { provenance: { source: s.id, version: 1, synthetic: true }, rows, ops };
}
