import { z } from "zod";
import { cadencePitchName } from "./cadence-theory.js";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const ENSEMBLE_FOCUSES = ["enters_first", "rests_before", "playing_at_beat", "role"] as const;
export const ENSEMBLE_SCENES: Record<string, { title: string; role: "melody" | "harmony" | "rhythm" }> = {
  "arrange-for-ensemble": { title: "Arrange three playable lines", role: "harmony" },
  "lead-rhythm-group": { title: "Count and give an entrance cue", role: "rhythm" },
  "maintain-ostinato": { title: "Keep a repeating rhythm independent", role: "rhythm" },
  "sing-round-parts": { title: "Count a delayed entrance", role: "melody" },
  "compose-ostinato": { title: "Plan a repeating accompaniment", role: "harmony" },
  "independent-rhythm-part": { title: "Keep one rhythm against another", role: "rhythm" },
  "melodic-ostinato-part": { title: "Keep a pitched accompaniment", role: "harmony" },
  "partner-songs": { title: "Follow two simultaneous tunes", role: "melody" },
  "balance-melody": { title: "Protect the foreground tune", role: "melody" },
  "three-part-canon": { title: "Follow staggered entrances", role: "melody" },
  "layer-contrasting-patterns": { title: "Trace contrasting rhythm patterns", role: "rhythm" },
  "percussion-trio": { title: "Cue three percussion patterns", role: "rhythm" },
  "sustain-timeline-pattern": { title: "Maintain the recurring pulse", role: "rhythm" },
  "execute-all-markings": { title: "Coordinate written entrances and rests", role: "melody" },
  "read-ensemble-parts": { title: "Prepare a first reading together", role: "melody" }
};
export const ENSEMBLE_SCENARIOS = Object.keys(ENSEMBLE_SCENES);
const part = z.object({ name: z.string().min(1).max(40), role: z.enum(["melody", "harmony", "bass", "rhythm"]), entranceBeat: z.number().int().min(0).max(31), patternBeats: z.array(z.number().int().min(0).max(7)).min(1).max(8), pitches: z.array(z.number().int().min(36).max(96)).min(1).max(8).optional(), dynamic: z.enum(["p", "mf", "f"]) }).strict();
const input = z.object({ highlight: z.boolean().optional(), title: z.string().min(1).max(120), meter: z.number().int().min(2).max(4), bars: z.number().int().min(2).max(8), parts: z.array(part).min(2).max(5), queryBeat: z.number().int().min(0).max(31), queryPart: z.number().int().min(0).max(4), queryRole: part.shape.role }).strict();
const facts = z.object({ entranceOrder: z.array(z.string()), restsBefore: z.array(z.number()), playingAt: z.array(z.array(z.string())), pulseKeeper: z.array(z.string()), pitchNames: z.array(z.array(z.string())), events: z.array(cadenceEventSchema) }).strict();
export const ensembleStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (!s.parts.some(p => p.role === s.queryRole) || s.queryBeat >= s.meter * s.bars || !s.parts[s.queryPart] || new Set(s.parts.map(p => p.name)).size !== s.parts.length || s.parts.some(p => p.entranceBeat >= s.meter * s.bars || p.patternBeats.some(b => b >= s.meter) || new Set(p.patternBeats).size !== p.patternBeats.length || p.pitches && p.pitches.length !== p.patternBeats.length)) ctx.addIssue({ code: "custom", message: "Parts must fit the ensemble timeline" });
  try { if (!cadenceEqual(s.derived, deriveEnsemble(s))) ctx.addIssue({ code: "custom", message: "Ensemble facts must match engine" }); } catch { ctx.addIssue({ code: "custom", message: "Invalid ensemble" }); }
});
export type EnsembleState = z.infer<typeof ensembleStateSchema>;
export function deriveEnsemble(s: z.infer<typeof input>): z.infer<typeof facts> {
  const playingAt = Array.from({ length: s.bars * s.meter }, (_, beat) => s.parts.filter(p => beat >= p.entranceBeat && p.patternBeats.includes((beat - p.entranceBeat) % s.meter)).map(p => p.name));
  return { entranceOrder: [...s.parts].sort((a, b) => a.entranceBeat - b.entranceBeat || a.name.localeCompare(b.name)).map(p => p.name), restsBefore: s.parts.map(p => p.entranceBeat), playingAt, pulseKeeper: s.parts.filter(p => p.role === "rhythm").map(p => p.name), pitchNames: s.parts.map(p => (p.pitches ?? []).map(m => cadencePitchName(m, "C", "major"))), events: playingAt.flatMap((names, beat) => names.map(name => { const p = s.parts.find(p => p.name === name)!, index = p.patternBeats.indexOf((beat - p.entranceBeat) % s.meter); return { atBeat: beat, beats: 0.5, ...(p.pitches ? { midi: p.pitches[index]! } : {}), label: name }; })) };
}
export function ensembleAnswer(s: EnsembleState, ask: string): string {
  const d = deriveEnsemble(s);
  switch (ask) {
    case "enters_first": return s.parts.filter(p => p.entranceBeat === Math.min(...s.parts.map(item => item.entranceBeat))).map(p => p.name).join(", ");
    case "rests_before": return d.restsBefore[s.queryPart] === 0 ? "No beats of waiting" : d.restsBefore[s.queryPart] + " beats of waiting";
    case "playing_at_beat": return d.playingAt[s.queryBeat]!.join(", ") || "No part strikes";
    case "role": return s.parts.filter(p => p.role === s.queryRole).map(p => p.name).join(", ");
    default: throw new Error("Unknown ensemble question");
  }
}
export const ensembleClaim = (s: EnsembleState, c: { type: string; params: Record<string, string | number> }) => ensembleAnswer(s, c.type) === c.params.answer;
export const ensembleCreateValid = (s: EnsembleState) => ensembleStateSchema.safeParse(s).success;
export const ensembleModelSchema = cadenceModelSchemaForKind("ensemble_parts", { state: ensembleStateSchema, asks: [...ENSEMBLE_FOCUSES], focuses: [...ENSEMBLE_FOCUSES], claims: [...ENSEMBLE_FOCUSES], derive: deriveEnsemble, answer: ensembleAnswer, claim: ensembleClaim, createValid: ensembleCreateValid });
export function generateEnsembleModel(spec: CadenceSpec, segment: string) {
  const scene = ENSEMBLE_SCENES[spec.scenario];
  if (!scene || !(ENSEMBLE_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown ensemble binding");
  const example = (n: number): CadenceExample<EnsembleState> & { look: string; mark: string } => {
    const round = spec.scenario === "sing-round-parts" || spec.scenario === "three-part-canon";
    const percussion = spec.scenario === "percussion-trio" || spec.scenario === "lead-rhythm-group";
    const names = (round ? [["Flute", "Oboe", "Violin"], ["Clarinet", "Viola", "Bassoon"], ["Recorder", "Cello", "Horn"]] : percussion ? [["Hand drum", "Wood block", "Shaker"], ["Frame drum", "Claves", "Triangle"], ["Low drum", "Scraper", "Bell"]] : [["Flute", "Cello", "Drum"], ["Violin", "Bass", "Shaker"], ["Clarinet", "Viola", "Bell"]])[n]!;
    const parts: z.infer<typeof part>[] = names.map((name, i) => ({ name, role: percussion ? "rhythm" : i === 0 ? "melody" : i === 1 ? "harmony" : "rhythm", entranceBeat: ((i + 3 - n) % 3) * 4, patternBeats: i === 0 ? [0, 1, 2] : i === 1 ? [0, 2] : [0, 1, 2, 3], ...(!percussion && i < 2 ? { pitches: i === 0 ? [72, 74, 76] : [48, 55] } : {}), dynamic: i === 0 ? "p" : i === 1 ? "f" : "mf" }));
    if (spec.scenario === "partner-songs") { parts[1]!.role = "melody"; parts[1]!.patternBeats = [0, 2, 3]; parts[1]!.pitches = [60, 59, 55]; }
    if (round) parts.forEach(p => { p.role = "melody"; p.patternBeats = [0,1,2]; p.pitches = [72,74,76]; });
    const draft = { title: scene.title, meter: 4, bars: spec.gradeBand === "912" ? 6 : 4, parts, queryBeat: 4, queryPart: round ? 1 : 0, queryRole: scene.role }, state = { ...draft, derived: deriveEnsemble(draft) }, answer = ensembleAnswer(state, spec.focus);
    const choices = spec.focus === "rests_before" ? ["No beats of waiting", "4 beats of waiting", "8 beats of waiting"] : spec.focus === "playing_at_beat" ? [answer, names.join(", "), names.find(name => !state.derived.playingAt[4]!.includes(name))!] : names;
    const prompt = spec.focus === "role" ? scene.role === "melody" ? "Select the part names carrying the foreground tune rather than judging by loudness." : scene.role === "harmony" ? "Which named part supplies the repeating pitched accompaniment?" : "Select the part names with the repeating rhythm job." : spec.focus === "enters_first" ? "Which named part begins before the others?" : spec.focus === "rests_before" ? "How many beats does " + names[draft.queryPart] + " wait before its first entrance?" : "At beat 5, which named parts strike? Count the first beat as 1.";
    const evidence = names[0] + " begins at beat " + (parts[0]!.entranceBeat + 1) + "; " + names[1] + " at beat " + (parts[1]!.entranceBeat + 1) + "; " + names[2] + " at beat " + (parts[2]!.entranceBeat + 1);
    const hints = ["Count from the start, including silent beats, and trace each row separately."];
    return { state, answer, prompt, hints, look: "Inspect these " + parts.length + " separate part rows in " + draft.bars + " bars.", mark: "Mark each entrance: " + parts.map(p => p.name + " at beat " + (p.entranceBeat + 1)).join("; ") + ". Then follow the rows separately.", explanation: answer + ". " + evidence + ". The written job and pattern matter more than volume.",
      distractors: choices.filter(c => c !== answer).slice(0, 2).map((label, i) => ({ label, misconception: i ? "merge-ensemble-rows" : "ignore-counted-rests", feedback: spec.focus === "role" && answer.includes(", ") ? (i ? "A rest does not remove a line from its written job. " : "Naming one matching player leaves out other matching rows. ") + label + " names only part of the group; the matching rows are " + answer + "." : spec.focus === "role" ? (i ? "That confuses a supporting or pulse pattern with the requested job. " : "That follows loudness rather than the written function. ") + label + " has the written job " + (parts.find(p => p.name === label)?.role ?? "of several combined parts") + "; compare its note pattern with the requested line." : spec.focus === "playing_at_beat" ? (i ? "That chooses a row whose marks do not include this moment. " : "That assumes every part strikes together. ") + "At beat 5 the marked rows are " + state.derived.playingAt[4]!.join(", ") + "; the entrances are " + parts.map(p => p.entranceBeat + 1).join(", ") + "." : (i ? "That follows a later cue instead of the starting count. " : "That skips silent beats before an entrance. ") + evidence + "." })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "ensemble_parts", family: "music_ensemble_collaboration", spec, segment, guided, fresh, demo, opening: demo.look, construct: "Count rests, trace separate parts and distinguish a musical job from loudness.", why: "A shared count lets different lines enter and rest independently.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "A player follows the other part instead of counting their own row. Does that support this choice?", claimHolds: false, reteach: "Count every silent space before " + guided.state.parts[0]!.name + " enters at beat " + (guided.state.parts[0]!.entranceBeat + 1) + ". Then trace that row without joining it to another part.", createPrompt: "Plan a cue and a playable repeating part. Point or tap; singing and recording are not required.", createLabels: ["Plan the first group", "Plan the second group"], reflectionStems: ["My entrance follows this count…", "My part supports the group by…"] });
}
