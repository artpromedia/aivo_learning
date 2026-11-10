import { z } from "zod";
import { cadenceEqual, cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const PRACTICE_FOCUSES = ["next_tempo", "isolate_bar", "percent_target"] as const;
export const PRACTICE_SCENARIOS = ["master-complex-rhythms", "faster-syncopation"] as const;
const bar = z.object({ bar: z.number().int().min(1).max(16), notes: z.number().int().min(1).max(32), feature: z.string().min(1).max(100) }).strict();
const run = z.object({ bpm: z.number().int().min(32).max(200), bars: z.array(z.number().int().min(1).max(16)).min(1).max(16), clean: z.boolean() }).strict();
const input = z.object({ highlight: z.boolean().optional(), instrument: z.string().min(1).max(40), targetBpm: z.number().int().min(40).max(200), bars: z.array(bar).min(2).max(16), runs: z.array(run).min(1).max(12) }).strict();
const facts = z.object({ requiredCleanRuns: z.literal(3), incrementBpm: z.literal(8), percentOfTarget: z.array(z.number()), hardestBar: z.number(), nextBpm: z.number(), cleanStreak: z.number(), ready: z.boolean(), events: z.array(cadenceEventSchema) }).strict();
export const practiceStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (new Set(s.bars.map(b => b.bar)).size !== s.bars.length || s.runs.some(r => r.bpm > s.targetBpm || new Set(r.bars).size !== r.bars.length || r.bars.some(b => !s.bars.some(item => item.bar === b)))) ctx.addIssue({ code: "custom", message: "Runs must refer to unique planned bars within the target tempo" });
  try { if (!cadenceEqual(s.derived, derivePractice(s))) ctx.addIssue({ code: "custom", message: "Practice facts must match engine" }); } catch { ctx.addIssue({ code: "custom", message: "Invalid practice plan" }); }
});
export type PracticeState = z.infer<typeof practiceStateSchema>;
export function derivePractice(s: z.infer<typeof input>): z.infer<typeof facts> {
  const current = s.runs.at(-1); if (!current) throw new Error("A practice run is needed");
  let cleanStreak = 0;
  for (const r of [...s.runs].reverse()) { if (!r.clean || r.bpm !== current.bpm || JSON.stringify([...r.bars].sort((a,b) => a-b)) !== JSON.stringify([...current.bars].sort((a,b) => a-b))) break; cleanStreak++; }
  return { requiredCleanRuns: 3, incrementBpm: 8, percentOfTarget: s.runs.map(r => Math.round(100 * r.bpm / s.targetBpm)), hardestBar: [...s.bars].sort((a,b) => b.notes-a.notes || a.bar-b.bar)[0]!.bar, nextBpm: Math.min(s.targetBpm, current.bpm + (cleanStreak >= 3 ? 8 : 0)), cleanStreak, ready: current.bpm === s.targetBpm && cleanStreak >= 3, events: [] };
}
export function practiceAnswer(s: PracticeState, ask: string): string {
  const d = derivePractice(s);
  switch (ask) {
    case "next_tempo": return d.nextBpm + " beats per minute";
    case "isolate_bar": return "Bar " + d.hardestBar;
    case "percent_target": return d.percentOfTarget.at(-1) + " percent of target speed";
    default: throw new Error("Unknown practice question");
  }
}
export const practiceClaim = (s: PracticeState, c: { type: string; params: Record<string, string | number> }) => practiceAnswer(s, c.type) === c.params.answer;
export const practiceCreateValid = (s: PracticeState) => practiceStateSchema.safeParse(s).success;
export const practiceModelSchema = cadenceModelSchemaForKind("practice_loop", { state: practiceStateSchema, asks: [...PRACTICE_FOCUSES], focuses: [...PRACTICE_FOCUSES], claims: [...PRACTICE_FOCUSES], derive: derivePractice, answer: practiceAnswer, claim: practiceClaim, createValid: practiceCreateValid });
export function generatePracticeModel(spec: CadenceSpec, segment: string) {
  if (!(PRACTICE_SCENARIOS as readonly string[]).includes(spec.scenario) || !(PRACTICE_FOCUSES as readonly string[]).includes(spec.focus)) throw new Error("Unknown practice binding");
  const example = (n: number): CadenceExample<PracticeState> & { look: string; mark: string } => {
    const targetBpm = spec.gradeBand === "prek2" ? 80 : 120, bpm = (spec.gradeBand === "prek2" ? [40,50,60] : [60,72,84])[n]!, bars = [1,2,3].map((bar, i) => ({ bar, notes: i === n ? (spec.gradeBand === "prek2" ? 8 : 16) : 2 + i * 2, feature: i === n ? spec.scenario === "faster-syncopation" ? "Repeated offbeat entries" : "Dense changing subdivisions" : "Evenly spaced attacks" }));
    const runs = Array.from({ length: n === 0 ? 1 : 3 }, () => ({ bpm, bars: [n + 1], clean: true }));
    const draft = { instrument: "Practice pad", targetBpm, bars, runs }, state = { ...draft, derived: derivePractice(draft) }, answer = practiceAnswer(state, spec.focus), d = state.derived;
    const choices = spec.focus === "isolate_bar" ? ["Bar 1", "Bar 2", "Bar 3"] : spec.focus === "next_tempo" ? [answer, (d.nextBpm === bpm ? bpm + 8 : bpm) + " beats per minute", targetBpm + " beats per minute"] : [answer, "100 percent of target speed", (d.percentOfTarget.at(-1)! + 10) + " percent of target speed"];
    const prompt = spec.focus === "isolate_bar" ? "Under this planner’s rule, which bar should be isolated first?" : spec.focus === "next_tempo" ? "Apply the displayed tempo rule. What speed should the next run use?" : "What proportion of the target speed does the final run use?";
    const evidence = "The last run uses " + bpm + " beats per minute against a target of " + targetBpm + ", with " + d.cleanStreak + (d.cleanStreak === 1 ? " matching run" : " matching runs") + " in a row; bar " + (n + 1) + " has " + bars[n]!.notes + " note attacks";
    return { state, answer, prompt, hints: ["Compare one bar and one speed at a time. A clean run is a written observation, not an automatic judgment."], look: "Read this separate plan for " + bars.length + " bars at a target of " + targetBpm + " beats per minute.", mark: "At " + bpm + " beats per minute the matching streak is " + d.cleanStreak + ". Add " + d.incrementBpm + " only after " + d.requiredCleanRuns + " matching runs on the same bars at the same speed, capped at " + targetBpm + ".", explanation: answer + ". " + evidence + ".",
      distractors: choices.filter(c => c !== answer).map((label, i) => ({ label, misconception: i ? "jump-to-whole-target" : "ignore-local-run-rule", feedback: i ? "That jumps to the whole target or a different bar without the required evidence. " + evidence + "." : "That changes the speed or chosen bar before checking its count. " + evidence + ". Apply the rule to this small section." })) };
  };
  const guided = example(0), fresh = example(1), demo = example(2);
  return cadenceWorkedModel({ kind: "practice_loop", family: "music_instrumental_practice", spec, segment, guided, fresh, demo, opening: demo.look, construct: "A small, counted practice loop is more useful than rushing through the whole piece.", why: "A repeatable rule changes one demand at a time; it does not measure mastery.", claim: { type: spec.focus, params: { answer: guided.distractors[0]!.label } }, claimPrompt: "A player wants to jump ahead without checking the local practice record. Does the plan support that?", claimHolds: false, reteach: "At " + guided.state.runs.at(-1)!.bpm + " beats per minute, count the uninterrupted matching runs backward. One clean run is not three; the target is a cap, not a requirement to rush.", createPrompt: "Write a private practice loop, or tap its rhythm without an instrument. No recording is needed.", createLabels: ["Plan the first small loop", "Plan the second small loop"], reflectionStems: ["I isolated this bar because…", "My next change follows this evidence…"] });
}
