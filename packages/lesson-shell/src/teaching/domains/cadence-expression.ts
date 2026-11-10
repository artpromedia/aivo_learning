import { z } from "zod";
import { cadencePitchName } from "./cadence-theory.js";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const DYNAMIC_LADDER = ["pp", "p", "mp", "mf", "f", "ff"] as const;
export const EXPRESSION_SOURCES = {
  drum: { name: "Drum", family: "Percussion family", feature: "A stretched skin is struck." },
  shaker: { name: "Shaker", family: "Percussion family", feature: "Loose beads rattle inside a shell." },
  triangle: { name: "Triangle", family: "Percussion family", feature: "A metal frame rings when struck." },
  flute: { name: "Flute", family: "Woodwind family", feature: "Air crosses an opening; there is no reed." },
  clarinet: { name: "Clarinet", family: "Woodwind family", feature: "One reed vibrates against a mouthpiece." },
  violin: { name: "Violin", family: "String family", feature: "Four bowed strings sit on a small shoulder instrument." },
  viola: { name: "Viola", family: "String family", feature: "Four bowed strings include a low C string." },
  cello: { name: "Cello", family: "String family", feature: "A large bowed instrument rests on an endpin." },
  trumpet: { name: "Trumpet", family: "Brass family", feature: "Buzzing lips start the sound in a coiled metal tube." },
  voice: { name: "Voice", family: "Human voice", feature: "Vocal folds vibrate inside a singer." },
} as const;
const source = z.enum(["drum", "shaker", "triangle", "flute", "clarinet", "violin", "viola", "cello", "trumpet", "voice"]);
const dynamic = z.enum(DYNAMIC_LADDER);
const version = z.object({ dynamic, articulation: z.enum(["legato", "staccato", "accent", "tenuto"]), tempoBpm: z.number().int().min(30).max(200), source, ornament: z.enum(["none", "trill", "turn", "mordent"]), instruction: z.enum(["dolce", "maestoso", "cantabile", "largo", "andante", "allegro"]) }).strict();
const input = z.object({ highlight: z.boolean().optional(), phrase: z.string().min(1).max(150), notes: z.array(z.number().int().min(48).max(84)).min(1).max(128), versions: z.tuple([version, version]), arc: z.array(dynamic).min(3).max(6), members: z.array(source).min(1).max(12) }).strict();
const facts = z.object({ changed: z.array(z.string()), louder: z.string(), faster: z.string(), orderedDynamics: z.array(dynamic), motion: z.string(), shape: z.string(), articulation: z.string(), family: z.string(), instrument: z.string(), ensemble: z.string(), instruction: z.string(), ornament: z.string(), sourceFeatures: z.array(z.string()), soundingMidi: z.array(z.array(z.number())), pitchNames: z.record(z.string()), events: z.array(cadenceEventSchema) }).strict();
export const expressionStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => { if (!cadenceEqual(s.derived, deriveExpression(s))) ctx.addIssue({ code: "custom", message: "Expression facts must match engine" }); });
export type ExpressionState = z.infer<typeof expressionStateSchema>;
export const EXPRESSION_FOCUSES = ["what_changed", "louder", "dynamic_order", "dynamic_motion", "articulation_effect", "instrument_family", "instrument_name", "source_group", "ensemble_type", "tempo_meaning", "expression_term", "ornament_choice", "phrase_shape"] as const;
const instructions = { dolce: "Gently", maestoso: "Majestically", cantabile: "In a singing style", largo: "Broad and slow", andante: "At a walking pace", allegro: "Lively and fast" };
const articulations = { legato: "Join the notes", staccato: "Detach the notes", accent: "Emphasize the attack", tenuto: "Keep the full length" };
const ornaments = { none: "Unadorned melody", trill: "A trill", turn: "A turn", mordent: "A lower mordent" };
export function deriveExpression(s: z.infer<typeof input>): z.infer<typeof facts> {
  const [a, b] = s.versions, level = (d: typeof DYNAMIC_LADDER[number]) => DYNAMIC_LADDER.indexOf(d);
  const changed = (["dynamic", "articulation", "tempoBpm", "source", "ornament", "instruction"] as const).filter(k => a[k] !== b[k]);
  const delta = s.arc.slice(1).map((d, i) => level(d) - level(s.arc[i]!));
  const motion = delta.every(n => n === 0) ? "Hold one level" : delta.every(n => n >= 0) ? "Grow stronger" : delta.every(n => n <= 0) ? "Fade gently" : "Rise and fall";
  const peak = Math.max(...s.arc.map(level)), peakAt = s.arc.findIndex(d => level(d) === peak);
  const shape = delta.every(n => n === 0) ? "Sustain evenly" : peakAt === 0 ? "Ease the ending" : "Build to the middle";
  const soundingMidi = s.versions.map(v => v.ornament === "trill" ? [64, 65, 64, 65] : v.ornament === "turn" ? [65, 64, 62, 64] : v.ornament === "mordent" ? [64, 62, 64] : [...s.notes]);
  const events = s.versions.flatMap((v, j) => soundingMidi[j]!.map((midi, i) => {
    const decorated = v.ornament !== "none", step = decorated ? 1 / soundingMidi[j]!.length : 1;
    const arcIndex = Math.min(s.arc.length - 1, Math.floor(i * s.arc.length / soundingMidi[j]!.length));
    const velocity = (1 + level(j === 1 ? s.arc[arcIndex]! : v.dynamic)) / 6;
    return { atBeat: (j ? (a.ornament === "none" ? s.notes.length : 1) * 60 / a.tempoBpm + 1 : 0) + i * step * 60 / v.tempoBpm, beats: step * (v.articulation === "staccato" ? 0.45 : 1) * 60 / v.tempoBpm, midi, velocity: v.articulation === "accent" && i === 0 ? Math.min(1, velocity + 0.15) : velocity, label: `Version ${j === 0 ? "A" : "B"}, note ${i + 1}` };
  }));
  const families = s.members.map(m => EXPRESSION_SOURCES[m].family);
  const ensemble = s.members.every(m => m === "voice") ? s.members.length === 1 ? "Solo voice" : "Choir" : s.members.includes("voice") ? "Voices with instruments" : s.members.length === 1 ? "Solo instrument" : s.members.join(",") === "violin,violin,viola,cello" ? "String quartet" : families.includes("String family") && families.includes("Brass family") && families.includes("Woodwind family") ? "Orchestra" : families.every(f => f === "Percussion family") ? "Percussion ensemble" : families.includes("Percussion family") && !families.includes("String family") ? "Wind and percussion group" : families.every(f => f === "String family") ? "String ensemble" : "Mixed instrumental group";
  return { changed, faster: a.tempoBpm === b.tempoBpm ? "Equal beat speeds" : a.tempoBpm > b.tempoBpm ? "A has the faster pulse" : "B has the faster pulse", louder: level(a.dynamic) === level(b.dynamic) ? "Equal sound levels" : level(a.dynamic) > level(b.dynamic) ? "A asks for more sound" : "B asks for more sound", orderedDynamics: [...new Set(s.arc)].sort((x, y) => level(x) - level(y)), motion, shape, articulation: articulations[b.articulation], family: EXPRESSION_SOURCES[b.source].family, instrument: EXPRESSION_SOURCES[b.source].name, ensemble, instruction: instructions[b.instruction], ornament: ornaments[b.ornament], pitchNames: Object.fromEntries(soundingMidi.flat().map(m => [String(m), cadencePitchName(m, "C", "major")])), sourceFeatures: s.versions.map(v => EXPRESSION_SOURCES[v.source].feature), soundingMidi, events };
}
export function expressionAnswer(s: ExpressionState, ask: string): string {
  const d = deriveExpression(s);
  switch (ask) {
    case "what_changed": return "Change in " + d.changed.map(k => ({ dynamic: "sound level", tempoBpm: "beat speed", articulation: "note connection", source: "sound source", ornament: "decoration", instruction: "expressive instruction" })[k as "dynamic"]).join(" and ");
    case "louder": return d.louder;
    case "dynamic_order": return d.orderedDynamics.join(", ");
    case "dynamic_motion": return d.motion;
    case "phrase_shape": return d.shape;
    case "articulation_effect": return d.articulation;
    case "instrument_family": return d.family;
    case "instrument_name": return d.instrument;
    case "source_group": return s.members.every(m => m === "voice") ? "Voices alone" : s.members.includes("voice") ? "Voices with instruments" : "Instruments alone";
    case "ensemble_type": return d.ensemble;
    case "tempo_meaning": case "expression_term": return d.instruction;
    case "ornament_choice": return d.ornament;
    default: throw new Error("Unknown expression question");
  }
}
export const expressionClaim = (s: ExpressionState, c: { type: string; params: Record<string, string | number> }) => expressionAnswer(s, c.type) === c.params.answer;
export const expressionCreateValid = (s: ExpressionState) => expressionStateSchema.safeParse(s).success;
export const expressionModelSchema = cadenceModelSchemaForKind("expression_compare", { state: expressionStateSchema, asks: [...EXPRESSION_FOCUSES], focuses: [...EXPRESSION_FOCUSES], claims: [...EXPRESSION_FOCUSES], derive: deriveExpression, answer: expressionAnswer, claim: expressionClaim, createValid: expressionCreateValid });
export const EXPRESSION_SCENES: Record<string, { title: string; focus: string }> = {
  "4": {
    "title": "Describe music using elements and vocabulary",
    "focus": "what_changed"
  },
  "6": {
    "title": "Interpret expressive intent in a piece",
    "focus": "what_changed"
  },
  "legato-staccato-movement": {
    "title": "Show connected and detached sound",
    "focus": "articulation_effect"
  },
  "make-crescendo-decrescendo": {
    "title": "Control a gradual sound swell",
    "focus": "dynamic_motion"
  },
  "use-forte-piano": {
    "title": "Connect sound levels to f and p",
    "focus": "louder"
  },
  "voices-or-instruments": {
    "title": "Group recordings by who or what makes the sound",
    "focus": "source_group"
  },
  "pace-long-climaxes": {
    "title": "Plan a whole work expressive arc",
    "focus": "phrase_shape"
  },
  "style-ornamentation": {
    "title": "Choose an ornament with evidence from a repertory",
    "focus": "ornament_choice"
  },
  "justify-interpretation": {
    "title": "Defend a personal interpretation with score details",
    "focus": "what_changed"
  },
  "annotated-expressive-plan": {
    "title": "Turn a complete interpretive plan into performance",
    "focus": "what_changed"
  },
  "four-dynamic-levels": {
    "title": "Control four relative loudness levels",
    "focus": "dynamic_order"
  },
  "hear-instrument-families": {
    "title": "Sort familiar orchestral sound sources",
    "focus": "instrument_family"
  },
  "match-mood-choices": {
    "title": "Make an expressive tempo and dynamic choice",
    "focus": "what_changed"
  },
  "perform-articulations": {
    "title": "Control connected and separated notes",
    "focus": "articulation_effect"
  },
  "compare-two-versions": {
    "title": "Compare two ways to perform a song",
    "focus": "what_changed"
  },
  "name-orchestral-instruments": {
    "title": "Recognize four orchestral timbres",
    "focus": "instrument_name"
  },
  "order-dynamic-marks": {
    "title": "Arrange the full dynamic ladder",
    "focus": "dynamic_order"
  },
  "shape-a-phrase": {
    "title": "Give a phrase a musical high point",
    "focus": "phrase_shape"
  },
  "compare-interpretations": {
    "title": "Locate expressive differences between recordings",
    "focus": "what_changed"
  },
  "italian-tempo-terms": {
    "title": "Relate four tempo words to musical motion",
    "focus": "tempo_meaning"
  },
  "perform-accents": {
    "title": "Emphasize a note without moving its beat",
    "focus": "articulation_effect"
  },
  "identify-ensemble-types": {
    "title": "Recognize characteristic ensemble combinations",
    "focus": "ensemble_type"
  },
  "plan-dynamic-map": {
    "title": "Make an expressive loudness plan",
    "focus": "dynamic_motion"
  },
  "taper-phrase-endings": {
    "title": "Give phrases a clear arrival and release",
    "focus": "phrase_shape"
  },
  "apply-articulation-marks": {
    "title": "Realize four kinds of attack and connection",
    "focus": "articulation_effect"
  },
  "sight-read-with-markings": {
    "title": "Coordinate pitches and expression on a first pass",
    "focus": "what_changed"
  },
  "show-expression-terms": {
    "title": "Translate expressive instructions into sound",
    "focus": "expression_term"
  },
  "design-an-interpretation": {
    "title": "Plan and justify a reading of a score",
    "focus": "what_changed"
  },
  "same-melody-two-styles": {
    "title": "Give one tune two repertory based treatments",
    "focus": "what_changed"
  },
  "compare-performances": {
    "title": "Defend a choice between two recorded interpretations",
    "focus": "what_changed"
  },
  "match-dynamic-cards": {
    "title": "Separate loudness from speed",
    "focus": "what_changed"
  },
  "play-to-dynamic-cues": {
    "title": "Control two sound levels",
    "focus": "louder"
  },
  "point-to-instrument": {
    "title": "Recognize a classroom sound source",
    "focus": "instrument_name"
  },
  "show-dynamic-changes": {
    "title": "Follow a changing sound level",
    "focus": "dynamic_motion"
  },
  "fast_slow": {
    "title": "Tell when music is fast, slow, loud, or soft",
    "focus": "what_changed"
  }
};

