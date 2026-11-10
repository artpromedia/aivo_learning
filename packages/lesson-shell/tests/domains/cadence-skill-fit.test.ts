import { expect, it } from "vitest";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateCadenceSegment } from "../../src/teaching/domains/cadence.js";
import { rhythmModelSchema } from "../../src/teaching/domains/cadence-rhythm.js";
import { staffModelSchema } from "../../src/teaching/domains/cadence-staff.js";
import { pulseModelSchema } from "../../src/teaching/domains/cadence-pulse.js";
import { chordModelSchema } from "../../src/teaching/domains/cadence-chord.js";
import { pitchModelSchema } from "../../src/teaching/domains/cadence-pitch.js";
import { cadenceQuantity } from "../../src/teaching/domains/cadence-copy.js";

const model = (id: string) => generateCadenceSegment(CADENCE_TOPIC_MAP.find(row => row.skillId === id)!, { segmentId: "skill-fit" })!.model;
it("puts two sounding eighths, not an eighth rest, inside the quarter beat", () => {
  const state = rhythmModelSchema.parse(model("aivo.music.1.clap-quarter-eighth")).guided.state;
  expect(state.notes.slice(0, 2)).toEqual([{ value: 2, rest: false }, { value: 2, rest: false }]);
  expect(state.derived.events.filter(e => e.atBeat < 1 && e.midi !== undefined)).toHaveLength(2);
});
it("models held values and lets a written silent beat occupy real time", () => {
  const held = rhythmModelSchema.parse(model("aivo.music.2.read-rests-half-notes")).guided.state;
  expect(held.notes[0]!.value).toBe(8);
  expect(held.notes.some(n => n.rest)).toBe(true);
  const silent = rhythmModelSchema.parse(model("aivo.music.2.perform-with-rests")).guided.state;
  expect(silent.notes[1]).toEqual({ value: 4, rest: true });
  expect(silent.derived.events[2]!.atBeat).toBe(2);
});
it("provides a complete eight-bar draft and a full octave for their notation rows", () => {
  const draft = staffModelSchema.parse(model("aivo.music.8.notate-full-melody")).guided.state;
  expect(draft.expectedBars).toBe(8);
  expect(draft.derived.barTotals).toEqual([16, 16, 12, 16, 16, 16, 16, 16]);
  const octave = staffModelSchema.parse(model("aivo.music.4.read-treble-melodies")).guided.state;
  expect(octave.notes).toHaveLength(8);
  expect(octave.derived.midi.at(-1)! - octave.derived.midi[0]!).toBe(12);
});
it("uses changing timing, a held ending and a shared duration rather than a static tempo quiz", () => {
  const gradual = pulseModelSchema.parse(model("aivo.music.3.follow-tempo-cues")).guided.state;
  expect(gradual.tempoPlan).toEqual([60, 80, 120]);
  const hold = pulseModelSchema.parse(model("aivo.music.5.ritardando-fermata")).guided.state;
  expect(hold.holdBeats).toBe(2); expect(hold.derived.heldSeconds).toBe(2);
  const shared = pulseModelSchema.parse(model("aivo.music.11.metric-modulation")).guided.state;
  expect(shared.modulation).toEqual({ oldUnits: 8, newUnits: 4 });
  expect(shared.derived.newTempo).toBe(60);
});
it("preserves Roman case and pitch-letter case in explanatory copy", () => {
  const roman = chordModelSchema.parse(model("aivo.music.10.roman-numeral-analysis"));
  expect(roman.guided.right).toContain("I6 — major triad");
  expect(roman.guided.right).not.toContain("i6 — major triad");
  const applied = chordModelSchema.parse(model("aivo.music.11.secondary-dominants"));
  expect(applied.guided.right).toContain("target: D minor");
});
it("shows only tonic and dominant in the root-change practice, and actually changes clefs", () => {
  const roots = chordModelSchema.parse(model("aivo.music.5.play-i-v-roots"));
  expect(roots.guided.state.chords.map(n => n.degree)).toEqual([1, 5, 1, 5]);
  const paired = staffModelSchema.parse(model("aivo.music.8.sight-read-both-clefs"));
  expect(paired.guided.state.clef).toBe("bass");
  expect(paired.misconception.fresh.state.clef).toBe("treble");
});
it("shows all seven scale degrees before the major scale returns home", () => {
  const scale = pitchModelSchema.parse(model("aivo.music.3.major-scale-patterns")).guided.state;
  expect(scale.derived.names).toEqual(["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"]);
});
it("spells box plurals and child-friendly fractions", () => {
  expect(cadenceQuantity(8, "box")).toBe("8 boxes");
  expect(cadenceQuantity(1, "box")).toBe("1 box");
  expect(cadenceQuantity(0.5, "beat")).toBe("half a beat");
});
