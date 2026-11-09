import { z } from "zod";
import { museEqual, museModelSchemaForKind, type MuseKind, type MuseModel, type MuseSpec } from "./muse-schema.js";
import { museChoicePosition } from "./muse-copy.js";
import { MUSE_SCENES, museScene } from "./muse-scenes.js";

export const workshopMarkSchema = z.object({
  type: z.enum(["rect", "ellipse", "path", "line"]), x: z.number(), y: z.number(),
  w: z.number().nonnegative(), h: z.number().nonnegative(),
  fill: z.string().max(50), stroke: z.string().max(50), width: z.number().min(0).max(12),
  path: z.string().regex(/^[MLCQZmlcqz0-9., \-]*$/).max(4000),
}).strict();
export const workshopPanelSchema = z.object({ label: z.string().min(1).max(100), marks: z.array(workshopMarkSchema).max(1200), notes: z.array(z.string().max(200)).max(30) }).strict();
export type WorkshopMark = z.infer<typeof workshopMarkSchema>;
export type WorkshopPanel = z.infer<typeof workshopPanelSchema>;
export interface WorkshopState<D = unknown, F = unknown> { studio: string; title: string; stage: number; data: D; visual: WorkshopPanel[]; notes: string[]; derived: F }
export const box = (x: number, y: number, w: number, h: number, fill = "none", stroke = "#172554", width = 1): WorkshopMark => ({ type: "rect", x, y, w, h, fill, stroke, width, path: "" });
export const oval = (x: number, y: number, w: number, h: number, fill = "none"): WorkshopMark => ({ ...box(x, y, w, h, fill), type: "ellipse" });
export const path = (d: string, stroke = "#172554", width = 1, fill = "none"): WorkshopMark => ({ ...box(0, 0, 0, 0, fill, stroke, width), type: "path", path: d });
export const line = (x: number, y: number, x2: number, y2: number, stroke = "#172554", width = 1): WorkshopMark => ({ ...box(x, y, x2, y2, "none", stroke, width), type: "line" });
export const panel = (label: string, marks: WorkshopMark[], notes: string[] = []): WorkshopPanel => ({ label, marks, notes });
export const sceneFor = (spec: MuseSpec) => museScene(spec.scenario, spec.gradeBand);
export const nextScene = (spec: MuseSpec): MuseSpec => ({ ...spec, scenario: MUSE_SCENES[(MUSE_SCENES.indexOf(spec.scenario as typeof MUSE_SCENES[number]) + 1) % MUSE_SCENES.length]! });
export interface WorkshopCopy<S> {
  prompt: string; caption: string; why: string; hints: string[];
  wrong: { label: string; misconception: string; feedback: string }[];
  create: string; reflection: string;
}
export function workshopSchema<D extends z.ZodTypeAny, F extends z.ZodTypeAny>(options: {
  kind: MuseKind; studio: string; taskStage: number; focuses: [string, ...string[]]; data: D; facts: F;
  derive: (data: z.infer<D>) => z.infer<F>;
  render: (data: z.infer<D>, stage: number) => WorkshopPanel[];
  answer: (data: z.infer<D>, focus: string) => string;
  createValid: (data: z.infer<D>, focus: string) => boolean;
}) {
  const state = z.object({ studio: z.literal(options.studio), title: z.string().min(1).max(80), stage: z.number().int().min(0).max(6),
    data: options.data, visual: z.array(workshopPanelSchema).min(1).max(8), notes: z.array(z.string().max(240)).max(12), derived: options.facts,
  }).strict().superRefine((s, ctx) => {
    try { if (!museEqual(s.visual, options.render(s.data, s.stage))) ctx.addIssue({ code: "custom", message: "Diagram must match source parameters" }); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid diagram source" }); }
  });
  const schema = museModelSchemaForKind(options.kind, { state, focuses: options.focuses, asks: options.focuses, claims: options.focuses,
    derive: s => options.derive(s.data), answer: (s, focus) => options.answer(s.data, focus),
    claim: (s, claim) => options.answer(s.data, claim.type) === claim.params.answer,
    createValid: (s, focus) => options.createValid(s.data, focus),
  }).superRefine((m, ctx) => {
    if ([m.guided, m.misconception.fresh].some(t => t.ask !== m.focus || t.state.stage !== options.taskStage) || m.create.options.some(o => o.state.stage !== options.taskStage) ||
      [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.create.options].some(s => s.state.data?.focus !== m.focus))
      ctx.addIssue({ code: "custom", message: "Every source must teach the model focus" });
  });
  return { schema, state };
}
export function workshopModel<S extends WorkshopState>(options: {
  kind: MuseKind; family: MuseModel<S>["family"]; spec: MuseSpec; id: string;
  guided: S; fresh: S; beats: { state: S; caption: string; why?: string }[];
  copy: (s: S) => WorkshopCopy<S>; answer: (s: S) => string;
  create: [S, S]; prompt: string;
}): MuseModel<S> {
  const task = (state: S, id: string) => {
    const copy = options.copy(state), correct = museChoicePosition(options.id, id);
    const choices: { label: string; feedback?: string; misconception?: string }[] = copy.wrong.map(w => ({
      label: w.label, misconception: w.misconception, feedback: state.title + ": " + w.feedback,
    }));
    choices.splice(correct, 0, { label: options.answer(state) });
    return { id, state, ask: options.spec.focus, prompt: copy.prompt, choices, correct, hints: copy.hints, right: copy.caption };
  };
  const copy = options.copy(options.guided), wrong = copy.wrong[0]!;
  return {
    kind: options.kind, family: options.family, focus: options.spec.focus, construct: copy.prompt,
    beats: options.beats.map((b, i) => ({ ...b, id: "model-" + i })),
    guided: task(options.guided, "guided"),
    misconception: { id: "claim", prompt: "Consider this claim: " + wrong.label + ". Does the pictured evidence support it?",
      state: options.guided, claim: { type: options.spec.focus, params: { answer: wrong.label } }, claimHolds: false,
      feedbackYes: "Look again. " + wrong.feedback, feedbackNo: "That claim misses a clue. " + wrong.feedback,
      reteach: [{ id: "revisit", state: options.beats[0]!.state, caption: wrong.feedback },
        { id: "repair", state: options.beats.at(-1)!.state, caption: options.beats.at(-1)!.caption, why: options.beats.at(-1)!.why }],
      fresh: task(options.fresh, "fresh"),
    },
    create: { prompt: options.prompt, options: options.create.map((s, i) => ({
      id: i === 0 ? "first" : "second", label: options.copy(s).create, state: s,
    })), reflectionStems: [copy.reflection] },
  };
}
