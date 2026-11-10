import { expect, it } from "vitest";
import { cadenceScalePitch, cadencePitchName, cadenceInterval } from "../../src/teaching/domains/cadence-theory.js";
import { deriveChord, chordStateSchema } from "../../src/teaching/domains/cadence-chord.js";
import { generateChordModel } from "../../src/teaching/domains/cadence-chord.js";
import { deriveForm, generateFormModel, FORM_SCENARIOS } from "../../src/teaching/domains/cadence-form.js";
import { formAnswer } from "../../src/teaching/domains/cadence-form.js";
import { assertCadenceDemo } from "./cadence-test-helpers.js";

it("spells flat and sharp keys without enharmonic substitutions", () => {
  expect(cadenceScalePitch("C♭", "major", 1)).toEqual({ midi: 59, name: "C♭4" });
  expect(cadenceScalePitch("F♯", "major", 7)).toEqual({ midi: 77, name: "E♯5" });
  expect(cadencePitchName(59, "C♭", "major")).toBe("C♭4");
  expect(cadenceScalePitch("A", "harmonic_minor", 7)).toEqual({ midi: 80, name: "G♯5" });
});
it.each([[60, "C4", 62, "D4", "Major second"], [60, "C4", 63, "E♭4", "Minor third"], [60, "C4", 66, "F♯4", "Augmented fourth"], [60, "C4", 66, "G♭4", "Diminished fifth"], [72, "C5", 60, "C4", "Perfect octave"]] as const)("names exact interval quality for %s %s %s %s", (a, nameA, b, nameB, answer) => {
  expect(cadenceInterval({ midi: a, name: nameA }, { midi: b, name: nameB })).toBe(answer);
});
it("derives inversion figures, seventh qualities and actual bass pitches", () => {
  const raw = { tonic: "C" as const, mode: "major" as const, queryIndex: 0, chords: [0, 1, 2, 3].map(inversion => ({ degree: 5, seventh: true, inversion })) };
  const d = deriveChord(raw);
  expect(d.roman).toEqual(["V7", "V6/5", "V4/3", "V4/2"]);
  expect(d.bassNote).toEqual(["G4", "B4", "D5", "F5"]);
  expect(d.quality).toEqual(Array(4).fill("Dominant seventh"));
  expect(chordStateSchema.safeParse({ ...raw, derived: d }).success).toBe(true);
  const minor = deriveChord({ tonic: "A", mode: "minor", queryIndex: 0, chords: [{ degree: 5, seventh: true, inversion: 0 }, { degree: 1, seventh: false, inversion: 0 }] });
  expect(minor.chordTones[0]).toEqual(["E5", "G♯5", "B5", "D6"]);
  expect(minor.roman).toEqual(["V7", "i"]);
  expect(minor.cadence).toBe("Authentic cadence");
});
it("keeps the target's Roman case and raised tendency tone in applied dominants", () => {
  const d = deriveChord({ tonic: "C", mode: "major", queryIndex: 0, chords: [2, 5, 6].map(appliedTo => ({ degree: 5, inversion: 0, seventh: true, appliedTo })) });
  expect(d.roman).toEqual(["V7/ii", "V7/V", "V7/vi"]);
  expect(d.chordTones).toEqual([["A4", "C♯5", "E5", "G5"], ["D5", "F♯5", "A5", "C6"], ["E5", "G♯5", "B5", "D6"]]);
  expect(d.appliedTargets).toEqual(["D minor", "G major", "A minor"]);
});
it("places the actual tendency-tone resolutions inside the following voicing", () => {
  const applied = generateChordModel({ focus: "applied_target", scenario: "secondary-dominants", gradeBand: "912" }, "test").guided.state.derived;
  expect(applied.midi[1]).toContain(applied.midi[0]![1]! + 1);
  const dominant = generateChordModel({ focus: "cadence", scenario: "v7-resolution", gradeBand: "68" }, "test").guided.state.derived;
  expect(dominant.midi[1]).toContain(dominant.midi[0]![1]! + 1);
  expect(dominant.midi[1]).toContain(dominant.midi[0]![3]! - 1);
  expect(dominant.symbols).toEqual(["G7", "C"]);
});
it.each([["ABA", "Ternary form"], ["AB", "Binary form"], ["ABACA", "Rondo form"], ["AAA", "Strophic form"]])("derives %s by material identity", (letters, formName) => {
  const raw = { sections: [...letters].map(materialId => ({ materialId, variant: 0, bars: 4, description: "a short tune" })), queryMaterial: "A", queryIndex: 1 };
  expect(deriveForm(raw).formName).toBe(formName);
});
it("covers total bar counts and three distinct demos for every form scenario", () => {
  for (const scenario of FORM_SCENARIOS) {
    const model = generateFormModel({ focus: "total_bars", scenario, gradeBand: "35" }, "test");
    assertCadenceDemo(model, formAnswer, 3);
  }
});
