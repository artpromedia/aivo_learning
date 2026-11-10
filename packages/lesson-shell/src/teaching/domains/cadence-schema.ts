import { z } from "zod";

export const CADENCE_KINDS = ["pulse_grid", "rhythm_grid", "pitch_contour", "chord_stack", "form_map", "staff_reader", "expression_compare", "listening_map", "vocal_phrase", "practice_loop", "ensemble_parts", "motif_workshop", "track_mixer", "context_listening", "rehearsal_log"] as const;
export const CADENCE_FAMILIES = ["music_beat_pulse", "music_rhythm_metre", "music_pitch_melody", "music_harmony_texture", "music_form_structure", "music_notation_literacy", "music_timbre_expression", "music_aural_listening", "music_vocal_practice", "music_instrumental_practice", "music_ensemble_collaboration", "music_create_improvise", "music_technology_production", "music_context_culture", "music_perform_reflect"] as const;
export type CadenceKind = typeof CADENCE_KINDS[number];
export type CadenceFamily = typeof CADENCE_FAMILIES[number];
export type CadenceGradeBand = "prek2" | "35" | "68" | "912";
export interface CadenceSpec { focus: string; scenario: string; gradeBand: CadenceGradeBand }
export interface CadenceTask<S> { stage?: "guided"; purpose?: "practice"; id: string; prompt: string; state: S; ask: string; choices: { label: string; feedback?: string; misconception?: string }[]; correct: number; hints: string[]; right: string }
export interface CadenceBeat<S> { id: string; state: S; caption: string; why?: string }
export interface CadenceModel<S> {
  kind: CadenceKind; family: CadenceFamily; focus: string; construct: string;
  beats: CadenceBeat<S>[]; guided: CadenceTask<S>;
  misconception: { id: string; prompt: string; state: S; claim: { type: string; params: Record<string, string | number> }; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: CadenceBeat<S>[]; fresh: CadenceTask<S> };
  create: { prompt: string; options: { id: string; label: string; state: S }[]; reflectionStems: string[] };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}
export const cadenceEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && cadenceEqual(x[k], y[k]));
};
export function cadenceModelSchemaForKind<S extends z.ZodTypeAny>(kind: CadenceKind, config: {
  state: S; asks: [string, ...string[]]; focuses: [string, ...string[]]; claims: [string, ...string[]];
  derive: (s: z.infer<S>) => unknown; answer: (s: z.infer<S>, ask: string) => string;
  claim: (s: z.infer<S>, c: { type: string; params: Record<string, string | number> }) => boolean;
  createValid: (s: z.infer<S>, focus: string) => boolean;
}): z.ZodType<CadenceModel<z.infer<S>>> {
  const copy = (n: number) => z.string().min(1).max(n);
  const state = config.state.superRefine((s, ctx) => {
    try { if (!cadenceEqual(s.derived, config.derive(s))) ctx.addIssue({ code: "custom", message: "Derived facts must match engine" }); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid engine state" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(200).optional() }).strict();
  const task = z.object({ stage: z.literal("guided").default("guided"), purpose: z.literal("practice").default("practice"), id: copy(80), prompt: copy(280), state, ask: z.enum(config.asks), choices: z.array(z.object({ label: copy(80), feedback: copy(280).optional(), misconception: copy(80).optional() }).strict()).length(3), correct: z.number().int().min(0).max(2), hints: z.array(copy(200)).max(3), right: copy(280) }).strict().superRefine((t, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    try { if (t.choices[t.correct]?.label !== config.answer(t.state, t.ask)) issue("Correct choice must match engine"); } catch { issue("Invalid question"); }
    if (new Set(t.choices.map(c => c.label)).size !== 3) issue("Choices must differ");
    const distractors = t.choices.filter((_, i) => i !== t.correct);
    if (new Set(distractors.map(c => c.feedback)).size !== 2 || new Set(distractors.map(c => c.misconception)).size !== 2) issue("Distractors need distinct explanations and misconceptions");
    t.choices.forEach((c, i) => { if (i === t.correct ? c.feedback !== undefined || c.misconception !== undefined : !c.feedback || !c.misconception) issue("Only distractors need named misconceptions and feedback"); });
  });
  return z.object({ kind: z.literal(kind), family: z.literal(CADENCE_FAMILIES[CADENCE_KINDS.indexOf(kind)]!), focus: z.enum(config.focuses), construct: copy(160), beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({ id: copy(80), prompt: copy(240), state, claim: z.object({ type: z.enum(config.claims), params: z.record(z.union([z.string(), z.number().finite()])) }).strict(), claimHolds: z.boolean(), feedbackYes: copy(280), feedbackNo: copy(280), reteach: z.array(beat).min(1).max(4), fresh: task }).strict(),
    create: z.object({ prompt: copy(280), options: z.array(z.object({ id: copy(80), label: copy(80), state }).strict()).min(2).max(6), reflectionStems: z.array(copy(160)).min(1).max(4) }).strict(),
    themes: z.array(z.object({ variant: copy(60), label: copy(80), nouns: z.record(copy(80)) }).strict()).min(1).optional(),
  }).strict().superRefine((m, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!m.beats.some(b => b.why)) issue("Key beat needs a why");
    if (m.beats.every(b => cadenceEqual(b.state, m.beats[0]!.state))) issue("Canvas must change between beats");
    const ids = [...m.beats, ...m.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must differ");
    try { if (config.claim(m.misconception.state, m.misconception.claim) !== m.misconception.claimHolds) issue("Claim must match engine"); } catch { issue("Invalid claim"); }
    try { if (cadenceEqual(m.guided.state, m.misconception.fresh.state) || config.answer(m.guided.state, m.guided.ask) === config.answer(m.misconception.fresh.state, m.misconception.fresh.ask)) issue("Fresh content and answer must differ"); } catch { issue("Invalid task or create state"); }
    if (m.themes && (!m.themes.some(t => t.variant === "plain") || new Set(m.themes.map(t => t.variant)).size !== m.themes.length)) issue("Themes require unique plain variant");
    try { if (new Set(m.create.options.map(o => o.id)).size !== m.create.options.length || m.create.options.some(o => !config.createValid(o.state, m.focus))) issue("Create options must satisfy technique"); } catch { issue("Invalid task or create state"); }
  }) as unknown as z.ZodType<CadenceModel<z.infer<S>>>;
}

export const cadenceEventSchema = z.object({ atBeat: z.number().finite().nonnegative(), beats: z.number().finite().positive(), midi: z.number().int().min(0).max(127).optional(), velocity: z.number().min(0).max(1).optional(), label: z.string().min(1).max(80) }).strict();
export type CadenceEvent = z.infer<typeof cadenceEventSchema>;
