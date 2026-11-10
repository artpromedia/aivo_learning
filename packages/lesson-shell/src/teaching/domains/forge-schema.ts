import { z } from "zod";

export const FORGE_FAMILIES = {
  E01: "Engineering design process", E02: "Structures and forces", E03: "Simple machines and mechanisms",
  E04: "Circuits and electronics", E05: "Materials and manufacturing", E06: "Mechatronics and robotics",
  E07: "Energy systems and transportation", E08: "Environmental and civil systems", E09: "Biomedical and human-centred design",
  E10: "CAD, drawing and modelling", E11: "Systems, reliability and testing", E12: "Engineering ethics, safety and professional practice",
} as const;
export const FORGE_KINDS = ["forge_design_cycle", "forge_structure", "forge_mechanism", "forge_circuit"] as const;
export const FORGE_GRADE_BANDS = ["prek2", "35", "68", "912"] as const;
export type ForgeKind = typeof FORGE_KINDS[number];
export type ForgeFamily = keyof typeof FORGE_FAMILIES;
export type ForgeGradeBand = typeof FORGE_GRADE_BANDS[number];
export const FORGE_INTERESTS = ["plain", "trains", "sports", "animals", "space"] as const;
export type ForgeInterest = typeof FORGE_INTERESTS[number];

export type ForgeTone = "ink" | "accent" | "good" | "bad" | "muted";
export type ForgeShape =
  | { t: "line" | "arrow"; x1: number; y1: number; x2: number; y2: number; tone: ForgeTone }
  | { t: "rect"; x: number; y: number; w: number; h: number; tone: ForgeTone }
  | { t: "circle"; cx: number; cy: number; r: number; tone: ForgeTone }
  | { t: "poly"; points: number[]; tone: ForgeTone }
  | { t: "text"; x: number; y: number; s: string; tone: ForgeTone };
export interface ForgeRow { label: string; value: string; result: boolean }
export interface ForgeDerived { rows: ForgeRow[]; verdict: string | null; figure: { alt: string; shapes: ForgeShape[] } }
export interface ForgeState<I = unknown> { gradeBand: ForgeGradeBand; focus: string; title: string; reveal: boolean; step: number; inputs: I; derived: ForgeDerived }
export interface ForgeBeat<I = unknown> { id: string; state: ForgeState<I>; caption: string; why?: string }
export interface ForgeTask<I = unknown> { id: string; prompt: string; state: ForgeState<I>; ask: string; choices: { label: string; feedback?: string }[]; correct: number; hints: string[]; right: string }
export interface ForgeModel<I = unknown> {
  kind: ForgeKind; family: ForgeFamily; focus: string; construct: string;
  beats: ForgeBeat<I>[]; guided: ForgeTask<I>;
  misconception: { id: string; prompt: string; state: ForgeState<I>; claim: { type: string; params: Record<string, string | number> }; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: ForgeBeat<I>[]; fresh: ForgeTask<I> };
  themes?: { variant: string; label: string; nouns: Record<string, string> }[];
}

