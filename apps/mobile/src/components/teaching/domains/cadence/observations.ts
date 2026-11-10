import type { Kind, State, PulseState, RhythmState, StaffState, PitchState, ChordState, FormState } from "./view-types";
import { GLYPHS, SHAPES } from "./notation";
export interface Row { key: string; value: string; valueKey?: string }
export function observationRows(kind: Kind, state: State, task: boolean): Row[] {
  const rows: Row[] = [];
  const add = (key: string, value: unknown) => { if (value !== undefined) rows.push({ key, value: String(value) }); };
  if (kind === "pulse_grid") {
    const s = state as PulseState;
    add("tempo", s.tempoBpm); add("group", s.beatsPerBar);
    s.sounds.forEach(n => add("sound", n.label + " · " + n.onsetBeat));
    if (s.tempoPlan) add("tempo", s.tempoPlan.join(" → "));
    if (s.modulation) add("shared", s.modulation.oldUnits + " → " + s.modulation.newUnits);
    if (s.holdBeats) add("hold", s.holdBeats);
  } else if (kind === "rhythm_grid") {
    const s = state as RhythmState;
    add("meter", s.meter.top + "/" + s.meter.bottom);
    s.notes.forEach((n, i) => add(n.rest ? "rest" : "note", (i + 1) + " · " + s.derived.noteUnits[i] + (n.tieToNext ? " " + GLYPHS.tie : "")));
    s.derived.meterTimeline?.forEach((m, i) => add("bar", (i + 1) + " · " + m.meter + " · " + m.beats));
    if (s.beatGroups) add("group", s.beatGroups.join(" + "));
    if (s.tuplet) add("tuplet", s.tuplet.notes + " : " + s.tuplet.spanBeats);
    if (s.layers) { add("layer", "1 · " + s.layers.first.join(", ")); add("layer", "2 · " + s.layers.second.join(", ")); add("subdivisions", s.layers.subdivisions); }
    s.feels?.forEach(f => add("ratio", f.label + " · " + f.ratio.join(":")));
  } else if (kind === "staff_reader") {
    const s = state as StaffState;
    rows.push({ key: "clef", value: "", valueKey: s.clef === "bass" ? "bassClef" : "trebleClef" }); add("keySigns", Math.abs(s.keyFifths) + " " + (s.keyFifths < 0 ? GLYPHS.flat : s.keyFifths > 0 ? GLYPHS.sharp : GLYPHS.natural));
    s.notes.forEach((n, i) => add("position", (i + 1) + " · " + n.step + " · " + (GLYPHS[n.accidental as "sharp"] ?? "—") + " · " + n.bar));
    if (!task) add("pitches", s.derived.names.join(", "));
    if (s.transposing) add("instrument", s.transposing.instrument + " · " + s.transposing.writtenMidi);
    s.roadmap?.forEach(b => add("bar", b.letter + " " + Object.entries(b).filter(([k, v]) => k !== "letter" && v).map(([k, v]) => GLYPHS[(k === "jump" ? v : k) as keyof typeof GLYPHS] ?? "").join(" ")));
    s.fullScore?.parts.forEach(p => add("part", p.instrument + " · " + p.writtenMidi.join(", ")));
    if (s.fullScore) add("extracted", s.fullScore.extracted.writtenMidi.join(", "));
    s.graphic?.legend.forEach(l => add("legend", SHAPES[l.shape] + " · " + l.sound + " · " + l.beats));
    if (s.graphic) add("symbols", s.graphic.symbols.map(v => SHAPES[v]).join(" "));
  } else if (kind === "pitch_contour") {
    const s = state as PitchState;
    add("tonic", s.tonic); add("pitches", s.derived.names.join(", "));
    s.notes.forEach((n, i) => add("duration", (i + 1) + " · " + n.beats));
    if (s.reference) add("reference", s.reference.map(n => n.midi + " · " + n.beats).join(", "));
    if (!task) { add("intervals", s.derived.intervalNames.join(", ")); add("degrees", s.derived.scaleDegrees.join(", ")); }
  } else if (kind === "chord_stack") {
    const s = state as ChordState; add("tonic", s.tonic);
    s.derived.chordTones.forEach((n, i) => add("chord", (i + 1) + " · " + n.join(", ")));
    if (!task) add("analysis", s.derived.roman.join(" → "));
  } else {
    const s = state as FormState;
    s.sections.forEach((v, i) => add("section", s.derived.letters[i] + " · " + v.bars + " · " + v.description));
    if (!task) add("form", s.derived.formString);
  }
  return rows;
}
