import { z } from "zod";
import { sparkModelSchemaForKind, SPARK_FAMILIES, SPARK_KINDS, type SparkFamily, type SparkGradeBand, type SparkKind, type SparkModel, type SparkTask } from "./spark-schema.js";
import { physicsDisplaySchema, physicsDisplay } from "./spark-physics.js";
import { labTask } from "./spark-lab.js";
import { sparkCopy } from "./spark-copy.js";
import { normalizeSparkAnswerToken } from "./spark-answers.js";

/** Shared engine kit for the life and Earth/space families (S09–S14). */
export type FieldKind = "life_process" | "inheritance_lab" | "food_web" | "rock_record" | "sky_model" | "earth_cycle";
type Json = number | string | boolean | Json[] | { [key: string]: Json };
const json: z.ZodType<Json> = z.lazy(() => z.union([z.number().finite(), z.string().max(160), z.boolean(), z.array(json).max(12), z.record(json)]));
const n = z.number().finite(), text = z.string().min(1).max(160);
export const fieldDisplaySchema = physicsDisplaySchema.extend({
  nodes: z.array(z.object({ id: text, label: text, x: n, y: n, secret: z.boolean() }).strict()),
  links: z.array(z.object({ from: text, to: text, label: z.string().max(160) }).strict()),
  grid: z.object({ rowLabels: z.array(text), colLabels: z.array(text), cells: z.array(z.array(text)), secret: z.boolean() }).strict().nullable(),
  layers: z.array(z.object({ label: text, y: n, height: n.positive() }).strict()),
  bodies: z.array(z.object({ label: text, x: n, y: n, radius: n.positive() }).strict()),
}).strict();
export type FieldDisplay = z.infer<typeof fieldDisplaySchema>;
type Extras = Partial<Pick<FieldDisplay, "nodes" | "links" | "grid" | "layers" | "bodies" | "ledger" | "bars" | "graph" | "arrows">>;
export interface Row { label: string; value: string }
export interface Solved { answer: string; givens: Row[]; results: Row[]; extras?: Extras }
export interface FieldScenario<I> { title: string; subject: string; bands?: readonly SparkGradeBand[]; inputs: I }
export interface FieldFocus<I> {
  inputs: z.ZodType<I>;
  scenarios: Record<string, FieldScenario<I>>;
  ask: (i: I, band: SparkGradeBand) => string;
  solve: (i: I, band: SparkGradeBand) => Solved;
  prompt: (i: I, s: Solved, band: SparkGradeBand) => string;
  wrong: (i: I, s: Solved, band: SparkGradeBand) => { label: string; feedback: string }[];
  hints: (i: I, s: Solved, band: SparkGradeBand) => string[];
  right: (i: I, s: Solved, band: SparkGradeBand) => string;
  model: (i: I, s: Solved, band: SparkGradeBand) => [string, string];
  why: (i: I, s: Solved, band: SparkGradeBand) => string;
  claim: string; claimText: (band: SparkGradeBand) => string;
  counter: (ask: string) => string;
  claimHolds: (i: I) => boolean;
  repair: (i: I, s: Solved, band: SparkGradeBand) => string;
}
// The registry is heterogeneous by design: each focus checks its own inputs schema.
export const focus = <S extends z.ZodTypeAny>(def: Omit<FieldFocus<z.infer<S>>, "inputs"> & { inputs: S }): FieldFocus<unknown> => def as unknown as FieldFocus<unknown>;

export interface FieldState {
  record: FieldKind; view: string; gradeBand: SparkGradeBand; title: string; subject: string; scenario: string; source: "simulated";
  inputs: Record<string, Json>; derived: { answer: string; display: FieldDisplay };
}
export type FieldModel = SparkModel<FieldState, string, string, string>;
export interface FieldSpec { focus: string; scenario: string; gradeBand: SparkGradeBand }