/** One teachable engineering move: inputs, a deterministic engine and the copy built from it. */
export interface ForgeFocus<I> {
  inputs: z.ZodType<I>;
  scenarios: Record<string, I>;
  title: (i: I) => string;
  derive: (i: I, g: ForgeGradeBand, reveal: boolean) => ForgeDerived;
  answer: (i: I) => string;
  distractors: (i: I, g: ForgeGradeBand) => [{ label: string; feedback: string }, { label: string; feedback: string }];
  construct: (g: ForgeGradeBand) => string;
  prompt: (i: I, g: ForgeGradeBand) => string;
  hints: (i: I, g: ForgeGradeBand) => string[];
  right: (i: I, g: ForgeGradeBand) => string;
  beats: (i: I, g: ForgeGradeBand) => { caption: string; why?: string; step: number }[];
  claim: { type: string; holds: (i: I, params: Record<string, string | number>) => boolean; make: (i: I, g: ForgeGradeBand) => { params: Record<string, string | number>; prompt: string; yes: string; no: string } };
  reteach: (i: I, g: ForgeGradeBand) => { caption: string; why?: string; step: number }[];
  themes?: Partial<Record<Exclude<ForgeInterest, "plain">, { label: string; nouns: Record<string, string> }>>;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ForgeFocusTable = Record<string, ForgeFocus<any>>;

export function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function deriveForgeState(table: ForgeFocusTable, state: Omit<ForgeState, "derived">): ForgeDerived {
  const focus = table[state.focus];
  if (!focus) throw new Error("unknown focus");
  const inputs = focus.inputs.parse(state.inputs);
  const full = focus.derive(inputs, state.gradeBand, state.reveal);
  const rows = full.rows.filter(r => state.reveal || !r.result);
  return { rows: state.step > 0 ? rows.slice(0, state.step) : rows, verdict: state.reveal && state.step === 0 ? full.verdict : null, figure: full.figure };
}

export function buildForgeModel<I>(kind: ForgeKind, family: ForgeFamily, table: ForgeFocusTable, focusKey: string, g: ForgeGradeBand, scenarios: readonly [string, string, string], segmentId: string): ForgeModel<I> {
  const focus = table[focusKey] as ForgeFocus<I> | undefined;
  if (!focus) throw new Error("unknown focus");
  const [a, b, c] = scenarios.map(id => { const v = focus.scenarios[id]; if (!v) throw new Error(`unknown scenario ${id}`); return v; }) as [I, I, I];
  const state = (inputs: I, reveal: boolean, step: number): ForgeState<I> => {
    const base = { gradeBand: g, focus: focusKey, title: focus.title(inputs), reveal, step, inputs };
    return { ...base, derived: deriveForgeState(table, base) };
  };
  const beats = (prefix: string, list: { caption: string; why?: string; step: number }[], inputs: I): ForgeBeat<I>[] =>
    list.map((x, i) => ({ id: `${prefix}-${i + 1}`, caption: x.caption, ...(x.why ? { why: x.why } : {}), state: state(inputs, true, x.step) }));
  const task = (inputs: I, id: string): ForgeTask<I> => {
    const right = focus.answer(inputs), wrong = focus.distractors(inputs, g);
    const correct = hashSeed(`${segmentId}|${id}`) % 3;
    const others = [...wrong];
    const choices = [0, 1, 2].map(p => p === correct ? { label: right } : { ...others.shift()! });
    return { id, prompt: focus.prompt(inputs, g), state: state(inputs, false, 0), ask: focusKey, choices, correct, hints: focus.hints(inputs, g), right: focus.right(inputs, g) };
  };
  const claim = focus.claim.make(a, g);
  const themes = focus.themes ? [{ variant: "plain", label: "Plain version", nouns: {} }, ...Object.entries(focus.themes).map(([variant, t]) => ({ variant, label: t!.label, nouns: t!.nouns }))] : undefined;
  return {
    kind, family, focus: focusKey, construct: focus.construct(g),
    beats: beats(`${focusKey}-model`, focus.beats(a, g), a), guided: task(b, `${focusKey}-guided`),
    misconception: {
      id: `${focusKey}-claim`, prompt: claim.prompt, state: state(a, true, 0), claim: { type: focus.claim.type, params: claim.params },
      claimHolds: focus.claim.holds(a, claim.params), feedbackYes: claim.yes, feedbackNo: claim.no,
      reteach: beats(`${focusKey}-reteach`, focus.reteach(a, g), a), fresh: task(c, `${focusKey}-fresh`),
    },
    ...(themes ? { themes } : {}),
  };
}

const copy = (max: number) => z.string().min(1).max(max);
const tone = z.enum(["ink", "accent", "good", "bad", "muted"]);
const coord = z.number().finite().min(-20).max(340);
const shapeSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("line"), x1: coord, y1: coord, x2: coord, y2: coord, tone }).strict(),
  z.object({ t: z.literal("arrow"), x1: coord, y1: coord, x2: coord, y2: coord, tone }).strict(),
  z.object({ t: z.literal("rect"), x: coord, y: coord, w: z.number().min(0).max(340), h: z.number().min(0).max(340), tone }).strict(),
  z.object({ t: z.literal("circle"), cx: coord, cy: coord, r: z.number().positive().max(170), tone }).strict(),
  z.object({ t: z.literal("poly"), points: z.array(coord).min(4).max(40), tone }).strict(),
  z.object({ t: z.literal("text"), x: coord, y: coord, s: copy(40), tone }).strict(),
]);
const derivedSchema = z.object({
  rows: z.array(z.object({ label: copy(80), value: copy(80), result: z.boolean() }).strict()).max(12),
  verdict: copy(200).nullable(),
  figure: z.object({ alt: copy(300), shapes: z.array(shapeSchema).max(80) }).strict(),
}).strict();

