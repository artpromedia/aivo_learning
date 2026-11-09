import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const STAFF_GLYPHS = { treble: "𝄞", bass: "𝄢", sharp: "♯", flat: "♭", natural: "♮" } as const;
export const STAFF_LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export const STAFF_SHARPS = ["F", "C", "G", "D", "A", "E", "B"] as const;
export const STAFF_FLATS = ["B", "E", "A", "D", "G", "C", "F"] as const;
export const STAFF_KEYS = ["A♭ major", "E♭ major", "B♭ major", "F major", "C major", "G major", "D major", "A major", "E major"] as const;
export const STAFF_FOCUSES = ["note_name", "accidental_effect", "which_higher", "key_name"] as const;
export const STAFF_SCENARIOS = ["treble-song", "bass-line", "key-signature"] as const;
const accidental = z.enum(["none", "sharp", "flat", "natural"]);
const staffInput = z.object({ clef: z.enum(["treble", "bass"]), keyFifths: z.number().int().min(-4).max(4), notes: z.array(z.object({ step: z.number().int().min(-2).max(10), accidental, units: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(8), z.literal(12), z.literal(16)]), bar: z.number().int().min(1).max(4) }).strict()).min(2).max(16) }).strict();
const facts = z.object({ letters: z.array(z.string()), effectiveAccidentals: z.array(z.enum(["sharp", "flat", "natural"])), names: z.array(z.string()), midi: z.array(z.number().int()), keyName: z.string(), events: z.array(cadenceEventSchema) }).strict();
export const staffStateSchema = staffInput.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.notes.some((n, i) => i > 0 && n.bar < s.notes[i - 1]!.bar)) ctx.addIssue({ code: "custom", message: "Notes must be in bar order" });
  for (const bar of new Set(s.notes.map(n => n.bar))) if (s.notes.filter(n => n.bar === bar).reduce((a, n) => a + n.units, 0) > 16) ctx.addIssue({ code: "custom", message: "Bar exceeds four quarter beats" });
});
export type StaffState = z.infer<typeof staffStateSchema>;
export function deriveStaff(s: z.infer<typeof staffInput>): StaffState["derived"] {
  const letters: string[] = [], effectiveAccidentals: StaffState["derived"]["effectiveAccidentals"] = [], names: string[] = [], midi: number[] = [], events: StaffState["derived"]["events"] = [];
  let bar = 0, offset = 0;
  const carried = new Map<string, "sharp" | "flat" | "natural">();
  for (const note of s.notes) {
    if (note.bar !== bar) { carried.clear(); bar = note.bar; offset = 0; }
    const index = (s.clef === "treble" ? 30 : 18) + note.step, letter = STAFF_LETTERS[index % 7]!, octave = Math.floor(index / 7), identity = `${letter}${octave}`;
    const keyAlteration = s.keyFifths > 0 && STAFF_SHARPS.slice(0, s.keyFifths).some(x => x === letter) ? "sharp" : s.keyFifths < 0 && STAFF_FLATS.slice(0, -s.keyFifths).some(x => x === letter) ? "flat" : "natural";
    if (note.accidental !== "none") carried.set(identity, note.accidental);
    const effect = carried.get(identity) ?? keyAlteration;
    const pitch = (octave + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][index % 7]! + (effect === "sharp" ? 1 : effect === "flat" ? -1 : 0);
    const name = `${letter}${effect === "natural" ? "" : STAFF_GLYPHS[effect]}${octave}`;
    letters.push(letter); effectiveAccidentals.push(effect); names.push(name); midi.push(pitch);
    events.push({ atBeat: (bar - 1) * 4 + offset / 4, beats: note.units / 4, midi: pitch, label: name }); offset += note.units;
  }
  return { letters, effectiveAccidentals, names, midi, keyName: STAFF_KEYS[s.keyFifths + 4]!, events };
}
export function staffAnswer(s: StaffState, ask: string): string {
  const d = deriveStaff(s);
  switch (ask) {
    case "note_name": return d.names[0]!;
    case "accidental_effect": return d.effectiveAccidentals.at(-1) === "sharp" ? "Raised one semitone" : d.effectiveAccidentals.at(-1) === "flat" ? "Lowered one semitone" : "Unaltered letter pitch";
    case "which_higher": return d.midi[0]! > d.midi.at(-1)! ? "First note" : d.midi[0]! < d.midi.at(-1)! ? "Last note" : "Same pitch";
    case "key_name": return d.keyName;
    default: throw new Error("Unknown staff question");
  }
}
export function staffClaim(s: StaffState, c: { type: string; params: Record<string, string | number> }): boolean { return staffAnswer(s, c.type) === c.params.answer; }
export function staffCreateValid(s: StaffState): boolean { return staffStateSchema.safeParse(s).success; }
export const staffModelSchema = cadenceModelSchemaForKind("staff_reader", { state: staffStateSchema, asks: [...STAFF_FOCUSES], focuses: [...STAFF_FOCUSES], claims: [...STAFF_FOCUSES], derive: deriveStaff, answer: staffAnswer, claim: staffClaim, createValid: staffCreateValid });
export function generateStaffModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!STAFF_FOCUSES.includes(spec.focus as typeof STAFF_FOCUSES[number]) || !STAFF_SCENARIOS.includes(spec.scenario as typeof STAFF_SCENARIOS[number])) throw new Error("Unknown staff lesson");
  const clef = spec.scenario === "bass-line" ? "bass" as const : "treble" as const;
  const make = (fresh: boolean): StaffState => {
    const step = clef === "bass" ? 6 : 1;
    const keyFifths = spec.focus === "key_name" ? (spec.gradeBand === "912" ? (fresh ? 4 : -4) : spec.scenario === "key-signature" && spec.gradeBand !== "prek2" ? (fresh ? 2 : -1) : fresh ? 1 : variant % 2 ? -1 : 0) : spec.scenario === "key-signature" ? 3 : 1;
    const raw: z.infer<typeof staffInput> = { clef, keyFifths, notes: [
      { step: step + (spec.focus === "note_name" && fresh ? 1 : 0), accidental: "none", units: 4, bar: 1 },
      { step: spec.focus === "which_higher" ? step + (fresh ? -1 : 1) : step, accidental: fresh && spec.focus === "accidental_effect" ? "natural" : "none", units: 4, bar: 1 },
    ] };
    if (spec.gradeBand === "68" || spec.gradeBand === "912") {
      if (spec.focus === "accidental_effect") { raw.notes[0]!.accidental = "sharp"; raw.notes[1]!.accidental = "none"; raw.notes[1]!.bar = fresh ? 2 : 1; raw.keyFifths = 0; }
    }
    return { ...raw, derived: deriveStaff(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: StaffState): CadenceExample<StaffState> => {
    const d = s.derived, answer = staffAnswer(s, spec.focus);
    let prompt: string, hints: string[], explanation: string, wrong: string[], reasons: string[], ids: string[];
    switch (spec.focus) {
      case "note_name": {
        prompt = spec.gradeBand === "prek2" ? "What is the name of the left note?" : "What is the full pitch name of the first note, including any change from the key signature?";
        hints = ["Read the clef first. Move through the letter names as you move from line to space. Then check the key signs."];
        explanation = `In ${s.clef} clef, the first note is ${s.notes[0]!.step} steps above the bottom line. Its letter is ${d.letters[0]}; the key signs give ${answer}.`;
        const otherClef = deriveStaff({ ...s, clef: s.clef === "bass" ? "treble" : "bass" }).names[0]!;
        const plain = d.names[0]!.replace(/[♯♭]/g, "");
        wrong = [otherClef, plain === answer ? `${d.letters[0]}♯${d.names[0]!.slice(-1)}` : plain];
        reasons = [`${otherClef} reads this position using the other clef. This staff has ${s.clef} clef: the first letter is ${d.letters[0]}.`, `${wrong[1]} ignores or adds an alteration: in this key, ${d.letters[0]} is ${d.effectiveAccidentals[0] === "sharp" ? "sharpened" : d.effectiveAccidentals[0] === "flat" ? "flattened" : "not altered"}. Check the key signs before naming it.`]; ids = ["wrong_clef", "ignore_key_signature"]; break;
      }
      case "accidental_effect":
        prompt = "How is the last note changed from its plain letter pitch?";
        hints = ["Check the key signs, then earlier signs for the same letter and octave in this bar. A bar line resets earlier changes."];
        explanation = `The last note is ${d.names.at(-1)} in bar ${s.notes.at(-1)!.bar}. ${s.notes.at(-1)!.accidental === "natural" ? "Its natural sign cancels the key's sharp." : s.notes[0]!.accidental === "sharp" ? s.notes.at(-1)!.bar === 1 ? "The earlier sharp still applies in this bar." : "The earlier sharp ended at the bar line; the key has no sharps." : "The key signature sharpens this letter."} ${answer}.`;
        wrong = ["Raised one semitone", "Lowered one semitone", "Unaltered letter pitch"].filter(x => x !== answer); ids = ["accidental_only_one_note", "accidental_past_barline"];
        reasons = wrong.map(w => `“${w}” would not sound as ${d.names.at(-1)} here. Check bar ${s.notes.at(-1)!.bar}, the ${s.keyFifths} key sharps, and ${s.notes.at(-1)!.accidental === "natural" ? "the written natural on this note" : "whether the earlier sign is in the same bar"}.`); break;
      case "which_higher":
        prompt = "Compare the two sounding pitches. Which is higher, or do they match?";
        hints = ["Compare their staff positions, then check whether any signs change the pitches."];
        explanation = `The pitches are ${d.names[0]} then ${d.names.at(-1)}. ${answer} is higher because its sounding pitch is above the other.`;
        wrong = ["First note", "Last note", "Same pitch"].filter(x => x !== answer); ids = ["higher_is_louder", "ignore_staff_position"];
        reasons = wrong.map(w => `“${w}” does not match ${d.names[0]} then ${d.names.at(-1)}. They are different pitches; their height on this ${s.clef} staff, not their loudness or order, determines which sounds higher.`); break;
      default:
        prompt = "Which major key matches the signs at the start of this staff?";
        hints = ["Count only the key signs after the clef. Compare them with a key-signature reference, not with the first note."];
        explanation = `The ${s.clef} staff has ${Math.abs(s.keyFifths)} ${s.keyFifths < 0 ? "flats" : "sharps"} in its key signature. That signature names ${answer}; ${d.names[0]} is just the first note.`;
        wrong = ["C major", "G major", "F major"].filter(x => x !== answer).slice(0, 2); ids = ["first_note_names_key", "ignore_signature_direction"];
        reasons = wrong.map(w => `${w} needs ${w === "C major" ? "no key signs" : w === "G major" ? "one sharp" : "one flat"}. This staff instead shows ${Math.abs(s.keyFifths)} ${s.keyFifths < 0 ? "flats" : "sharps"}; the first pitch ${d.names[0]} does not by itself name the key.`);
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const raw = { ...a, notes: a.notes.map(n => ({ ...n, step: n.step - 1 })) }, start = { ...raw, derived: deriveStaff(raw) };
  return staffModelSchema.parse(cadenceWorkedModel({ kind: "staff_reader", family: "music_notation_literacy", spec, segment, start, guided, fresh,
    construct: "Clef, position, key signs, and bar lines work together to name a pitch.", opening: `${spec.scenario === "bass-line" ? "Read this low cello line." : spec.scenario === "key-signature" ? "Read a piano phrase with key signs." : "Read this short song on the upper staff."} Start at the bottom line of the ${clef} staff. Each next line or space moves to the next letter. Read the signs too.`, why: "A position alone is not a pitch name. The clef sets the letters; key signs and accidentals set their alterations.",
    claim, claimPrompt: `A learner predicts “${fresh.answer}” for this staff. Do the clef and signs support that prediction?`, claimHolds: staffClaim(a, claim), reteach: guided.distractors[0]!.feedback,
    createPrompt: "Choose a staff plan. Move one note or change one sign, then explain what would sound different. This is not scored.", createLabels: ["Use the first staff", "Use the second staff"], reflectionStems: ["I checked the clef before…", "My changed sign would…"] }));
}
