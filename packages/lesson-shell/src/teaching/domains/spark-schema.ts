import { z } from "zod";

export const SPARK_FAMILIES = {
  S01: "Scientific inquiry, evidence and models", S02: "Laboratory measurement, tools and scientific data",
  S03: "Matter, materials and atomic structure", S04: "Chemical reactions and nuclear change",
  S05: "Forces and motion", S06: "Energy and thermal systems", S07: "Waves, sound and light",
  S08: "Electricity and magnetism", S09: "Cells, organisms and life processes",
  S10: "Inheritance and evolution", S11: "Ecology and biodiversity", S12: "Geology and geologic change",
  S13: "Space science and astronomy", S14: "Weather, climate and Earth systems",
} as const;
export const SPARK_KINDS = ["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench", "life_process", "inheritance_lab", "food_web", "rock_record", "sky_model", "earth_cycle"] as const;
export type SparkKind = typeof SPARK_KINDS[number];
export type SparkFamily = keyof typeof SPARK_FAMILIES;
export type SparkGradeBand = "prek2" | "35" | "68" | "912";

export interface SparkTask<S, A extends string> {
  id: string; prompt: string; state: S; ask: A; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string;
}
export interface SparkModel<S, A extends string, C extends string, F extends string> {
  kind: SparkKind; family: SparkFamily; focus: F; construct: string;
  beats: { id: string; state: S; caption: string; why?: string }[];
  guided: SparkTask<S, A>;
  misconception: { id: string; prompt: string; state: S; claim: { type: C; params: Record<string, string | number> }; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: { id: string; state: S; caption: string; why?: string }[]; fresh: SparkTask<S, A> };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

export function sparkModelSchemaForKind<S extends z.AnyZodObject, A extends [string, ...string[]], C extends [string, ...string[]], F extends [string, ...string[]]>(
  kind: SparkKind,
  config: { state: S; asks: A; claims: C; focuses: F; derive: (state: z.infer<S>) => unknown; answer: (state: z.infer<S>, ask: A[number]) => string; claim: (state: z.infer<S>, claim: { type: C[number]; params: Record<string, number | string> }) => boolean },
): z.ZodType<SparkModel<z.infer<S>, A[number], C[number], F[number]>> {
  const copy = (max: number) => z.string().min(1).max(max);
  const state = config.state.superRefine((s, ctx) => {
    try { if (!equal(s.derived, config.derive(s))) ctx.addIssue({ code: "custom", message: "Derived facts must match the engine" }); }
    catch { ctx.addIssue({ code: "custom", message: "State cannot be derived by the engine" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(200).optional() }).strict();
  const task = z.object({
    id: copy(80), prompt: copy(280), state, ask: z.enum(config.asks),
    choices: z.array(z.object({ label: copy(80), feedback: copy(280).optional() }).strict()).length(3),
    correct: z.number().int().min(0).max(2), hints: z.array(copy(280)).max(3), right: copy(280),
  }).strict().superRefine((value, ctx) => {
    const t = value as unknown as SparkTask<z.infer<S>, A[number]>;
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    try { if (t.choices[t.correct]?.label !== config.answer(t.state, t.ask)) issue("Correct choice must match the answer engine"); }
    catch { issue("Task cannot be answered by the engine"); }
    if (new Set(t.choices.map(c => c.label)).size !== 3) issue("Choices must be unique");
    t.choices.forEach((c, i) => { if (i === t.correct ? c.feedback !== undefined : !c.feedback) issue("Only wrong choices require feedback"); });
  });
  const claim = z.object({ type: z.enum(config.claims), params: z.record(z.union([z.number().finite(), z.string()])) }).strict();
  return z.object({
    kind: z.literal(kind), family: z.literal(Object.keys(SPARK_FAMILIES)[SPARK_KINDS.indexOf(kind)] as SparkFamily),
    focus: z.enum(config.focuses), construct: copy(120), beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({ id: copy(80), prompt: copy(240), state, claim, claimHolds: z.boolean(), feedbackYes: copy(280), feedbackNo: copy(280), reteach: z.array(beat).min(1).max(4), fresh: task }).strict(),
    themes: z.array(z.object({ variant: copy(60), label: copy(80), nouns: z.record(copy(80)) }).strict()).min(1).optional(),
  }).strict().superRefine((value, ctx) => {
    const m = value as unknown as SparkModel<z.infer<S>, A[number], C[number], F[number]>;
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!m.beats.some(b => b.why)) issue("A key model beat needs a why");
    const ids = [...m.beats, ...m.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must be unique");
    try { if (m.misconception.claimHolds !== config.claim(m.misconception.state, m.misconception.claim)) issue("Claim must match the engine"); }
    catch { issue("Claim cannot be checked by the engine"); }
    const fresh = m.misconception.fresh;
    if (equal(m.guided.state, fresh.state) || m.guided.choices[m.guided.correct]?.label === fresh.choices[fresh.correct]?.label) issue("Fresh content and answer must differ");
    if (m.themes && (!m.themes.some(t => t.variant === "plain") || new Set(m.themes.map(t => t.variant)).size !== m.themes.length)) issue("Themes require a unique plain version");
  }) as unknown as z.ZodType<SparkModel<z.infer<S>, A[number], C[number], F[number]>>;
}

function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && equal(x[k], y[k]));
}
