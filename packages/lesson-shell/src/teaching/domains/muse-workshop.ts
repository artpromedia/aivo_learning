import { z } from "zod";
import { workshopText, youngWorkshopCopy } from "./muse-language.js";
import { museEqual, museModelSchemaForKind, type MuseKind, type MuseModel, type MuseSpec } from "./muse-schema.js";
import { museChoicePosition } from "./muse-copy.js";
import { MUSE_SCENES, museScene } from "./muse-scenes.js";

export const workshopMarkSchema = z.object({
  type: z.enum(["rect", "ellipse", "path", "line", "text"]), x: z.number(), y: z.number(),
  w: z.number(), h: z.number(),
  fill: z.string().max(50), stroke: z.string().max(50), width: z.number().min(0).max(12),
  text: z.string().max(80).optional(), fontSize: z.number().min(6).max(48).optional(), clip: z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() }).strict().optional(),
  path: z.string().regex(/^[MLCQZmlcqz0-9., \-]*$/).max(4000),
}).strict().refine(m => m.type === "line" || m.w >= 0 && m.h >= 0, "Only line endpoints may be negative");
export const workshopPanelSchema = z.object({ label: z.string().min(1).max(100), marks: z.array(workshopMarkSchema).max(1200), notes: z.array(z.string().max(200)).max(30) }).strict();
export type WorkshopMark = z.infer<typeof workshopMarkSchema>;
export type WorkshopPanel = z.infer<typeof workshopPanelSchema>;
export interface WorkshopState<D = unknown, F = unknown> { studio: string; title: string; stage: number; data: D; visual: WorkshopPanel[]; notes: string[]; derived: F }
export const box = (x: number, y: number, w: number, h: number, fill = "none", stroke = "#172554", width = 1): WorkshopMark => ({ type: "rect", x, y, w, h, fill, stroke, width, path: "" });
export const oval = (x: number, y: number, w: number, h: number, fill = "none"): WorkshopMark => ({ ...box(x, y, w, h, fill), type: "ellipse" });
export const path = (d: string, stroke = "#172554", width = 1, fill = "none"): WorkshopMark => ({ ...box(0, 0, 0, 0, fill, stroke, width), type: "path", path: d });
export const line = (x: number, y: number, x2: number, y2: number, stroke = "#172554", width = 1): WorkshopMark => ({ ...box(x, y, x2, y2, "none", stroke, width), type: "line" });
export const panel = (label: string, marks: WorkshopMark[], notes: string[] = []): WorkshopPanel => ({ label: workshopText(label), marks, notes: notes.map(workshopText) });
export const textMark = (x: number, y: number, text: string, fontSize = 14, fill = "#172554"): WorkshopMark => ({ ...box(x, y, 0, 0, fill, "none", 0), type: "text", text, fontSize });
export const clipMarks = (marks: WorkshopMark[], clip: { x: number; y: number; w: number; h: number }) => marks.map(m => ({ ...m, clip }));
export const sceneFor = (spec: MuseSpec) => {
  if (!MUSE_SCENES.includes(spec.scenario as typeof MUSE_SCENES[number]) || !["prek2", "35", "68", "912"].includes(spec.gradeBand)) throw new Error("Unsupported workshop scene");
  return museScene(spec.scenario, spec.gradeBand);
};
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
    data: options.data, visual: z.array(workshopPanelSchema).min(1).max(8), notes: z.array(z.string().max(240).transform(workshopText)).max(12), derived: options.facts,
  }).strict().superRefine((s, ctx) => {
    try { if (!museEqual(s.visual, options.render(s.data, s.stage))) ctx.addIssue({ code: "custom", message: "Diagram must match source parameters" }); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid diagram source" }); }
  });
  const schema = museModelSchemaForKind(options.kind, { state, focuses: options.focuses, asks: options.focuses, claims: options.focuses,
    derive: s => options.derive(s.data), answer: (s, focus) => workshopText(options.answer(s.data, focus)),
    claim: (s, claim) => workshopText(options.answer(s.data, claim.type)) === claim.params.answer,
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
  const title = (state: S): S => {
    const subjects: Record<string, string> = { drawing: "drawing study", painting: "paint trial", collage: "collage", printing: "print", sculpture: "block sculpture", craft: "clay and fiber plan", photo: "supplied frame study", layout: "design layout", planning: "space model" };
    const form = subjects[state.studio];
    return form ? { ...state, title: state.title.split(/ by | at | in | on |:/)[0] + " " + form } : state;
  };
  options = { ...options, guided: title(options.guided), fresh: title(options.fresh), beats: options.beats.map(b => ({ ...b, state: title(b.state) })), create: options.create.map(title) as [S, S] };
  const copyFor = (state: S) => {
    const raw = options.copy(state), young = options.spec.gradeBand === "prek2" ? youngWorkshopCopy[options.spec.focus] : undefined;
    return { ...raw, prompt: workshopText(options.spec.focus === "repair" ? raw.prompt : young?.[0] ?? raw.prompt), caption: workshopText(young?.[1] ?? raw.caption), why: workshopText(young?.[2] ?? raw.why),
      hints: raw.hints.map(workshopText), wrong: raw.wrong.map(w => ({ ...w, label: workshopText(w.label), feedback: workshopText(w.feedback) })), create: workshopText(raw.create), reflection: workshopText(raw.reflection) };
  };
  const task = (state: S, id: string) => {
    const copy = copyFor(state), correct = museChoicePosition(options.id, id);
    const choices: { label: string; feedback?: string; misconception?: string }[] = copy.wrong.map(w => ({
      label: w.label, misconception: w.misconception, feedback: w.feedback,
    }));
    choices.splice(correct, 0, { label: workshopText(options.answer(state)) });
    return { id, state, ask: options.spec.focus, prompt: copy.prompt, choices, correct, hints: copy.hints, right: copy.caption };
  };
  const copy = copyFor(options.guided), wrong = copy.wrong[0]!;
  return {
    kind: options.kind, family: options.family, focus: options.spec.focus, construct: copy.prompt,
    beats: options.beats.map((b, i) => ({ ...b, caption: workshopText(i === options.beats.length - 1 ? copyFor(b.state).caption : b.caption), ...(b.why ? { why: copyFor(b.state).why } : {}), id: "model-" + i })),
    guided: task(options.guided, "guided"),
    misconception: { id: "claim", prompt: options.spec.gradeBand === "prek2" ? "Is “" + wrong.label + "” the best answer here?" : "Would “" + wrong.label + "” best answer the stated question?",
      state: options.guided, claim: { type: options.spec.focus, params: { answer: wrong.label } }, claimHolds: false,
      feedbackYes: "Look again. " + wrong.feedback, feedbackNo: "That claim misses a clue. " + wrong.feedback,
      reteach: [{ id: "revisit", state: options.beats[0]!.state, caption: wrong.feedback },
        { id: "repair", state: options.beats.at(-1)!.state, caption: copyFor(options.beats.at(-1)!.state).caption, why: copyFor(options.beats.at(-1)!.state).why }],
      fresh: task(options.fresh, "fresh"),
    },
    create: { prompt: workshopText(options.prompt), options: options.create.map((s, i) => ({
      id: i === 0 ? "first" : "second", label: copyFor(s).create, state: s,
    })), reflectionStems: [copy.reflection] },
  };
}
