import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const RHYTHM_GLYPHS = { quarter: "♩", eighth: "♪", pair: "♫", rest: "𝄽", tie: "⌒" } as const;
export const RHYTHM_VALUES = [1, 2, 3, 4, 6, 8, 12, 16] as const;
export const RHYTHM_NAMES: Readonly<Record<number, string>> = { 1: "Sixteenth note", 2: "Eighth note", 3: "Dotted eighth note", 4: "Quarter note", 6: "Dotted quarter note", 8: "Half note", 12: "Dotted half note", 16: "Whole note" };
export const RHYTHM_FOCUSES = ["missing_value", "beats_in_note", "complete_bar", "starts_on_count", "beats_per_bar"] as const;
export const RHYTHM_SCENARIOS = ["simple-march", "rocking-song", "compound-jig", "tied-syncopation", "dotted-step", "sixteenth-run"] as const;
const value = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(8), z.literal(12), z.literal(16)]);
const rhythmInput = z.object({ meter: z.object({ top: z.number().int().min(2).max(12), bottom: z.union([z.literal(2), z.literal(4), z.literal(8), z.literal(16)]) }).strict(), notes: z.array(z.object({ value, rest: z.boolean(), tieToNext: z.boolean().optional() }).strict()).min(1).max(32) }).strict();
const facts = z.object({ unitsPerBar: z.number(), beatUnits: z.number(), noteUnits: z.array(z.number()), barTotals: z.array(z.number()), complete: z.boolean(), remainingUnits: z.number(), counts: z.array(z.string()), events: z.array(cadenceEventSchema) }).strict();
export const rhythmStateSchema = rhythmInput.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.notes.some((n, i) => n.tieToNext && (n.rest || !s.notes[i + 1] || s.notes[i + 1]!.rest))) ctx.addIssue({ code: "custom", message: "A tie needs two sounding notes" });
});
export type RhythmState = z.infer<typeof rhythmStateSchema>;
export function deriveRhythm(s: z.infer<typeof rhythmInput>): RhythmState["derived"] {
  const compound = [6, 9, 12].includes(s.meter.top) && s.meter.bottom === 8;
  const unitsPerBar = s.meter.top * 16 / s.meter.bottom, beatUnits = compound ? 6 : 16 / s.meter.bottom;
  const noteUnits = s.notes.map(n => n.value), total = noteUnits.reduce((a, b) => a + b, 0);
  const barTotals = Array.from({ length: Math.ceil(total / unitsPerBar) }, (_, i) => Math.min(unitsPerBar, total - i * unitsPerBar));
  let onset = 0;
  const counts = s.notes.map(n => {
    const position = onset % unitsPerBar, beat = Math.floor(position / beatUnits) + 1, fraction = position % beatUnits / beatUnits;
    const suffix = fraction === 0 ? "" : compound ? ["", "-ta", "-la", "-la-ta", "-li", "-li-ta"][Math.round(fraction * 6)]! : fraction === 0.25 ? "-e" : fraction === 0.5 ? "-&" : fraction === 0.75 ? "-a" : `+${fraction}`;
    onset += n.value; return `${beat}${suffix}`;
  });
  onset = 0;
  const events: RhythmState["derived"]["events"] = [];
  s.notes.forEach((n, i) => {
    const tiedFrom = i > 0 && s.notes[i - 1]!.tieToNext;
    if (tiedFrom) { const event = events[events.length - 1]!; event.beats += n.value / beatUnits; event.label = `Tied sound (${event.beats} beats)`; }
    else events.push({ atBeat: onset / beatUnits, beats: n.value / beatUnits, ...(n.rest ? {} : { midi: 60 }), label: n.rest ? `${RHYTHM_NAMES[n.value]!.replace("note", "rest")}` : RHYTHM_NAMES[n.value]! });
    onset += n.value;
  });
  return { unitsPerBar, beatUnits, noteUnits, barTotals, complete: total % unitsPerBar === 0, remainingUnits: (unitsPerBar - total % unitsPerBar) % unitsPerBar, counts, events };
}
export function rhythmAnswer(s: RhythmState, ask: string): string {
  const d = deriveRhythm(s);
  switch (ask) {
    case "missing_value": { const name = RHYTHM_NAMES[d.remainingUnits]; if (!name) throw new Error("Gap needs one supported duration"); return name; }
    case "beats_in_note": return `${d.events[0]!.beats} beats`;
    case "complete_bar": return d.noteUnits.reduce((a, b) => a + b, 0) === d.unitsPerBar ? "Complete bar" : d.noteUnits.reduce((a, b) => a + b, 0) < d.unitsPerBar ? "Short bar" : "Overfull bar";
    case "starts_on_count": return `Count ${d.counts.at(-1)}`;
    case "beats_per_bar": return `${d.unitsPerBar / d.beatUnits} large beats`;
    default: throw new Error("Unknown rhythm question");
  }
}
export function rhythmClaim(s: RhythmState, c: { type: string; params: Record<string, string | number> }): boolean { return rhythmAnswer(s, c.type) === c.params.answer; }
export function rhythmCreateValid(s: RhythmState): boolean { return rhythmStateSchema.safeParse(s).success; }
export const rhythmModelSchema = cadenceModelSchemaForKind("rhythm_grid", { state: rhythmStateSchema, asks: [...RHYTHM_FOCUSES], focuses: [...RHYTHM_FOCUSES], claims: [...RHYTHM_FOCUSES], derive: deriveRhythm, answer: rhythmAnswer, claim: rhythmClaim, createValid: rhythmCreateValid });
export function generateRhythmModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!RHYTHM_FOCUSES.includes(spec.focus as typeof RHYTHM_FOCUSES[number]) || !RHYTHM_SCENARIOS.includes(spec.scenario as typeof RHYTHM_SCENARIOS[number])) throw new Error("Unknown rhythm lesson");
  const scene = RHYTHM_SCENARIOS.indexOf(spec.scenario as typeof RHYTHM_SCENARIOS[number]);
  const make = (fresh: boolean): RhythmState => {
    const meter = scene === 2 ? { top: 6, bottom: 8 as const } : { top: scene === 1 ? 3 : 4, bottom: 4 as const };
    if (spec.focus === "beats_per_bar" && fresh) meter.top = scene === 2 ? 9 : scene === 1 ? 4 : 3;
    const size = meter.top * 16 / meter.bottom;
    let values: number[];
    if (spec.focus === "missing_value") {
      let used = size - (fresh ? 2 : 4); values = [];
      for (const v of [...RHYTHM_VALUES].reverse()) while (used >= v) { values.push(v); used -= v; }
    } else if (spec.focus === "complete_bar") values = fresh ? (scene === 2 || scene === 1 ? [8, 4] : [8, 8]) : [4, 2];
    else if (spec.focus === "starts_on_count") values = fresh ? [4, 2] : [2, 2];
    else values = fresh ? [scene === 2 ? (spec.gradeBand === "prek2" ? 12 : 6) : 8, 2] : [scene === 2 ? (spec.gradeBand === "prek2" ? 6 : 2) : 4, 2];
    if (spec.focus === "beats_in_note") {
      if (scene === 3) values = fresh ? [4, 4, 2] : [2, 4, 2];
      if (scene === 4) values = fresh ? [3, 1] : [6, 2];
      if (scene === 5) values = fresh ? [3, 1, 4] : [1, 1, 2];
    }
    if (spec.focus === "starts_on_count" && scene === 4) values = fresh ? [3, 1] : [6, 2];
    if (spec.focus === "starts_on_count" && scene === 5) values = fresh ? [3, 1] : [1, 1];
    const raw = { meter, notes: values.map((v, i) => ({ value: v as typeof RHYTHM_VALUES[number], rest: scene === 3 ? false : i > 0 && (variant + i) % 2 === 1, ...(scene === 3 && i === 0 && values.length > 1 ? { tieToNext: true } : {}) })) };
    return { ...raw, derived: deriveRhythm(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: RhythmState): CadenceExample<RhythmState> => {
    const d = s.derived, answer = rhythmAnswer(s, spec.focus), meter = `${s.meter.top}/${s.meter.bottom}`;
    const content = s.notes.map(n => `${RHYTHM_NAMES[n.value]!.toLowerCase()}${n.rest ? " rest" : ""}`).join(" then ");
    let prompt: string, hints: string[], explanation: string, wrong: string[], ids: string[], reasons: string[];
    switch (spec.focus) {
      case "missing_value":
        prompt = "Which single note duration fills the gap at the end of this bar?"; hints = ["Add the filled boxes, including the rest. Compare their total with the bar width."];
        explanation = `In ${meter}, ${content} uses ${d.unitsPerBar - d.remainingUnits} of ${d.unitsPerBar} small units. The gap is ${d.remainingUnits}: a ${answer.toLowerCase()}.`;
        wrong = ["Quarter note", "Eighth note", "Half note"].filter(x => x !== answer).slice(0, 2); ids = ["rest_has_no_time", "dot_adds_one_beat"];
        reasons = wrong.map(w => `A ${w.toLowerCase()} takes ${Number(Object.keys(RHYTHM_NAMES).find(k => RHYTHM_NAMES[Number(k)] === w))} small units. This ${meter} bar has a gap of ${d.remainingUnits}, after counting ${content}, including quiet time.`); break;
      case "beats_in_note":
        prompt = "How many large beats does the first sound last, including any tied notes?"; hints = ["Compare the sound's full width with one large beat group. A tie holds the sound; it does not start a new attack."];
        explanation = `In ${meter}, a large beat is ${d.beatUnits} small units. The first sound${s.notes[0]!.tieToNext ? " holds through the tie and" : ""} takes ${d.events[0]!.beats * d.beatUnits} units: ${answer}.`;
        wrong = [`${d.events[0]!.beats * 2} beats`, `${d.events[0]!.beats / 2} beats`]; ids = ["subdivision_is_beat", "double_beat_unit"];
        reasons = [`That counts half-beats as whole beats. In ${meter}, the first sound spans ${d.events[0]!.beats * d.beatUnits} units; each large beat spans ${d.beatUnits}, not ${d.beatUnits / 2}.`, `That uses beat groups twice as wide. The first sound lasts ${d.events[0]!.beats * d.beatUnits} units${s.notes[0]!.tieToNext ? " across its tie" : ""}, and each large beat here has ${d.beatUnits}.`]; break;
      case "complete_bar":
        prompt = "Does this pattern fit exactly inside one bar, leave a gap, or run past its end?"; hints = ["Include quiet boxes when adding the durations."];
        explanation = `${content} totals ${d.noteUnits.reduce((x, y) => x + y, 0)} small units. One ${meter} bar needs ${d.unitsPerBar}: ${answer.toLowerCase()}.`;
        wrong = ["Complete bar", "Short bar", "Overfull bar"].filter(x => x !== answer); ids = ["ignore_rest", "ignore_meter"];
        reasons = wrong.map(w => `“${w}” does not match ${content}: its total is ${d.noteUnits.reduce((x, y) => x + y, 0)}, compared with ${d.unitsPerBar} units for one ${meter} bar. Rests still take time.`); break;
      case "starts_on_count":
        prompt = "On which count does the last symbol start?"; hints = ["Start at the left bar line and add the durations before the last symbol."];
        explanation = `In ${meter}, ${content} puts the last symbol at ${answer.toLowerCase()}. Count from the start, including all earlier duration.`;
        wrong = ["Count 1", "Count 2", "Count 1-&", "Count 1-la"].filter(x => x !== answer).slice(0, 2); ids = ["count_symbols_not_time", "rest_erases_time"];
        reasons = wrong.map(w => `${w} is not the start of the last symbol here: the earlier ${RHYTHM_NAMES[s.notes[0]!.value]!.toLowerCase()} already takes ${s.notes[0]!.value} small units in ${meter}.`); break;
      default:
        prompt = "How many large beat groups fit in one bar of the shown meter?"; hints = ["In compound meter, group the eighth-note units in threes. In simple meter, use the bottom number's note value."];
        explanation = `${meter} has ${d.unitsPerBar} small units per bar and ${d.beatUnits} per large beat: ${answer}. The ${content} fills time within those groups.`;
        wrong = ["2 large beats", "3 large beats", "4 large beats", "6 large beats"].filter(x => x !== answer).slice(0, 2); ids = ["top_always_beats", "sounds_define_meter"];
        reasons = wrong.map(w => `${w} does not divide this ${meter} bar using ${d.beatUnits} units per large beat. The bar has ${d.unitsPerBar} units regardless of its ${s.notes.length} sound/rest symbols.`);
    }
    if (spec.gradeBand === "prek2") {
      prompt = { missing_value: "Which sound length fills the gap?", beats_in_note: "How many big beats does the first sound take?", complete_bar: "Does this pattern fit one bar, leave a gap, or go past the end?", starts_on_count: "Where does the last sound or rest start?", beats_per_bar: "How many big beat groups fit in one bar?" }[spec.focus as typeof RHYTHM_FOCUSES[number]];
      hints = [spec.focus === "beats_per_bar" ? "Look between the bar lines. Count the big groups." : "Follow the boxes from left to right. Quiet boxes take time too."];
      explanation = explanation.replaceAll("small units", "small boxes");
      reasons = reasons.map(r => r.replaceAll("small units", "small boxes"));
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, misconception: ids[i]!, feedback: reasons[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const raw = { ...a, notes: [{ value: 1 as const, rest: false }] }, start: RhythmState = { ...raw, derived: deriveRhythm(raw) };
  return rhythmModelSchema.parse(cadenceWorkedModel({ kind: "rhythm_grid", family: "music_rhythm_metre", spec, segment, start, guided, fresh,
    construct: "Durations fill time; rests take time too.", opening: "Each small box is the same length of time. A sound fills boxes. A rest leaves them quiet, not empty of time.", why: "Add durations before deciding where a note begins or whether a bar is full. The meter tells us the group size.",
    claim, claimPrompt: `A learner says “${fresh.answer}” about this pattern. Does the grid support that answer?`, claimHolds: rhythmClaim(a, claim), reteach: guided.distractors[0]!.feedback,
    createPrompt: "Choose a starting rhythm and plan a change. You may tap, use pads, or read silently. This plan is not scored.", createLabels: ["Use the first rhythm", "Use the second rhythm"], reflectionStems: ["I kept time for the rest by…", "I would change this duration…"] }));
}
