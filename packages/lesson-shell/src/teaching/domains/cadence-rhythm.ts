import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { cadenceQuantity } from "./cadence-copy.js";

export const RHYTHM_GLYPHS = { quarter: "♩", eighth: "♪", pair: "♫", rest: "𝄽", tie: "⌒" } as const;
export const RHYTHM_VALUES = [1, 2, 3, 4, 6, 8, 12, 16] as const;
export const RHYTHM_NAMES: Readonly<Record<number, string>> = { 1: "Sixteenth note", 2: "Eighth note", 3: "Dotted eighth note", 4: "Quarter note", 6: "Dotted quarter note", 8: "Half note", 12: "Dotted half note", 16: "Whole note" };
export const RHYTHM_FOCUSES = ["missing_value", "beats_in_note", "complete_bar", "starts_on_count", "beats_per_bar", "meter_change", "beats_in_bar", "long_beat", "tuplet_count", "layer_coincidence", "swung_pattern", "attacks_in_beat"] as const;
export const RHYTHM_SCENARIOS = ["simple-march", "rocking-song", "compound-jig", "tied-syncopation", "dotted-step", "sixteenth-run", "paired-eighths", "held-and-silent", "sustained-notes", "silent-beat", "counting-phrase", "groove-pattern"] as const;
const value = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(8), z.literal(12), z.literal(16)]);
const meterSchema = z.object({ top: z.number().int().min(2).max(12), bottom: z.union([z.literal(2), z.literal(4), z.literal(8), z.literal(16)]), groups: z.array(z.number().int().min(2).max(3)).min(2).max(4).optional() }).strict();
const rhythmExtensions = z.object({
  barMeters: z.array(meterSchema).min(2).max(8).optional(), queryBar: z.number().int().min(1).max(8).optional(),
  beatGroups: z.array(z.number().int().min(2).max(3)).min(2).max(4).optional(),
  tuplet: z.object({ notes: z.number().int().min(2).max(7), spanBeats: z.number().int().min(1).max(4) }).strict().optional(),
  layers: z.object({ subdivisions: z.number().int().min(2).max(24), cycleBeats: z.number().int().min(1).max(4), first: z.array(z.number().int().nonnegative()).min(1), second: z.array(z.number().int().nonnegative()).min(1) }).strict().optional(),
  feelBeats: z.number().int().min(1).max(4).optional(), feels: z.array(z.object({ label: z.enum(["A", "B"]), ratio: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]) }).strict()).length(2).optional(),
});
const rhythmInput = z.object({ highlight: z.boolean().optional(), meter: z.object({ top: z.number().int().min(2).max(12), bottom: z.union([z.literal(2), z.literal(4), z.literal(8), z.literal(16)]) }).strict(), notes: z.array(z.object({ value, rest: z.boolean(), tieToNext: z.boolean().optional() }).strict()).min(1).max(32) }).strict().extend(rhythmExtensions.shape);
const facts = z.object({ unitsPerBar: z.number(), beatUnits: z.number(), noteUnits: z.array(z.number()), barTotals: z.array(z.number()), complete: z.boolean(), remainingUnits: z.number(), counts: z.array(z.string()), meterTimeline: z.array(z.object({ meter: z.string(), beats: z.number(), atBeat: z.number() }).strict()).optional(), firstMeterChange: z.number().int().optional(), longGroup: z.number().int().optional(), tupletCount: z.number().int().optional(), coincidences: z.array(z.number().int()).optional(), swung: z.string().optional(), events: z.array(cadenceEventSchema) }).strict();
export const rhythmStateSchema = rhythmInput.extend({ derived: facts }).superRefine((s, ctx) => {
  if ([s.barMeters, s.beatGroups, s.tuplet, s.layers, s.feels].filter(Boolean).length > 1) ctx.addIssue({ code: "custom", message: "Use one extended rhythm plan at a time" });
  if (s.queryBar && !s.barMeters) ctx.addIssue({ code: "custom", message: "A bar query needs a meter timeline" });
  if (s.barMeters?.some(m => m.groups && (m.bottom !== 8 || m.groups.reduce((a, b) => a + b, 0) !== m.top))) ctx.addIssue({ code: "custom", message: "Per bar groups must fill the printed meter" });
  if (s.barMeters && (!s.queryBar || s.queryBar > s.barMeters.length)) ctx.addIssue({ code: "custom", message: "Choose an existing bar" });
  if (s.beatGroups && (s.meter.bottom !== 8 || s.beatGroups.reduce((a, b) => a + b, 0) !== s.meter.top || s.beatGroups.filter(n => n === 3).length !== 1)) ctx.addIssue({ code: "custom", message: "Beat groups must fill the eighth note meter" });
  if (s.layers && [s.layers.first, s.layers.second].some(line => new Set(line).size !== line.length || line.some(n => n >= s.layers!.subdivisions))) ctx.addIssue({ code: "custom", message: "Layer strikes must fit one cycle without duplicates" });
  if (s.feels && (new Set(s.feels.map(p => p.label)).size !== 2 || s.feels.filter(p => p.ratio[0] === 2 * p.ratio[1]).length !== 1 || s.feels.filter(p => p.ratio[0] === p.ratio[1]).length !== 1)) ctx.addIssue({ code: "custom", message: "Compare one swung and one straight pair" });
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
  const extra: Partial<RhythmState["derived"]> = {};
  if (s.barMeters) {
    let atBeat = 0;
    extra.meterTimeline = s.barMeters.map(m => { const beats = m.groups ? m.groups.length : m.bottom === 8 && [6, 9, 12].includes(m.top) ? m.top / 3 : m.top; const row = { meter: `${m.top}/${m.bottom}`, beats, atBeat }; atBeat += m.top * 4 / m.bottom; return row; });
    extra.firstMeterChange = s.barMeters.findIndex((m, i) => i > 0 && (m.top !== s.barMeters![i - 1]!.top || m.bottom !== s.barMeters![i - 1]!.bottom)) + 1;
  }
  if (s.beatGroups) extra.longGroup = s.beatGroups.indexOf(Math.max(...s.beatGroups)) + 1;
  if (s.tuplet) extra.tupletCount = s.tuplet.notes;
  if (s.layers) extra.coincidences = s.layers.first.filter(n => s.layers!.second.includes(n)).sort((a, b) => a - b).map(n => n + 1);
  if (s.feels) extra.swung = s.feels.find(p => p.ratio[0] === 2 * p.ratio[1])!.label;
  if (s.barMeters) {
    events.splice(0, events.length, ...extra.meterTimeline!.map((m, i) => ({ atBeat: m.atBeat, beats: s.barMeters![i]!.top * 4 / s.barMeters![i]!.bottom, label: `Bar ${i + 1}, ${m.meter}` })));
  } else if (s.beatGroups) {
    let atBeat = 0;
    events.splice(0, events.length, ...s.beatGroups.map((size, i) => { const event = { atBeat, beats: size / 2, midi: 60, label: `Group ${i + 1}, ${size} eighth notes` }; atBeat += size / 2; return event; }));
  } else if (s.tuplet) {
    events.splice(0, events.length, ...Array.from({ length: s.tuplet.notes }, (_, i) => ({ atBeat: i * s.tuplet!.spanBeats / s.tuplet!.notes, beats: s.tuplet!.spanBeats / s.tuplet!.notes, midi: 60, label: `Tuplet note ${i + 1}` })));
  } else if (s.layers) {
    const l = s.layers;
    events.splice(0, events.length, ...[l.first, l.second].flatMap((line, i) => line.map(n => ({ atBeat: n * l.cycleBeats / l.subdivisions, beats: l.cycleBeats / l.subdivisions, midi: i ? 67 : 60, label: `Line ${i + 1}, subdivision ${n + 1}` }))).sort((a, b) => a.atBeat - b.atBeat));
  } else if (s.feels) {
    events.splice(0, events.length, ...s.feels.flatMap((p, i) => { const first = p.ratio[0] / (p.ratio[0] + p.ratio[1]); return [{ atBeat: i * (s.feelBeats ?? 1), beats: first * (s.feelBeats ?? 1), midi: 60, label: `Pattern ${p.label}, first note` }, { atBeat: (i + first) * (s.feelBeats ?? 1), beats: (1 - first) * (s.feelBeats ?? 1), midi: 60, label: `Pattern ${p.label}, second note` }]; }));
  }
  return { ...extra, unitsPerBar, beatUnits, noteUnits, barTotals, complete: total % unitsPerBar === 0, remainingUnits: (unitsPerBar - total % unitsPerBar) % unitsPerBar, counts, events };
}

function generateExtendedRhythm(spec: CadenceSpec, segment: string) {
  const make = (fresh: boolean): RhythmState => {
    const raw: z.infer<typeof rhythmInput> = { meter: { top: 4, bottom: 4 }, notes: [{ value: 4, rest: false }, { value: 4, rest: false }] };
    switch (spec.focus) {
      case "meter_change": case "beats_in_bar":
        raw.barMeters = fresh ? [{ top: 4, bottom: 4 }, { top: 4, bottom: 4 }, { top: 7, bottom: 8, groups: [2, 2, 3] }] : [{ top: 4, bottom: 4 }, { top: 3, bottom: 4 }, { top: 4, bottom: 4 }]; raw.queryBar = 2; break;
      case "long_beat": raw.meter = { top: fresh ? 5 : 7, bottom: 8 }; raw.beatGroups = fresh ? [3, 2] : [2, 2, 3]; break;
      case "tuplet_count": raw.tuplet = { notes: fresh ? 5 : 3, spanBeats: 1 }; break;
      case "layer_coincidence": raw.layers = { subdivisions: 6, cycleBeats: 2, first: [0, 3], second: fresh ? [1, 3, 5] : [0, 2, 4] }; break;
      case "swung_pattern": raw.feels = [{ label: "A", ratio: fresh ? [1, 1] : [2, 1] }, { label: "B", ratio: fresh ? [2, 1] : [1, 1] }]; break;
    }
    return { ...raw, derived: deriveRhythm(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: RhythmState): CadenceExample<RhythmState> => {
    const answer = rhythmAnswer(s, spec.focus);
    let prompt: string, hint: string, explanation: string, labels: string[], reasons: string[], ids: string[];
    switch (spec.focus) {
      case "meter_change": case "beats_in_bar": {
        const meters = s.derived.meterTimeline!.map(m => m.meter).join(", ");
        prompt = spec.focus === "meter_change" ? `Read these successive meters: ${meters}. Where does the meter first change from the preceding bar?` : `The successive meters are ${meters}. How many large beats does the second bar have?`;
        hint = "Read one bar at a time. Compare the whole signature, not the number of notes played.";
        explanation = `The meters are ${meters}. ${spec.focus === "meter_change" ? `The first different signature is in ${answer.toLowerCase()}.` : `The second signature is ${s.derived.meterTimeline![1]!.meter}, so it has ${answer}.`} A new grouping does not erase the pulse.`;
        labels = spec.focus === "meter_change" ? ["Bar 1", "Bar 2", "Bar 3"].filter(x => x !== answer) : ["3 large beats", "4 large beats", "6 large beats"].filter(x => x !== answer);
        reasons = labels.map((label, i) => `${label} ${i ? "counts the note symbols instead of reading the signature" : "treats the opening meter as if it controlled every bar"}. In ${meters}, each bar has its own printed meter.`);
        ids = ["keep_opening_meter", "count_notes_not_meter"]; break;
      }
      case "long_beat": {
        const groups = s.beatGroups!.join(" + ");
        prompt = `This ${s.meter.top}/8 bar groups its eighth notes as ${groups}, read from left to right. Which group is longest?`;
        hint = "Compare the sizes of the groups, not the loudness of their first notes.";
        explanation = `The ${s.meter.top}/8 bar groups eighth notes as ${groups}. ${answer} contains three eighth notes; each other group contains two.`;
        labels = ["Group 1", "Group 2", "Group 3"].filter(x => x !== answer);
        reasons = labels.map((label, i) => { const n = Number(label.at(-1)); return n > s.beatGroups!.length ? `${label} does not exist in ${groups}. This ${s.meter.top}/8 bar has only ${s.beatGroups!.length} groups.` : `${label} has ${s.beatGroups![n - 1]} eighth notes in ${groups}, not three. ${i ? "An accent changes emphasis, not the number of eighth notes." : "Being earlier does not make a group longer."}`; });
        ids = ["first_is_long", "equal_group_assumption"]; break;
      }
      case "tuplet_count": {
        prompt = `A bracket fits ${s.tuplet!.notes} evenly spaced attacks into one quarter note beat. How many equal notes share that beat?`;
        hint = "Count the attacks under the bracket. Their total span stays one beat.";
        explanation = `${s.tuplet!.notes} attacks share one quarter note beat: ${answer}. Each lasts one ${s.tuplet!.notes === 3 ? "third" : s.tuplet!.notes === 5 ? "fifth" : "seventh"} of that beat; they do not add extra beats.`;
        labels = ["2 equal notes", "3 equal notes", "5 equal notes"].filter(x => x !== answer);
        reasons = labels.map((label, i) => i ? `That adds subdivision notes as extra beats. All ${s.tuplet!.notes} printed attacks still share the one quarter note beat under this bracket.` : `That substitutes an ordinary pair for the written bracket. Count the ${s.tuplet!.notes} attacks together; the beat keeps its original duration.`);
        ids = ["ordinary_pair", "tuplet_adds_beats"]; break;
      }
      case "layer_coincidence": {
        const first = s.layers!.first.map(n => n + 1).join(", "), second = s.layers!.second.map(n => n + 1).join(", ");
        prompt = `One six slot cycle: the upper line strikes at ${first}; the lower line strikes at ${second}. At which slot do both strike? Do not count the next cycle's start.`;
        hint = "Find a position that appears in both lists, not just one list.";
        explanation = `The upper line uses ${first}; the lower uses ${second}. Only ${answer.toLowerCase()} appears in both lists in this six slot cycle.`;
        labels = ["Subdivision 1", "Subdivision 3", "Subdivision 4"].filter(x => x !== answer);
        reasons = labels.map((label, i) => i ? `That checks only one layer. Compare ${first} with ${second}; a common strike must appear in both lists at once.` : `That assumes equal cycle length means equal attacks. The upper ${first} and lower ${second} divide the cycle differently.`);
        ids = ["same_cycle_same_strikes", "count_one_layer"]; break;
      }
      default: {
        const ratios = s.feels!.map(p => `${p.label} uses ${p.ratio.join(":")}`).join("; ");
        prompt = `${ratios}. Each pair fills ${s.feelBeats ?? 1} ${s.feelBeats === 2 ? "beats" : "beat"}. Which pair uses a long first note twice the length of its second note?`;
        hint = "Compare the two durations within each pair. Both pairs still fill the same beat.";
        explanation = `${ratios}. ${answer} is the swung pair: its first duration is twice its second. The equal pair is straight.`;
        labels = ["Pattern A", "Pattern B", "Both patterns"].filter(x => x !== answer);
        reasons = labels.map((label, i) => i ? `That treats the shared beat length as proof that both pairs swing. In ${ratios}, the 1:1 pair remains evenly divided.` : `That confuses an equal pair with a long then short pair. Check ${ratios}; only the unequal 2:1 division models swing here.`);
        ids = ["equal_is_swing", "tempo_is_swing"];
      }
    }
    return { state: s, prompt, hints: [hint], answer, explanation, distractors: labels.slice(0, 2).map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer.toLowerCase().includes(guided.answer.toLowerCase()) ? guided.distractors[0]!.label : fresh.answer } };
  const demoRaw = structuredClone(a);
  switch (spec.focus) {
    case "meter_change": demoRaw.barMeters = [{ top: 4, bottom: 4 }, { top: 4, bottom: 4 }, { top: 4, bottom: 4 }, { top: 2, bottom: 4 }]; break;
    case "beats_in_bar": demoRaw.barMeters = [{ top: 4, bottom: 4 }, { top: 2, bottom: 4 }, { top: 4, bottom: 4 }]; break;
    case "long_beat": demoRaw.beatGroups = [2, 3, 2]; break;
    case "tuplet_count": demoRaw.tuplet = { notes: 7, spanBeats: 1 }; break;
    case "layer_coincidence": demoRaw.layers = { subdivisions: 6, cycleBeats: 2, first: [1, 4], second: [0, 2, 4] }; break;
    case "swung_pattern": demoRaw.feels = b.feels; demoRaw.feelBeats = 2; demoRaw.notes = [{ value: 8, rest: false }]; break;
  }
  demoRaw.derived = deriveRhythm(demoRaw);
  const demo = { ...example(demoRaw), look: `Read a separate ${demoRaw.meter.top}/${demoRaw.meter.bottom} plan before trying the next one.`, mark: spec.focus === "long_beat" ? `Mark the eighth note groups: ${demoRaw.beatGroups!.join(" + ")}.` : spec.focus === "layer_coincidence" ? `Upper strikes: ${demoRaw.layers!.first.map(n => n + 1).join(", ")}. Lower strikes: ${demoRaw.layers!.second.map(n => n + 1).join(", ")}.` : spec.focus === "tuplet_count" ? `The bracket encloses ${demoRaw.tuplet!.notes} attacks across ${demoRaw.tuplet!.spanBeats} reference beat.` : spec.focus === "swung_pattern" ? "The first pair divides its time equally; the second divides it in a ratio of 2:1." : `Follow the signatures in order: ${demoRaw.derived.meterTimeline!.map(m => m.meter).join(", ")}.` };
  if (spec.focus === "swung_pattern") demo.explanation = "The second pair holds its first note twice as long as its second. The first pair keeps both durations equal.";
  return rhythmModelSchema.parse(cadenceWorkedModel({ demoMayRepeatFresh: spec.focus === "swung_pattern", kind: "rhythm_grid", family: "music_rhythm_metre", spec, segment, demo, guided, fresh,
    construct: "Read the grouping rule before counting events.", opening: "Inspect this rhythm plan. The marks show groups in time, not a requirement to move or make sound.",
    why: "A meter, a tuplet bracket, and a layer each describe a different relationship. Keep the reference beat fixed while comparing them.",
    claim, claimPrompt: `Someone predicts “${fresh.answer}” for the displayed rhythm. Does its grouping support that prediction?`, claimHolds: rhythmClaim(a, claim),
    reteach: `${guided.hints[0]} ${guided.explanation}`.length <= 280 ? `${guided.hints[0]} ${guided.explanation}` : `Trace each marked group in order. ${guided.explanation}`,
    createPrompt: "Choose a rhythm plan. Change one grouping or one layer and explain the result. Silent planning is welcome; this is not scored.", createLabels: ["Use the first plan", "Use the second plan"], reflectionStems: ["My reference beat stays…", "The grouping changes when…"] }));
}
export function rhythmAnswer(s: RhythmState, ask: string): string {
  const d = deriveRhythm(s);
  switch (ask) {
    case "attacks_in_beat": return `${d.events.filter(e => e.midi !== undefined && e.atBeat < 1).length} sound attacks`;
    case "missing_value": { const name = RHYTHM_NAMES[d.remainingUnits]; if (!name) throw new Error("Gap needs one supported duration"); return name; }
    case "beats_in_note": return cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats, "beat");
    case "complete_bar": return d.noteUnits.reduce((a, b) => a + b, 0) === d.unitsPerBar ? "Complete bar" : d.noteUnits.reduce((a, b) => a + b, 0) < d.unitsPerBar ? "Short bar" : "Overfull bar";
    case "starts_on_count": return `Count ${d.counts.at(-1)}`;
    case "beats_per_bar": return `${d.unitsPerBar / d.beatUnits} large beats`;
    case "meter_change": if (!d.firstMeterChange) throw new Error("No meter change"); return `Bar ${d.firstMeterChange}`;
    case "beats_in_bar": if (!d.meterTimeline || !s.queryBar) throw new Error("Missing meter timeline"); return `${d.meterTimeline[s.queryBar - 1]!.beats} large beats`;
    case "long_beat": if (!d.longGroup) throw new Error("Missing groups"); return `Group ${d.longGroup}`;
    case "tuplet_count": if (!d.tupletCount) throw new Error("Missing tuplet"); return `${d.tupletCount} equal notes`;
    case "layer_coincidence": if (!d.coincidences?.length) throw new Error("No coincidence"); return `Subdivision ${d.coincidences.join(" and ")}`;
    case "swung_pattern": if (!d.swung) throw new Error("Missing comparison"); return `Pattern ${d.swung}`;
    default: throw new Error("Unknown rhythm question");
  }
}
export function rhythmClaim(s: RhythmState, c: { type: string; params: Record<string, string | number> }): boolean { return rhythmAnswer(s, c.type) === c.params.answer; }
export function rhythmCreateValid(s: RhythmState): boolean { return rhythmStateSchema.safeParse(s).success; }
export const rhythmModelSchema = cadenceModelSchemaForKind("rhythm_grid", { state: rhythmStateSchema, asks: [...RHYTHM_FOCUSES], focuses: [...RHYTHM_FOCUSES], claims: [...RHYTHM_FOCUSES], derive: deriveRhythm, answer: rhythmAnswer, claim: rhythmClaim, createValid: rhythmCreateValid });
export function generateRhythmModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!RHYTHM_FOCUSES.includes(spec.focus as typeof RHYTHM_FOCUSES[number]) || !RHYTHM_SCENARIOS.includes(spec.scenario as typeof RHYTHM_SCENARIOS[number])) throw new Error("Unknown rhythm lesson");
  if (["meter_change", "beats_in_bar", "long_beat", "tuplet_count", "layer_coincidence", "swung_pattern"].includes(spec.focus)) return generateExtendedRhythm(spec, segment);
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
    if (spec.focus === "attacks_in_beat") raw.notes = (fresh ? [4, 4] : [2, 2, 4]).map(value => ({ value: value as typeof RHYTHM_VALUES[number], rest: false }));
    if (spec.scenario === "held-and-silent" && spec.focus === "beats_in_note") raw.notes = (fresh ? [4, 8, 4] : [8, 4, 4]).map((value, i) => ({ value: value as typeof RHYTHM_VALUES[number], rest: i === 1 }));
    if (spec.scenario === "sustained-notes" && spec.focus === "beats_in_note") raw.notes = [{ value: fresh ? 12 : 8, rest: false }, { value: 4, rest: true }];
    if (spec.scenario === "silent-beat" && spec.focus === "complete_bar") raw.notes = (fresh ? [4, 4, 4, 4] : [4, 4, 4]).map((value, i) => ({ value: value as typeof RHYTHM_VALUES[number], rest: i === 1 }));
    if (spec.scenario === "counting-phrase" && spec.focus === "starts_on_count") raw.notes = (fresh ? [4, 4, 4, 4, 4, 2, 2, 2] : [4, 2, 2, 4, 2, 2, 4, 4]).map((value, i) => ({ value: value as typeof RHYTHM_VALUES[number], rest: i === 3 }));
    if ((spec.scenario === "tied-syncopation" || spec.scenario === "groove-pattern") && ["beats_in_note", "starts_on_count"].includes(spec.focus)) raw.notes = [{ value: 2, rest: true }, { value: fresh ? 4 : 2, rest: false, tieToNext: true }, { value: 4, rest: false }, { value: 2, rest: false }];
    return { ...raw, derived: deriveRhythm(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: RhythmState): CadenceExample<RhythmState> => {
    const d = s.derived, answer = rhythmAnswer(s, spec.focus), meter = `${s.meter.top}/${s.meter.bottom}`;
    const content = s.notes.map(n => n.rest ? RHYTHM_NAMES[n.value]!.toLowerCase().replace("note", "rest") : RHYTHM_NAMES[n.value]!.toLowerCase()).join(" then ");
    let prompt: string, hints: string[], explanation: string, wrong: string[], ids: string[], reasons: string[];
    switch (spec.focus) {
      case "attacks_in_beat":
        prompt = "Read the first large beat. How many separate sounds begin inside it?"; hints = ["Count beginnings, not the end edge of a held sound."];
        explanation = `The first beat spans ${d.beatUnits} small boxes. Its sounding beginnings are ${d.events.filter(e => e.midi !== undefined && e.atBeat < 1).length}: ${answer}.`;
        wrong = ["1 sound attacks", "2 sound attacks", "4 sound attacks"].filter(x => x !== answer).slice(0, 2); ids = ["count_beat_not_attacks", "end_edge_is_attack"];
        reasons = [`That counts the whole beat as one event. These widths are ${d.noteUnits.join(", ")} small boxes; each new sounding symbol begins an attack.`, `That counts the closing edge as another sound. The beat ends after ${d.beatUnits} small boxes; the next sound belongs to the next beat.`]; break;
      case "missing_value":
        prompt = "Which single note duration fills the gap at the end of this bar?"; hints = ["Add the filled boxes, including the rest. Compare their total with the bar width."];
        explanation = `In ${meter}, the pattern (${content}) uses ${d.unitsPerBar - d.remainingUnits} of ${d.unitsPerBar} small units. The gap is ${d.remainingUnits}: a ${answer.toLowerCase()}.`;
        wrong = [...new Set([d.remainingUnits * 2, d.remainingUnits / 2, 4, 8, 2, 1, 6, 12, 16])].filter(v => RHYTHM_NAMES[v] && v !== d.remainingUnits).slice(0, 2).map(v => RHYTHM_NAMES[v]!); ids = ["double_the_gap", "halve_or_overfill_gap"];
        reasons = wrong.map((w, i) => { const width = Number(Object.keys(RHYTHM_NAMES).find(k => RHYTHM_NAMES[Number(k)] === w)); return i === 0 ? `That doubles the empty width instead of filling it once. A ${w.toLowerCase()} spans ${width} small boxes, but the gap in this ${meter} bar is ${d.remainingUnits}.` : width < d.remainingUnits ? `That halves the needed width and leaves time unfilled. A ${w.toLowerCase()} spans ${width} small boxes; the ${meter} bar still needs ${d.remainingUnits} after ${content}.` : `That substitutes a larger duration for the actual gap. Its ${width} small boxes overrun the ${d.remainingUnits} still needed in this ${meter} bar.`; }); break;
      case "beats_in_note":
        prompt = "How many large beats does the first sound last, including any tied notes?"; hints = ["Compare the sound's full width with one large beat group. A tie holds the sound; it does not start a new attack."];
        explanation = `In ${meter}, a large beat is ${d.beatUnits} small boxes. The first sound${s.notes.find(n => !n.rest)!.tieToNext ? " holds through the tie and" : ""} takes ${cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats * d.beatUnits, "box")}: ${answer}.`;
        wrong = [cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats * 2, "beat"), cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats / 2, "beat")]; ids = ["subdivision_is_beat", "double_beat_unit"];
        reasons = [`That counts half beats as whole beats. In ${meter}, the first sound spans ${cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats * d.beatUnits, "unit")}; each large beat spans ${d.beatUnits}, not ${d.beatUnits / 2}.`, `That uses beat groups twice as wide. The first sound lasts ${cadenceQuantity(d.events.find(e => e.midi !== undefined)!.beats * d.beatUnits, "unit")}${s.notes[0]!.tieToNext ? " across its tie" : ""}, and each large beat here has ${d.beatUnits}.`]; break;
      case "complete_bar":
        prompt = "Does this pattern fit exactly inside one bar, leave a gap, or run past its end?"; hints = ["Include quiet boxes when adding the durations."];
        explanation = `The pattern (${content}) totals ${d.noteUnits.reduce((x, y) => x + y, 0)} small units. One ${meter} bar needs ${d.unitsPerBar}: ${answer.toLowerCase()}.`;
        wrong = ["Complete bar", "Short bar", "Overfull bar"].filter(x => x !== answer); ids = ["ignore_rest", "ignore_meter"];
        reasons = wrong.map((w, i) => i ? `That counts a silent span twice or treats a closing edge as extra time. The whole ${content} spans ${d.noteUnits.reduce((x, y) => x + y, 0)} boxes against ${d.unitsPerBar} in one bar.` : `That ignores the printed widths and judges only the number of symbols. In ${meter}, add all ${d.noteUnits.join(" + ")} boxes, including rests, before comparing with ${d.unitsPerBar}.`); break;
      case "starts_on_count":
        prompt = "On which count does the last symbol start?"; hints = ["Start at the left bar line and add the durations before the last symbol."];
        explanation = `In ${meter}, the pattern (${content}) puts the last symbol at ${answer.toLowerCase()}. Count from the start, including all earlier duration.`;
        wrong = ["Count 1", "Count 2", "Count 1-&", "Count 1-la"].filter(x => x !== answer).slice(0, 2); ids = ["count_symbols_not_time", "rest_erases_time"];
        reasons = wrong.map((w, i) => i ? `That assigns one whole beat to every earlier symbol. In ${meter}, the preceding widths total ${d.noteUnits.slice(0, -1).reduce((a, b) => a + b, 0)} boxes, not one beat per symbol.` : `That starts counting again at the last symbol. The earlier ${content} already uses ${d.noteUnits.slice(0, -1).reduce((a, b) => a + b, 0)} boxes before it; quiet spans do not reset time.`); break;
      default:
        prompt = "How many large beat groups fit in one bar of the shown meter?"; hints = ["In compound meter, group the eighth note units in threes. In simple meter, use the bottom number's note value."];
        explanation = `${meter} has ${d.unitsPerBar} small units per bar and ${d.beatUnits} per large beat: ${answer}. The pattern (${content}) fills time within those groups.`;
        wrong = ["2 large beats", "3 large beats", "4 large beats", "6 large beats"].filter(x => x !== answer).slice(0, 2); ids = ["top_always_beats", "sounds_define_meter"];
        reasons = wrong.map((w, i) => i ? `That counts sounding symbols rather than metrical groups. The ${s.notes.length} symbols fill widths inside the ${d.unitsPerBar} boxes of ${meter}; they do not define its beats.` : `That uses the top number without checking the beat's size. In ${meter}, a large beat spans ${d.beatUnits} boxes, so divide ${d.unitsPerBar} by that width.`);
    }
    if (spec.gradeBand === "prek2") {
      prompt = { missing_value: "Which sound length fills the gap?", beats_in_note: "How many big beats does the first sound take?", complete_bar: "Does this pattern fit one bar, leave a gap, or go past the end?", starts_on_count: "Where does the last sound or rest start?", beats_per_bar: "How many big beat groups fit in one bar?", attacks_in_beat: "How many sounds start inside the first big beat?" }[spec.focus as "missing_value" | "beats_in_note" | "complete_bar" | "starts_on_count" | "beats_per_bar" | "attacks_in_beat"];
      hints = [spec.focus === "beats_per_bar" ? "Look between the bar lines. Count the big groups." : "Follow the boxes from left to right. Quiet boxes take time too."];
      explanation = explanation.replaceAll("units", "boxes");
      reasons = reasons.map(r => r.replaceAll("units", "boxes"));
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, misconception: ids[i]!, feedback: reasons[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer.toLowerCase().includes(guided.answer.toLowerCase()) ? guided.distractors[0]!.label : fresh.answer } };
  const demoRaw = structuredClone(a);
  if (spec.focus === "missing_value") { const gap = RHYTHM_VALUES.find(v => v < demoRaw.derived.unitsPerBar && ![guided.answer, fresh.answer].includes(RHYTHM_NAMES[v]!))!; let used = demoRaw.derived.unitsPerBar - gap; demoRaw.notes = []; for (const value of [...RHYTHM_VALUES].reverse()) while (used >= value) { demoRaw.notes.push({ value, rest: false }); used -= value; } }
  if (spec.focus === "beats_in_note") { for (const value of RHYTHM_VALUES) { demoRaw.notes = [{ value, rest: false }, { value: 1, rest: true }]; demoRaw.derived = deriveRhythm(demoRaw); if (![guided.answer, fresh.answer].includes(rhythmAnswer(demoRaw, spec.focus))) break; } }
  if (spec.focus === "complete_bar") demoRaw.notes = [{ value: 16, rest: false }, { value: 16, rest: false }];
  if (spec.focus === "starts_on_count") { for (const value of RHYTHM_VALUES) { demoRaw.notes = [{ value, rest: false }, { value: 4, rest: false }]; demoRaw.derived = deriveRhythm(demoRaw); if (![guided.answer, fresh.answer].includes(rhythmAnswer(demoRaw, spec.focus))) break; } }
  if (spec.focus === "attacks_in_beat") demoRaw.notes = [{ value: 1, rest: false }, { value: 1, rest: false }, { value: 1, rest: false }, { value: 1, rest: false }, { value: 4, rest: false }];
  if (spec.focus === "beats_per_bar") demoRaw.meter = scene === 2 ? { top: 12, bottom: 8 } : { top: 2, bottom: 4 };
  demoRaw.derived = deriveRhythm(demoRaw);
  const dd = demoRaw.derived, demo = { ...example(demoRaw), look: `Inspect this separate ${demoRaw.meter.top}/${demoRaw.meter.bottom} grid. Its bar spans ${dd.unitsPerBar} small boxes.`, mark: `Mark widths ${dd.noteUnits.join(" + ")}. One large beat spans ${dd.beatUnits} small boxes.` };
  demo.explanation = spec.focus === "attacks_in_beat" ? `The ${dd.events.filter(e => e.midi !== undefined && e.atBeat < 1).length} short beginnings share the ${dd.beatUnits} small boxes of the opening beat. Its closing edge is not a new attack.` : spec.focus === "missing_value" ? `Subtract the used width from ${dd.unitsPerBar}. One symbol must span the remaining ${dd.remainingUnits} small boxes.` : spec.focus === "complete_bar" ? `The symbols span ${dd.noteUnits.reduce((x, y) => x + y, 0)} small boxes, beyond the ${dd.unitsPerBar} in one bar.` : spec.focus === "starts_on_count" ? `Add the earlier widths before placing the final symbol. It begins at ${dd.counts.at(-1)} on the counting line.` : spec.focus === "beats_in_note" ? `Divide ${dd.noteUnits[0]} by ${dd.beatUnits}. This duration takes ${demo.answer.toLowerCase()}.` : `Group ${dd.unitsPerBar} small boxes into sets of ${dd.beatUnits}: ${demo.answer.toLowerCase()}.`;
  return rhythmModelSchema.parse(cadenceWorkedModel({ demoMayRepeatFresh: spec.focus === "swung_pattern", kind: "rhythm_grid", family: "music_rhythm_metre", spec, segment, demo, guided, fresh,
    construct: "Durations fill time; rests take time too.", opening: "Each small box is the same length of time. A sound fills boxes. A rest leaves them quiet, not empty of time.", why: "Add durations before deciding where a note begins or whether a bar is full. The meter tells us the group size.",
    claim, claimPrompt: `A learner says “${claim.params.answer}” about this pattern. Does the grid support that answer?`, claimHolds: rhythmClaim(a, claim), reteach: `Point to each symbol and count its boxes, including quiet time. In ${a.meter.top}/${a.meter.bottom}, each large beat spans ${a.derived.beatUnits} small boxes. Join tied symbols into one held sound before counting attacks.`,
    createPrompt: "Choose a starting rhythm and plan a change. You may tap, use pads, or read silently. This plan is not scored.", createLabels: ["Use the first rhythm", "Use the second rhythm"], reflectionStems: ["I kept time for the rest by…", "I would change this duration…"] }));
}
