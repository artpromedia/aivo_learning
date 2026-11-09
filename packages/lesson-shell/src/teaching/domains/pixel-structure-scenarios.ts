import type { StructureProgram } from "./pixel-structures.js";

export const STRUCTURE_FOCUSES = ["list-index", "stack", "queue", "dictionary", "value-copy", "bit-value", "encoding", "stack-queue"] as const;
export type StructureFocus = typeof STRUCTURE_FOCUSES[number];
export const STRUCTURE_SCENARIOS = [
  { id: "shell-tray", items: ["shell", "bell", "leaf"], extra: "cloud", number: 5, letter: "A", shift: 0 },
  { id: "animal-tray", items: ["cat", "dog", "fox"], extra: "owl", number: 6, letter: "B", shift: 0 },
  { id: "garden-tray", items: ["rose", "fern", "moss"], extra: "oak", number: 9, letter: "C", shift: 0 },
  { id: "colour-tray", items: ["red", "blue", "gold"], extra: "green", number: 10, letter: "D", shift: 0 },
  { id: "sky-tray", items: ["sun", "moon", "star"], extra: "comet", number: 12, letter: "A", shift: 1 },
  { id: "music-tray", items: ["drum", "flute", "harp"], extra: "gong", number: 3, letter: "B", shift: 3 },
] as const;
export type StructureScenario = typeof STRUCTURE_SCENARIOS[number];
export function structureProgram(s: StructureScenario, focus: StructureFocus): StructureProgram {
  const initial = { lists: [{ name: "tray", values: [...s.items] }], dictionary: [] };
  if (focus === "list-index") return { initial, ops: [{ op: "write", name: "tray", index: 1, value: s.extra }, { op: "read", name: "tray", index: 1 }] };
  if (focus === "stack") return { initial, ops: [{ op: "push", name: "tray", value: s.extra }, { op: "pop", name: "tray" }] };
  if (focus === "queue") return { initial, ops: [{ op: "enqueue", name: "tray", value: s.extra }, { op: "dequeue", name: "tray" }] };
  if (focus === "dictionary") return { initial: { lists: [], dictionary: [{ key: "note", value: s.items[0] }, { key: "copy", value: s.items[1] }, { key: "spare", value: s.items[2] }] }, ops: [{ op: "put", key: "note", value: s.extra }, { op: "lookup", key: "note" }] };
  if (focus === "value-copy") return { initial: { ...initial, lists: [{ name: "practice", values: [...s.items] }] }, ops: [{ op: "copy", from: "practice", to: "backup", mode: "value" }, { op: "clear", name: "practice" }, { op: "contents", name: "backup" }] };
  if (focus === "stack-queue") return { initial: { ...initial, lists: [{ name: "stack", values: [...s.items] }, { name: "queue", values: [...s.items] }] }, ops: [{ op: "pop", name: "stack" }, { op: "dequeue", name: "queue" }] };
  if (focus === "bit-value") return { initial: { lists: [], dictionary: [] }, ops: [{ op: "bits", bits: s.number.toString(2).padStart(4, "0").split("").map(Number) as (0 | 1)[] }] };
  const book = (shift: number) => ["A", "B", "C", "D"].map((symbol, i) => ({ symbol, bits: ((i + shift) % 4).toString(2).padStart(2, "0").split("").map(Number) as (0 | 1)[] }));
  return { initial: { lists: [], dictionary: [] }, ops: [{ op: "encode", symbol: s.letter, codebook: book(s.shift) }, { op: "encode", symbol: s.letter, codebook: book(s.shift + 1) }] };
}
