import { z } from "zod";

export const PIXEL_KINDS = ["command_grid", "block_events", "text_trace", "data_structure", "algorithm_trace", "debug_test", "module_contract", "ui_event_flow", "data_query", "network_path", "access_control", "model_eval", "change_review", "device_bench"] as const;
export const PIXEL_FAMILIES = ["C01", "C02", "C03", "C04", "C05", "C06", "C07", "C08", "C09", "C10", "C11", "C12", "C13", "C14"] as const;
export type PixelKind = typeof PIXEL_KINDS[number];
export type PixelFamily = typeof PIXEL_FAMILIES[number];
export type PixelGradeBand = "prek2" | "35" | "68" | "912";

export interface PixelTask<S, A extends string> {
  id: string; prompt: string; state: S; ask: A;
  choices: { label: string; feedback?: string }[];
  correct: number; hints: string[]; right: string;
}
export interface PixelModel<S, A extends string, C extends string, F extends string> {
  kind: PixelKind; family: PixelFamily; focus: F; construct: string;
  beats: { id: string; state: S; caption: string; why?: string }[];
  guided: PixelTask<S, A>;
  misconception: {
    id: string; prompt: string; state: S;
    claim: { type: C; params: Record<string, string | number> };
    claimHolds: boolean; feedbackYes: string; feedbackNo: string;
    reteach: { id: string; state: S; caption: string; why?: string }[];
    fresh: PixelTask<S, A>;
  };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

export function pixelEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && pixelEqual(x[k], y[k]));
}

export function pixelModelSchemaForKind<S extends z.AnyZodObject, A extends [string, ...string[]], C extends [string, ...string[]], F extends [string, ...string[]]>(
  kind: PixelKind,
  config: {
    state: S; asks: A; claims: C; focuses: F;
    derive: (state: z.infer<S>) => unknown;
    answer: (state: z.infer<S>, ask: A[number]) => string;
    claim: (state: z.infer<S>, claim: { type: C[number]; params: Record<string, string | number> }) => boolean;
    choiceStateSafe: (state: z.infer<S>) => boolean;
  },
): z.ZodType<PixelModel<z.infer<S>, A[number], C[number], F[number]>> {
  const copy = (max: number) => z.string().trim().min(1).max(max);
  const state = config.state.superRefine((value, ctx) => {
    try {
      if (!pixelEqual(value.derived, config.derive(value))) ctx.addIssue({ code: "custom", message: "Derived facts must match the interpreter" });
    } catch { ctx.addIssue({ code: "custom", message: "State cannot be interpreted" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(200).optional() }).strict();
  const task = z.object({
    id: copy(80), prompt: copy(280), state, ask: z.enum(config.asks),
    choices: z.array(z.object({ label: copy(80), feedback: copy(280).optional() }).strict()).length(3),
    correct: z.number().int().min(0).max(2), hints: z.array(copy(280)).min(1).max(3), right: copy(280),
  }).strict().superRefine((raw, ctx) => {
    const value = raw as unknown as PixelTask<z.infer<S>, A[number]>;
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    try {
      if (value.choices[value.correct]?.label !== config.answer(value.state, value.ask)) issue("Correct choice must match the answer interpreter");
      if (!config.choiceStateSafe(value.state)) issue("Choice state reveals the answer");
    } catch { issue("Task cannot be answered by the interpreter"); }
    if (new Set(value.choices.map(c => c.label)).size !== 3) issue("Choices must be distinct");
    value.choices.forEach((c, i) => {
      if (i === value.correct ? c.feedback !== undefined : !c.feedback) issue("Only wrong choices carry feedback");
    });
  });
  return z.object({
    kind: z.literal(kind), family: z.literal(PIXEL_FAMILIES[PIXEL_KINDS.indexOf(kind)]!),
    focus: z.enum(config.focuses), construct: copy(120), beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({
      id: copy(80), prompt: copy(280), state,
      claim: z.object({ type: z.enum(config.claims), params: z.record(z.union([z.string(), z.number().finite()])) }).strict(),
      claimHolds: z.boolean(), feedbackYes: copy(280), feedbackNo: copy(280),
      reteach: z.array(beat).min(1).max(4), fresh: task,
    }).strict(),
    themes: z.array(z.object({ variant: copy(60), label: copy(80), nouns: z.record(copy(80)) }).strict()).min(1).optional(),
  }).strict().superRefine((raw, ctx) => {
    const value = raw as unknown as PixelModel<z.infer<S>, A[number], C[number], F[number]>;
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!value.beats.some(b => b.why)) issue("A key beat must explain why");
    const ids = [...value.beats, ...value.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must be distinct");
    try {
      if (value.misconception.claimHolds !== config.claim(value.misconception.state, value.misconception.claim)) issue("Claim must match the interpreter");
    } catch { issue("Claim cannot be interpreted"); }
    const fresh = value.misconception.fresh;
    if (pixelEqual(value.guided.state, fresh.state) || value.guided.choices[value.guided.correct]?.label === fresh.choices[fresh.correct]?.label) issue("Fresh state and answer must differ from guided");
    if (value.themes && (!value.themes.some(t => t.variant === "plain") || new Set(value.themes.map(t => t.variant)).size !== value.themes.length)) issue("Themes require a unique plain version");
  }) as unknown as z.ZodType<PixelModel<z.infer<S>, A[number], C[number], F[number]>>;
}
