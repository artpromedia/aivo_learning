import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const STAFF_GLYPHS = { treble: "𝄞", bass: "𝄢", sharp: "♯", flat: "♭", natural: "♮" } as const;
export const STAFF_LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export const STAFF_SHARPS = ["F", "C", "G", "D", "A", "E", "B"] as const;
export const STAFF_FLATS = ["B", "E", "A", "D", "G", "C", "F"] as const;
export const STAFF_KEYS = ["C♭ major", "G♭ major", "D♭ major", "A♭ major", "E♭ major", "B♭ major", "F major", "C major", "G major", "D major", "A major", "E major", "B major", "F♯ major", "C♯ major"] as const;
export const STAFF_FOCUSES = ["note_name", "accidental_effect", "which_higher", "key_name", "fifths_neighbor", "concert_pitch", "roadmap_order", "score_part", "legend_sound", "incomplete_bar"] as const;
export const STAFF_SCENARIOS = ["treble-song", "bass-line", "key-signature", "octave-melody", "mixed-note-values", "paired-clefs", "four-signatures", "eight-bar-melody"] as const;
export function staffMidiName(midi: number): string { return `${["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`; }
export function staffTransposedName(writtenMidi: number, code: keyof typeof STAFF_TRANSPOSITIONS): string {
  const writtenName = staffMidiName(writtenMidi), letter = writtenName[0] as typeof STAFF_LETTERS[number];
  const writtenIndex = (Math.floor(writtenMidi / 12) - 1) * 7 + STAFF_LETTERS.indexOf(letter);
  const index = writtenIndex - ({ concert: 0, bb: 1, eb: 5, f: 4 } as const)[code];
  const octave = Math.floor(index / 7), letterIndex = ((index % 7) + 7) % 7;
  const naturalMidi = (octave + 1) * 12 + [0, 2, 4, 5, 7, 9, 11][letterIndex]!;
  const alteration = writtenMidi + STAFF_TRANSPOSITIONS[code].semitones - naturalMidi;
  return `${STAFF_LETTERS[letterIndex]}${alteration < 0 ? "♭".repeat(-alteration) : "♯".repeat(alteration)}${octave}`;
}
export function staffPlayOrder(bars: NonNullable<z.infer<typeof staffExtensions>["roadmap"]>): string[] {
  const order: string[] = [], repeats = new Set<number>();
  let at = 0, jumped = false;
  while (at < bars.length && order.length < 128) {
    const bar = bars[at]!; order.push(bar.letter);
    if (jumped && bar.fine) return order;
    if (jumped && bar.toCoda) { const target = bars.findIndex(b => b.coda); if (target < 0) throw new Error("Missing coda"); at = target; continue; }
    if (!jumped && bar.repeatEnd && !repeats.has(at)) {
      repeats.add(at); let target = at; while (target > 0 && !bars[target]!.repeatStart) target--; at = target; continue;
    }
    if (!jumped && bar.jump) { jumped = true; at = bar.jump === "dc" ? 0 : bars.findIndex(b => b.segno); if (at < 0) throw new Error("Missing segno"); continue; }
    at++;
  }
  if (order.length >= 128) throw new Error("Roadmap does not terminate");
  return order;
}

