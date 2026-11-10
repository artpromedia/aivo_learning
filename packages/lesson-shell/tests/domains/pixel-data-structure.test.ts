import { describe, expect, it } from "vitest";
import { runStructures, type StructureProgram } from "../../src/teaching/domains/pixel-structures.js";
import { STRUCTURE_FOCUSES, STRUCTURE_SCENARIOS, structureProgram, type StructureFocus } from "../../src/teaching/domains/pixel-structure-scenarios.js";
import { deriveStructureState, dataStructureModelSchema, structureAnswer, structureClaimHolds, type StructureModel } from "../../src/teaching/domains/pixel-structure-model.js";
import { structureDistractors } from "../../src/teaching/domains/pixel-structure-generator.js";
import { generatePixelSegment, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

const fixture = STRUCTURE_SCENARIOS[0]!;
function generate(focus: StructureFocus = "list-index", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "data_structure", focus, scenario: fixture.id, gradeBand: "prek2" }, { segmentId: `structures-${focus}`, avoid });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return dataStructureModelSchema.parse(segment!.model);
}
describe("data structure interpreter", () => {
  it("traces list updates, zero-based reads, stack and queue removals without mutating input", () => {
    for (const focus of STRUCTURE_FOCUSES) {
      const program = structureProgram(fixture, focus), before = JSON.stringify(program), run = runStructures(program);
      expect(runStructures(program)).toEqual(run);
      expect(JSON.stringify(program)).toBe(before);
      expect(run.trace).toHaveLength(program.ops.length);
    }
    const list = runStructures(structureProgram(fixture, "list-index"));
    expect(list.trace[0]!.state.lists[0]!.cells.map(c => c.value)).toEqual(['"shell"', '"cloud"', '"leaf"']);
    expect(list.initial.lists[0]!.cells[1]!.value).toBe('"bell"');
    expect(list.final.output).toBe('"cloud"');
    expect(runStructures(structureProgram(fixture, "stack")).final.output).toBe('"cloud"');
    expect(runStructures(structureProgram(fixture, "queue")).final.output).toBe('"shell"');
    expect(runStructures(structureProgram(fixture, "dictionary")).final.dictionary).toHaveLength(3);
    expect(runStructures(structureProgram(fixture, "dictionary")).final.output).toBe('"cloud"');
  });
  it("distinguishes an independent value copy from a shared reference", () => {
    const copy = structureProgram(fixture, "value-copy"), own = runStructures(copy);
    expect(own.final.output).toBe(JSON.stringify(fixture.items));
    expect(own.final.lists.map(l => l.storage)).toEqual(["M1", "M2"]);
    expect(own.final.lists[0]!.cells).toEqual([]);
    expect(own.trace[0]!.state.lists[0]!.cells).toHaveLength(3);
    const shared = runStructures({ ...copy, ops: copy.ops.map(op => op.op === "copy" ? { ...op, mode: "reference" } : op) });
    expect(shared.final.lists.map(l => l.storage)).toEqual(["M1", "M1"]);
    expect(shared.final.output).toBe("[]");
  });
  it("derives binary places and encodes one symbol under two explicit keys", () => {
    const bits = runStructures(structureProgram(fixture, "bit-value"));
    expect(bits.final.output).toBe("5");
    expect(bits.final.bitRows.map(b => b.place)).toEqual([8, 4, 2, 1]);
    expect(bits.final.bitRows.map(b => b.contribution)).toEqual([0, 4, 0, 1]);
    const encoded = runStructures(structureProgram(fixture, "encoding"));
    expect(encoded.trace.map(row => row.state.output)).toEqual(["00", "01"]);
    expect(encoded.final.bitRows.map(b => b.place)).toEqual([2, 1]);
  });
  it("handles empty operations, empty structures and missing keys; rejects bounds, duplicate keys, invalid encodings and budgets", () => {
    const empty: StructureProgram = { initial: { lists: [{ name: "tray", values: [] }], dictionary: [] }, ops: [] };
    expect(runStructures(empty).final.output).toBeNull();
    expect(runStructures({ ...empty, ops: [{ op: "pop", name: "tray" }] }).final.output).toBe("∅");
    expect(runStructures({ ...empty, ops: [{ op: "dequeue", name: "tray" }] }).final.output).toBe("∅");
    expect(runStructures({ ...empty, ops: [{ op: "lookup", key: "absent" }] }).final.output).toBe("∅");
    expect(() => runStructures({ ...empty, ops: [{ op: "read", name: "tray", index: 0 }] })).toThrow(/bounds/);
    expect(() => runStructures({ ...empty, ops: [{ op: "clear", name: "unknown" }] })).toThrow(/Unknown/);
    expect(() => runStructures({ ...empty, initial: { ...empty.initial, dictionary: [{ key: "note", value: 1 }, { key: "note", value: 2 }] } })).toThrow(/unique/);
    expect(() => runStructures({ ...empty, ops: [{ op: "encode", symbol: "A", codebook: [{ symbol: "A", bits: [0] }, { symbol: "B", bits: [0] }] }] })).toThrow(/unique/);
    expect(() => runStructures(structureProgram(fixture, "list-index"), 1)).toThrow(/limit/);
    expect(() => runStructures(empty, 0)).toThrow(/limit/);
  });
});
describe("data structure teaching", () => {
  it("implements all eight mapped rows", () => {
    expect(PENDING_KINDS).not.toContain("data_structure");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "data_structure"); expect(rows).toHaveLength(8);
    for (const row of rows) { const segment = generatePixelSegment(row, { segmentId: row.skillId }); expect(isRenderableTeachingSegment(segment)).toBe(true); expect(dataStructureModelSchema.safeParse(segment?.model).success).toBe(true); }
  });
  it.each(STRUCTURE_FOCUSES)("%s has deterministic engine-derived states, safe tasks, specific misconceptions and fresh answers", focus => {
    const model = generate(focus); expect(generate(focus)).toEqual(model);
    for (const state of [...model.beats.map(b => b.state), ...model.misconception.reteach.map(b => b.state), model.misconception.state]) expect(state.derived).toEqual(deriveStructureState(state));
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.state.cursor).toBe(0); expect(task.state.derived.snapshot.output).toBeNull(); expect(task.state.derived.trace).toEqual([]); expect(task.state.derived.snapshot.bitRows).toEqual([]);
      expect(task.choices[task.correct]!.label).toBe(structureAnswer(task.state));
      expect(task.choices[task.correct]!.feedback).toBeUndefined(); expect(task.choices.filter(c => c.feedback)).toHaveLength(2);
      expect(task.choices.filter(c => c.feedback)).toEqual(structureDistractors(task.state.program, focus));
      expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
    }
    expect(model.guided.state.program).not.toEqual(model.misconception.fresh.state.program);
    expect(structureAnswer(model.guided.state)).not.toBe(structureAnswer(model.misconception.fresh.state));
    expect(model.misconception.claimHolds).toBe(false); expect(structureClaimHolds(model.misconception.state, model.misconception.claim)).toBe(false);
    expect(model.beats.length).toBeGreaterThanOrEqual(2); expect(model.beats.some(b => b.why)).toBe(true);
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1);
    expect(Object.keys(model).join(" ")).not.toMatch(/score|mastery|evidence/);
    const avoided = generate(focus, new Set([structureAnswer(model.guided.state)]));
    expect(structureAnswer(avoided.guided.state)).not.toBe(structureAnswer(model.guided.state));
    expect(structureAnswer(avoided.misconception.fresh.state)).not.toBe(structureAnswer(model.guided.state));
  });
  it("rejects tampered memory, references, trace, places, codebooks, output, claims, answers and task leaks", () => {
    const edits: ((m: StructureModel) => void)[] = [
      m => { m.beats[0]!.state.derived.snapshot.lists[0]!.cells[0]!.value = '"wrong"'; },
      m => { m.beats[0]!.state.derived.snapshot.lists[0]!.storage = "M9"; },
      m => { m.beats[1]!.state.derived.trace[0]!.notation = "skip"; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveStructureState(m.guided.state); },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.misconception.claimHolds = true; },
      m => { m.misconception.fresh = structuredClone(m.guided); },
    ];
    for (const edit of edits) { const model = generate(); edit(model); expect(dataStructureModelSchema.safeParse(model).success).toBe(false); }
    const bits = generate("bit-value"); bits.beats[0]!.state.derived.bitInputs[0]!.place = 999; expect(dataStructureModelSchema.safeParse(bits).success).toBe(false);
    const encoded = generate("encoding"); encoded.beats[0]!.state.derived.codebooks[0]![0]!.value = 999; expect(dataStructureModelSchema.safeParse(encoded).success).toBe(false);
  });
  it("fails closed on unknown or exhausted fixtures", () => {
    expect(generatePixelSegment({ kind: "data_structure", focus: "unknown", scenario: fixture.id, gradeBand: "68" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ kind: "data_structure", focus: "bit-value", scenario: fixture.id, gradeBand: "68" }, { segmentId: "all", avoid: new Set(STRUCTURE_SCENARIOS.map(s => String(s.number))) })).toBeNull();
  });
});
