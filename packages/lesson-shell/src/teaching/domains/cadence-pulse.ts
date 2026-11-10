import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { cadenceQuantity } from "./cadence-copy.js";

export const PULSE_GLYPHS = { beat: "●", silence: "○", bar: "|" } as const;
export const PULSE_FOCUSES = ["count_beats", "on_or_off", "strong_beat", "seconds_per_beat", "beat_group"] as const;
export const PULSE_SCENARIOS = ["drum-circle", "silent-walk", "lantern-parade"] as const;
const pulseInput = z.object({ tempoBpm: z.number().int().min(30).max(240), beatsPerBar: z.union([z.literal(2), z.literal(3), z.literal(4)]), bars: z.number().int().min(1).max(4), sounds: z.array(z.object({ label: z.string().min(1).max(40), onsetBeat: z.number().nonnegative().multipleOf(0.5) }).strict()).max(32) }).strict();
const pulseFacts = z.object({ totalBeats: z.number().int(), secondsPerBeat: z.number(), onBeat: z.array(z.string()), offBeat: z.array(z.string()), strongBeats: z.array(z.number().int()), events: z.array(cadenceEventSchema) }).strict();
export const pulseStateSchema = pulseInput.extend({ derived: pulseFacts }).superRefine((s, ctx) => {
  if (s.sounds.some(n => n.onsetBeat >= s.bars * s.beatsPerBar) || new Set(s.sounds.map(n => n.label)).size !== s.sounds.length) ctx.addIssue({ code: "custom", message: "Sounds need unique labels and must fit the grid" });
});
export type PulseState = z.infer<typeof pulseStateSchema>;
export function derivePulse(s: z.infer<typeof pulseInput>): PulseState["derived"] {
  return { totalBeats: s.beatsPerBar * s.bars, secondsPerBeat: Math.round(6000 / s.tempoBpm) / 100,
    onBeat: s.sounds.filter(n => Number.isInteger(n.onsetBeat)).map(n => n.label), offBeat: s.sounds.filter(n => !Number.isInteger(n.onsetBeat)).map(n => n.label),
    strongBeats: Array.from({ length: s.bars }, (_, i) => i * s.beatsPerBar + 1), events: s.sounds.map(n => ({ atBeat: n.onsetBeat, beats: 0.5, label: n.label })) };
}
export function pulseAnswer(s: PulseState, ask: string): string {
  const d = derivePulse(s), n = s.sounds[0]!;
  switch (ask) {
    case "count_beats": return `${d.totalBeats} beats`;
    case "on_or_off": return !Number.isInteger(n.onsetBeat) ? "Between beats" : n.onsetBeat % s.beatsPerBar === 0 ? "At a bar start" : "On a beat inside the bar";
    case "strong_beat": return `Beat ${d.strongBeats.at(-1)}`;
    case "seconds_per_beat": return cadenceQuantity(d.secondsPerBeat, "second");
    case "beat_group": return `${s.beatsPerBar} in each group`;
    default: throw new Error("Unknown pulse question");
  }
}
export function pulseClaim(s: PulseState, c: { type: string; params: Record<string, string | number> }): boolean { return pulseAnswer(s, c.type) === c.params.answer; }
export function pulseCreateValid(s: PulseState): boolean { return pulseStateSchema.safeParse(s).success; }
export const pulseModelSchema = cadenceModelSchemaForKind("pulse_grid", { state: pulseStateSchema, asks: [...PULSE_FOCUSES], focuses: [...PULSE_FOCUSES], claims: [...PULSE_FOCUSES], derive: derivePulse, answer: pulseAnswer, claim: pulseClaim, createValid: pulseCreateValid });
export function generatePulseModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!PULSE_FOCUSES.includes(spec.focus as typeof PULSE_FOCUSES[number]) || !PULSE_SCENARIOS.includes(spec.scenario as typeof PULSE_SCENARIOS[number])) throw new Error("Unknown pulse lesson");
  const scene = PULSE_SCENARIOS.indexOf(spec.scenario as typeof PULSE_SCENARIOS[number]);
  const label = ["Drum tap", "Footstep", "Bell tap"][scene]!;
  const make = (fresh: boolean): PulseState => {
    const beatsPerBar = fresh ? 3 as const : 2 as const;
    const bars = spec.gradeBand === "prek2" ? (fresh && spec.focus === "strong_beat" ? 2 : 1) : spec.gradeBand === "35" ? 2 : spec.gradeBand === "68" ? 3 : 4;
    const raw = { tempoBpm: fresh ? 120 : variant % 2 ? 80 : 60, beatsPerBar, bars,
      sounds: [{ label, onsetBeat: fresh ? 0.5 : 0 }, { label: "Soft tap", onsetBeat: 1.5 }] };
    return { ...raw, derived: derivePulse(raw) };
  };
  const a = make(false), b = make(true);
  const example = (s: PulseState): CadenceExample<PulseState> => {
    const answer = pulseAnswer(s, spec.focus), d = s.derived;
    let prompt: string, hints: string[], explanation: string, wrong: [string, string], reasons: [string, string], ids: [string, string];
    switch (spec.focus) {
      case "count_beats":
        prompt = "Count the pulse spaces across the whole grid, including spaces with no sound. How many are there?";
        hints = ["Count every pulse space once. Do not count only the sound marks."];
        explanation = `${s.bars} ${s.bars === 1 ? "bar" : "bars"} with ${s.beatsPerBar} pulse spaces ${s.bars === 1 ? "gives" : "each give"} ${answer}. The ${label.toLowerCase()} and soft tap do not fill every space.`;
        wrong = [`${d.totalBeats + s.sounds.length} beats`, `${d.totalBeats + 1} beats`];
        reasons = [`The ${label.toLowerCase()} and soft tap are sound events, not extra pulse spaces. The grid has ${s.bars} equal ${s.bars === 1 ? "group" : "groups"} of ${s.beatsPerBar}.`, `The end edge after ${d.totalBeats} spaces is not another beat. Count spaces, not both edges.`];
        ids = ["sounds_are_pulse", "count_end_edge"]; break;
      case "on_or_off":
        prompt = `Where does the ${label.toLowerCase()} land in this grid?`;
        hints = ["Compare the first sound mark with the pulse lines and the thicker bar lines."];
        explanation = `${label} starts ${s.sounds[0]!.onsetBeat} pulse spaces after the first bar line: ${answer.toLowerCase()}.`;
        wrong = ["At a bar start", "Between beats", "On a beat inside the bar"].filter(x => x !== answer) as [string, string];
        reasons = wrong.map(w => `“${w}” does not fit ${label.toLowerCase()}: its mark is ${s.sounds[0]!.onsetBeat} spaces from the first bar line. Check whether it meets a line or sits halfway between.`) as [string, string];
        ids = ["ignore_subdivision", "confuse_bar_with_beat"]; break;
      case "strong_beat":
        prompt = "Which numbered beat begins the last bar? Count from the start of the whole grid.";
        hints = ["Follow the thick bar lines. Keep counting across bars."];
        explanation = `Bar starts are ${d.strongBeats.join(", ")}. ${answer} starts the last group; the soft tap between pulses does not move that start.`;
        wrong = [`Beat ${d.totalBeats}`, `Beat ${d.totalBeats + 1}`];
        reasons = [`Beat ${d.totalBeats} ends the last group; it does not start it. Each group has ${s.beatsPerBar} spaces.`, `Beat ${d.totalBeats + 1} would start a bar beyond this ${d.totalBeats}-beat grid.`]; ids = ["last_is_strong", "count_next_bar"]; break;
      case "seconds_per_beat":
        prompt = "At the marked tempo, how long is the gap from one pulse to the next?";
        hints = ["A minute has sixty seconds. Divide that time by the number of pulses in a minute."];
        explanation = `At ${s.tempoBpm} pulses per minute, divide 60 by ${s.tempoBpm}: ${answer}. Adding a soft tap between pulses does not change this gap.`;
        wrong = [cadenceQuantity(d.secondsPerBeat * 2, "second"), cadenceQuantity(d.secondsPerBeat / 2, "second")];
        reasons = [`That is the time for two pulses at ${s.tempoBpm} per minute, not the gap between neighbors.`, `That is half a pulse gap at ${s.tempoBpm} per minute. An extra sound between beats does not double the tempo.`]; ids = ["group_is_beat", "more_sounds_faster"]; break;
      default:
        prompt = "How many pulse spaces belong to each bar group?";
        hints = ["Look between neighboring thick lines, not across the whole phrase."];
        explanation = `The thick lines divide the grid into groups of ${s.beatsPerBar} pulse spaces: ${answer}. The two sound marks are a rhythm, not the grouping.`;
        wrong = ["2 in each group", "3 in each group", "4 in each group"].filter(x => x !== answer) as [string, string];
        reasons = wrong.map(w => `“${w}” crosses or misses a bar edge here. There are ${s.beatsPerBar} pulse spaces between the thick lines, even when the ${label.toLowerCase()} is silent.`) as [string, string]; ids = ["sounds_define_group", "ignore_barline"];
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const startRaw = { ...a, sounds: [{ label, onsetBeat: 1 }] };
  const start = { ...startRaw, derived: derivePulse(startRaw) };
  return pulseModelSchema.parse(cadenceWorkedModel({ kind: "pulse_grid", family: "music_beat_pulse", spec, segment, start, guided, fresh,
    construct: "A pulse keeps equal time, even when the sounds change.", opening: `Follow the equal spaces. ${label} is a sound placed on this pulse grid. Empty spaces still take time.`, why: "The grid measures the pulse. Extra sounds and silence change the rhythm, not the pulse spacing.",
    claim, claimPrompt: `A learner predicts “${fresh.answer}” for this grid. Does the grid support that prediction?`, claimHolds: pulseClaim(a, claim), reteach: `Trace the grid from left to right. Mark ${a.beatsPerBar} pulse spaces in each bar, across ${a.bars} ${a.bars === 1 ? "bar" : "bars"}. Keep the ${a.tempoBpm} pulses per minute separate from the ${a.sounds.length} sound marks.`,
    createPrompt: "Plan a pulse pattern. You can tap, use a switch, or just follow the grid silently. Nothing here is scored.", createLabels: ["Start with the first grid", "Start with the second grid"], reflectionStems: ["The pulse keeps going when…", "I placed a sound…"] }));
}