function generateExtendedStaff(spec: CadenceSpec, segment: string) {
  const scene = Math.min(2, STAFF_SCENARIOS.indexOf(spec.scenario as typeof STAFF_SCENARIOS[number]));
  const make = (fresh: boolean): StaffState => {
    const raw: z.infer<typeof staffInput> = { clef: "treble", keyFifths: 0, notes: [{ step: -2, accidental: "none", units: 4, bar: 1 }, { step: -1, accidental: "none", units: 4, bar: 1 }] };
    switch (spec.focus) {
      case "fifths_neighbor": raw.keyFifths = fresh ? -6 : 6; raw.fifthsDirection = fresh ? "flatter" : "sharper"; break;
      case "concert_pitch": raw.transposing = { instrument: ["B♭ clarinet", "E♭ alto saxophone", "F horn"][scene] as "B♭ clarinet" | "E♭ alto saxophone" | "F horn", writtenMidi: fresh ? 64 : 60 }; break;
      case "roadmap_order":
        raw.roadmap = scene === 0 ? [{ letter: "A", repeatStart: !fresh }, { letter: "B", repeatStart: fresh, repeatEnd: !fresh }, { letter: "C", repeatEnd: fresh }]
          : scene === 1 ? [{ letter: "A", fine: fresh }, { letter: "B", fine: !fresh }, { letter: "C", jump: "dc" }]
          : [{ letter: "A" }, { letter: "B", segno: true, toCoda: fresh }, { letter: "C", toCoda: !fresh }, { letter: "D", jump: "ds" }, { letter: "E", coda: true }]; break;
      case "score_part": raw.fullScore = { parts: [{ instrument: "Flute", transposition: "concert", writtenMidi: [58, 60] }, { instrument: "Clarinet", transposition: "bb", writtenMidi: [62, 64] }, { instrument: "Cello", transposition: "concert", writtenMidi: [48, 50] }], extracted: { transposition: fresh ? "eb" : "bb", writtenMidi: fresh ? [69, 71] : [60, 62] } }; break;
      case "legend_sound": raw.graphic = { legend: [{ shape: "Circle", sound: "Brief drum sound", midi: 60, beats: 0.5 }, { shape: "Triangle", sound: "Sustained bell sound", midi: 72, beats: 2 }, { shape: "Square", sound: "Low humming sound", midi: 48, beats: 1 }], symbols: fresh ? ["Triangle", "Square"] : ["Circle", "Triangle"], queryIndex: 0 }; break;
    }
    return { ...raw, derived: deriveStaff(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: StaffState): CadenceExample<StaffState> => {
    const answer = staffAnswer(s, spec.focus);
    let prompt: string, hint: string, explanation: string, labels: string[], reasons: string[], ids: string[];
    switch (spec.focus) {
      case "fifths_neighbor": {
        const current = s.derived.keyName, direction = s.fifthsDirection === "sharper" ? "one more sharp" : "one more flat";
        prompt = `Start at ${current} on the circle of fifths. Move toward ${direction}. What is the neighboring major key?`;
        hint = "Move by one signature step, not one chromatic semitone. Preserve the spelling used on this side of the circle.";
        explanation = `${current} has ${Math.abs(s.keyFifths)} ${s.keyFifths > 0 ? "sharps" : "flats"}. Moving toward ${direction} gives seven signs and ${answer}. A circle neighbor is a fifth relationship, not a nearby piano key.`;
        labels = s.keyFifths > 0 ? ["B major", "G♭ major"] : ["D♭ major", "F♯ major"];
        reasons = labels.map((label, i) => i ? `That substitutes an enharmonic signature instead of moving around the circle. From ${current}, preserve this side of the circle while adding the next sign.` : `That walks in the opposite direction. From ${current}, move toward ${direction}, not back toward fewer signs.`);
        ids = ["reverse_circle_direction", "enharmonic_signature_mix"]; break;
      }
      case "concert_pitch": {
        const instrument = s.transposing!.instrument, written = staffMidiName(s.transposing!.writtenMidi), interval = s.derived.transpositionInterval!.toLowerCase();
        prompt = `A ${instrument} reads written ${written}. What concert pitch sounds?`;
        hint = "Use this instrument's written to sounding interval. Transpose both the letter distance and the semitone distance downward.";
        explanation = `${instrument} sounds a ${interval} from written ${written}: ${answer}. The written note stays on the player's part, but the concert pitch is lower.`;
        labels = [written, staffMidiName(s.transposing!.writtenMidi - (instrument === "B♭ clarinet" ? 1 : instrument === "E♭ alto saxophone" ? 8 : 6))];
        reasons = [`${written} leaves this ${instrument} untransposed. It sounds a ${interval}, not at written pitch.`, `${labels[1]} is one semitone too high. For ${instrument}, apply the complete ${interval} from ${written}, including interval quality.`];
        ids = ["written_equals_concert", "wrong_interval_quality"]; break;
      }
      case "roadmap_order": {
        const route = s.roadmap!.map(bar => `${bar.letter}${bar.repeatStart ? " opens a repeat" : ""}${bar.repeatEnd ? " closes a repeat" : ""}${bar.segno ? " has the segno" : ""}${bar.fine ? " has Fine" : ""}${bar.toCoda ? " has To Coda" : ""}${bar.coda ? " starts the coda" : ""}${bar.jump === "dc" ? " says D.C. al Fine" : bar.jump === "ds" ? " says D.S. al Coda" : ""}`).join("; ");
        prompt = `Bars: ${route}. Start at A. Which bar order results? Take each repeat once; after a jump, skip repeats and obey Fine or To Coda.`;
        hint = "D.C. returns to the start; D.S. returns to the segno. Fine and To Coda act only after that jump in this score.";
        explanation = `${answer}. ${scene === 0 ? "Play the marked repeat a second time, then continue beyond its closing sign." : scene === 1 ? "Return to the start at D.C.; stop at Fine on the return, not the first pass." : "Return to the segno at D.S.; on that return, To Coda skips to the coda."}`;
        const straight = s.roadmap!.map(bar => bar.letter).join(" → "), reversed = [...s.roadmap!].reverse().map(bar => bar.letter).join(" → ");
        labels = [straight, reversed];
        reasons = [`${straight} ignores the return sign in these lettered bars. ${scene === 0 ? "The closing repeat sends you back to its opening." : "The printed jump sends you back before you can finish."}`, `${reversed} reverses the bars. Repeat and jump signs return to a named place; they do not read this score backwards.`];
        ids = ["ignore_return_signs", "reverse_instead_of_return"]; break;
      }
      case "score_part": {
        const extracted = s.fullScore!.extracted, written = extracted.writtenMidi.map(staffMidiName).join(", "), concert = extracted.writtenMidi.map(n => staffMidiName(n + STAFF_TRANSPOSITIONS[extracted.transposition].semitones)).join(", ");
        prompt = `Full score, top to bottom: Flute reads B♭3, C4; B♭ Clarinet reads D4, E4; Cello reads C3, D3. The extracted ${extracted.transposition === "bb" ? "B♭" : "E♭"} part reads ${written}. Which staff matches its sounding line?`;
        hint = "Convert each transposing part to concert pitch before matching. Score position alone does not identify the line.";
        explanation = `The extracted line ${written} sounds ${concert}. ${answer} has exactly those concert pitches in the full score. Match the ordered sounding line, not just the written staff position.`;
        labels = ["Flute staff", "Clarinet staff", "Cello staff"].filter(x => x !== answer);
        reasons = labels.map(label => { const line = s.derived.scoreLines!.find(p => `${p.instrument} staff` === label)!; return `The ${label.toLowerCase()} sounds ${line.concertMidi.map(staffMidiName).join(", ")}, not the extracted line ${concert}. The written ${written} must first be transposed.`; });
        ids = ["match_written_not_sounding", "match_staff_order_only"]; break;
      }
      default: {
        const symbol = s.graphic!.symbols[s.graphic!.queryIndex]!;
        prompt = `Legend: circle means a short drum tap; triangle means a long bell tone; square means a held low hum. The first symbol is a ${symbol.toLowerCase()}. Which sound follows the legend?`;
        hint = "Find the symbol in this score's legend. Shapes have no universal sound meaning.";
        explanation = `The first symbol is a ${symbol.toLowerCase()}. This legend maps it to a ${answer.toLowerCase()}. Use the local rule rather than guessing from the shape's size or height.`;
        labels = s.graphic!.legend.map(l => l.sound).filter(x => x !== answer);
        reasons = labels.map(label => { const other = s.graphic!.legend.find(l => l.sound === label)!; return `${label} belongs to the ${other.shape.toLowerCase()} in this legend, not the displayed ${symbol.toLowerCase()}. Graphic notation needs the stated shape to sound rule.`; });
        ids = ["shape_has_fixed_meaning", "ignore_local_legend"];
      }
    }
    return { state: s, prompt, hints: [hint], answer, explanation, distractors: labels.map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const reteach = spec.focus === "roadmap_order" ? `Trace the letters with a pointer. At a return sign, move the pointer to its destination before reading again. ${guided.explanation}` : `Read the rule first, then trace this example in order. ${guided.explanation}`;
  const demoRaw = structuredClone(a);
  switch (spec.focus) {
    case "fifths_neighbor": demoRaw.keyFifths = 0; demoRaw.fifthsDirection = "sharper"; break;
    case "concert_pitch": demoRaw.transposing!.writtenMidi = 67; break;
    case "roadmap_order": demoRaw.roadmap = [{ letter: "A", repeatStart: true }, { letter: "B", repeatEnd: true }]; break;
    case "score_part": demoRaw.fullScore!.extracted = { transposition: "concert", writtenMidi: [48, 50] }; break;
    case "legend_sound": demoRaw.graphic!.symbols = ["Square", "Circle"]; break;
  }
  demoRaw.derived = deriveStaff(demoRaw);
  const demo = { ...example(demoRaw), look: `Read this separate ${demoRaw.clef} notation example before comparing the practice plans.`, mark: spec.focus === "concert_pitch" ? `Mark written ${staffMidiName(demoRaw.transposing!.writtenMidi)} and apply ${demoRaw.derived.transpositionInterval!.toLowerCase()}.` : spec.focus === "fifths_neighbor" ? "Start with no key signs. The next sharper signature adds F♯." : spec.focus === "roadmap_order" ? "A opens a repeat and B closes it. Trace the return to the opening." : spec.focus === "score_part" ? "Convert the extracted C3 and D3 to sounding pitches before comparing the lines." : "Point to the square, then find its matching rule in the legend." };
  if (spec.focus === "fifths_neighbor") demo.explanation = `Adding F♯ to the empty signature gives ${demo.answer}. This is one step toward the sharper side of the circle.`;
  if (spec.focus === "roadmap_order") demo.explanation = `Play these two bars twice: ${demo.answer}. The return sign sends the pointer to the opening, not backwards through the notes.`;
  return staffModelSchema.parse(cadenceWorkedModel({ kind: "staff_reader", family: "music_notation_literacy", spec, segment, demo, guided, fresh,
    construct: "Notation is a set of exact reading rules, not a picture to guess from.", opening: "Inspect the notation and its reading rule. Follow one change at a time before comparing the next plan.", why: "The stated rule determines the sounding result or route. Visual resemblance alone is not enough.",
    claim, claimPrompt: `Someone predicts “${fresh.answer}” for this notation. Does the displayed rule support that prediction?`, claimHolds: staffClaim(a, claim), reteach,
    createPrompt: "Choose a notation plan. Change a rule or one symbol, then describe what would sound or play differently. Planning is not scored.", createLabels: ["Use the first notation plan", "Use the second notation plan"], reflectionStems: ["I followed the rule by…", "My change would affect…"] }));
}
const accidental = z.enum(["none", "sharp", "flat", "natural"]);
export const STAFF_TRANSPOSITIONS = { concert: { semitones: 0, interval: "Unison" }, bb: { semitones: -2, interval: "Major second down" }, eb: { semitones: -9, interval: "Major sixth down" }, f: { semitones: -7, interval: "Perfect fifth down" } } as const;
const transposition = z.enum(["concert", "bb", "eb", "f"]);
const shape = z.enum(["Circle", "Triangle", "Square"]);
const staffExtensions = z.object({
  fifthsDirection: z.enum(["sharper", "flatter"]).optional(),
  transposing: z.object({ instrument: z.enum(["B♭ clarinet", "E♭ alto saxophone", "F horn"]), writtenMidi: z.number().int().min(24).max(108) }).strict().optional(),
  roadmap: z.array(z.object({ letter: z.string().regex(/^[A-H]$/), repeatStart: z.boolean().optional(), repeatEnd: z.boolean().optional(), segno: z.boolean().optional(), fine: z.boolean().optional(), toCoda: z.boolean().optional(), coda: z.boolean().optional(), jump: z.enum(["dc", "ds"]).optional() }).strict()).min(2).max(8).optional(),
  fullScore: z.object({ parts: z.array(z.object({ instrument: z.string().min(1).max(40), transposition, writtenMidi: z.array(z.number().int().min(24).max(108)).min(2).max(8) }).strict()).min(2).max(6), extracted: z.object({ transposition, writtenMidi: z.array(z.number().int().min(24).max(108)).min(2).max(8) }).strict() }).strict().optional(),
  graphic: z.object({ legend: z.array(z.object({ shape, sound: z.string().min(1).max(40), midi: z.number().int().min(0).max(127), beats: z.number().positive().max(4) }).strict()).min(2).max(3), symbols: z.array(shape).min(2).max(8), queryIndex: z.number().int().nonnegative().max(7) }).strict().optional(),
});
const staffInput = z.object({ highlight: z.boolean().optional(), clef: z.enum(["treble", "bass"]), expectedBars: z.number().int().min(1).max(8).optional(), keyFifths: z.number().int().min(-7).max(7), notes: z.array(z.object({ step: z.number().int().min(-2).max(10), accidental, units: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(8), z.literal(12), z.literal(16)]), bar: z.number().int().min(1).max(8) }).strict()).min(2).max(32) }).strict().extend(staffExtensions.shape);
const facts = z.object({ writtenNames: z.array(z.string()).optional(), scoreWrittenNames: z.array(z.array(z.string())).optional(), extractedWrittenNames: z.array(z.string()).optional(), barTotals: z.array(z.number()), letters: z.array(z.string()), effectiveAccidentals: z.array(z.enum(["sharp", "flat", "natural"])), names: z.array(z.string()), midi: z.array(z.number().int()), keyName: z.string(), fifthsNeighbor: z.string().optional(), concertName: z.string().optional(), concertMidi: z.number().int().optional(), transpositionInterval: z.string().optional(), playOrder: z.array(z.string()).optional(), scoreLines: z.array(z.object({ instrument: z.string(), concertMidi: z.array(z.number().int()) }).strict()).optional(), matchingPart: z.string().optional(), graphicSounds: z.array(z.string()).optional(), events: z.array(cadenceEventSchema) }).strict();
export const staffStateSchema = staffInput.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.fifthsDirection && Math.abs(s.keyFifths + (s.fifthsDirection === "sharper" ? 1 : -1)) > 7) ctx.addIssue({ code: "custom", message: "Neighbor lies beyond the supported circle" });
  if (s.roadmap && (new Set(s.roadmap.map(b => b.letter)).size !== s.roadmap.length || s.roadmap.filter(b => b.jump).length > 1 || s.roadmap.some(b => b.jump === "ds") && !s.roadmap.some(b => b.segno) || s.roadmap.some(b => b.toCoda) && !s.roadmap.some(b => b.coda))) ctx.addIssue({ code: "custom", message: "Roadmap requires unique letters and valid jump destinations" });
  if (s.fullScore && new Set(s.fullScore.parts.map(p => p.instrument)).size !== s.fullScore.parts.length) ctx.addIssue({ code: "custom", message: "Score parts need unique names" });
  if (s.graphic && (new Set(s.graphic.legend.map(l => l.shape)).size !== s.graphic.legend.length || s.graphic.queryIndex >= s.graphic.symbols.length || s.graphic.symbols.some(symbol => !s.graphic!.legend.some(l => l.shape === symbol)))) ctx.addIssue({ code: "custom", message: "Every graphic symbol needs one legend rule and the query must exist" });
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
  const extra: Partial<StaffState["derived"]> = {};
  if (s.fifthsDirection) extra.fifthsNeighbor = STAFF_KEYS[s.keyFifths + 7 + (s.fifthsDirection === "sharper" ? 1 : -1)]!;
  if (s.transposing) {
    const code = s.transposing.instrument === "B♭ clarinet" ? "bb" : s.transposing.instrument === "E♭ alto saxophone" ? "eb" : "f";
    extra.concertMidi = s.transposing.writtenMidi + STAFF_TRANSPOSITIONS[code].semitones;
    extra.writtenNames = [staffMidiName(s.transposing.writtenMidi)];
    extra.concertName = staffTransposedName(s.transposing.writtenMidi, code); extra.transpositionInterval = STAFF_TRANSPOSITIONS[code].interval;
    events.splice(0, events.length, { atBeat: 0, beats: 1, midi: extra.concertMidi, label: extra.concertName });
  }
  if (s.roadmap) {
    extra.playOrder = staffPlayOrder(s.roadmap);
    events.splice(0, events.length, ...extra.playOrder.map((letter, i) => ({ atBeat: i * 4, beats: 4, label: `Bar ${letter}` })));
  }
  if (s.fullScore) {
    extra.scoreWrittenNames = s.fullScore.parts.map(p => p.writtenMidi.map(staffMidiName));
    extra.extractedWrittenNames = s.fullScore.extracted.writtenMidi.map(staffMidiName);
    extra.scoreLines = s.fullScore.parts.map(p => ({ instrument: p.instrument, concertMidi: p.writtenMidi.map(n => n + STAFF_TRANSPOSITIONS[p.transposition].semitones) }));
    const extracted = s.fullScore.extracted.writtenMidi.map(n => n + STAFF_TRANSPOSITIONS[s.fullScore!.extracted.transposition].semitones);
    const matches = extra.scoreLines.filter(p => p.concertMidi.length === extracted.length && p.concertMidi.every((n, i) => n === extracted[i]));
    if (matches.length !== 1) throw new Error("An extracted line must match exactly one full-score staff");
    extra.matchingPart = matches[0]!.instrument;
    events.splice(0, events.length, ...extra.scoreLines.flatMap(p => p.concertMidi.map((pitch, i) => ({ atBeat: i, beats: 1, midi: pitch, label: `${p.instrument}: ${staffMidiName(pitch)}` }))));
  }
  if (s.graphic) {
    let atBeat = 0;
    const graphicEvents = s.graphic.symbols.map(symbol => { const rule = s.graphic!.legend.find(l => l.shape === symbol)!; const event = { atBeat, beats: rule.beats, midi: rule.midi, label: rule.sound }; atBeat += rule.beats; return event; });
    extra.graphicSounds = graphicEvents.map(e => e.label); events.splice(0, events.length, ...graphicEvents);
  }
  return { ...extra, barTotals: Array.from({ length: s.expectedBars ?? Math.max(...s.notes.map(n => n.bar)) }, (_, i) => s.notes.filter(n => n.bar === i + 1).reduce((sum, n) => sum + n.units, 0)), letters, effectiveAccidentals, names, midi, keyName: STAFF_KEYS[s.keyFifths + 7]!, events };
}
export function staffAnswer(s: StaffState, ask: string): string {
  const d = deriveStaff(s);
  switch (ask) {
    case "incomplete_bar": { const index = d.barTotals.findIndex(n => n < 16); if (index < 0) throw new Error("No incomplete bar"); return `Bar ${index + 1}`; }
    case "note_name": return d.names[0]!;
    case "accidental_effect": return d.effectiveAccidentals.at(-1) === "sharp" ? "Raised one semitone" : d.effectiveAccidentals.at(-1) === "flat" ? "Lowered one semitone" : "Unaltered letter pitch";
    case "which_higher": return d.midi[0]! > d.midi.at(-1)! ? "First note" : d.midi[0]! < d.midi.at(-1)! ? "Last note" : "Same pitch";
    case "key_name": return d.keyName;
    case "fifths_neighbor": if (!d.fifthsNeighbor) throw new Error("Missing circle direction"); return d.fifthsNeighbor;
    case "concert_pitch": if (!d.concertName) throw new Error("Missing transposition"); return d.concertName;
    case "roadmap_order": if (!d.playOrder) throw new Error("Missing roadmap"); return d.playOrder.join(" → ");
    case "score_part": if (!d.matchingPart) throw new Error("Missing full score"); return `${d.matchingPart} staff`;
    case "legend_sound": if (!d.graphicSounds || !s.graphic) throw new Error("Missing legend"); return d.graphicSounds[s.graphic.queryIndex]!;
    default: throw new Error("Unknown staff question");
  }
}
export function staffClaim(s: StaffState, c: { type: string; params: Record<string, string | number> }): boolean { return staffAnswer(s, c.type) === c.params.answer; }
export function staffCreateValid(s: StaffState): boolean { return staffStateSchema.safeParse(s).success; }
export const staffModelSchema = cadenceModelSchemaForKind("staff_reader", { state: staffStateSchema, asks: [...STAFF_FOCUSES], focuses: [...STAFF_FOCUSES], claims: [...STAFF_FOCUSES], derive: deriveStaff, answer: staffAnswer, claim: staffClaim, createValid: staffCreateValid });
export function generateStaffModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!STAFF_FOCUSES.includes(spec.focus as typeof STAFF_FOCUSES[number]) || !STAFF_SCENARIOS.includes(spec.scenario as typeof STAFF_SCENARIOS[number])) throw new Error("Unknown staff lesson");
  if (["fifths_neighbor", "concert_pitch", "roadmap_order", "score_part", "legend_sound"].includes(spec.focus)) return generateExtendedStaff(spec, segment);
  const clef = ["bass-line", "paired-clefs"].includes(spec.scenario) ? "bass" as const : "treble" as const;
  const make = (fresh: boolean): StaffState => {
    const step = spec.scenario === "octave-melody" && spec.focus === "note_name" ? 0 : clef === "bass" ? 6 : 1;
    const keyFifths = spec.focus === "key_name" ? (spec.gradeBand === "912" ? (fresh ? 4 : -4) : spec.scenario === "key-signature" && spec.gradeBand !== "prek2" ? (fresh ? 2 : -1) : fresh ? 1 : variant % 2 ? -1 : 0) : spec.scenario === "key-signature" ? 3 : 1;
    const raw: z.infer<typeof staffInput> = { clef, keyFifths, notes: [
      { step: step + (spec.focus === "note_name" && fresh ? 1 : 0), accidental: "none", units: 4, bar: 1 },
      { step: spec.focus === "which_higher" ? step + (fresh ? -1 : 1) : step, accidental: fresh && spec.focus === "accidental_effect" ? "natural" : "none", units: 4, bar: 1 },
    ] };
    if (spec.gradeBand === "68" || spec.gradeBand === "912") {
      if (spec.focus === "accidental_effect") { raw.notes[0]!.accidental = "sharp"; raw.notes[1]!.accidental = "none"; raw.notes[1]!.bar = fresh ? 2 : 1; raw.keyFifths = 0; }
    }
    if (spec.scenario === "four-signatures" && spec.focus === "key_name") raw.keyFifths = fresh ? 4 : -3;
    if (spec.scenario === "octave-melody" && spec.focus === "note_name") raw.notes = Array.from({ length: 8 }, (_, i) => ({ step: i + (fresh ? 1 : 0), accidental: "none", units: 2, bar: 1 }));
    if (spec.scenario === "mixed-note-values" && spec.focus === "note_name") raw.notes = [{ step: fresh ? 3 : 1, accidental: "none", units: 4, bar: 1 }, { step: 2, accidental: "none", units: 2, bar: 1 }, { step: 3, accidental: "none", units: 2, bar: 1 }, { step: 4, accidental: "none", units: 8, bar: 1 }];
    if (spec.scenario === "paired-clefs" && fresh) raw.clef = "treble";
    if (spec.focus === "incomplete_bar") { raw.expectedBars = 8; raw.notes = Array.from({ length: 8 }, (_, b) => Array.from({ length: b + 1 === (fresh ? 6 : 3) ? 3 : 4 }, (_, i) => ({ step: i, accidental: "none" as const, units: 4 as const, bar: b + 1 }))).flat(); }
    return { ...raw, derived: deriveStaff(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: StaffState): CadenceExample<StaffState> => {
    const d = s.derived, answer = staffAnswer(s, spec.focus);
    let prompt: string, hints: string[], explanation: string, wrong: string[], reasons: string[], ids: string[];
    switch (spec.focus) {
      case "incomplete_bar":
        prompt = "This draft melody has eight bars of four quarter note beats. Which bar still needs duration before the score is ready?"; hints = ["Read every bar separately. A bar line does not fill missing time."];
        explanation = `The eight bar totals are ${d.barTotals.join(", ")} small time units. ${answer} has fewer than the required 16.`;
        wrong = ["Bar 1", "Bar 8"]; ids = ["count_notes_across_barline", "ignore_short_bar"];
        reasons = [`That moves duration across a bar line. Bar totals are ${d.barTotals.join(", ")}; each bar needs its own 16 time units.`, `That assumes the final bar must be the unfinished one. Inspect the actual eight totals ${d.barTotals.join(", ")} instead of its position.`]; break;
      case "note_name": {
        prompt = spec.gradeBand === "prek2" ? "What is the name of the left note?" : "What is the full pitch name of the first note, including any change from the key signature?";
        hints = ["Read the clef first. Move through the letter names as you move from line to space. Then check the key signs."];
        explanation = `In ${s.clef} clef, the first note is ${s.notes[0]!.step} ${s.notes[0]!.step === 1 ? "step" : "steps"} above the bottom line. Its letter is ${d.letters[0]}; the key signs give ${answer}.`;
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
        reasons = wrong.map(w => w === "Unaltered letter pitch" ? `That ignores the key or an earlier sign for this letter and octave. The last ${d.names.at(-1)} in bar ${s.notes.at(-1)!.bar} still has its written alteration; it is not the plain letter pitch.` : w === "Lowered one semitone" || answer === "Lowered one semitone" ? `That reads the direction of alteration backwards. The written signs produce ${d.names.at(-1)} in bar ${s.notes.at(-1)!.bar}; a flat lowers, a sharp raises, and a natural restores the plain letter.` : `That keeps a sharp after its cancellation or its bar line. The last ${d.names.at(-1)} in bar ${s.notes.at(-1)!.bar} has no effective sharp; inspect the natural sign or reset before carrying an earlier change.`); break;
      case "which_higher":
        prompt = "Compare the two sounding pitches. Which is higher, or do they match?";
        hints = ["Compare their staff positions, then check whether any signs change the pitches."];
        explanation = `The pitches are ${d.names[0]} then ${d.names.at(-1)}. ${answer} is higher because its sounding pitch is above the other.`;
        wrong = ["First note", "Last note", "Same pitch"].filter(x => x !== answer); ids = ["higher_is_louder", "ignore_staff_position"];
        reasons = wrong.map(w => w === "Same pitch" ? `That treats equal lengths as equal pitches. The sounding pitches ${d.names[0]} and ${d.names.at(-1)} occupy different heights on this ${s.clef} staff.` : `That reverses pitch height or substitutes playing order. Compare ${d.names[0]} with ${d.names.at(-1)} on the ${s.clef} staff; loudness does not determine which is higher.`); break;
      default:
        prompt = "Which major key matches the signs at the start of this staff?";
        hints = ["Count only the key signs after the clef. Compare them with a key signature reference, not with the first note."];
        explanation = `The ${s.clef} staff has ${Math.abs(s.keyFifths)} ${s.keyFifths < 0 ? Math.abs(s.keyFifths) === 1 ? "flat" : "flats" : Math.abs(s.keyFifths) === 1 ? "sharp" : "sharps"} in its key signature. That signature names ${answer}; ${d.names[0]} is just the first note.`;
        wrong = ["C major", "G major", "F major"].filter(x => x !== answer).slice(0, 2); ids = ["first_note_names_key", "ignore_signature_direction"];
        reasons = wrong.map(w => `${w} needs ${w === "C major" ? "no key signs" : w === "G major" ? "one sharp" : "one flat"}. This staff instead shows ${Math.abs(s.keyFifths)} ${s.keyFifths < 0 ? "flats" : "sharps"}; the first pitch ${d.names[0]} does not by itself name the key.`);
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const demoRaw = structuredClone(a); demoRaw.keyFifths = 0;
  if (spec.focus === "note_name") { for (const step of [0, 3, 4, 5, 9]) { demoRaw.notes = demoRaw.notes.map(n => ({ ...n, step, accidental: "none" })); demoRaw.derived = deriveStaff(demoRaw); if (![guided.answer, fresh.answer].includes(staffAnswer(demoRaw, spec.focus))) break; } }
  if (spec.focus === "accidental_effect") demoRaw.notes = [{ step: 0, accidental: "flat", units: 4, bar: 1 }, { step: 0, accidental: "none", units: 4, bar: 1 }];
  if (spec.focus === "which_higher") demoRaw.notes = [{ step: 0, accidental: "none", units: 4, bar: 1 }, { step: 0, accidental: "none", units: 4, bar: 1 }];
  if (spec.focus === "key_name") demoRaw.keyFifths = [-1, 0, 1, 2, 3].find(n => n !== a.keyFifths && n !== b.keyFifths)!;
  if (spec.focus === "incomplete_bar") demoRaw.notes = Array.from({ length: 8 }, (_, b) => Array.from({ length: b === 6 ? 3 : 4 }, (_, i) => ({ step: i + 1, accidental: "none" as const, units: 4 as const, bar: b + 1 }))).flat();
  demoRaw.derived = deriveStaff(demoRaw);
  const demo = { ...example(demoRaw), look: `Read a separate ${demoRaw.clef} staff from its bottom line.`, mark: `Locate steps ${demoRaw.notes.map(n => n.step).join(", ")}. Read ${Math.abs(demoRaw.keyFifths)} key signs before local changes.` };
  if (spec.focus === "which_higher") demo.explanation = `Both symbols sound ${demoRaw.derived.names[0]}. Their sounding pitches coincide even though they occur at different times.`;
  if (spec.focus === "accidental_effect") demo.explanation = `The flat on ${demoRaw.derived.names[0]} carries to the matching letter and octave in this bar. It moves the plain letter pitch down by one semitone.`;
  return staffModelSchema.parse(cadenceWorkedModel({ kind: "staff_reader", family: "music_notation_literacy", spec, segment, demo, guided, fresh,
    construct: "Clef, position, key signs, and bar lines work together to name a pitch.", opening: `${spec.scenario === "bass-line" ? "Read this low cello line." : spec.scenario === "key-signature" ? "Read a piano phrase with key signs." : "Read this short song on the upper staff."} Start at the bottom line of the ${clef} staff. Each next line or space moves to the next letter. Read the signs too.`, why: "A position alone is not a pitch name. The clef sets the letters; key signs and accidentals set their alterations.",
    claim, claimPrompt: `A learner predicts “${fresh.answer}” for this staff. Do the clef and signs support that prediction?`, claimHolds: staffClaim(a, claim), reteach: `Find the ${a.clef} clef. Locate the first note ${a.notes[0]!.step} ${a.notes[0]!.step === 1 ? "step" : "steps"} above the bottom line. Read the ${Math.abs(a.keyFifths)} key ${Math.abs(a.keyFifths) === 1 ? "sign" : "signs"}, then any local sign in the same bar. Reset local signs at a bar line.`,
    createPrompt: "Choose a staff plan. Move one note or change one sign, then explain what would sound different. This is not scored.", createLabels: ["Use the first staff", "Use the second staff"], reflectionStems: ["I checked the clef before…", "My changed sign would…"] }));
}
