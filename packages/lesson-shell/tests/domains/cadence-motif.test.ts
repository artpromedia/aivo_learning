import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateMotifModel, deriveMotif, motifAnswer, motifStateSchema, motifModelSchema, motifCreateValid } from "../../src/teaching/domains/cadence-motif.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "motif_workshop");
describe("motif_workshop", () => {
  for (const row of rows) for (const gradeBand of ["prek2", "35", "68", "912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = { ...row.spec, gradeBand }, model = generateMotifModel(spec, "test");
    const parsed = motifModelSchema.safeParse(model);
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    expect(generateMotifModel(spec, "test")).toEqual(model);
    assertCadenceDemo(model, motifAnswer, 3);
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveMotif(task.state));
      expect(task.choices[task.correct]!.label).toBe(motifAnswer(task.state, task.ask));
      for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o => motifCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const bad = structuredClone(model); bad.guided.state.derived.events[0]!.atBeat += 1;
    expect(motifModelSchema.safeParse(bad).success).toBe(false);
    const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
    expect(motifModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid states", () => {
    for (const input of [null, {}, { kind: "unknown" }]) expect(motifStateSchema.safeParse(input).success).toBe(false);
    expect(() => generateMotifModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => motifAnswer(generateMotifModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});


it("calculates all six rules exactly, including chromatic and tonal inversion", () => {
  const base = generateMotifModel(rows[0]!.spec, "facts").guided.state;
  const s = { ...base, tonic: "C" as const, motif: [{ degree: 1, alteration: 0, units: 2 }, { degree: 2, alteration: 0, units: 2 }, { degree: 3, alteration: 0, units: 4 }], amount: 2, queryIndex: 2, inversionMode: "chromatic" as const };
  const cases = [
    ["repeat", [60, 62, 64], [2, 2, 4]], ["sequence", [64, 65, 67], [2, 2, 4]],
    ["inversion", [60, 58, 56], [2, 2, 4]], ["retrograde", [64, 62, 60], [4, 2, 2]],
    ["augmentation", [60, 62, 64], [4, 4, 8]], ["diminution", [60, 62, 64], [1, 1, 2]]
  ] as const;
  for (const [transform, midi, units] of cases) {
    const d = deriveMotif({ ...s, transform });
    expect(d.result.map(p => p.midi)).toEqual(midi);
    expect(d.result.map(p => p.units)).toEqual(units);
    expect(motifStateSchema.safeParse({ ...s, transform, derived: d }).success).toBe(true);
  }
  expect(deriveMotif({ ...s, transform: "inversion", inversionMode: "diatonic" }).result.map(p => p.midi)).toEqual([60, 59, 57]);
  expect(deriveMotif({ ...s, transform: "inversion" }).result.map(p => p.name)).toEqual(["C4", "B♭3", "A♭3"]);
});
it("fits rhythm cards, source palettes, twelve bar blues and an actual repeated chord pair", () => {
  const model = (scenario: string) => { const row = rows.find(r => r.spec.scenario === scenario)!; return generateMotifModel(row.spec, "fit"); };
  const rhythm = model("compose-rhythm-cards");
  expect(rhythm.focus).toBe("result_duration");
  for (const task of [rhythm.guided, rhythm.misconception.fresh]) expect(task.state.derived.totalUnits).toBe(16);
  const pentatonic = model("pentatonic-improv").guided.state;
  expect(pentatonic.derived.paletteNames).toEqual(["C4", "D4", "E4", "G4", "A4"]);
  expect(pentatonic.derived.backingChordNames).toEqual([["C3"]]);
  const vamp = model("vamp-improvisation").guided.state;
  expect(vamp.derived.backingDegrees).toEqual([1, 5, 1, 5]);
  expect(vamp.derived.backingChordNames.slice(0, 2)).toEqual([["C3", "E3", "G3"], ["G3", "B3", "D4"]]);
  const blues = model("blues-scale-improv").guided.state;
  expect(blues.derived.backingDegrees).toEqual([1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5]);
  expect(blues.derived.paletteNames).toEqual(["C4", "E♭4", "F4", "G♭4", "G4", "B♭4"]);
  expect(blues.derived.backingChordNames[0]).toEqual(["C3", "E3", "G3", "B♭3"]);
});