export function chain(names: readonly string[], secret = -1, label = ""): Extras {
  const step = names.length > 1 ? 260 / (names.length - 1) : 0;
  return { nodes: names.map((name, j) => ({ id: `n${j}`, label: name, x: 30 + Math.round(step * j), y: 90, secret: j === secret })), links: names.slice(1).map((_, j) => ({ from: `n${j}`, to: `n${j + 1}`, label })) };
}
const repairWhy = (subject: string, repair: string) => {
  const first = repair.split(/(?<=[.!?])\s/)[0]!, core = subject.replace(/^the /, "").toLowerCase();
  return first.toLowerCase().includes(core) ? first : `For ${subject}, ${first.replace(/^./, c => c.toLowerCase())}`;
};
export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export interface FieldKit {
  kind: FieldKind; family: SparkFamily;
  focuses: Record<string, FieldFocus<unknown>>;
  scenarios: Record<string, readonly string[]>;
  stateSchema: z.ZodType<FieldState>;
  modelSchema: z.ZodType<FieldModel>;
  derive: (state: FieldState) => FieldState["derived"];
  answer: (state: FieldState, ask: string) => string;
  scenarioState: (spec: FieldSpec, scenario: string) => FieldState;
  generate: (spec: FieldSpec, scenario: string, fresh: string, segmentId: string) => FieldModel;
  segmentModel: (spec: FieldSpec, segmentId: string, avoid?: ReadonlySet<string>) => FieldModel | null;
}

