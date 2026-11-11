import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { cadenceQuantity } from "./cadence-copy.js";

export const PULSE_GLYPHS = { beat: "●", silence: "○", bar: "|" } as const;
export const PULSE_FOCUSES = ["count_beats", "on_or_off", "strong_beat", "seconds_per_beat", "beat_group", "tempo_direction", "new_tempo", "held_seconds", "return_tempo"] as const;
export const PULSE_SCENARIOS = ["drum-circle", "silent-walk", "lantern-parade"] as const;
const pulseInput = z.object({ highlight: z.boolean().optional(), tempoBpm: z.number().int().min(30).max(240), beatsPerBar: z.union([z.literal(2), z.literal(3), z.literal(4)]), bars: z.number().int().min(1).max(4), tempoPlan: z.array(z.number().int().min(30).max(240)).min(3).max(8).optional(), modulation: z.object({ oldUnits: z.number().int().min(1).max(16), newUnits: z.number().int().min(1).max(16) }).strict().optional(), holdBeats: z.number().int().min(2).max(4).optional(), sounds: z.array(z.object({ label: z.string().min(1).max(40), onsetBeat: z.number().nonnegative().multipleOf(0.5) }).strict()).max(32) }).strict();
const pulseFacts = z.object({ tempoDirection: z.string().optional(), newTempo: z.number().optional(), heldSeconds: z.number().optional(), returnTempo: z.number().optional(), pulseGapsSeconds: z.array(z.number()).optional(), totalBeats: z.number().int(), secondsPerBeat: z.number(), onBeat: z.array(z.string()), offBeat: z.array(z.string()), strongBeats: z.array(z.number().int()), events: z.array(cadenceEventSchema) }).strict();
export const pulseStateSchema = pulseInput.extend({ derived: pulseFacts }).superRefine((s, ctx) => {
  if (s.sounds.some(n => n.onsetBeat >= s.bars * s.beatsPerBar) || new Set(s.sounds.map(n => n.label)).size !== s.sounds.length) ctx.addIssue({ code: "custom", message: "Sounds need unique labels and must fit the grid" });
});
export type PulseState = z.infer<typeof pulseStateSchema>;
export function derivePulse(s: z.infer<typeof pulseInput>): PulseState["derived"] {
  return { ...(s.tempoPlan ? { tempoDirection: s.tempoPlan.every(n => n === s.tempoPlan![0]) ? "Steady pulse" : s.tempoPlan.at(-1)! > s.tempoPlan[0]! ? "Faster pulse" : "Slower pulse", returnTempo: s.tempoPlan.at(-1), pulseGapsSeconds: s.tempoPlan.map(n => 60 / n) } : {}), ...(s.modulation ? { newTempo: s.tempoBpm * s.modulation.newUnits / s.modulation.oldUnits } : {}), ...(s.holdBeats ? { heldSeconds: s.holdBeats * 60 / s.tempoBpm } : {}), totalBeats: s.beatsPerBar * s.bars, secondsPerBeat: Math.round(6000 / s.tempoBpm) / 100,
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
    case "tempo_direction": if (!d.tempoDirection) throw new Error("Missing tempo plan"); return d.tempoDirection;
    case "new_tempo": if (!d.newTempo) throw new Error("Missing shared duration"); return `${d.newTempo} pulses per minute`;
    case "held_seconds": if (!d.heldSeconds) throw new Error("Missing held ending"); return cadenceQuantity(d.heldSeconds, "second");
    case "return_tempo": if (!d.returnTempo) throw new Error("Missing return"); return `${d.returnTempo} pulses per minute`;
    default: throw new Error("Unknown pulse question");
  }
}
export function pulseClaim(s: PulseState, c: { type: string; params: Record<string, string | number> }): boolean { return pulseAnswer(s, c.type) === c.params.answer; }
export function pulseCreateValid(s: PulseState): boolean { return pulseStateSchema.safeParse(s).success; }
export const pulseModelSchema = cadenceModelSchemaForKind("pulse_grid", { state: pulseStateSchema, asks: [...PULSE_FOCUSES], focuses: [...PULSE_FOCUSES], claims: [...PULSE_FOCUSES], derive: derivePulse, answer: pulseAnswer, claim: pulseClaim, createValid: pulseCreateValid });
function generateTempoPulse(spec: CadenceSpec, segment: string) {
  const make = (role: number): PulseState => {
    const raw: z.infer<typeof pulseInput> = { tempoBpm: 60, beatsPerBar: 4, bars: 2, sounds: [{ label: "Bell tap", onsetBeat: 0 }, { label: "Held bell", onsetBeat: 4 }] };
    if (spec.focus === "tempo_direction") raw.tempoPlan = role === 0 ? [60, 80, 120] : role === 1 ? [120, 80, 60] : [60, 60, 60];
    if (spec.focus === "return_tempo") { raw.tempoBpm = [60, 80, 96][role]!; raw.tempoPlan = role === 0 ? [60, 48, 60] : role === 1 ? [80, 60, 80] : [96, 80, 96]; }
    if (spec.focus === "held_seconds") { raw.tempoPlan = [120, 80, 60]; raw.holdBeats = role + 2; }
    if (spec.focus === "new_tempo") { raw.tempoBpm = role === 2 ? 100 : 120; raw.modulation = { oldUnits: [8, 6, 2][role]!, newUnits: 4 }; }
    return { ...raw, derived: derivePulse(raw) };
  };
  const example = (state: PulseState): CadenceExample<PulseState> => {
    const d = state.derived, answer = pulseAnswer(state, spec.focus);
    const prompt = spec.focus === "tempo_direction" ? `Follow ${state.tempoPlan!.join(" → ")} pulses per minute. How does the pulse change?` : spec.focus === "new_tempo" ? `At ${state.tempoBpm} pulses per minute, a duration of ${state.modulation!.oldUnits} small boxes becomes ${state.modulation!.newUnits} boxes at the new tempo. What is the new pulse rate?` : spec.focus === "held_seconds" ? `Slow through ${state.tempoPlan!.join(", ")} pulses per minute. At the closing tempo hold the bell for ${state.holdBeats} pulse lengths. How long is the hold?` : `Tempo marks in pulses per minute: ${state.tempoPlan!.join(" → ")}. What pulse rate returns at the phrase close?`;
    const explanation = spec.focus === "tempo_direction" ? `Tempo moves from ${state.tempoPlan![0]} to ${state.tempoPlan!.at(-1)} pulses per minute: ${answer.toLowerCase()}. More pulses per minute mean shorter gaps.` : spec.focus === "new_tempo" ? `Keep the shared duration fixed: ${state.tempoBpm} multiplied by ${state.modulation!.newUnits}/${state.modulation!.oldUnits} gives ${answer}.` : spec.focus === "held_seconds" ? `The closing ${state.tempoBpm} pulses per minute gives one second per pulse. Hold ${state.holdBeats} pulse lengths: ${answer}.` : `After the flexible middle, the final mark restores ${answer}. A temporary stretch does not erase the reference pulse.`;
    const wrong = spec.focus === "tempo_direction" ? ["Faster pulse", "Slower pulse", "Steady pulse"].filter(x => x !== answer) : spec.focus === "held_seconds" ? [cadenceQuantity(d.heldSeconds! + 1, "second"), cadenceQuantity(d.heldSeconds! * 2, "second")] : spec.focus === "new_tempo" ? [`${state.tempoBpm} pulses per minute`, `${state.tempoBpm * state.modulation!.oldUnits / state.modulation!.newUnits} pulses per minute`] : [`${state.tempoPlan![1]} pulses per minute`, `${state.tempoPlan![0]! + state.tempoPlan![1]!} pulses per minute`];
    const feedback = (label: string, i: number) => {
      if (spec.focus === "tempo_direction") return label === "Steady pulse" ? `That ignores the changed spacing. The rate starts at ${state.tempoPlan![0]} and ends at ${state.tempoPlan!.at(-1)} pulses per minute; unequal rates do not keep equal time gaps.` : label === "Faster pulse" ? `That reverses or invents an increase. The printed rate goes from ${state.tempoPlan![0]} to ${state.tempoPlan!.at(-1)} pulses per minute, not to a larger rate.` : `That confuses more pulses with longer gaps. The rate goes from ${state.tempoPlan![0]} to ${state.tempoPlan!.at(-1)} pulses per minute, not to a smaller rate.`;
      if (spec.focus === "held_seconds") return i ? `That uses half the closing tempo and doubles each pulse length. At ${state.tempoBpm} pulses per minute, a pulse is one second, not two; hold only ${state.holdBeats} such lengths.` : `That counts the closing edge as an extra pulse. The mark requests ${state.holdBeats} pulse lengths at ${state.tempoBpm} pulses per minute; the ending adds no further second.`;
      if (spec.focus === "new_tempo") return i ? `That reverses the duration ratio. To keep time equal, multiply ${state.tempoBpm} by new ${state.modulation!.newUnits} over old ${state.modulation!.oldUnits}, not old over new.` : `That keeps the old rate despite a changed beat value. The shared span changes from ${state.modulation!.oldUnits} boxes to ${state.modulation!.newUnits}; ${state.tempoBpm} pulses per minute cannot stay unchanged.`;
      return i ? `That adds successive tempo marks as if they were durations. The rates ${state.tempoPlan![0]} and ${state.tempoPlan![1]} apply at different moments; follow the final mark instead of summing them.` : `That freezes at the temporary middle rate ${state.tempoPlan![1]}. The last mark restores ${state.tempoPlan!.at(-1)} pulses per minute, so the flexible middle does not become the ending tempo.`;
    };
    return { state, prompt, answer, explanation, hints: [spec.focus === "new_tempo" ? "The shared duration takes the same real time on both sides of the change." : "Follow the printed tempo plan. Do not count sound marks as extra pulses."], distractors: wrong.map((label, i) => ({ label, misconception: `${spec.focus}_${i ? "reversed_or_added_reference" : "ignored_closing_relation"}`, feedback: feedback(label, i) })) };
  };
  const guided = example(make(0)), fresh = example(make(1)), state = make(2), demo = { ...example(state), look: `This separate plan starts from ${state.tempoBpm} pulses per minute. Its grid has ${state.bars} bars.`, mark: state.modulation ? `Keep the duration fixed while ${state.modulation.oldUnits} small boxes become ${state.modulation.newUnits}.` : state.holdBeats ? `Mark ${state.holdBeats} held pulse lengths at the closing ${state.tempoBpm} pulses per minute.` : `Follow the successive tempo marks: ${state.tempoPlan!.join(", ")}.` };
  const claim = { type: spec.focus, params: { answer: fresh.answer } };
  return pulseModelSchema.parse(cadenceWorkedModel({ kind: "pulse_grid", family: "music_beat_pulse", spec, segment, demo, guided, fresh, construct: "Tempo marks describe pulse spacing; holds and shared durations need exact timing.", opening: demo.look, why: "A tempo change alters the time between pulses. A metric modulation preserves the stated shared duration instead.", claim, claimPrompt: `A learner predicts “${fresh.answer}” for this plan. Does the written timing support it?`, claimHolds: pulseClaim(guided.state, claim), reteach: `Read the reference ${guided.state.tempoBpm} pulses per minute. Follow ${guided.state.tempoPlan?.join(", ") ?? "the shared duration"} before computing the closing timing.`, createPrompt: "Choose a timing plan and describe a change in pulse spacing or a held ending. Silent planning is welcome; nothing here is scored.", createLabels: ["Use the first timing plan", "Use the second timing plan"], reflectionStems: ["The reference pulse…", "My timing change would…"] }));
}
export function generatePulseModel(spec: CadenceSpec, segment: string, variant = 0) {
  if (!PULSE_FOCUSES.includes(spec.focus as typeof PULSE_FOCUSES[number]) || !PULSE_SCENARIOS.includes(spec.scenario as typeof PULSE_SCENARIOS[number])) throw new Error("Unknown pulse lesson");
  if (["tempo_direction", "new_tempo", "held_seconds", "return_tempo"].includes(spec.focus)) return generateTempoPulse(spec, segment);
  const scene = PULSE_SCENARIOS.indexOf(spec.scenario as typeof PULSE_SCENARIOS[number]);
  const label = ["Drum tap", "Footstep", "Bell tap"][scene]!;
  const make = (fresh: boolean, demo = false): PulseState => {
    // Variants 0 and 1 demonstrate a four-beat bar. Variant 2 is the
    // parallel example for a lesson whose scored answer is that count: the
    // demonstration uses a three-beat bar and the fresh task two-beat bars
    // over two more bars, so the same counting is taught and no grid has a
    // total, or a strong beat, of four.
    // Scoped to the one case that needs it (early-grade beat counting); every
    // other focus and band keeps its existing variant 2.
    const parallel = variant >= 2 && spec.focus === "count_beats" && spec.gradeBand === "prek2";
    const beatsPerBar = demo ? (parallel ? 3 as const : 4 as const) : fresh && !parallel ? 3 as const : 2 as const;
    const baseBars = demo && spec.focus === "strong_beat" ? 4 : spec.gradeBand === "prek2" ? (fresh && spec.focus === "strong_beat" ? 2 : 1) : spec.gradeBand === "35" ? 2 : spec.gradeBand === "68" ? 3 : 4;
    const bars = parallel && fresh ? baseBars + 2 : baseBars;
    const raw = { tempoBpm: demo ? 40 : fresh ? 120 : variant % 2 ? 80 : 60, beatsPerBar, bars,
      sounds: [{ label, onsetBeat: demo ? 1 : fresh ? 0.5 : 0 }, { label: "Soft tap", onsetBeat: 1.5 }] };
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
        explanation = `The ${label.toLowerCase()} is ${s.sounds[0]!.onsetBeat === 0 ? "right on the first bar line" : `${cadenceQuantity(s.sounds[0]!.onsetBeat, "pulse space")} from the first bar line`}: ${answer.toLowerCase()}.`;
        wrong = ["At a bar start", "Between beats", "On a beat inside the bar"].filter(x => x !== answer) as [string, string];
        reasons = wrong.map(w => w === "Between beats" ? `That splits a pulse that is already on a grid line. The ${label.toLowerCase()} meets a pulse line in this group of ${s.beatsPerBar}.` : w === "At a bar start" ? `That resets the bar too early. Bar starts are ${d.strongBeats.join(", ")}, whereas the ${label.toLowerCase()} is inside the group.` : `That treats every pulse line as an interior beat. The ${label.toLowerCase()} ${s.sounds[0]!.onsetBeat === 0 ? "meets the thick opening bar line" : "sits halfway between two pulse lines"}, not an interior pulse line.`) as [string, string];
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
        reasons = wrong.map((w, i) => i ? `That joins spaces across a thick bar line. Only ${s.beatsPerBar} pulse spaces lie inside one bar, even when the ${label.toLowerCase()} is silent.` : `That counts sound marks instead of the bar width. The ${label.toLowerCase()} and soft tap do not set the group of ${s.beatsPerBar} pulse spaces.`) as [string, string]; ids = ["sounds_define_group", "ignore_barline"];
    }
    return { state: s, prompt, hints, answer, explanation, distractors: wrong.map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })) };
  };
  const guided = example(a), fresh = example(b), claim = { type: spec.focus, params: { answer: fresh.answer } };
  const demoState = make(false, true), demo = { ...example(demoState), look: `This separate grid has ${demoState.bars} ${demoState.bars === 1 ? "bar" : "bars"} with ${demoState.beatsPerBar} pulse spaces apiece.`, mark: `Mark its bar starts: ${demoState.derived.strongBeats.join(", ")}. The tempo reference is ${demoState.tempoBpm} pulses per minute.` };
  if (spec.focus === "strong_beat") demo.explanation = `The final group opens at pulse number ${demoState.derived.strongBeats.at(-1)}. Keep counting across the ${demoState.bars} groups of ${demoState.beatsPerBar}.`;
  return pulseModelSchema.parse(cadenceWorkedModel({ kind: "pulse_grid", family: "music_beat_pulse", spec, segment, demo, guided, fresh,
    construct: "A pulse keeps equal time, even when the sounds change.", opening: `Follow the equal spaces. ${label} is a sound placed on this pulse grid. Empty spaces still take time.`, why: "The grid measures the pulse. Extra sounds and silence change the rhythm, not the pulse spacing.",
    claim, claimPrompt: `A learner predicts “${fresh.answer}” for this grid. Does the grid support that prediction?`, claimHolds: pulseClaim(a, claim), reteach: `Trace the grid from left to right. Mark ${a.beatsPerBar} pulse spaces in each bar, across ${a.bars} ${a.bars === 1 ? "bar" : "bars"}. Keep the ${a.tempoBpm} pulses per minute separate from the ${a.sounds.length} sound marks.`,
    createPrompt: "Plan a pulse pattern. You can tap, use a switch, or just follow the grid silently. Nothing here is scored.", createLabels: ["Start with the first grid", "Start with the second grid"], reflectionStems: ["The pulse keeps going when…", "I placed a sound…"] }));
}
