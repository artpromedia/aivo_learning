import { z } from "zod";

export const VIGOR_KINDS = ["movement_pathway", "rhythm_sequence", "object_trajectory", "tactics_board", "balance_base", "effort_planner", "label_compare", "decision_scene"] as const;
export const VIGOR_FAMILY_KINDS = {
  pe_locomotor_body_awareness: ["movement_pathway"], pe_movement_concepts: ["movement_pathway"], pe_dance_rhythm: ["rhythm_sequence"], pe_object_control: ["object_trajectory"], pe_individual_dual_activities: ["object_trajectory"], pe_team_games: ["tactics_board"], pe_stability_balance: ["balance_base"], pe_fitness_practice: ["effort_planner"], health_body_exercise: ["effort_planner"], health_nutrition_food: ["label_compare", "decision_scene"], pe_outdoor_lifetime: ["decision_scene"], health_hygiene_prevention: ["decision_scene"], health_safety_help: ["decision_scene"], health_relationships_wellbeing: ["decision_scene"], health_growth_boundaries: ["decision_scene"], health_community_media: ["decision_scene"]
} as const;
export const VIGOR_FAMILIES = ["pe_locomotor_body_awareness", "pe_movement_concepts", "pe_dance_rhythm", "pe_object_control", "pe_individual_dual_activities", "pe_team_games", "pe_stability_balance", "pe_fitness_practice", "health_body_exercise", "health_nutrition_food", "pe_outdoor_lifetime", "health_hygiene_prevention", "health_safety_help", "health_relationships_wellbeing", "health_growth_boundaries", "health_community_media"] as const;
export type VigorKind = typeof VIGOR_KINDS[number];
export type VigorFamily = typeof VIGOR_FAMILIES[number];
export type VigorGradeBand = "prek2" | "35" | "68" | "912";
export interface VigorSpec { focus: string; scenario: string; gradeBand: VigorGradeBand }
export interface VigorTask<S> { id: string; prompt: string; state: S; ask: string; choices: { label: string; feedback?: string; misconception?: string }[]; correct: number; hints: string[]; right: string }
export interface VigorBeat<S> { id: string; state: S; caption: string; why?: string }
export interface VigorModel<S> {
  kind: VigorKind; family: VigorFamily; focus: string; construct: string;
  beats: VigorBeat<S>[]; guided: VigorTask<S>;
  misconception: { id: string; prompt: string; state: S; claim: { type: string; params: Record<string, string | number> }; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: VigorBeat<S>[]; fresh: VigorTask<S> };
  apply: { prompt: string; options: { id: string; label: string; mode: "seated" | "standing" | "wheeled" | "describe" | "watch"; state: S }[]; reflectionStems: string[] };
  access: { alternatives: string[]; stopNote: string }; safety: string[]; evidence: { knowledge: string; performance: string };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export const vigorEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && vigorEqual(x[k], y[k]));
};
export function vigorModelSchemaForKind<S extends z.ZodTypeAny>(kind: VigorKind, config: {
  state: S; asks: [string, ...string[]]; focuses: [string, ...string[]]; claims: [string, ...string[]];
  derive: (s: z.infer<S>) => unknown; answer: (s: z.infer<S>, ask: string) => string;
  claim: (s: z.infer<S>, c: { type: string; params: Record<string, string | number> }) => boolean;
  applyValid: (s: z.infer<S>, focus: string) => boolean;
}): z.ZodType<VigorModel<z.infer<S>>> {
  const copy = (n: number) => z.string().min(1).max(n);
  const state = config.state.superRefine((s, ctx) => {
    try { if (!vigorEqual(s.derived, config.derive(s))) ctx.addIssue({ code: "custom", message: "Derived facts must match engine" }); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid engine state" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(200).optional() }).strict();
  const task = z.object({ id: copy(80), prompt: copy(280), state, ask: z.enum(config.asks), choices: z.array(z.object({ label: copy(80), feedback: copy(280).optional(), misconception: copy(80).optional() }).strict()).length(3), correct: z.number().int().min(0).max(2), hints: z.array(copy(200)).max(3), right: copy(280) }).strict().superRefine((t, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    try { if (t.choices[t.correct]?.label !== config.answer(t.state, t.ask)) issue("Correct choice must match engine"); } catch { issue("Invalid question"); }
    if (new Set(t.choices.map(c => c.label)).size !== 3) issue("Choices must differ");
    const feedback = t.choices.filter((_, i) => i !== t.correct).map(c => c.feedback);
    if (new Set(feedback).size !== feedback.length) issue("Distractor feedback must differ");
    t.choices.forEach((c, i) => { if (i === t.correct ? c.feedback !== undefined || c.misconception !== undefined : !c.feedback || !c.misconception) issue("Only distractors need named misconceptions and feedback"); });
  });
  return z.object({ kind: z.literal(kind), family: z.enum(VIGOR_FAMILIES), focus: z.enum(config.focuses), construct: copy(160), beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({ id: copy(80), prompt: copy(240), state, claim: z.object({ type: z.enum(config.claims), params: z.record(z.union([z.string(), z.number().finite()])) }).strict(), claimHolds: z.boolean(), feedbackYes: copy(280), feedbackNo: copy(280), reteach: z.array(beat).min(2).max(4), fresh: task }).strict(),
    apply: z.object({ prompt: copy(280), options: z.array(z.object({ id: copy(80), label: copy(80), mode: z.enum(["seated", "standing", "wheeled", "describe", "watch"]), state }).strict()).min(2).max(6), reflectionStems: z.array(copy(160)).min(1).max(4) }).strict(),
    access: z.object({ alternatives: z.array(copy(200)).min(1), stopNote: copy(200) }).strict(), safety: z.array(copy(200)).min(1), evidence: z.object({ knowledge: copy(240), performance: copy(240) }).strict(),
    themes: z.array(z.object({ variant: copy(60), label: copy(80), nouns: z.record(copy(80)) }).strict()).min(1).max(3).optional(),
  }).strict().superRefine((m, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!(VIGOR_FAMILY_KINDS[m.family] as readonly string[]).includes(kind)) issue("Family kind mismatch");
    if (!m.apply.options.some(o => ["seated", "describe", "watch"].includes(o.mode))) issue("Accessible alternative required");
    if (!/optional/i.test(m.evidence.performance) || !/not recorded as a skill check/i.test(m.evidence.performance)) issue("Performance must be optional and separate");
    const forbidden = (v: unknown): boolean => !!v && typeof v === "object" && Object.entries(v).some(([k, x]) => /^(score|mastery|points|xp)$/i.test(k) || forbidden(x));
    if (forbidden(m)) issue("Unscored models only");
    if (m.misconception.feedbackYes === m.misconception.feedbackNo) issue("Yes and no feedback must differ");
    if (!m.beats.some(b => b.why)) issue("Key beat needs a why");
    if (m.beats.every(b => vigorEqual(b.state, m.beats[0]!.state))) issue("Canvas must change between beats");
    if (m.misconception.reteach.every(b => vigorEqual(b.state, m.misconception.reteach[0]!.state))) issue("Reteach must change state");
    const ids = [...m.beats, ...m.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must differ");
    try { if (config.claim(m.misconception.state, m.misconception.claim) !== m.misconception.claimHolds) issue("Claim must match engine"); } catch { issue("Invalid claim"); }
    if (vigorEqual(m.guided.state, m.misconception.fresh.state) || config.answer(m.guided.state, m.guided.ask) === config.answer(m.misconception.fresh.state, m.misconception.fresh.ask)) issue("Fresh content and answer must differ");
    if (m.themes && (!m.themes.some(t => t.variant === "plain") || new Set(m.themes.map(t => t.variant)).size !== m.themes.length)) issue("Themes require unique plain variant");
    if (new Set(m.apply.options.map(o => o.id)).size !== m.apply.options.length || m.apply.options.some(o => !config.applyValid(o.state, m.focus))) issue("Create options must satisfy technique");
  }) as unknown as z.ZodType<VigorModel<z.infer<S>>>;
}