export function forgeModelSchemaForKind(kind: ForgeKind, table: ForgeFocusTable): z.ZodType<ForgeModel> {
  const focusKeys = Object.keys(table) as [string, ...string[]];
  const state = z.object({
    gradeBand: z.enum(FORGE_GRADE_BANDS), focus: z.enum(focusKeys), title: copy(80), reveal: z.boolean(),
    step: z.number().int().min(0).max(12), inputs: z.unknown(), derived: derivedSchema,
  }).strict().superRefine((s, ctx) => {
    const focus = table[s.focus]!;
    if (!focus.inputs.safeParse(s.inputs).success) { ctx.addIssue({ code: "custom", message: "Inputs do not match the focus" }); return; }
    try { if (!equal(s.derived, deriveForgeState(table, s as ForgeState))) ctx.addIssue({ code: "custom", message: "Derived facts must match the engine" }); }
    catch { ctx.addIssue({ code: "custom", message: "State cannot be derived by the engine" }); }
  });
  const beat = z.object({ id: copy(80), state, caption: copy(280), why: copy(220).optional() }).strict();
  const task = z.object({
    id: copy(80), prompt: copy(280), state, ask: z.enum(focusKeys),
    choices: z.array(z.object({ label: copy(90), feedback: copy(300).optional() }).strict()).length(3),
    correct: z.number().int().min(0).max(2), hints: z.array(copy(280)).min(1).max(3), right: copy(280),
  }).strict().superRefine((t, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const s = t.state as ForgeState;
    if (s.reveal) issue("Task states never reveal results");
    if (t.ask !== s.focus) issue("Task ask must match its state focus");
    try { if (t.choices[t.correct]?.label !== table[s.focus]!.answer(s.inputs)) issue("Correct choice must match the answer engine"); }
    catch { issue("Task cannot be answered by the engine"); }
    if (new Set(t.choices.map(c => c.label)).size !== 3) issue("Choices must be unique");
    t.choices.forEach((c, i) => { if (i === t.correct ? c.feedback !== undefined : !c.feedback) issue("Only wrong choices carry feedback"); });
    if (s.derived.verdict !== null || s.derived.rows.some(r => r.result) || s.derived.figure.shapes.some(x => x.tone === "good" || x.tone === "bad")) issue("A task state must not show results or pass marks");
  });
  return z.object({
    kind: z.literal(kind), family: z.enum(Object.keys(FORGE_FAMILIES) as [ForgeFamily, ...ForgeFamily[]]), focus: z.enum(focusKeys), construct: copy(140),
    beats: z.array(beat).min(2).max(8), guided: task,
    misconception: z.object({
      id: copy(80), prompt: copy(280), state, claim: z.object({ type: copy(40), params: z.record(z.union([z.number().finite(), z.string()])) }).strict(),
      claimHolds: z.boolean(), feedbackYes: copy(320), feedbackNo: copy(320), reteach: z.array(beat).min(1).max(4), fresh: task,
    }).strict(),
    themes: z.array(z.object({ variant: z.enum(FORGE_INTERESTS), label: copy(80), nouns: z.record(copy(60)) }).strict()).min(2).optional(),
  }).strict().superRefine((m, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const all = [m.beats, m.misconception.reteach].flat().map(b => b.state as ForgeState);
    if ([...all, m.guided.state, m.misconception.state, m.misconception.fresh.state].some(s => s.focus !== m.focus)) issue("Every state must share the model focus");
    if (!m.beats.some(b => b.why)) issue("A key model beat needs a why");
    const ids = [...m.beats, ...m.misconception.reteach].map(b => b.id);
    if (new Set(ids).size !== ids.length) issue("Beat ids must be unique");
    const focus = table[m.focus]!;
    try { if (m.misconception.claim.type !== focus.claim.type || m.misconception.claimHolds !== focus.claim.holds((m.misconception.state as ForgeState).inputs, m.misconception.claim.params)) issue("Claim must match the engine"); }
    catch { issue("Claim cannot be checked by the engine"); }
    const g = m.guided, f = m.misconception.fresh;
    if (equal((g.state as ForgeState).inputs, (f.state as ForgeState).inputs) || g.choices[g.correct]?.label === f.choices[f.correct]?.label) issue("Fresh content and answer must differ");
    if (equal((m.beats[0]!.state as ForgeState).inputs, (g.state as ForgeState).inputs)) issue("Guided work uses a new example");
    if (m.themes && (m.themes[0]?.variant !== "plain" || new Set(m.themes.map(t => t.variant)).size !== m.themes.length)) issue("Themes start with a unique plain version");
  }) as unknown as z.ZodType<ForgeModel>;
}

export function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => Object.hasOwn(y, k) && equal(x[k], y[k]));
}
