import { z } from "zod";

export const COMPASS_KINDS = ["compass_routine_sequence", "compass_plan_timeline", "compass_money_ledger", "compass_check_revise", "compass_sort_rules", "compass_safe_choice"] as const;
export const COMPASS_FAMILIES = ["COM-E01", "COM-E02", "COM-E03", "COM-E04", "COM-E05", "COM-E06", "COM-E07", "COM-E08", "COM-E09", "COM-E10", "COM-E11", "COM-L01", "COM-L02", "COM-L03", "COM-L04", "COM-L05", "COM-L06", "COM-L07", "COM-L08", "COM-L09", "COM-L10", "COM-L11", "COM-L12"] as const;
export const COMPASS_GRADE_BANDS = ["prek2", "35", "68", "912"] as const;
export type CompassKind = typeof COMPASS_KINDS[number];
export type CompassFamily = typeof COMPASS_FAMILIES[number];
export type CompassGradeBand = typeof COMPASS_GRADE_BANDS[number];
export interface CompassSpec { focus: string; scenario: string; gradeBand: CompassGradeBand }
export interface CompassClaim { type: string; params: Record<string, string | number> }
export interface CompassTask<S> { id: string; prompt: string; state: S; ask: string; choices: { label: string; feedback?: string; misconception?: string }[]; correct: number; hints: string[]; right: string }
export interface CompassBeat<S> { id: string; state: S; caption: string; why?: string }
export interface CompassModel<S> {
  kind: CompassKind; family: CompassFamily; focus: string; construct: string;
  beats: CompassBeat<S>[]; guided: CompassTask<S>;
  misconception: { id: string; prompt: string; state: S; claim: CompassClaim; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: CompassBeat<S>[]; fresh: CompassTask<S> };
  apply: { prompt: string; options: { id: string; label: string; state: S }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export function compassFamiliesForKind(kind: CompassKind): readonly CompassFamily[] {
  switch (kind) {
    case "compass_routine_sequence": return ["COM-E01", "COM-E02", "COM-L01", "COM-L02"];
    case "compass_plan_timeline": return ["COM-E05", "COM-E07", "COM-E10", "COM-E11", "COM-L08", "COM-L12"];
    case "compass_money_ledger": return ["COM-L04"];
    case "compass_check_revise": return ["COM-E08", "COM-E09", "COM-L05", "COM-L10", "COM-L11", "COM-L12"];
    case "compass_sort_rules": return ["COM-E04", "COM-E06", "COM-L03"];
    case "compass_safe_choice": return ["COM-E03", "COM-L06", "COM-L07", "COM-L09"];
  }
}
export const compassEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && compassEqual(x[k], y[k]));
};
export function compassChoicePosition(segment: string, id: string): number {
  return Array.from(`${segment}:${id}`).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) % 3;
}
export function compassModelSchemaForKind<S extends z.ZodTypeAny>(kind: CompassKind, family: CompassFamily, config: {
  state: S; asks: [string, ...string[]]; focuses: [string, ...string[]]; claims: [string, ...string[]];
  derive: (s: z.infer<S>) => unknown; answer: (s: z.infer<S>, ask: string) => string;
  claim: (s: z.infer<S>, c: CompassClaim) => boolean;
  applyValid: (s: z.infer<S>, focus: string) => boolean;
}): z.ZodType<CompassModel<z.infer<S>>> {
  if (!compassFamiliesForKind(kind).includes(family)) throw new Error("Family is not allowed for kind");
  const copy = (n: number) => z.string().trim().min(1).max(n);
  const state = config.state.superRefine((s, ctx) => {
    try { if (!compassEqual(s.derived, config.derive(s))) ctx.addIssue({ code: "custom", message: "Derived facts must match engine" }); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid engine state" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(200).optional() }).strict();
  const task = z.object({ id: copy(80), prompt: copy(280), state, ask: z.enum(config.asks), choices: z.array(z.object({ label: copy(80), feedback: copy(280).optional(), misconception: copy(80).optional() }).strict()).length(3), correct: z.number().int().min(0).max(2), hints: z.array(copy(200)).max(3), right: copy(280) }).strict().superRefine((t, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    try {
      const answer = config.answer(t.state, t.ask);
      if (t.choices[t.correct]?.label !== answer) issue("Correct choice must match engine");
      if ([t.prompt, ...t.hints].some(c => c.toLowerCase().includes(answer.toLowerCase()))) issue("Prompt and hints must not reveal answer");
    } catch { issue("Invalid question"); }
    if (new Set(t.choices.map(c => c.label)).size !== 3) issue("Choices must differ");
    const distractors = t.choices.filter((_, i) => i !== t.correct);
    if (new Set(distractors.map(c => c.misconception)).size !== 2) issue("Distractors need different misconceptions");
    const answer = t.choices[t.correct]?.label.toLowerCase();
    if (answer && distractors.some(c => c.feedback?.toLowerCase().includes(answer))) issue("Distractor feedback must not reveal the answer");
    t.choices.forEach((c, i) => { if (i === t.correct ? c.feedback !== undefined || c.misconception !== undefined : !c.feedback || !c.misconception) issue("Only distractors need named misconceptions and feedback"); });
  });
  return z.object({ kind: z.literal(kind), family: z.literal(family), focus: z.enum(config.focuses), construct: copy(160), beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({ id: copy(80), prompt: copy(240), state, claim: z.object({ type: z.enum(config.claims), params: z.record(z.union([z.string(), z.number().finite()])) }).strict(), claimHolds: z.boolean(), feedbackYes: copy(280), feedbackNo: copy(280), reteach: z.array(beat).min(1).max(4), fresh: task }).strict(),
    apply: z.object({ prompt: copy(280), options: z.array(z.object({ id: copy(80), label: copy(80), state }).strict()).min(2).max(6), reflectionStems: z.array(copy(160)).min(1).max(4) }).strict(),
    themes: z.array(z.object({ variant: copy(60), label: copy(80), nouns: z.record(copy(80)) }).strict()).min(1).optional(),
  }).strict().superRefine((m, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!m.beats.some(b => b.why)) issue("Key beat needs a why");
    if (m.beats.every(b => compassEqual(b.state, m.beats[0]!.state))) issue("State must change between beats");
    const ids = [...m.beats, ...m.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must differ");
    try {
      if (config.claim(m.misconception.state, m.misconception.claim) !== m.misconception.claimHolds) issue("Claim must match engine");
      if (compassEqual(m.guided.state, m.misconception.fresh.state) || config.answer(m.guided.state, m.guided.ask) === config.answer(m.misconception.fresh.state, m.misconception.fresh.ask)) issue("Fresh state and answer must differ");
    } catch { issue("Invalid claim or fresh task"); }
    if (m.themes && (!m.themes.some(t => t.variant === "plain") || new Set(m.themes.map(t => t.variant)).size !== m.themes.length)) issue("Themes require unique plain variant");
    if (new Set(m.apply.options.map(o => o.id)).size !== m.apply.options.length || m.apply.options.some(o => !config.applyValid(o.state, m.focus))) issue("Apply options must be valid");
  }) as unknown as z.ZodType<CompassModel<z.infer<S>>>;
}