export const EXPRESSION_SCENARIOS = Object.keys(EXPRESSION_SCENES);

function expressionFeedback(s: ExpressionState, focus: string, label: string): string {
  const [a, b] = s.versions, d = s.derived;
  if (focus === "what_changed") {
    if (label.includes("beat speed") && a.tempoBpm === b.tempoBpm) return "That treats the beat speeds as different. Both A and B have " + a.tempoBpm + " beats per minute; check their other instructions.";
    if (label.includes("note connection") && a.articulation === b.articulation) return "That changes how the notes connect, but both A and B are marked " + a.articulation + ". Compare the markings that actually differ.";
    if (!label.includes("beat speed") && a.tempoBpm !== b.tempoBpm) return "That notices a sound level cue but misses speed. A has " + a.tempoBpm + " beats per minute and B has " + b.tempoBpm + ". Check both changed instructions.";
    return "That follows the speed cue but omits another change. A uses " + a.dynamic + " and " + a.articulation + "; B uses " + b.dynamic + " and " + b.articulation + ".";
  }
  if (focus === "louder") return label.startsWith("Equal") ? "At " + a.tempoBpm + " beats per minute, equal sound still needs the same dynamic level. A has " + a.dynamic + " while B has " + b.dynamic + "; compare their places on the ladder." : "At " + a.tempoBpm + " beats per minute, that reverses the version or treats speed as loudness. A is marked " + a.dynamic + " and B is marked " + b.dynamic + ". The softer mark cannot ask for more sound.";
  if (focus === "dynamic_order") {
    const chosen = label.split(", "), i = chosen.findIndex((v, n) => v !== d.orderedDynamics[n]);
    return chosen[0] === d.orderedDynamics.at(-1) ? "That starts at the strongest end. Among " + s.arc.join(", ") + ", " + chosen[0] + " belongs after " + d.orderedDynamics[0] + " when reading from soft to strong." : "That swaps neighbouring ranks. At position " + (i + 1) + ", " + d.orderedDynamics[i] + " comes before " + chosen[i] + " in the set " + s.arc.join(", ") + ".";
  }
  if (focus === "dynamic_motion" || focus === "phrase_shape") {
    if (label.includes("Hold") || label.includes("Sustain")) return "One level would repeat the same mark. This phrase goes through " + s.arc.join(", ") + ", so its levels are not all equal.";
    if (label.includes("middle")) return "A middle peak needs its strongest mark inside the phrase. Here " + s.arc.join(", ") + " puts the strongest mark at the opening.";
    return "That follows the opposite direction or invents a change. The phrase starts at " + s.arc[0] + " and finishes at " + s.arc.at(-1) + "; trace each intervening mark " + s.arc.join(", ") + ".";
  }
  if (focus === "instrument_name") {
    const wrong = Object.values(EXPRESSION_SOURCES).find(v => v.name === label)!;
    return label + ": " + wrong.feature + " But B's clue is different: " + d.sourceFeatures[1];
  }
  if (focus === "instrument_family") {
    const cue = label === "String family" ? "Strings need a vibrating string." : label === "Brass family" ? "Brass needs buzzing lips." : label === "Human voice" ? "A voice uses vocal folds." : label === "Woodwind family" ? "Woodwinds use an air column." : "Percussion is struck, shaken or scraped.";
    return cue + " B's evidence is: " + d.sourceFeatures[1];
  }
  if (focus === "articulation_effect") {
    const cue = label === articulations.staccato ? "Short gaps would separate the sounds." : label === articulations.legato ? "Joining needs connected releases between notes." : label === articulations.accent ? "A stress mark changes the attack, not just the sounding length." : "Full length alone does not specify how successive notes connect.";
    return cue + " B is marked " + b.articulation + " at " + b.tempoBpm + " beats per minute; follow that specific instruction.";
  }
  if (focus === "source_group" || focus === "ensemble_type") {
    const cue = label === "Voices alone" ? "That leaves out the instruments." : label === "Instruments alone" ? "That leaves out the singers." : label === "Voices with instruments" ? "That invents a type of performer missing here." : label === "String quartet" ? "That requires exactly four string players." : label === "Orchestra" ? "A full orchestra combines strings with winds, brass and percussion." : "That requires wind and percussion parts.";
    return cue + " The actual members are " + s.members.map(m => EXPRESSION_SOURCES[m].name).join(", ") + ".";
  }
  if (focus === "ornament_choice") {
    const expected = label === ornaments.trill ? "A trill alternates E and F several times." : label === ornaments.turn ? "A turn starts above E, then passes through E and D before returning." : "A lower mordent goes E, D, E.";
    return expected + " B instead plays " + d.soundingMidi[1]!.map(m => d.pitchNames[String(m)]).join(", ") + ". Compare the whole note order.";
  }
  const wrongWord = Object.keys(instructions).find(k => instructions[k as keyof typeof instructions] === label)!;
  return "That is the meaning of " + wrongWord + ", not B's printed " + b.instruction + ". B has " + b.tempoBpm + " beats per minute and the mark " + b.dynamic + "; keep speed, character and loudness separate.";
}

