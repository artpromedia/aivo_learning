import { z } from "zod";
import { cadencePitchName } from "./cadence-theory.js";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const LISTENING_FOCUSES = ["when_change", "what_changes", "layers_at", "order", "texture"] as const;
export const LISTENING_FEATURES = { instrument_enters: "A sound source joins", instrument_leaves: "A sound source stops", dynamic_change: "The sound level changes", tempo_change: "The beat speed changes", new_section: "A different section begins", texture_change: "The relationship of lines changes", pitch_change: "The pitches change", rhythm_change: "The rhythm changes", theme_transfer: "The theme changes carrier", repeat: "The patterns match" } as const;
const line = z.object({ name: z.string().min(1).max(40), role: z.enum(["melody", "support", "pulse"]), notes: z.array(z.number().int().min(36).max(96)).min(2).max(8), beats: z.array(z.number().min(0.25).max(4)).min(2).max(8) }).strict();
const point = z.object({ atSec: z.number().int().min(0).max(180), feature: z.enum(["instrument_enters", "instrument_leaves", "dynamic_change", "tempo_change", "new_section", "texture_change", "pitch_change", "rhythm_change", "theme_transfer", "repeat"]), detail: z.string().min(1).max(180), source: z.string().min(1).max(40), theme: z.string().min(1).max(50), dynamic: z.enum(["p", "mf", "f"]), tempoBpm: z.number().int().min(40).max(160), lines: z.array(line).min(1).max(5) }).strict();
const input = z.object({ highlight: z.boolean().optional(), title: z.string().min(1).max(150), durationSec: z.number().int().min(10).max(180), events: z.array(point).min(3).max(8), queryIndex: z.number().int().min(1).max(7) }).strict();
const facts = z.object({ ordered: z.array(point), noteNames: z.array(z.array(z.array(z.string()))), firstChangeAt: z.number().nullable(), layersAt: z.array(z.object({ atSec: z.number(), layers: z.number() }).strict()), densestAt: z.number(), sectionCount: z.number(), texture: z.string(), order: z.string(), events: z.array(cadenceEventSchema) }).strict();
export const listeningStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (!s.events[s.queryIndex] || s.events.some(e => e.atSec >= s.durationSec || e.lines.some(l => l.notes.length !== l.beats.length)) || new Set(s.events.map(e => e.atSec)).size !== s.events.length || s.events[0]!.atSec !== 0) ctx.addIssue({ code: "custom", message: "Listening map points must fit an unambiguous timeline" });
  try { if (!cadenceEqual(s.derived, deriveListening(s))) ctx.addIssue({ code: "custom", message: "Listening facts must match engine" }); } catch { ctx.addIssue({ code: "custom", message: "Invalid map" }); }
});
export type ListeningState = z.infer<typeof listeningStateSchema>;
export function deriveListening(s: z.infer<typeof input>): z.infer<typeof facts> {
  const ordered = [...s.events].sort((a, b) => a.atSec - b.atSec), selected = ordered[s.queryIndex];
  if (!selected) throw new Error("Missing listening point");
  const layersAt = ordered.map(e => ({ atSec: e.atSec, layers: e.lines.length }));
  const max = Math.max(...layersAt.map(e => e.layers));
  const melodies = selected.lines.filter(l => l.role === "melody");
  const independent = new Set(melodies.map(l => JSON.stringify([l.notes.map(n => n - l.notes[0]!), l.beats]))).size > 1;
  const texture = selected.lines.length === 1 || melodies.length === selected.lines.length && !independent ? "One musical line" : melodies.length > 1 ? "Independent melodies" : "Melody with accompaniment";
  return { ordered, noteNames: ordered.map(e => e.lines.map(l => l.notes.map(m => cadencePitchName(m, "C", "major")))), firstChangeAt: ordered.find((e, i) => i > 0 && e.feature !== "repeat")?.atSec ?? null, layersAt, densestAt: layersAt.find(e => e.layers === max)!.atSec, sectionCount: 1 + ordered.slice(1).filter(e => e.feature === "new_section").length, texture, order: ordered.map(e => e.source).join(", "), events: ordered.map(e => ({ atBeat: e.atSec, beats: 0.5, label: e.detail.slice(0, 80) })) };
}
export function listeningAnswer(s: ListeningState, ask: string): string {
  const d = deriveListening(s), e = d.ordered[s.queryIndex]!;
  switch (ask) {
    case "when_change": return "At " + e.atSec + " seconds";
    case "what_changes": return LISTENING_FEATURES[e.feature];
    case "layers_at": return e.lines.length + " sound layers";
    case "order": return d.order;
    case "texture": return d.texture;
    default: throw new Error("Unknown listening question");
  }
}
export const listeningClaim = (s: ListeningState, c: { type: string; params: Record<string, string | number> }) => listeningAnswer(s, c.type) === c.params.answer;
export const listeningCreateValid = (s: ListeningState) => listeningStateSchema.safeParse(s).success;
export const listeningModelSchema = cadenceModelSchemaForKind("listening_map", { state: listeningStateSchema, asks: [...LISTENING_FOCUSES], focuses: [...LISTENING_FOCUSES], claims: [...LISTENING_FOCUSES], derive: deriveListening, answer: listeningAnswer, claim: listeningClaim, createValid: listeningCreateValid });
export const LISTENING_SCENES: Record<string, { title: string; focus: string }> = {
  "describe-with-cards": {
    "title": "Build a short musical description",
    "focus": "what_changes"
  },
  "analyze-media-scoring": {
    "title": "Explain what a music cue changes about a scene",
    "focus": "when_change"
  },
  "follow-full-score": {
    "title": "Track a moving theme through a full score",
    "focus": "order"
  },
  "describe-musical-changes": {
    "title": "Track a piece from start to finish",
    "focus": "order"
  },
  "follow-listening-map": {
    "title": "Navigate a longer work by its themes",
    "focus": "when_change"
  },
  "explain-mood-choices": {
    "title": "Support a musical mood interpretation",
    "focus": "what_changes"
  },
  "identify-textures": {
    "title": "Hear how musical lines share the space",
    "focus": "texture"
  },
  "analyze-song-production": {
    "title": "Map how a recording builds a section",
    "focus": "layers_at"
  },
  "move-to-changes": {
    "title": "Respond when a musical feature changes",
    "focus": "what_changes"
  },
  "same-or-different": {
    "title": "Compare two sound patterns",
    "focus": "what_changes"
  },
  "sequence-sound-cards": {
    "title": "Keep track of sound order",
    "focus": "order"
  },
  "create-perform-respond": {
    "title": "Analyze musical choices",
    "focus": "what_changes"
  },
  "identify-concepts": {
    "title": "Identify beat and pitch in different music",
    "focus": "what_changes"
  },
  "describe-concept-purpose": {
    "title": "Describe how music concepts support a purpose",
    "focus": "what_changes"
  }
};
export const LISTENING_SCENARIOS = Object.keys(LISTENING_SCENES);

