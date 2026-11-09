import { runAlgorithms, type AlgorithmProgram } from "./pixel-algorithms.js";

export const ALGORITHM_FOCUSES = ["linear-search", "binary-search", "binary-precondition", "sort-order", "sort-count", "recursive-sum", "compare-search", "greedy-move"] as const;
export type AlgorithmFocus = typeof ALGORITHM_FOCUSES[number];
export const ALGORITHM_SCENARIOS = [
  { id: "garden-cards", labels: ["oak", "fern", "rose", "moss"], keys: [2, 8, 4, 6], target: 6 },
  { id: "sky-cards", labels: ["sun", "star", "moon", "comet", "cloud"], keys: [3, 9, 5, 11, 7], target: 5 },
  { id: "music-cards", labels: ["drum", "flute", "harp", "gong", "bell", "reed"], keys: [1, 7, 3, 11, 5, 9], target: 3 },
  { id: "animal-cards", labels: ["cat", "dog", "fox", "owl"], keys: [12, 18, 14, 16], target: 14 },
  { id: "reef-cards", labels: ["crab", "ray", "seal", "clam", "eel"], keys: [13, 19, 15, 21, 17], target: 17 },
  { id: "fruit-cards", labels: ["pear", "plum", "lime", "fig", "kiwi", "date"], keys: [21, 27, 23, 31, 25, 29], target: 31 },
] as const;
export type AlgorithmScenario = typeof ALGORITHM_SCENARIOS[number];
export function algorithmProgram(s: AlgorithmScenario, focus: AlgorithmFocus): AlgorithmProgram {
  const records = s.keys.map((key, i) => ({ label: s.labels[i]!, key, next: focus === "greedy-move" && i === 0 ? 99 : 0 }));
  if (focus === "sort-count" || focus === "sort-order") return { records, ops: [{ op: "sort" }] };
  if (focus === "recursive-sum") return { records, ops: [{ op: "sum", baseCase: true }] };
  if (focus === "greedy-move") return { records, ops: [{ op: "choose", horizon: "one" }] };
  const ordered = runAlgorithms({ records, ops: [{ op: "sort" }] }).final.records;
  if (focus === "binary-precondition") return { records: [ordered.at(-1)!, ...ordered.slice(0, -1)], ops: [{ op: "binary", target: ordered.at(-1)!.key, requireSorted: true }] };
  if (focus === "binary-search") return { records: ordered, ops: [{ op: "binary", target: s.target, requireSorted: true }] };
  if (focus === "compare-search") return { records: ordered, ops: [{ op: "linear", target: s.target }, { op: "binary", target: s.target, requireSorted: true }] };
  return { records, ops: [{ op: "linear", target: s.target }] };
}
