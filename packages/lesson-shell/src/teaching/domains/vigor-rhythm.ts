import { z } from "zod";
import { vigorEqual, vigorModelSchemaForKind, type VigorSpec } from "./vigor-schema.js";
import { buildVigorStoryboard } from "./vigor-storyboard.js";

export const RHYTHM_MOVES = ["clap", "tap knees", "sway", "step", "reach", "nod"] as const;
export const RHYTHM_FOCUSES = ["count_move", "pattern_form", "total_counts"] as const;
export const RHYTHM_SCENARIOS = ["song-cards", "mirror-cards", "travel-cards", "rope-cards"] as const;
const form = z.enum(["AB", "ABA", "AABB", "none"]);
const landing = z.object({ count: z.number().int(), move: z.enum(RHYTHM_MOVES) }).strict();
const facts = z.object({ totalCounts: z.number().int(), landings: z.array(landing), countsPerMove: z.array(z.object({ move: z.enum(RHYTHM_MOVES), counts: z.array(z.number().int()), total: z.number().int() }).strict()), unalignedMoves: z.array(z.number().int()), patternForm: form, repeats: z.boolean() }).strict();
const rawState = z.object({ title: z.string().min(1).max(80), beatsPerBar: z.number().int().min(2).max(4), bars: z.number().int().min(1).max(4), steps: z.array(z.object({ beat: z.number().finite().min(1).max(17), move: z.enum(RHYTHM_MOVES), level: z.enum(["low", "middle", "high"]) }).strict()).min(1).max(16), repeatPattern: form.optional(), askCount: z.number().int().min(1).max(16), derived: facts }).strict();
export type RhythmState = z.infer<typeof rawState>;
export function deriveRhythm(s: Omit<RhythmState, "derived">): RhythmState["derived"] {
  const totalCounts = s.beatsPerBar * s.bars;
  const unalignedMoves = s.steps.flatMap((step, i) => Number.isInteger(step.beat) && step.beat >= 1 && step.beat <= totalCounts ? [] : [i]);
  const landings = s.steps.filter(step => Number.isInteger(step.beat) && step.beat <= totalCounts).map(step => ({ count: step.beat, move: step.move })).sort((a, b) => a.count - b.count);
  const countsPerMove = RHYTHM_MOVES.map(move => { const counts = landings.filter(l => l.move === move).map(l => l.count); return { move, counts, total: counts.length }; });
  const moves = landings.map(l => l.move), names = [...new Set(moves)];
  const symbols = moves.map(m => names.indexOf(m) === 0 ? "A" : names.indexOf(m) === 1 ? "B" : "C").join("");
  const patternForm = (["AB", "ABA", "AABB"] as const).find(p => names.length === 2 && symbols.length >= p.length * 2 && symbols.length % p.length === 0 && p.repeat(symbols.length / p.length) === symbols) ?? "none";
  return { totalCounts, landings, countsPerMove, unalignedMoves, patternForm, repeats: patternForm !== "none" };
}
export const rhythmStateSchema = rawState.superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(s.steps.map(step => step.beat)).size !== s.steps.length) issue("Only one move may land on each count");
  if (s.askCount > s.beatsPerBar * s.bars) issue("Question count must be on the timeline");
  if (s.repeatPattern !== undefined && s.repeatPattern !== deriveRhythm(s).patternForm) issue("Pattern must match timeline");
  if (!vigorEqual(s.derived, deriveRhythm(s))) issue("Derived timeline must match engine");
});
export function rhythmAnswer(s: RhythmState, focus: string): string {
  const d = deriveRhythm(s);
  if (d.unalignedMoves.length) throw new Error("Align moves before asking a question");
  if (focus === "total_counts") return `${d.totalCounts} counts`;
  if (focus === "pattern_form") return d.patternForm === "none" ? "No repeating form" : d.patternForm;
  if (focus === "count_move") return d.landings.find(l => l.count === s.askCount)?.move ?? "No new move";
  throw new Error("Unsupported rhythm question");
}
export const rhythmClaim = (s: RhythmState, c: { type: string; params: Record<string, string | number> }) => {
  if (Object.keys(c.params).join() !== "answer") throw new Error("Invalid claim parameters");
  return rhythmAnswer(s, c.type) === c.params.answer;
};
export const rhythmModelSchema = vigorModelSchemaForKind("rhythm_sequence", { state: rhythmStateSchema, asks: [...RHYTHM_FOCUSES], focuses: [...RHYTHM_FOCUSES], claims: [...RHYTHM_FOCUSES], derive: deriveRhythm, answer: rhythmAnswer, claim: rhythmClaim, applyValid: s => !deriveRhythm(s).unalignedMoves.length });
export function rhythmScene(scenario: string, variant: number): RhythmState {
  if (!RHYTHM_SCENARIOS.includes(scenario as typeof RHYTHM_SCENARIOS[number])) throw new Error("Unknown rhythm scenario");
  const i = ((variant % 3) + 3) % 3;
  const patterns = ["ABAB", "ABAABA", "AABBAABB"], pair = i === 2 ? (scenario === "mirror-cards" ? ["clap", "tap knees"] as const : ["reach", "nod"] as const) : scenario === "mirror-cards" ? ["reach", "nod"] as const : scenario === "travel-cards" ? ["step", "sway"] as const : ["clap", "tap knees"] as const;
  const raw = { title: ({ "song-cards": "Song picture cards", "mirror-cards": "Mirror picture cards", "travel-cards": "Travel picture cards", "rope-cards": "Rope rhythm picture cards" } as Record<string, string>)[scenario]!, beatsPerBar: i + 2, bars: i === 2 ? 4 : 2, steps: [...patterns[i]!].map((letter, j) => ({ beat: i === 2 ? j * 2 + 1 : j + 1, move: pair[letter === "A" ? 0 : 1], level: "middle" as const })), askCount: i === 1 ? 2 : 1 };
  return { ...raw, derived: deriveRhythm(raw) };
}
export function rhythmChoices(s: RhythmState, focus: string) {
  const d = deriveRhythm(s), answer = rhythmAnswer(s, focus);
  const wrong = focus === "pattern_form" ? ["AB", "ABA", "AABB"].filter(p => p !== answer).slice(0, 1).map(p => ({ label: p, misconception: "repeat_means_same_move", feedback: `${s.title}: ${p} groups the letters differently. Read every move in order; the repeated group here is ${d.patternForm}. Repeating can include different moves.` })).concat([{ label: "No repeating form", misconception: "repeat_means_same_move_only", feedback: `${s.title}: Different moves can repeat as a group. This timeline repeats ${d.patternForm}; it does not need to use only one move.` }]) : focus === "total_counts" ? [{ label: `${s.steps.length < d.totalCounts ? s.steps.length : new Set(s.steps.map(step => step.move)).size} counts`, misconception: "count_move_names", feedback: `${s.title}: ${s.steps.length < d.totalCounts ? "Counting move starts skips boxes with no new move." : "Counting different move names skips repeated counts."} Each bar has ${s.beatsPerBar} counts and there are ${s.bars} bars.` }, { label: `${d.totalCounts + 1} counts`, misconception: "count_start_twice", feedback: `${s.title}: Adding a count before the first box counts the start twice. Count the ${s.bars} bars of ${s.beatsPerBar} boxes, not an extra starting box.` }] : RHYTHM_MOVES.filter(move => move !== answer).slice(0, 2).map(move => ({ label: move, misconception: move === d.landings[0]!.move ? "start_move_everywhere" : "ignore_count_position", feedback: `${s.title}: ${move} is ${d.countsPerMove.find(m => m.move === move)!.counts.length ? `on counts ${d.countsPerMove.find(m => m.move === move)!.counts.join(", ")}` : "not on this timeline"}. Trace to box ${s.askCount}; its label is ${answer}.` }));
  return [{ label: answer }, ...wrong];
}
export function generateRhythmModel(spec: VigorSpec, segment: string, variant = 0) {
  if (!RHYTHM_FOCUSES.includes(spec.focus as typeof RHYTHM_FOCUSES[number])) throw new Error("Unknown rhythm focus");
  return rhythmModelSchema.parse(buildVigorStoryboard(spec, segment, variant, {
    kind: "rhythm_sequence", family: "pe_dance_rhythm", construct: "Read a still timeline of movement counts and repeating groups. No tempo or physical practice is required.", scene: rhythmScene, answer: rhythmAnswer, choices: rhythmChoices,
    prompt: (s, f) => f === "count_move" ? `Which move lands on count ${s.askCount} on the picture timeline?` : f === "pattern_form" ? "Which letter group repeats on the picture timeline? Different letters mean different moves." : "How many counts does the whole picture sequence take?",
    hints: (s, f) => f === "count_move" ? [`On ${s.title}, begin at the first numbered box.`, `Trace the boxes in order until box ${s.askCount}.`, "Read the move written there, rather than choosing a move because it appears often."] : f === "pattern_form" ? [`On ${s.title}, match each letter to its move.`, "Compare the first group of boxes with the next group.", "Check the whole repeated group; two different moves can belong to one pattern."] : [`On ${s.title}, find the bar boundaries.`, `Each bar has ${s.beatsPerBar} count boxes, even when a move is repeated.`, `Count every box in all ${s.bars} bars; do not count just the different move names.`],
    explain: s => `In ${s.title.toLowerCase()}, there are ${deriveRhythm(s).totalCounts} count boxes. Read ${s.steps.map(step => step.move).join(", ")}. The repeated group is ${deriveRhythm(s).patternForm}.`,
    why: s => `The ${s.bars} bars each have ${s.beatsPerBar} count boxes. ${s.steps.length < deriveRhythm(s).totalCounts ? "Boxes without a new move still count." : "A repeated move still uses its own box."} No music or tempo is needed to read the diagram.`,
    apply: "Plan a still picture sequence. Describe it, point to its counts, or watch a worked example. You may choose seated claps, knee taps, nods, or imagined moves instead of traveling or using a rope.", knowledge: "These questions check count positions, repeating forms, and total counts on a static timeline.", safety: "This is a still storyboard, not a timed exercise. If choosing movement, use clear space and comfortable seated or wheeled options; stop if dizzy or uncomfortable.",
  }));
}
