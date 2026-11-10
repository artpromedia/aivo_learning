import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { cadenceQuantity } from "./cadence-copy.js";
import { CADENCE_TONICS, CADENCE_MODES, cadencePitchClass, cadencePitchName, cadenceScalePitch, cadenceInterval, type CadenceMode } from "./cadence-theory.js";

export const PITCH_GLYPHS = { rise: "↗", fall: "↘", level: "→", sharp: "♯", flat: "♭" } as const;
export const PITCH_FOCUSES = ["direction", "step_or_leap", "interval_name", "highest_note", "scale_degree", "ends_on_tonic", "matches_reference", "scale_type", "transposition"] as const;
const MODE_NAMES: Record<CadenceMode, string> = { major: "Major scale", natural_minor: "Natural minor scale", harmonic_minor: "Harmonic minor scale", dorian: "Dorian mode", mixolydian: "Mixolydian mode" };
interface PitchScene { tonic?: typeof CADENCE_TONICS[number]; mode?: CadenceMode; degrees: number[]; reference?: boolean }
export const PITCH_SCENES: Readonly<Record<string, PitchScene>> = {
  "echo-three-note-patterns": { degrees: [1, 3, 5], reference: true }, "match-a-pitch": { degrees: [1, 1], reference: true }, "play-from-icons": { degrees: [3, 5] },
  "steps-versus-leaps": { degrees: [1, 2, 3] }, "melodic-dictation": { degrees: [1, 3, 2, 5], reference: true }, "sight-sing-minor": { tonic: "A", mode: "harmonic_minor", degrees: [1, 6, 7, 8] },
  "chromatic-melodies": { degrees: [4, 1, 6, 1] }, "advanced-melodic-performance": { degrees: [1, 8, 5, 10, 8] }, "label-melodic-direction": { degrees: [1, 3, 5, 8] },
  "pentatonic-melodies": { degrees: [1, 2, 3, 5, 6] }, "play-by-ear-simple": { degrees: [1, 3, 5, 3], reference: true }, "read-sol-mi-la": { degrees: [5, 3, 6] },
  "major-scale-patterns": { degrees: [1, 2, 3, 4, 5, 6, 7, 8] }, "play-melody-by-ear": { degrees: [1, 3, 5, 8, 5, 3, 2, 1], reference: true },
  "step-skip-repeat": { degrees: [1, 2, 4, 4] }, "full-diatonic-melodies": { degrees: [1, 2, 3, 4, 5, 6, 7, 8] }, "major-versus-minor": { degrees: [1, 2, 3, 4, 5, 6, 7, 8] },
  "transpose-familiar-melody": { degrees: [1, 2, 3, 5], reference: true }, "melodic-dictation-steps": { degrees: [1, 2, 3, 4], reference: true }, "melodic-leaps": { degrees: [1, 6, 5, 1] },
  "by-ear-two-keys": { tonic: "D", degrees: [1, 2, 3, 5], reference: true }, "hear-basic-intervals": { degrees: [1, 3, 5] }, "natural-minor-scales": { tonic: "A", mode: "natural_minor", degrees: [1, 2, 3, 4, 5, 6, 7, 8] },
  "identify-scale-types": { degrees: [1, 2, 3, 4, 5, 6, 7, 8] }, "all-diatonic-intervals": { tonic: "D", degrees: [1, 7, 8] }, "analyze-melodic-design": { degrees: [1, 5, 8, 6, 3, 1] },
  "hear-common-modes": { mode: "dorian", degrees: [1, 2, 3, 4, 5, 6, 7, 8] }, "sight-sing-major": { degrees: [1, 2, 3, 4, 5, 6, 7, 8] },
  "compare-two-pitches": { degrees: [1, 3] }, "echo-sol-mi": { degrees: [5, 3], reference: true }, "trace-melodic-contour": { degrees: [1, 3, 5, 3, 1] },
};
export const PITCH_SCENARIOS = Object.keys(PITCH_SCENES);
const note = z.object({ midi: z.number().int().min(24).max(108), beats: z.number().positive().max(8) }).strict();
const input = z.object({ highlight: z.boolean().optional(), tonic: z.enum(CADENCE_TONICS), mode: z.enum(["major", "natural_minor", "harmonic_minor", "dorian", "mixolydian"]), notes: z.array(note).min(2).max(32), queryIndex: z.number().int().nonnegative(), reference: z.array(note).min(2).max(32).optional() }).strict();
const facts = z.object({ notation: z.array(z.object({ step: z.number().int(), sign: z.string() }).strict()), names: z.array(z.string()), referenceNames: z.array(z.string()).optional(), scaleDegrees: z.array(z.string()), intervalsSemitones: z.array(z.number().int()), intervalNames: z.array(z.string()), motions: z.array(z.string()), directions: z.array(z.string()), highest: z.string(), lowest: z.string(), rangeSemitones: z.number().int(), endsOnTonic: z.boolean(), matchesReference: z.boolean().optional(), transposition: z.string().optional(), events: z.array(cadenceEventSchema) }).strict();
export const pitchStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => { if (s.queryIndex >= s.notes.length) ctx.addIssue({ code: "custom", message: "Selected pitch must exist" }); });
export type PitchState = z.infer<typeof pitchStateSchema>;
export function derivePitch(s: z.infer<typeof input>): PitchState["derived"] {
  const names = s.notes.map(n => cadencePitchName(n.midi, s.tonic, s.mode));
  const scaleDegrees = names.map((name, i) => { const degree = (("CDEFGAB".indexOf(name[0]!) - "CDEFGAB".indexOf(s.tonic[0]!) + 7) % 7) + 1; const expected = cadenceScalePitch(s.tonic, s.mode, degree).midi; const difference = ((s.notes[i]!.midi - expected + 6) % 12 + 12) % 12 - 6; return `${difference === 0 ? "Degree" : difference > 0 ? "Raised degree" : "Lowered degree"} ${degree}`; });
  const intervalsSemitones = s.notes.slice(1).map((n, i) => n.midi - s.notes[i]!.midi);
  const intervalNames = s.notes.slice(1).map((n, i) => cadenceInterval({ midi: s.notes[i]!.midi, name: names[i]! }, { midi: n.midi, name: names[i + 1]! }));
  const motions = intervalNames.map((name, i) => intervalsSemitones[i] === 0 ? "Repeat" : name.endsWith("second") ? "Step" : name.endsWith("third") ? "Skip" : "Leap");
  let atBeat = 0;
  const events = s.notes.map((n, i) => { const event = { atBeat, beats: n.beats, midi: n.midi, label: names[i]! }; atBeat += n.beats; return event; });
  const high = Math.max(...s.notes.map(n => n.midi)), low = Math.min(...s.notes.map(n => n.midi));
  return { notation: names.map(name => { const match = /^([A-G])([♯♭#b]*)(-?\d+)$/.exec(name); if (!match) throw new Error("Unsupported pitch spelling"); return { step: (Number(match[3]) - 4) * 7 + "CDEFGAB".indexOf(match[1]!) - 2, sign: match[2] || "none" }; }), names, scaleDegrees, intervalsSemitones, intervalNames, motions, directions: intervalsSemitones.map(n => n > 0 ? "Upward" : n < 0 ? "Downward" : "Level"), highest: names[s.notes.findIndex(n => n.midi === high)]!, lowest: names[s.notes.findIndex(n => n.midi === low)]!, rangeSemitones: high - low, endsOnTonic: s.notes.at(-1)!.midi % 12 === cadencePitchClass(s.tonic), ...(s.reference ? { referenceNames: s.reference.map(n => cadencePitchName(n.midi, s.tonic, s.mode)), matchesReference: s.reference.length === s.notes.length && s.reference.every((n, i) => n.midi === s.notes[i]!.midi && n.beats === s.notes[i]!.beats), transposition: cadenceInterval({ midi: s.reference[0]!.midi, name: cadencePitchName(s.reference[0]!.midi, "C", "major") }, { midi: s.notes[0]!.midi, name: names[0]! }) } : {}), events };
}
export function pitchAnswer(s: PitchState, ask: string): string {
  const d = derivePitch(s);
  switch (ask) {
    case "direction": return s.notes.at(-1)!.midi > s.notes[0]!.midi ? "Ends higher" : s.notes.at(-1)!.midi < s.notes[0]!.midi ? "Ends lower" : "Same ending height";
    case "step_or_leap": return d.motions[0]!;
    case "interval_name": return d.intervalNames[0]!;
    case "highest_note": return `${d.highest} is highest`;
    case "scale_degree": return d.scaleDegrees[s.queryIndex]!;
    case "ends_on_tonic": return d.endsOnTonic ? "Home ending" : "Away ending";
    case "matches_reference": if (d.matchesReference === undefined) throw new Error("Missing reference"); return d.matchesReference ? "Same sequence" : "Different sequence";
    case "scale_type": return MODE_NAMES[s.mode];
    case "transposition": if (!d.transposition) throw new Error("Missing reference"); return d.transposition;
    default: throw new Error("Unknown pitch question");
  }
}
export const pitchClaim = (s: PitchState, c: { type: string; params: Record<string, string | number> }): boolean => pitchAnswer(s, c.type) === c.params.answer;
export const pitchCreateValid = (s: PitchState): boolean => pitchStateSchema.safeParse(s).success;
export const pitchModelSchema = cadenceModelSchemaForKind("pitch_contour", { state: pitchStateSchema, asks: [...PITCH_FOCUSES], focuses: [...PITCH_FOCUSES], claims: [...PITCH_FOCUSES], derive: derivePitch, answer: pitchAnswer, claim: pitchClaim, createValid: pitchCreateValid });
function pitchFeedback(s: PitchState, ask: string, label: string): string {
  const d = s.derived, first = d.names[0]!, last = d.names.at(-1)!;
  switch (ask) {
    case "direction": return label === "Same ending height" ? `That mistakes equal note lengths for equal pitch height. Compare opening ${first} with closing ${last}; they do not finish at the same height.` : label === "Ends higher" ? `That follows an inner rise or reverses the endpoints. The whole path goes from ${first} to ${last}; the closing pitch is not above the opening.` : `That follows an inner fall instead of the ending. From ${first} to ${last}, the closing pitch is not below the opening.`;
    case "step_or_leap": return label === "Repeat" ? `That treats equal lengths as repeated pitch. ${first} and ${d.names[1]} have different sounding heights.` : label === "Step" ? `That treats any move as a neighboring step. ${first} to ${d.names[1]} is ${d.intervalNames[0]!.toLowerCase()}, not a move to an adjacent pitch letter.` : label === "Skip" ? `That counts semitones as letter positions. A skip crosses one letter; ${first} to ${d.names[1]} is spelled as ${d.intervalNames[0]!.toLowerCase()}.` : `That treats a nearby move as a wide jump. ${first} to ${d.names[1]} is ${d.intervalNames[0]!.toLowerCase()}; count its letters before calling it a leap.`;
    case "interval_name": case "transposition": {
      const a = ask === "transposition" ? cadencePitchName(s.reference![0]!.midi, "C", "major") : first;
      const b = ask === "transposition" ? first : d.names[1]!;
      const actual = ask === "transposition" ? d.transposition! : d.intervalNames[0]!;
      const semitones = ask === "transposition" ? Math.abs(s.notes[0]!.midi - s.reference![0]!.midi) : Math.abs(d.intervalsSemitones[0]!);
      return label.split(" ").at(-1) === actual.split(" ").at(-1) ? `That keeps the letter number but changes the quality. Spelled ${a} to ${b}, the distance is ${semitones} semitones, which gives ${actual.toLowerCase()}, not ${label.toLowerCase()}.` : `That substitutes a semitone count or one endpoint for the letter number. ${a} to ${b} spans the letters of ${actual.toLowerCase()} and exactly ${semitones} semitones, not ${label.toLowerCase()}.`;
    }
    case "highest_note": { const name = label.replace(" is highest", ""), index = d.names.indexOf(name), gap = Math.max(...s.notes.map(n => n.midi)) - s.notes[index]!.midi; return `That chooses ${index === 0 ? "the opening" : "an inner"} pitch instead of the top of the whole phrase. ${name} sits ${gap} semitones below ${d.highest}; playing order does not decide height.`; }
    case "scale_degree": { const degree = Number(label.at(-1)), expected = cadenceScalePitch(s.tonic, s.mode, degree).name.replace(/\d+$/, ""); return `That counts from the wrong home or ignores an alteration. In this scale above ${s.tonic}, ${label.toLowerCase()} belongs to ${expected}, not the selected ${d.names[s.queryIndex]}. Compare their pitch letters and signs.`; }
    case "ends_on_tonic": return label === "No closing pitch" ? `That overlooks the last sounding note. This phrase visibly closes on ${last}; compare it with home ${s.tonic}.` : label === "Home ending" ? `That assumes every phrase ends at home. Its closing ${last} does not share the pitch class of tonic ${s.tonic}.` : `That treats a different octave as a different home. Closing ${last} shares tonic ${s.tonic}'s pitch class, so the ending does settle there.`;
    case "matches_reference": {
      if (label === "No reference given") return `That overlooks the printed call. The reference has ${s.reference!.length} notes beginning on ${cadencePitchName(s.reference![0]!.midi, s.tonic, s.mode)}; compare it with the reply ${first}.`;
      if (d.matchesReference) return `That assumes a reply must change something. All ${s.notes.length} ordered pitches and lengths match the reference, including its opening ${first}.`;
      const i = Array.from({ length: Math.max(s.notes.length, s.reference!.length) }, (_, n) => n).find(n => !s.notes[n] || !s.reference![n] || s.notes[n]!.midi !== s.reference![n]!.midi || s.notes[n]!.beats !== s.reference![n]!.beats)!;
      return `That checks only the overall shape. At position ${i + 1}, the reference ${s.reference![i] ? `has ${cadencePitchName(s.reference![i]!.midi, s.tonic, s.mode)} for ${cadenceQuantity(s.reference![i]!.beats, "beat")}` : "has no note"}, while the reply ${s.notes[i] ? `has ${d.names[i]} for ${cadenceQuantity(s.notes[i]!.beats, "beat")}` : "has no note"}. An exact echo must match that position too.`;
    }
    case "scale_type": { const mode = (Object.keys(MODE_NAMES) as CadenceMode[]).find(m => MODE_NAMES[m] === label)!; return `That imports the wrong pattern above home ${s.tonic}. A ${label.toLowerCase()} needs offsets ${CADENCE_MODES[mode].join(", ")}; these notes use ${CADENCE_MODES[s.mode].join(", ")}. Check the third, sixth and seventh, not just the opening note.`; }
    default: throw new Error("Unknown pitch feedback");
  }
}
export function generatePitchModel(spec: CadenceSpec, segment: string) {
  const scene = PITCH_SCENES[spec.scenario];
  if (!scene || !PITCH_FOCUSES.includes(spec.focus as typeof PITCH_FOCUSES[number])) throw new Error("Unknown pitch lesson");
  const make = (role: number): PitchState => {
    let degrees = [...scene.degrees], mode = scene.mode ?? "major", tonic = scene.tonic ?? "C";
    if (spec.focus === "direction") degrees = role === 0 ? [...degrees].sort((a, b) => a - b) : role === 1 ? [...degrees].sort((a, b) => b - a) : [1, 3, 1];
    if (spec.focus === "step_or_leap") degrees = role === 0 ? [1, 2, 4, 4] : role === 1 ? [1, 5, 3] : [3, 3, 5];
    if (spec.focus === "interval_name") { const opening = scene.degrees[1] ?? 3, second = opening === 5 ? 3 : 5, third = [2, 3, 4, 6, 7, 8].find(n => n !== opening && n !== second)!; degrees = [1, [opening, second, third][role]!, 1]; }
    if (spec.focus === "ends_on_tonic") degrees = spec.scenario === "major-scale-patterns" ? [1, 2, 3, 4, 5, 6, 7, [8, 9, 10][role]!] : [1, 3, 5, role + 1];
    if (spec.focus === "scale_type") mode = (spec.scenario === "hear-common-modes" ? ["dorian", "mixolydian", "major"] : ["major", "natural_minor", "dorian"])[role] as CadenceMode;
    if (spec.focus === "transposition") tonic = (["D", "E", "F"] as const)[role]!;
    if (spec.focus === "scale_degree" && new Set(degrees).size < 3) degrees.push(...[2, 3, 5, 6].filter(n => !degrees.includes(n)).slice(0, 3 - new Set(degrees).size));
    if (role === 1 && ["scale_degree", "highest_note"].includes(spec.focus)) tonic = spec.scenario === "chromatic-melodies" ? "F" : scene.tonic === "D" ? "F" : "D";
    const notes = degrees.map((degree, i) => ({ midi: cadenceScalePitch(tonic, mode, degree, role === 2 ? 6 : 4).midi + (spec.scenario === "chromatic-melodies" && i < 3 ? [1, 1, -1][i]! : 0), beats: spec.scenario === "play-melody-by-ear" ? 2 : spec.gradeBand === "912" && i % 2 ? 2 : 1 }));
    let queryIndex = [0, 1, 2][role]!;
    if (notes.length <= queryIndex) queryIndex = notes.length - 1;
    const distinctDegrees = [...new Set(degrees)].map(d => degrees.indexOf(d));
    if (spec.focus === "scale_degree") queryIndex = (spec.scenario === "sight-sing-minor" ? [2, 1, 0] : spec.scenario === "natural-minor-scales" ? [6, 5, 2] : spec.scenario === "full-diatonic-melodies" ? [3, 6, 1] : distinctDegrees)[role] ?? 0;
    const raw: z.infer<typeof input> = { tonic, mode, notes, queryIndex };
    if (scene.reference || spec.focus === "matches_reference" || spec.focus === "transposition") raw.reference = notes.map(n => ({ ...n }));
    if (spec.scenario === "by-ear-two-keys") raw.reference = degrees.map(degree => ({ midi: cadenceScalePitch("C", mode, degree, role === 2 ? 6 : 4).midi, beats: 1 }));
    if (spec.focus === "matches_reference" && role > 0) raw.reference![0]!.midi += role;
    if (spec.focus === "transposition") raw.reference = degrees.map(degree => ({ midi: cadenceScalePitch("C", mode, degree, role === 2 ? 6 : 4).midi, beats: 1 }));
    return { ...raw, derived: derivePitch(raw) };
  };
  const example = (state: PitchState): CadenceExample<PitchState> => {
    const d = state.derived, answer = pitchAnswer(state, spec.focus), pitches = d.names.join(", ");
    const prompt = spec.focus === "direction" ? `Read ${pitches}. Compare the opening and closing pitches. Which way does the whole phrase travel?` : spec.focus === "step_or_leap" ? `Read ${pitches}. What kind of motion connects the first two notes?` : spec.focus === "interval_name" ? `From ${d.names[0]} to ${d.names[1]}, what is the exact interval?` : spec.focus === "highest_note" ? `Read ${pitches}. Which pitch reaches the highest point?` : spec.focus === "scale_degree" ? `${spec.scenario === "by-ear-two-keys" ? `Reference in C: ${state.reference!.map(n => cadencePitchName(n.midi, "C", "major")).join(", ")}. ` : ""}Home is ${state.tonic} (${MODE_NAMES[state.mode].toLowerCase()}). Read ${pitches}. What scale degree is the selected pitch, ${d.names[state.queryIndex]}?` : spec.focus === "ends_on_tonic" ? `Home is ${state.tonic}. The phrase is ${pitches}. Does its closing pitch settle on home?` : spec.focus === "matches_reference" ? `Reference: ${state.reference!.map(n => cadencePitchName(n.midi, state.tonic, state.mode)).join(", ")}; beat lengths: ${state.reference!.map(n => Number.isInteger(n.beats) ? n.beats : cadenceQuantity(n.beats, "beat")).join(", ")}. Reply: ${pitches}; beat lengths: ${state.notes.map(n => Number.isInteger(n.beats) ? n.beats : cadenceQuantity(n.beats, "beat")).join(", ")}. Do ordered pitches and lengths match?` : spec.focus === "scale_type" ? `Home is ${state.tonic}. Read the complete pattern ${pitches}. Which scale or mode fits its pitch distances?` : `Reference begins on ${cadencePitchName(state.reference![0]!.midi, "C", "major")}; the moved tune begins on ${d.names[0]}. What interval moved the whole tune?`;
    const pool = spec.focus === "direction" ? ["Ends higher", "Ends lower", "Same ending height"] : spec.focus === "step_or_leap" ? ["Repeat", "Step", "Skip", "Leap"] : spec.focus === "highest_note" ? d.names.map(name => `${name} is highest`) : spec.focus === "scale_degree" ? ["Degree 1", "Degree 3", "Degree 5", "Degree 7"] : spec.focus === "ends_on_tonic" ? ["Home ending", "Away ending", "No closing pitch"] : spec.focus === "matches_reference" ? ["Same sequence", "Different sequence", "No reference given"] : spec.focus === "scale_type" ? Object.values(MODE_NAMES) : ["Perfect unison", "Major second", "Minor third", "Major third", "Perfect fourth", "Perfect fifth", "Major sixth", "Major seventh", "Perfect octave"];
    let wrong = [...new Set(pool)].filter(x => x !== answer).slice(0, 2);
    if (spec.focus === "interval_name" || spec.focus === "transposition") {
      const quality = answer.startsWith("Major") ? "Minor" : answer.startsWith("Minor") ? "Major" : "Perfect";
      const alternate = `${answer.startsWith("Perfect") ? "Augmented" : quality} ${answer.split(" ").at(-1)}`;
      const neighbor = ["Major second", "Minor third", "Perfect fourth", "Perfect fifth", "Major sixth", "Major seventh", "Perfect octave"].find(n => n.split(" ").at(-1) !== answer.split(" ").at(-1))!;
      wrong = [alternate, neighbor];
    }
    const explanation = spec.focus === "transposition" ? `The reference opens on ${cadencePitchName(state.reference![0]!.midi, "C", "major")}; the moved tune opens on ${d.names[0]}. Their distance is ${Math.abs(state.notes[0]!.midi - state.reference![0]!.midi)} semitones, spelled as ${answer.toLowerCase()}.` : spec.focus === "ends_on_tonic" ? `The closing ${d.names.at(-1)} ${d.endsOnTonic ? "matches" : "does not match"} the home pitch class ${state.tonic}.` : spec.focus === "matches_reference" ? `Compare every position, including lengths. The reply begins ${d.names[0]}; the reference begins ${cadencePitchName(state.reference![0]!.midi, state.tonic, state.mode)}.` : spec.focus === "highest_note" ? `The top sounding pitch is ${d.highest}; the full range is ${d.rangeSemitones} semitones.` : spec.focus === "scale_degree" ? `Count letters from ${state.tonic} and check the scale's alterations. The selected ${d.names[state.queryIndex]} is ${answer.toLowerCase()}.` : spec.focus === "scale_type" ? `The steps above ${state.tonic} are ${CADENCE_MODES[state.mode].join(", ")} semitones: ${answer.toLowerCase()}.` : spec.focus === "direction" ? `The closing ${d.names.at(-1)} is ${state.notes.at(-1)!.midi > state.notes[0]!.midi ? "higher than" : state.notes.at(-1)!.midi < state.notes[0]!.midi ? "lower than" : "at the same height as"} opening ${d.names[0]}. Their heights determine the overall path, not loudness.` : `The first distance is ${Math.abs(d.intervalsSemitones[0]!)} semitones, spelled ${d.names[0]} to ${d.names[1]}: ${spec.focus === "transposition" ? answer : spec.focus === "step_or_leap" ? d.motions[0] : d.intervalNames[0]}.`;
    return { state, prompt, hints: [spec.gradeBand === "prek2" ? "Trace one note at a time. A higher note need not be louder." : "Follow the named pitches in order. Compare pitch height and letter distance, not volume."], answer, explanation, distractors: wrong.map(label => ({ label, misconception: `${spec.focus}_mistake_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, feedback: pitchFeedback(state, spec.focus, label) })) };
  };
  const guided = example(make(0)), fresh = example(make(1)), demoState = make(2), demo = { ...example(demoState), look: `Read this separate phrase above ${demoState.tonic}: ${demoState.derived.names.join(", ")}.`, mark: spec.gradeBand === "prek2" ? `Point to the opening ${demoState.derived.names[0]} and closing ${demoState.derived.names.at(-1)}. Trace each note’s height.` : `Mark the pitch distances: ${demoState.derived.intervalsSemitones.join(", ")} semitones. The span is ${demoState.derived.rangeSemitones} semitones.` };
  if (spec.focus === "transposition") demo.explanation = `The reference opens on ${cadencePitchName(demoState.reference![0]!.midi, "C", "major")}; the moved tune opens on ${demoState.derived.names[0]}. Their exact distance is ${demo.answer}.`;
  const claim = { type: spec.focus, params: { answer: fresh.answer } };
  return pitchModelSchema.parse(cadenceWorkedModel({ demoMayRepeatFresh: ["ends_on_tonic", "matches_reference"].includes(spec.focus), kind: "pitch_contour", family: "music_pitch_melody", spec, segment, demo, guided, fresh, construct: spec.gradeBand === "prek2" ? "A tune can go up, go down, or use the same note again." : "Pitch height, letter distance and the home note describe a melody.", opening: demo.look, why: spec.focus === "matches_reference" ? "An exact echo keeps every ordered pitch and duration, not just a similar overall shape." : spec.focus === "scale_type" ? "The third, sixth and seventh above home distinguish these scales and modes." : spec.focus === "scale_degree" || spec.focus === "ends_on_tonic" ? "Count from the home note, not from whichever pitch sounds first. Home stays home in another octave." : spec.focus === "direction" || spec.focus === "highest_note" ? "Sounding height is separate from loudness. Compare the actual opening, closing or highest pitch." : "Letter distance supplies an interval’s number; semitone distance supplies its quality. Moving a tune preserves its inner distances.", claim, claimPrompt: `A learner predicts “${fresh.answer}” for this phrase. Do its pitches support that prediction?`, claimHolds: pitchClaim(guided.state, claim), reteach: `Point to ${guided.state.derived.names.join(", ")} in order. Compare each letter and height with home ${guided.state.tonic}, then inspect the selected relationship.`, createPrompt: "Choose a phrase. Change one pitch or its length and explain what stays the same. Reading or silent planning is welcome; this is not scored.", createLabels: ["Start with the first phrase", "Start with the second phrase"], reflectionStems: ["I kept the home note by…", "My changed pitch would…"] }));
}
