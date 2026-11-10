import { z } from "zod";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { cadenceScalePitch, CADENCE_TONICS } from "./cadence-theory.js";

export const MOTIF_TRANSFORMS = ["repeat", "sequence", "inversion", "retrograde", "augmentation", "diminution"] as const;
export const MOTIF_FOCUSES = ["which_transform", "result_note", "result_duration", "kept_feature"] as const;
export const MOTIF_LABELS = { repeat: "Repeat the idea", sequence: "Move it to new scale steps", inversion: "Turn the intervals upside down", retrograde: "Read the notes backwards", augmentation: "Double the note lengths", diminution: "Halve the note lengths" } as const;
const note = z.object({ degree: z.number().int().min(-6).max(14), alteration: z.number().int().min(-1).max(1).default(0), units: z.number().int().min(1).max(16) }).strict();
const input = z.object({ highlight: z.boolean().optional(), title: z.string().min(1).max(150), tonic: z.enum(CADENCE_TONICS), motif: z.array(note).min(3).max(8), transform: z.enum(MOTIF_TRANSFORMS), amount: z.number().int().min(1).max(4), inversionMode: z.enum(["diatonic", "chromatic"]), queryIndex: z.number().int().nonnegative(), plan: z.object({ scale: z.enum(["major", "pentatonic", "blues"]), bars: z.number().int().min(1).max(32), backing: z.enum(["none", "drone", "vamp", "blues"]), sections: z.array(z.object({ label: z.string().min(1).max(40), bars: z.number().int().min(1).max(16), source: z.string().min(1).max(40) }).strict()).min(1).max(6) }).strict() }).strict();
const result = note.extend({ degree: z.number().int().min(-26).max(34), alteration: z.number().int().min(-7).max(7), midi: z.number().int().min(0).max(127), name: z.string() }).strict();
const facts = z.object({ source: z.array(result), result: z.array(result), paletteNames: z.array(z.string()), backingChordNames: z.array(z.array(z.string())), previewRepeats: z.number().int().positive(), keptFeature: z.string(), changedFeature: z.string(), totalUnits: z.number(), planBeats: z.number(), backingDegrees: z.array(z.number()), events: z.array(cadenceEventSchema) }).strict();
export const motifStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.queryIndex >= s.motif.length || s.transform === "diminution" && s.motif.some(n => n.units % 2 !== 0) || s.transform === "augmentation" && s.motif.some(n => n.units > 8) || s.plan.sections.reduce((n, p) => n + p.bars, 0) !== s.plan.bars) ctx.addIssue({ code: "custom", message: "Motif must fit exact durations, query and section plan" });
  try { if (!cadenceEqual(s.derived, deriveMotif(s))) ctx.addIssue({ code: "custom", message: "Motif facts must match engine" }); } catch { ctx.addIssue({ code: "custom", message: "Invalid transformation" }); }
});
export type MotifState = z.infer<typeof motifStateSchema>;
export function deriveMotif(s: z.infer<typeof input>): z.infer<typeof facts> {
  const pitch = (n: z.infer<typeof note>, octave = 4) => {
    const p = cadenceScalePitch(s.tonic, "major", n.degree, octave), midi = p.midi + n.alteration;
    return { ...n, midi, name: n.alteration ? p.name.replace(/^([A-G])([♭♯]*)(-?\d+)$/, (_all, letter: string, signs: string, octave: string) => { const count = [...signs].reduce((a, c) => a + (c === "♯" ? 1 : -1), n.alteration); return letter + (count < 0 ? "♭".repeat(-count) : "♯".repeat(count)) + octave; }) : p.name };
  };
  const palette = (s.plan.scale === "pentatonic" ? [[1, 0], [2, 0], [3, 0], [5, 0], [6, 0]] : s.plan.scale === "blues" ? [[1, 0], [3, -1], [4, 0], [5, -1], [5, 0], [7, -1]] : [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]]).map(([degree, alteration]) => ({ degree: degree!, alteration: alteration!, units: 4 }));
  const source = s.motif.map(n => pitch(n)), first = source[0]!;
  const sequence = (n: z.infer<typeof note>) => {
    const octave = Math.floor((n.degree - 1) / 7), degree = ((n.degree - 1) % 7 + 7) % 7 + 1;
    const index = palette.findIndex(p => p.degree === degree && p.alteration === n.alteration);
    if (index < 0) throw new Error("Source note is outside the selected palette");
    const target = index + s.amount, p = palette[target % palette.length]!;
    return { ...n, degree: p.degree + (octave + Math.floor(target / palette.length)) * 7, alteration: p.alteration };
  };
  const ordered = s.transform === "retrograde" ? [...s.motif].reverse() : s.motif;
  const notes = ordered.map(n => ({ ...(s.transform === "sequence" ? sequence(n) : n), ...(s.transform === "inversion" ? { degree: 2 * first.degree - n.degree } : {}), units: s.transform === "augmentation" ? n.units * 2 : s.transform === "diminution" ? n.units / 2 : n.units }));
  if (notes.some(n => !Number.isInteger(n.units) || n.units < 1 || n.units > 16)) throw new Error("Transformation needs exact sixteenth units");
  const result = notes.map((n, i) => {
    if (s.transform !== "inversion" || s.inversionMode !== "chromatic") return pitch(n);
    const midi = 2 * first.midi - source[i]!.midi;
    const base = pitch({ ...n, alteration: 0 });
    return pitch({ ...n, alteration: midi - base.midi });
  });
  const samePitches = source.every((n, i) => n.midi === result[i]!.midi), sameRhythm = source.every((n, i) => n.units === result[i]!.units);
  const keptFeature = samePitches && sameRhythm ? "Keep rhythm and pitches" : sameRhythm ? "Keep the rhythm" : samePitches ? "Keep the pitches" : "Keep the collection of notes";
  let atBeat = 0;
  const events = result.map(n => { const e = { atBeat, beats: n.units / 4, midi: n.midi, label: n.name }; atBeat += e.beats; return e; });
  const previewBeats = atBeat;
  for (let start = previewBeats; start + previewBeats <= s.plan.bars * 4; start += previewBeats) { let onset = start; for (const n of result) { events.push({ atBeat: onset, beats: n.units / 4, midi: n.midi, label: n.name }); onset += n.units / 4; } }
  const backingDegrees = s.plan.backing === "blues" ? [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5] : s.plan.backing === "vamp" ? Array.from({ length: s.plan.bars }, (_, i) => i % 2 ? 5 : 1) : s.plan.backing === "drone" ? [1] : [];
  const backingChordNames: string[][] = [];
  backingDegrees.forEach((degree, i) => {
    const root = cadenceScalePitch(s.tonic, "major", degree, 3).midi;
    const tones = s.plan.backing === "drone" ? [root] : s.plan.backing === "blues" ? [root, root + 4, root + 7, root + 10] : [root, cadenceScalePitch(s.tonic, "major", degree + 2, 3).midi, cadenceScalePitch(s.tonic, "major", degree + 4, 3).midi];
    backingChordNames.push(tones.map((midi, j) => { const position = degree + 2 * j, base = cadenceScalePitch(s.tonic, "major", position, 3); return pitch({ degree: position, alteration: midi - base.midi, units: 4 }, 3).name; }));
    tones.forEach(midi => events.push({ atBeat: i * 4, beats: s.plan.backing === "drone" ? s.plan.bars * 4 : 4, midi, label: "Backing chord on degree " + degree }));
  });
  return { source, result, paletteNames: palette.map(n => pitch(n).name), backingChordNames, previewRepeats: Math.max(1, Math.floor(s.plan.bars * 4 / previewBeats)), keptFeature, changedFeature: MOTIF_LABELS[s.transform], totalUnits: result.reduce((n, p) => n + p.units, 0), planBeats: s.plan.bars * 4, backingDegrees, events };
}
export function motifAnswer(s: MotifState, ask: string): string {
  const d = deriveMotif(s);
  switch (ask) {
    case "which_transform": return MOTIF_LABELS[s.transform];
    case "result_duration": return ({ 2: "Eighth note", 4: "Quarter note", 8: "Half note" } as Record<number, string>)[d.result[s.queryIndex]!.units] ?? "Different note value";
    case "result_note": return d.result[s.queryIndex]!.name;
    case "kept_feature": return d.keptFeature;
    default: throw new Error("Unknown motif question");
  }
}
export const motifClaim = (s: MotifState, c: { type: string; params: Record<string, string | number> }) => motifAnswer(s, c.type) === c.params.answer;
export const motifCreateValid = (s: MotifState) => motifStateSchema.safeParse(s).success;
export const motifModelSchema = cadenceModelSchemaForKind("motif_workshop", { state: motifStateSchema, asks: [...MOTIF_FOCUSES], focuses: [...MOTIF_FOCUSES], claims: [...MOTIF_FOCUSES], derive: deriveMotif, answer: motifAnswer, claim: motifClaim, createValid: motifCreateValid });
export const MOTIF_SCENES: Record<string, { title: string; focus: string; scale: "major" | "pentatonic" | "blues"; bars: number; backing: "none" | "drone" | "vamp" | "blues" }> = {
  "3": {
    "title": "Improvise rhythmic and melodic patterns",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "5": {
    "title": "Compose and arrange a short piece",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "answer-pattern-improv": {
    "title": "Answer a musical question",
    "focus": "which_transform",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "compose-rhythm-cards": {
    "title": "Build a complete four beat rhythm",
    "focus": "result_duration",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "motivic-transformations": {
    "title": "Locate and model two ways a theme changes",
    "focus": "which_transform",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "style-composition": {
    "title": "Write with a studied repertory’s organizing features",
    "focus": "kept_feature",
    "scale": "pentatonic",
    "bars": 16,
    "backing": "none"
  },
  "portfolio-three-works": {
    "title": "Curate a contrasting composition portfolio",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "premiere-extended-work": {
    "title": "Take a multi section composition from plan to premiere",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 16,
    "backing": "none"
  },
  "pentatonic-improv": {
    "title": "Invent a melody over a drone",
    "focus": "result_note",
    "scale": "pentatonic",
    "bars": 1,
    "backing": "drone"
  },
  "compose-pentatonic-melody": {
    "title": "Give a five note idea a four bar shape",
    "focus": "result_note",
    "scale": "pentatonic",
    "bars": 4,
    "backing": "none"
  },
  "design-a-soundscape": {
    "title": "Plan a scene through sound",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "question-answer-melody": {
    "title": "Bring a melodic answer home",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "eight-measure-melody": {
    "title": "Give eight bars purposeful phrase endings",
    "focus": "result_note",
    "scale": "major",
    "bars": 8,
    "backing": "none"
  },
  "melodic-variation": {
    "title": "Change a tune while keeping it recognizable",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "rhythmic-question-answer": {
    "title": "Respond with a shaped rhythmic answer",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "theme-and-variation": {
    "title": "Change one musical idea while keeping its identity",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "vamp-improvisation": {
    "title": "Invent a line over a repeated chord pair",
    "focus": "result_note",
    "scale": "major",
    "bars": 4,
    "backing": "vamp"
  },
  "blues-scale-improv": {
    "title": "Sustain an improvised blues chorus",
    "focus": "result_note",
    "scale": "blues",
    "bars": 12,
    "backing": "blues"
  },
  "develop-a-motif": {
    "title": "Transform a motive three ways",
    "focus": "which_transform",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "create-sound-pattern": {
    "title": "Remember an invented sound sequence",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "sounds-for-story": {
    "title": "Give story events their own sounds",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "create-perform-respond": {
    "title": "Develop a musical idea",
    "focus": "kept_feature",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "create-ideas": {
    "title": "Create a short musical idea for a purpose",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "improvise-patterns": {
    "title": "Improvise rhythmic and melodic patterns",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  },
  "idea": {
    "title": "Make up a short rhythm or melody",
    "focus": "result_note",
    "scale": "major",
    "bars": 1,
    "backing": "none"
  }
};
export const MOTIF_SCENARIOS = Object.keys(MOTIF_SCENES);

function motifFeedback(s: MotifState, focus: string, label: string): string {
  const d = s.derived, source = d.source.map(p => p.name).join(", "), target = d.result.map(p => p.name).join(", ");
  if (focus === "result_duration") {
    const units = label === "Eighth note" ? 2 : label === "Quarter note" ? 4 : 8, firstThree = s.motif.slice(0, -1).reduce((n, p) => n + p.units, 0);
    const cue = label === "Eighth note" ? "An eighth note uses two small boxes, not a whole pulse." : label === "Quarter note" ? "A quarter note uses four small boxes; check the final card rather than copying its neighbour." : "A half note uses eight small boxes and extends the sound across two pulses.";
    return cue + " The final source card uses " + s.motif.at(-1)!.units + " boxes. The first three cards use " + firstThree + " boxes. This choice would make " + (firstThree + units) + ", not the required sixteen.";
  }
  if (focus === "result_note") {
    const index = d.source.findIndex(p => p.name === label);
    return index >= 0 ? "That takes source position " + (index + 1) + " instead of the final position. The source is " + source + "; follow its final " + d.source.at(-1)!.name + " through the copying rule." : "That adds or alters a pitch the copying rule does not supply. The source is " + source + ", ending on " + d.source.at(-1)!.name + "; retain its written alteration.";
  }
  if (focus === "kept_feature") {
    if (label === "Keep the pitches") return d.source.every((p, i) => p.midi === d.result[i]!.midi) ? "That notices the pitches but omits the lengths. In " + source + " all corresponding lengths also stay at " + s.motif.map(p => p.units).join(", ") + " small boxes." : "The pitch order is not unchanged: " + source + " becomes " + target + ". Matching beat spaces do not mean matching pitches.";
    if (label === "Keep the rhythm") return d.source.every((p, i) => p.units === d.result[i]!.units) ? "That notices the lengths but omits the pitches. The ordered pitches " + source + " also return unchanged." : "The lengths change from " + s.motif.map(p => p.units).join(", ") + " to " + d.result.map(p => p.units).join(", ") + " small boxes. Unchanged pitches alone cannot preserve rhythm.";
    return "Keeping both needs every ordered pitch and length to match. Compare " + source + " with " + target + ", then compare the small box lengths separately.";
  }
  if (label === MOTIF_LABELS.sequence) {
    const changedLength = d.source.findIndex((p, i) => p.units !== d.result[i]!.units);
    if (changedLength >= 0) return "A move to new scale steps keeps note lengths fixed. Source note " + (changedLength + 1) + " uses " + d.source[changedLength]!.units + " small boxes, but the result uses " + d.result[changedLength]!.units + ".";
    if (d.source[0]!.midi === d.result[0]!.midi) return "A move must start at a different scale step and keep the same ordered steps. Here both ideas start on " + d.source[0]!.name + ". Compare " + source + " with " + target + " instead of counting new note names.";
    return "A move keeps the same ordered scale steps. Compare " + source + " with " + target + "; their directions or distances between successive positions do not match.";
  }
  if (label === MOTIF_LABELS.inversion && d.source[0]!.midi !== d.result[0]!.midi) return "This mirror keeps the first note as its centre. Here the first " + d.source[0]!.name + " becomes " + d.result[0]!.name + " instead, so the idea moved away from its centre.";
  const cue = label === MOTIF_LABELS.repeat ? "An exact repeat needs the same ordered pitches and lengths." : label === MOTIF_LABELS.sequence ? "Moving an idea changes scale positions but not note lengths." : label === MOTIF_LABELS.inversion ? "Mirroring turns each rising interval downward and each falling one upward." : label === MOTIF_LABELS.retrograde ? "Reading backwards would put " + [...d.source].reverse().map(p => p.name).join(", ") + " in that order." : label === MOTIF_LABELS.augmentation ? "Doubling makes every note last twice as long." : "Halving makes every note last half as long.";
  return cue + " Here " + source + " becomes " + target + ", with lengths " + d.result.map(p => p.units).join(", ") + " small boxes.";
}

export function generateMotifModel(spec: CadenceSpec, segment: string) {
  const scene = MOTIF_SCENES[spec.scenario];
  if (!scene || !(MOTIF_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown motif binding");
  const example = (n: number): CadenceExample<MotifState> & { look: string; mark: string } => {
    const degrees = scene.scale === "pentatonic" ? [[1, 2, 3, 1], [2, 3, 5, 2], [3, 5, 6, 3]][n]! : [[1, 2, 3, 1], [2, 3, 4, 2], [3, 4, 5, 3]][n]!;
    let transform: z.infer<typeof input>["transform"] = spec.focus.startsWith("result_") ? "repeat" : spec.focus === "kept_feature" ? (["sequence", "augmentation", "repeat"] as const)[n]! : (["sequence", "inversion", "augmentation"] as const)[n]!;
    if (spec.scenario === "rhythmic-question-answer") transform = (["retrograde", "sequence", "repeat"] as const)[n]!;
    const motif = degrees.map((degree, i) => ({ degree: scene.scale === "blues" ? [1, 3, 4, 5][(i + n) % 4]! : degree, alteration: scene.scale === "blues" && [3, 5].includes([1, 3, 4, 5][(i + n) % 4]!) ? -1 : 0, units: 4 }));
    if (spec.scenario === "rhythmic-question-answer") motif.forEach((p, i) => { p.degree = n + 1; p.alteration = 0; p.units = [2, 6, 4, 4][i]!; });
    const bars = Math.max(scene.bars, transform === "augmentation" ? 2 : 1);
    if (spec.focus === "result_duration") motif.forEach((p, i) => { p.units = [[4, 4, 4, 4], [6, 4, 4, 2], [2, 2, 4, 8]][n]![i]!; });
    const sections = bars >= 8 ? [{ label: "Opening", bars: bars / 2, source: "Flute" }, { label: "Answer", bars: bars / 2, source: "Cello" }] : [{ label: "Phrase", bars, source: "Piano" }];
    const draft: z.infer<typeof input> = { title: scene.title, tonic: "C", motif, transform, amount: 1, inversionMode: spec.gradeBand === "912" ? "chromatic" : "diatonic", queryIndex: 3, plan: { scale: scene.scale, bars, backing: scene.backing, sections } };
    if (spec.scenario === "style-composition") { draft.plan.backing = "vamp"; draft.plan.sections[0]!.label = "Call"; }
    if (/question-answer-melody|eight-measure-melody/.test(spec.scenario)) { draft.tonic = (["C", "G", "D"] as const)[n]!; draft.motif.forEach((p, i) => { p.degree = [1, 2, 3, 1][i]!; }); }
    if (spec.scenario === "portfolio-three-works") { draft.plan.bars = 12; draft.plan.sections = [{ label: "Song", bars: 4, source: "Voice" }, { label: "Soundscape", bars: 4, source: "Drum" }, { label: "Melody study", bars: 4, source: "Flute" }]; }
    if (/sounds-for-story|design-a-soundscape/.test(spec.scenario)) { draft.plan.bars = 2; draft.plan.sections = [{ label: "Wind cue", bars: 1, source: "Flute" }, { label: "Thunder cue", bars: 1, source: "Drum" }]; }
    const state = { ...draft, derived: deriveMotif(draft) }, answer = motifAnswer(state, spec.focus);
    const choices = spec.focus === "result_duration" ? ["Eighth note", "Quarter note", "Half note"] : spec.focus === "which_transform" ? Object.values(MOTIF_LABELS) : spec.focus === "kept_feature" ? ["Keep the rhythm", "Keep the pitches", "Keep rhythm and pitches"] : [...new Set([...state.derived.source.map(p => p.name), ...state.derived.result.map(p => p.name), "G4", "A4"])];
    const sourceNotes = state.derived.source.map(p => p.name).join(", "), resultNotes = state.derived.result.map(p => p.name).join(", ");
    const explanation = n === 2 && spec.focus.startsWith("result_") ? "All four pitches stay in the source order. The source has a total of sixteen small boxes and so does its copy." : "The source pitches are " + sourceNotes + "; the result pitches are " + resultNotes + ". Their lengths are " + state.motif.map(p => p.units).join(", ") + " then " + state.derived.result.map(p => p.units).join(", ") + " small boxes.";
    const hint = spec.focus === "result_duration" ? "Add the first three lengths, then check what the final card contributes to four beats." : spec.focus === "result_note" ? "Track the last source note through the shown rule; do not choose a neighbouring scale step." : spec.focus === "kept_feature" ? "Compare both pitch order and note lengths, rather than judging only the first sound." : "Compare the direction, order and lengths of the notes; changing one does not mean changing them all.";
    return { state, answer, prompt: spec.focus === "result_duration" ? "Keep the four beat plan. Under the shown copying rule, which note value finishes the result?" : spec.focus === "result_note" ? "Using the source and the shown rule, what is the last pitch of the result?" : spec.focus === "kept_feature" ? "Which description includes every feature preserved in order from source to result?" : "Which rule turns this source idea into the displayed result?", hints: [hint], explanation, look: "Inspect this separate idea of four notes in C. Its lengths are " + draft.motif.map(p => p.units).join(", ") + " small boxes.", mark: "Compare the direction and length of corresponding notes before naming the rule.",
      distractors: choices.filter(c => c !== answer).slice(0, 2).map((label, i) => ({ label, misconception: i ? "confuse-order-with-length" : "copy-first-sound-only", feedback: motifFeedback(state, spec.focus, label) })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "motif_workshop", family: "music_create_improvise", spec, segment, guided, fresh, demo, opening: demo.look, construct: spec.scenario === "style-composition" ? "This classroom reference uses a five note collection, a repeated chord pair, and call and response. Change an idea while keeping a shared feature." : spec.gradeBand === "prek2" ? "We can change a small musical idea and keep a part we know." : "A musical idea can change its direction, note order or lengths while keeping a recognisable connection.", why: "Compare pitches and lengths separately to explain exactly what changed.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "Someone selects “" + guided.distractors[0]!.label + "” for this transformation. Does the whole pattern support that choice?", claimHolds: false, reteach: "Trace all four source positions, then apply the rule to each position. " + guided.explanation, createPrompt: "Choose a plan, then draw, arrange or direct your own related musical idea. Keep one feature and explain one change. Recording is optional.", createLabels: ["Develop the first idea", "Develop the second idea"], reflectionStems: ["My source idea stays recognisable because…", "I changed the musical idea by…"] });
}