export function fieldKit(kind: FieldKind, focuses: Record<string, FieldFocus<unknown>>, asks: readonly [string, ...string[]]): FieldKit {
  const family = Object.keys(SPARK_FAMILIES)[SPARK_KINDS.indexOf(kind as SparkKind)] as SparkFamily;
  const names = Object.keys(focuses) as [string, ...string[]];
  const claims = names.map(f => focuses[f]!.claim) as [string, ...string[]];
  const def = (view: string) => { const d = focuses[view]; if (!d) throw new Error(`Unknown ${kind} focus`); return d; };
  const derive = (s: FieldState): FieldState["derived"] => {
    const d = def(s.view), inputs = d.inputs.parse(s.inputs), solved = d.solve(inputs, s.gradeBand);
    const display: FieldDisplay = { ...physicsDisplay(), nodes: [], links: [], grid: null, layers: [], bodies: [], ...solved.extras, givens: solved.givens, results: solved.results };
    return { answer: solved.answer, display };
  };
  const stateSchema = z.object({
    record: z.literal(kind), view: z.enum(names), gradeBand: z.enum(["prek2", "35", "68", "912"]), title: text, subject: text, scenario: text,
    source: z.literal("simulated"), inputs: z.record(json), derived: z.object({ answer: text, display: fieldDisplaySchema }).strict(),
  }).strict().superRefine((s, ctx) => {
    if (!def(s.view).inputs.safeParse(s.inputs).success) ctx.addIssue({ code: "custom", message: "Inputs must match the focus schema" });
  }) as unknown as z.ZodType<FieldState>;
  const answer = (s: FieldState, ask: string): string => {
    const d = def(s.view), inputs = d.inputs.parse(s.inputs);
    if (d.ask(inputs, s.gradeBand) !== ask) throw new Error("Ask does not match the focus");
    return d.solve(inputs, s.gradeBand).answer;
  };
  const modelSchema = sparkModelSchemaForKind(kind as SparkKind, {
    state: stateSchema as unknown as z.AnyZodObject, asks: asks as unknown as [string, ...string[]], claims, focuses: names,
    derive: s => derive(s as FieldState), answer: (s, ask) => answer(s as FieldState, ask),
    claim: (s, c) => { const st = s as FieldState, d = def(st.view); if (c.type !== d.claim) throw new Error("Claim outside focus"); return d.claimHolds(d.inputs.parse(st.inputs)); },
  }) as unknown as z.ZodType<FieldModel>;
  const scenarios = Object.fromEntries(names.map(f => [f, Object.keys(focuses[f]!.scenarios)])) as Record<string, readonly string[]>;
  const scenarioState = (spec: FieldSpec, scenario: string): FieldState => {
    const d = def(spec.focus), sc = d.scenarios[scenario];
    if (!sc || (sc.bands && !sc.bands.includes(spec.gradeBand))) throw new Error(`Unknown ${kind} scenario`);
    const state: FieldState = { record: kind, view: spec.focus, gradeBand: spec.gradeBand, title: sc.title, subject: sc.subject, scenario, source: "simulated", inputs: sc.inputs as Record<string, Json>, derived: { answer: "", display: { ...physicsDisplay(), nodes: [], links: [], grid: null, layers: [], bodies: [] } } };
    state.derived = derive(state);
    return state;
  };
  const task = (s: FieldState, _ask: string, id: string, segmentId: string): SparkTask<FieldState, string> => {
    const d = def(s.view), i = d.inputs.parse(s.inputs), solved = d.solve(i, s.gradeBand), band = s.gradeBand;
    return labTask(s, d.ask(i, band), id, segmentId, `${s.title}. ${d.prompt(i, solved, band)}`, solved.answer, d.wrong(i, solved, band), d.hints(i, solved, band), d.right(i, solved, band));
  };
  const generate = (spec: FieldSpec, scenario: string, freshScenario: string, segmentId: string): FieldModel => {
    const d = def(spec.focus), band = spec.gradeBand, copy = (t: string) => sparkCopy(t, band);
    const s = scenarioState(spec, scenario), fresh = scenarioState(spec, freshScenario);
    const i = d.inputs.parse(s.inputs), solved = d.solve(i, band), ask = d.ask(i, band);
    if (d.ask(d.inputs.parse(fresh.inputs), band) !== ask) throw new Error("Fresh scenario needs the same ask");
    const counter = scenarioState(spec, d.counter(ask)), ci = d.inputs.parse(counter.inputs), cs = d.solve(ci, band);
    const holds = d.claimHolds(ci);
    if (holds) throw new Error("Misconception counterexample must contradict the claim");
    const repair = copy(d.repair(ci, cs, band)), [intro, rule] = d.model(i, solved, band);
    const model: FieldModel = {
      kind: kind as SparkKind, family, focus: spec.focus, construct: copy(`Explain ${s.title.toLowerCase()}.`),
      beats: [{ id: "model-0", state: s, caption: copy(`${s.title}. ${intro}`) }, { id: "model-1", state: s, caption: copy(rule), why: copy(d.why(i, solved, band)) }, { id: "model-2", state: s, caption: copy(d.right(i, solved, band)) }],
      guided: task(s, ask, "guided", segmentId),
      misconception: { id: "claim", prompt: copy(`Claim: ${d.claimText(band)} Do you agree?`), state: counter, claim: { type: d.claim, params: {} }, claimHolds: holds,
        feedbackYes: copy(`You agreed, but this example contradicts the claim. ${repair}`), feedbackNo: copy(`You disagreed with the claim. ${repair}`),
        reteach: [{ id: "repair", state: counter, caption: repair, why: repairWhy(counter.subject, repair) }],
        fresh: task(fresh, ask, "fresh", segmentId) },
      themes: [{ variant: "plain", label: "Plain version", nouns: {} }],
    };
    return modelSchema.parse(model);
  };
  const segmentModel = (spec: FieldSpec, segmentId: string, avoid: ReadonlySet<string> = new Set()): FieldModel | null => {
    const d = focuses[spec.focus];
    if (!d || !d.scenarios[spec.scenario]) return null;
    const usable = Object.keys(d.scenarios).filter(name => { const b = d.scenarios[name]!.bands; return !b || b.includes(spec.gradeBand); });
    const blocked = new Set([...avoid].map(normalizeSparkAnswerToken));
    for (const scenario of [spec.scenario, ...usable.filter(x => x !== spec.scenario)]) for (const fresh of usable) {
      if (fresh === scenario) continue;
      let model: FieldModel;
      try { model = generate(spec, scenario, fresh, segmentId); } catch { continue; }
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      answers.push(...[...model.beats, ...model.misconception.reteach].flatMap(b => b.state.derived.display.results.map(r => r.value)));
      if (answers.some(a => blocked.has(normalizeSparkAnswerToken(a)))) continue;
      return model;
    }
    return null;
  };
  return { kind, family, focuses, scenarios, stateSchema, modelSchema, derive, answer, scenarioState, generate, segmentModel };
}