function listeningFeedback(s: ListeningState, focus: string, label: string, i: number): string {
  const points = s.derived.ordered, a = points[0]!, b = points[s.queryIndex]!;
  if (focus === "when_change") return label.includes("0 seconds") ? "That is the opening, not the second map point. The next point is at " + b.atSec + " seconds: " + b.detail : "That follows the later point. At " + b.atSec + " seconds, the map already shows: " + b.detail;
  if (focus === "order") return i === 0 ? "That reads the map backwards. " + points.at(-1)!.source + " is last, at " + points.at(-1)!.atSec + " seconds; the opening source is " + a.source + "." : "That exchanges the first two entries. " + a.source + " starts at 0 seconds; " + b.source + " follows at " + b.atSec + " seconds.";
  if (focus === "layers_at") return i === 0 ? "That counts only the lead. At " + b.atSec + " seconds the named parts are " + b.lines.map(l => l.name).join(", ") + "; every simultaneous part counts." : "That borrows a count from another moment or misses a part. At " + b.atSec + " seconds, count " + b.lines.map(l => l.name).join(", ") + " one by one.";
  if (focus === "texture") {
    if (label === "One musical line") return "That treats every part as a doubling. At " + b.atSec + " seconds, compare the distinct note patterns for " + b.lines.map(l => l.name).join(" and ") + ".";
    if (label === "Independent melodies") return "That promotes a supporting or absent part into a second tune. At " + b.atSec + " seconds the map shows " + b.lines.length + " named parts; inspect which pattern moves.";
    return "Accompaniment needs a supporting pattern beside a tune. At " + b.atSec + " seconds, trace each of " + b.lines.map(l => l.name).join(" and ") + " separately.";
  }
  if (label === LISTENING_FEATURES.instrument_enters) return "A new source would add a named part. At " + b.atSec + " seconds the continuing parts are " + b.lines.map(l => l.name).join(", ") + "; compare them with the opening.";
  if (label === LISTENING_FEATURES.instrument_leaves) return "A stopping source would remove a part. The parts at " + b.atSec + " seconds are " + b.lines.map(l => l.name).join(", ") + ". The map does not show that loss.";
  if (label === LISTENING_FEATURES.dynamic_change) return "That mistakes another cue for loudness. The opening has " + a.dynamic + " and the next point has " + b.dynamic + "; inspect beat spacing and pitch order separately.";
  return "That follows the wrong musical dimension. The opening is at " + a.tempoBpm + " beats per minute; at " + b.atSec + " seconds the map says: " + b.detail;
}