export function generateExpressionModel(spec: CadenceSpec, segment: string) {
  const scene = EXPRESSION_SCENES[spec.scenario];
  if (!scene || !(EXPRESSION_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown expression binding");
  const example = (n: number): CadenceExample<ExpressionState> & { look: string; mark: string } => {
    const v: z.infer<typeof version> = { dynamic: "mp", articulation: "legato", tempoBpm: 80, source: "flute", ornament: "none", instruction: "dolce" };
    const draft: z.infer<typeof input> = { phrase: scene.title, notes: Array.from({ length: spec.gradeBand === "912" ? 32 : spec.gradeBand === "68" ? 8 : 4 }, (_, i) => [60, 62, 64, 60][i % 4]!), versions: [{ ...v }, { ...v }], arc: ["mp", "mp", "mp", "mp"], members: ["flute"] };
    const [a, b] = draft.versions, focus = spec.focus;
    let choices: string[] = [], prompt = "", instruction = "";
    if (focus === "what_changed") {
      const complex = /compare-performances|compare-interpretations|same-melody-two-styles|design-an-interpretation|annotated-expressive-plan/.test(spec.scenario);
      if (n === 0) { b.dynamic = "f"; if (complex) b.tempoBpm = 120; }
      if (n === 1) { b.tempoBpm = 120; if (complex) b.articulation = "staccato"; }
      if (n === 2) b.articulation = "staccato";
      choices = ["Change in sound level", "Change in beat speed", "Change in note connection", "Change in sound level and beat speed", "Change in beat speed and note connection"];
      prompt = "Compare the same notes in A and B. Which feature or pair of features changes?";
      instruction = "Keep the note order fixed while checking each performance instruction.";
    } else if (focus === "louder") {
      a.dynamic = (["f", "p", "mp"] as const)[n]!; b.dynamic = (["p", "f", "mp"] as const)[n]!;
      choices = ["A asks for more sound", "B asks for more sound", "Equal sound levels"];
      prompt = "Which version asks for more sound, or are their markings equal?";
      instruction = "Place both marks on the soft to strong ladder; ignore beat speed.";
    } else if (focus === "dynamic_order") {
      draft.arc = ([["mf", "pp", "p", "f"], ["f", "mp", "mf", "p"], ["ff", "p", "f", "mf"]] as const)[n]!.slice();
      const sorted = [...draft.arc].sort((x, y) => DYNAMIC_LADDER.indexOf(x) - DYNAMIC_LADDER.indexOf(y));
      choices = [sorted.join(", "), [...sorted].reverse().join(", "), [sorted[1], sorted[0], ...sorted.slice(2)].join(", ")];
      prompt = "Arrange just the displayed marks from softest to strongest.";
      instruction = "Use relative sound levels, not the order in which the cards were laid down.";
    } else if (focus === "dynamic_motion" || focus === "phrase_shape") {
      draft.arc = (focus === "dynamic_motion" ? [["pp", "p", "mf", "f"], ["f", "mf", "p", "pp"], ["mp", "mp", "mp", "mp"]] : [["f", "mf", "mp", "p"], ["p", "mf", "f", "mp"], ["mf", "mf", "mf", "mf"]])[n] as typeof draft.arc;
      choices = focus === "dynamic_motion" ? ["Grow stronger", "Fade gently", "Hold one level"] : ["Ease the ending", "Build to the middle", "Sustain evenly"];
      prompt = "Trace the sound level across the whole phrase. Which plan matches its shape?";
      instruction = "Keep the beat spacing and every final note length; trace only the sound level arc.";
    } else if (focus === "articulation_effect") {
      b.articulation = (["legato", "staccato", "tenuto"] as const)[n]!; if (spec.scenario === "perform-accents" && n === 0) b.articulation = "accent"; if (spec.scenario === "apply-articulation-marks" && n === 2) a.articulation = "accent";
      choices = Object.values(articulations); prompt = "What does the articulation marking on B ask the player to do?";
      instruction = "Compare sounding length with the full beat space; a short release is not a slower beat.";
    } else if (focus === "instrument_family" || focus === "instrument_name") {
      b.source = (focus === "instrument_name" && spec.scenario === "point-to-instrument" ? ["drum", "shaker", "triangle"] : ["flute", "violin", "trumpet"])[n] as typeof b.source;
      choices = focus === "instrument_name" ? Object.values(EXPRESSION_SOURCES).map(s => s.name) : [...new Set(Object.values(EXPRESSION_SOURCES).map(s => s.family))];
      prompt = focus === "instrument_name" ? "Which instrument matches the construction and action described for B?" : "Which sound family matches how B produces its tone?";
      instruction = "Trace the vibrating material and the action that starts it, rather than loudness.";
    } else if (focus === "source_group" || focus === "ensemble_type") {
      draft.members = (focus === "source_group" ? [["voice"], ["flute", "drum"], ["voice", "violin"]] : [["violin", "violin", "viola", "cello"], ["flute", "clarinet", "trumpet", "drum"], ["violin", "cello", "flute", "trumpet", "drum"]])[n] as typeof draft.members;
      choices = focus === "source_group" ? ["Voices alone", "Instruments alone", "Voices with instruments"] : ["String quartet", "Wind and percussion group", "Orchestra"];
      prompt = "Read every member in the group. Which description fits the complete group?";
      instruction = "Classify the complete membership, not only its loudest member.";
    } else if (focus === "ornament_choice") {
      b.ornament = (["mordent", "turn", "trill"] as const)[n]!;
      choices = ["A lower mordent", "A turn", "A trill"];
      prompt = "B decorates a held E with its neighbours. Which ornament matches the note order?";
      instruction = "In this C major example, F is above E and D is below it; trace their order.";
    } else {
      b.instruction = (focus === "tempo_meaning" ? ["largo", "andante", "allegro"] : ["dolce", "maestoso", "cantabile"])[n] as typeof b.instruction;
      if (focus === "tempo_meaning") b.tempoBpm = [40, 80, 140][n]!;
      choices = (focus === "tempo_meaning" ? ["largo", "andante", "allegro"] : ["dolce", "maestoso", "cantabile"]).map(k => instructions[k as keyof typeof instructions]);
      prompt = "What does the expressive word printed on B ask for in this phrase?";
      instruction = "Connect the printed word with a musical action; not every expression word concerns loudness.";
    }
    if (!["dynamic_order", "dynamic_motion", "phrase_shape"].includes(focus)) draft.arc = Array(4).fill(b.dynamic);
    b.dynamic = draft.arc[0]!;
    if (focus === "ornament_choice") draft.notes = [64];
    const state = { ...draft, derived: deriveExpression(draft) }, answer = expressionAnswer(state, focus);
    const evidence = focus === "instrument_name" || focus === "instrument_family" ? state.derived.sourceFeatures[1]! : focus === "ensemble_type" || focus === "source_group" ? draft.members.map(m => EXPRESSION_SOURCES[m].name).join(", ") + "." : focus === "ornament_choice" ? "B plays " + state.derived.soundingMidi[1]!.map(m => state.derived.pitchNames[String(m)]).join(", ") + "." : "A has " + a.dynamic + " at " + a.tempoBpm + " beats per minute; B has " + b.dynamic + " at " + b.tempoBpm + " beats per minute, marked " + b.articulation + " and " + b.instruction + ".";
    const explanation = answer + ". " + (["dynamic_motion", "dynamic_order", "phrase_shape"].includes(focus) ? "The marks are " + draft.arc.join(", ") + ". " : "") + evidence;
    return { state, answer, prompt, hints: [instruction], explanation, look: (draft.notes.length === 1 ? "Inspect this separate held E. " : "Inspect this separate phrase of " + draft.notes.length + " notes. ") + evidence, mark: instruction,
      distractors: choices.filter(label => label !== answer).slice(0, 2).map((label, i) => ({ label, misconception: i ? "ignore-complete-pattern" : "confuse-musical-dimensions", feedback: expressionFeedback(state, focus, label) })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "expression_compare", family: "music_timbre_expression", spec, segment, demo, guided, fresh, construct: spec.gradeBand === "prek2" ? "A sound can be soft or strong, fast or slow, joined or short." : "Sound level, speed, sound source and note connection are different musical choices.", opening: demo.look, why: spec.scenario === "apply-articulation-marks" ? "An accent stresses the attack, while tenuto keeps the full length. Neither moves the beat." : "Changing one instruction does not automatically change the others.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "Someone chooses “" + guided.distractors[0]!.label + "” for this phrase. Does the evidence support that choice?", claimHolds: false, reteach: guided.hints[0] + " " + guided.explanation, createPrompt: "Choose a phrase plan. Point to or direct one expressive change while keeping the other instructions. No recording is needed.", createLabels: ["Shape the first phrase", "Shape the second phrase"], reflectionStems: ["I changed this instruction because…", "I kept this musical feature steady…"] });
}
