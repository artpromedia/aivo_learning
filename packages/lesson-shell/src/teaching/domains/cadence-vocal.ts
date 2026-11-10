import { z } from "zod";
import { cadencePitchName } from "./cadence-theory.js";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const VOCAL_FOCUSES = ["where_breathe", "in_range", "longest_note", "stress_on_beat"] as const;
export const VOCAL_SCENARIOS = ["new-lyrics-known-tune", "set-text-to-melody"] as const;
export const VOCAL_CARE = "Tap or plan without singing. Stop and rest if uncomfortable. This plan does not judge how accurately anyone sings.";
const syllable = z.object({ text: z.string().min(1).max(30), word: z.number().int().min(0).max(31), midi: z.number().int().min(36).max(84), beats: z.number().int().min(1).max(4), stressed: z.boolean(), breathAfter: z.boolean() }).strict();
const input = z.object({ highlight: z.boolean().optional(), title: z.string().min(1).max(100), syllables: z.array(syllable).min(3).max(32), comfortable: z.object({ low: z.number().int().min(36).max(84), high: z.number().int().min(36).max(84) }).strict(), phraseEnds: z.array(z.number().int().min(0).max(31)).min(1).max(12), beatsPerBar: z.number().int().min(2).max(4), leadingBeats: z.number().int().min(0).max(3), route: z.enum(["tap", "plan", "hum"]) }).strict();
const facts = z.object({ noteNames: z.array(z.string()), comfortNames: z.array(z.string()).length(2), rangeSemitones: z.number(), outsideComfort: z.array(z.number()), breathPoints: z.array(z.number()), longestSyllables: z.array(z.number()), stressedOnStrongBeat: z.array(z.number()), onsets: z.array(z.number()), phrases: z.array(z.string()), events: z.array(cadenceEventSchema) }).strict();
export const vocalStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.comfortable.low > s.comfortable.high || s.phraseEnds.at(-1) !== s.syllables.length - 1 || s.phraseEnds.some((end, i) => !s.syllables[end] || i > 0 && end <= s.phraseEnds[i-1]! || s.syllables[end + 1]?.word === s.syllables[end]!.word) || s.syllables.some((v, i) => v.breathAfter && !s.phraseEnds.includes(i) || i > 0 && v.word < s.syllables[i-1]!.word)) ctx.addIssue({ code: "custom", message: "Breaths must respect complete words and phrase ends" });
  try { if (!cadenceEqual(s.derived, deriveVocal(s))) ctx.addIssue({ code: "custom", message: "Vocal facts must match engine" }); } catch { ctx.addIssue({ code: "custom", message: "Invalid vocal plan" }); }
});
export type VocalState = z.infer<typeof vocalStateSchema>;
export function deriveVocal(s: z.infer<typeof input>): z.infer<typeof facts> {
  let beat = s.leadingBeats;
  const onsets = s.syllables.map(v => { const at = beat; beat += v.beats; return at; }), max = Math.max(...s.syllables.map(v => v.beats));
  return { noteNames: s.syllables.map(v => cadencePitchName(v.midi,"C","major")), comfortNames: [s.comfortable.low,s.comfortable.high].map(m => cadencePitchName(m,"C","major")), rangeSemitones: Math.max(...s.syllables.map(v => v.midi)) - Math.min(...s.syllables.map(v => v.midi)), outsideComfort: s.syllables.flatMap((v, i) => v.midi < s.comfortable.low || v.midi > s.comfortable.high ? [i] : []), breathPoints: s.syllables.flatMap((v, i) => v.breathAfter && s.phraseEnds.includes(i) && s.syllables[i+1]?.word !== v.word ? [i] : []), longestSyllables: s.syllables.flatMap((v, i) => v.beats === max ? [i] : []), stressedOnStrongBeat: s.syllables.flatMap((v, i) => v.stressed && onsets[i]! % s.beatsPerBar === 0 ? [i] : []), onsets, phrases: s.phraseEnds.map((end, i) => s.syllables.slice(i ? s.phraseEnds[i-1]! + 1 : 0, end + 1).map(v => v.text).join(" ")), events: s.syllables.map((v,i) => ({ atBeat: onsets[i]!, beats: v.beats, midi: v.midi, label: v.text })) };
}
export function vocalAnswer(s: VocalState, ask: string): string {
  const d = deriveVocal(s);
  switch (ask) {
    case "where_breathe": return d.breathPoints.length ? "After syllable " + (d.breathPoints[0]! + 1) : "No planned breath";
    case "longest_note": return d.longestSyllables.map(i => "Syllable " + (i + 1)).join(", ");
    case "stress_on_beat": return d.stressedOnStrongBeat.map(i => "Syllable " + (i + 1)).join(", ") || "No marked stress aligns";
    case "in_range": if (s.syllables.some(v => v.midi < s.comfortable.low) && s.syllables.some(v => v.midi > s.comfortable.high)) return "Both comfort boundaries are exceeded"; return !d.outsideComfort.length ? "Inside the planned comfort band" : s.syllables[d.outsideComfort[0]!]!.midi < s.comfortable.low ? "Below the planned comfort band" : "Above the planned comfort band";
    default: throw new Error("Unknown vocal question");
  }
}
export const vocalClaim = (s: VocalState, c: { type: string; params: Record<string, string | number> }) => vocalAnswer(s, c.type) === c.params.answer;
export const vocalCreateValid = (s: VocalState) => vocalStateSchema.safeParse(s).success;
export const vocalModelSchema = cadenceModelSchemaForKind("vocal_phrase", { state: vocalStateSchema, asks: [...VOCAL_FOCUSES], focuses: [...VOCAL_FOCUSES], claims: [...VOCAL_FOCUSES], derive: deriveVocal, answer: vocalAnswer, claim: vocalClaim, createValid: vocalCreateValid });
export function generateVocalModel(spec: CadenceSpec, segment: string) {
  if (!(VOCAL_SCENARIOS as readonly string[]).includes(spec.scenario) || !(VOCAL_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown vocal binding");
  const example = (n: number): CadenceExample<VocalState> & { look: string; mark: string } => {
    const firstEnd = [1,3,4][n]!, phraseEnds = firstEnd === 4 ? [4] : [firstEnd,4];
    const syllables = ["Birds", "fly", "trees", "sway", "rest"].map((text, i) => ({ text, word: i, midi: spec.focus === "in_range" && i === 2 ? [58,74,64][n]! : [60,62,64,62,60][i]!, beats: spec.focus === "longest_note" && i === n+1 ? 2 : 1, stressed: i < 3, breathAfter: phraseEnds.includes(i) }));
    const draft = { title: spec.scenario === "new-lyrics-known-tune" ? "Fit a new lyric to note lengths" : "Fit word stress to musical emphasis", syllables, comfortable: { low: 60, high: 72 }, phraseEnds, beatsPerBar: 4, leadingBeats: spec.focus === "stress_on_beat" ? [0,3,2][n]! : 0, route: (["tap","plan","hum"] as const)[n]! }, state = { ...draft, derived: deriveVocal(draft) }, answer = vocalAnswer(state, spec.focus);
    const choices = spec.focus === "in_range" ? ["Inside the planned comfort band", "Below the planned comfort band", "Above the planned comfort band"] : spec.focus === "where_breathe" ? [1,3,4].map(i => "After syllable " + (i+1)) : spec.focus === "longest_note" ? [2,3,4].map(i => "Syllable " + i) : [1,2,3].map(i => "Syllable " + i);
    const prompt = spec.focus === "where_breathe" ? "Where is the first planned breath after a complete phrase?" : spec.focus === "in_range" ? "Compare the planned notes with the example comfort band. Which description fits the plan?" : spec.focus === "stress_on_beat" ? "Which marked word stress starts on a strong bar beat?" : "Which syllable has the longest written note, leaving room for that word?";
    const evidence = "There are " + syllables.length + " syllables; their lengths are " + syllables.map(v => v.beats).join(", ") + " beats; the phrase " + (draft.leadingBeats ? "begins after " + draft.leadingBeats + " silent beats" : "begins right on the first bar line");
    return { state, answer, prompt, hints: ["Point or tap the written pattern. Keep complete words together and compare lengths and beat positions, not loudness."], look: "Read a separate lyric of " + syllables.length + " syllables. You may point without using your voice.", mark: "Trace " + state.syllables.length + " written syllables across " + state.derived.phrases.length + (state.derived.phrases.length === 1 ? " phrase; the planning" : " phrases; the planning") + " comfort band runs from " + state.derived.comfortNames.join(" to ") + ". You may tap silently.", explanation: answer + ". " + evidence + ". Stop and rest if uncomfortable.",
      distractors: choices.filter(c => c !== answer).map((label,i) => ({ label, misconception: i ? "force-voice-or-ignore-boundary" : "confuse-pitch-length-stress", feedback: i ? "That ignores the planned phrase, comfort boundary or strong beat. " + evidence + ". Never push your voice to fit a plan." : "That mixes height, loudness and length. " + evidence + ". Read the written positions instead." })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "vocal_phrase", family: "music_vocal_practice", spec, segment, guided, fresh, demo, opening: demo.look, construct: VOCAL_CARE, why: "Comfort and meaningful words matter more than forcing a sound. A written plan is not a pitch accuracy test.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "Someone ignores the written phrase or beat pattern and chooses by sound height alone. Is that supported?", claimHolds: false, reteach: "Point through each complete word and compare its written length. Stop and rest if uncomfortable; you can tap or make a silent plan.", createPrompt: "Choose a non singing route: tap the rhythm or plan on paper. Humming is optional. Stop and rest if uncomfortable; no recording is required.", createLabels: ["Tap the rhythm without singing", "Make a silent phrase plan"], reflectionStems: ["I kept these words together because…", "My comfortable alternative is…"] });
}