export function generateListeningModel(spec: CadenceSpec, segment: string) {
  const scene = LISTENING_SCENES[spec.scenario];
  if (!scene || !(LISTENING_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown listening binding");
  const example = (n: number): CadenceExample<ListeningState> & { look: string; mark: string } => {
    const names = (/same-or-different|identify-concepts/.test(spec.scenario) ? [["Flute", "Violin", "Bell"], ["Violin", "Bell", "Flute"], ["Bell", "Flute", "Violin"]] : [["Drum", "Flute", "Bell"], ["Bell", "Drum", "Flute"], ["Flute", "Bell", "Drum"]])[n]!;
    const makeLine = (name: string, i: number): z.infer<typeof line> => ({ name, role: i === 0 ? "melody" : "support", notes: name === "Drum" ? [60, 60, 60] : i % 2 ? [67, 65, 64] : [60, 62, 64], beats: [1, 1, 2] });
    const points: z.infer<typeof point>[] = names.map((name, i) => ({ atSec: i * (n + 3), source: name, feature: i ? "instrument_enters" : "repeat", detail: i ? name + " joins the opening tune." : name + " begins the opening tune.", theme: "Opening tune", dynamic: "mf", tempoBpm: 80, lines: names.slice(0, i + 1).map(makeLine) }));
    const selected = points[1]!, focus = spec.focus;
    if (focus === "what_changes") {
      const pattern = /same-or-different|identify-concepts/.test(spec.scenario);
      selected.feature = (pattern ? ["pitch_change", "rhythm_change", "repeat"] : ["tempo_change", "dynamic_change", "instrument_enters"])[n] as typeof selected.feature;
      if (selected.feature === "tempo_change") { selected.tempoBpm = 120; selected.lines = [...points[0]!.lines]; selected.detail = "The same tune and sound level continue with closer beat spacing."; }
      if (selected.feature === "dynamic_change") { selected.dynamic = "f"; selected.lines = [...points[0]!.lines]; selected.detail = "The same tune and beat spacing continue with a stronger sound level."; }
      if (selected.feature === "pitch_change") { selected.lines = [{ ...points[0]!.lines[0]!, notes: [60, 64, 67] }]; selected.detail = "The beat lengths stay fixed while the tune follows different heights."; }
      if (selected.feature === "rhythm_change") { selected.lines = [{ ...points[0]!.lines[0]!, beats: [2, 1, 1] }]; selected.detail = "The pitch order stays fixed while the first note lasts longer."; }
      if (selected.feature === "repeat") { selected.lines = [...points[0]!.lines]; selected.detail = "The pitch order and all three note lengths return unchanged."; }
    }
    if (focus === "what_changes" && selected.feature !== "instrument_enters") selected.source = points[0]!.source;
    if (focus === "texture") {
      selected.feature = "texture_change";
      selected.lines = Array.from({ length: n === 0 ? 1 : 2 }, (_, i) => makeLine(i ? "Line B" : "Line A", i));
      if (n === 2) selected.lines[1]!.role = "melody";
      if (n === 1) selected.lines[1]!.notes = [55, 55, 55];
      selected.detail = "Read the shown note patterns separately at this point.";
    }
    if (focus === "layers_at") selected.lines = Array.from({ length: n + 2 }, (_, i) => makeLine(["Hook", "Bass", "Pulse", "Bell"][i]!, i));
    if (spec.scenario === "follow-full-score") points.forEach((p, i) => { p.source = ["Violin", "Clarinet", "Cello"][(i + n) % 3]!; p.detail = "The opening theme is now carried by the " + p.source.toLowerCase() + "."; p.lines = [makeLine(p.source, 0)]; p.feature = i ? "theme_transfer" : "repeat"; });
    if (spec.scenario === "analyze-media-scoring") { selected.feature = "new_section"; selected.theme = "Tense scene cue"; selected.source = "Low strings"; selected.lines = [{ ...makeLine("Low strings", 0), notes: [48, 48, 47] }]; selected.detail = "The quiet opening gives way to repeated low notes as the picture changes."; }
    if (focus === "layers_at") selected.detail = "The named parts here are " + selected.lines.map(l => l.name).join(", ") + ".";
    if (spec.scenario !== "follow-full-score") { points[2]!.lines = [...selected.lines, makeLine(points[2]!.source, selected.lines.length)]; points[2]!.detail = points[2]!.source + " joins the continuing parts."; }
    const orderNames = points.map(p => p.source);
    const draft = { title: scene.title, durationSec: 24, events: points, queryIndex: 1 }, state = { ...draft, derived: deriveListening(draft) }, answer = listeningAnswer(state, focus);
    const choices = focus === "when_change" ? points.map(p => "At " + p.atSec + " seconds") : focus === "layers_at" ? [1, 2, 3, 4, 5].map(i => i + " sound layers") : focus === "texture" ? ["One musical line", "Melody with accompaniment", "Independent melodies"] : focus === "order" ? [orderNames.join(", "), [...orderNames].reverse().join(", "), [orderNames[1], orderNames[0], orderNames[2]].join(", ")] : Object.values(LISTENING_FEATURES);
    if (focus === "order") choices.splice(0, 1, state.derived.order);
    const prompt = focus === "when_change" ? "At what time does the second map point appear?" : focus === "order" ? "Follow the map from left to right. In what order do the named sound sources take their turns?" : focus === "layers_at" ? "At the second map point, how many named parts sound together?" : focus === "texture" ? "At the second map point, how do the musical lines share the space?" : "Compare the opening with the second map point. Which feature changes, or do the patterns match?";
    const evidence = selected.atSec + " seconds: " + selected.detail;
    const hint = focus === "layers_at" ? "Count named parts at the same moment, not how loud they are." : focus === "texture" ? "Trace each tune separately; a supporting part is not another melody." : focus === "order" ? "Keep the first sound in place and follow every later entry in time." : "Compare the positions, beat spacing, sound levels and named parts; each is a different clue.";
    return { state, answer, prompt, hints: [hint], look: "This separate map lasts 24 seconds and has three marked points.", mark: "Trace " + points.map(p => p.atSec).join(", ") + " seconds from left to right.", explanation: answer + ". " + evidence,
      distractors: choices.filter(c => c !== answer).slice(0, 2).map((label, i) => ({ label, misconception: i ? "merge-independent-cues" : "follow-wrong-map-position", feedback: listeningFeedback(state, focus, label, i) })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "listening_map", family: "music_aural_listening", spec, segment, guided, fresh, demo, opening: demo.look, construct: spec.gradeBand === "prek2" ? "We can point to changes on a music map." : "A visible map lets us trace musical changes without needing to hear a recording.", why: "Time, loudness, speed and the number of parts are separate clues.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "Someone chooses “" + guided.distractors[0]!.label + "” for this map. Does the visible evidence support that choice?", claimHolds: false, reteach: guided.hints[0] + " " + guided.explanation, createPrompt: "Choose a visible map and plan one new entry or change. A drawing, pointing or written plan is enough; no audio is required.", createLabels: ["Extend the first map", "Extend the second map"], reflectionStems: ["My map shows a change when…", "I can tell this from the visible clue…"] });
}
