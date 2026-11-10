import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { box, oval, line, path, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const FORM_FOCUSES = ["stability", "armature", "mass_void"] as const;
const block = z.object({ x: z.number().min(0).max(100), z: z.number().min(0).max(100), y: z.number().min(0).max(100), w: z.number().positive().max(100), depth: z.number().positive().max(100), h: z.number().positive().max(80), density: z.number().positive().max(5) }).strict();
const dataSchema = z.object({ focus: z.enum(FORM_FOCUSES), subject: z.string(), blocks: z.array(block).min(1).max(8), base: z.object({ x: z.number(), z: z.number(), w: z.number().positive(), depth: z.number().positive() }).strict(), supports: z.array(z.number()).min(1).max(4), cover: z.tuple([z.number(), z.number()]) }).strict();
type Data = z.infer<typeof dataSchema>;
export function deriveForm(d: Data) {
  const mass = d.blocks.reduce((s, b) => s + b.w * b.depth * b.h * b.density, 0);
  const centerX = d.blocks.reduce((s, b) => s + (b.x + b.w / 2) * b.w * b.depth * b.h * b.density, 0) / mass;
  const centerZ = d.blocks.reduce((s, b) => s + (b.z + b.depth / 2) * b.w * b.depth * b.h * b.density, 0) / mass;
  const supported = Math.min(...d.supports) <= d.cover[0] && Math.max(...d.supports) >= d.cover[1];
  const stable = centerX >= d.base.x && centerX <= d.base.x + d.base.w && centerZ >= d.base.z && centerZ <= d.base.z + d.base.depth;
  const emptyMiddle = !d.blocks.some(b => b.x <= 50 && b.x + b.w >= 50 && b.y <= 40 && b.y + b.h >= 40);
  return { mass, centerX, centerZ, stable, supported, emptyMiddle };
}
const factsSchema = z.object({ mass: z.number(), centerX: z.number(), centerZ: z.number(), stable: z.boolean(), supported: z.boolean(), emptyMiddle: z.boolean() }).strict();
type State = WorkshopState<Data, ReturnType<typeof deriveForm>>;
export function formAnswer(d: Data, focus: string): string {
  const f = deriveForm(d);
  if (focus === "stability") return f.stable ? "Mass falls over the base" : "Mass falls beyond the base";
  if (focus === "armature") return f.supported ? "Both cover edges have support" : "One cover edge lacks support";
  return f.emptyMiddle ? "An opening passes through the form" : "The middle is filled";
}
export function renderForm(d: Data, stage: number) {
  const f = deriveForm(d);
  const front = d.blocks.map(b => box(15 + b.x * 1.8, 185 - (b.y + b.h) * 1.5, b.w * 1.8, b.h * 1.5, "#93c5fd"));
  const side = d.blocks.map(b => box(15 + b.z * 1.8, 185 - (b.y + b.h) * 1.5, b.depth * 1.8, b.h * 1.5, "#c4b5fd"));
  const top = d.blocks.map(b => box(15 + b.x * 1.8, 15 + b.z * 1.5, b.w * 1.8, b.depth * 1.5, "#fde68a"));
  front.push(box(15 + d.base.x * 1.8, 185, d.base.w * 1.8, 7, "#172554"), line(15 + f.centerX * 1.8, 10, 15 + f.centerX * 1.8, 195, "#be123c", 2));
  side.push(box(15 + d.base.z * 1.8, 185, d.base.depth * 1.8, 7, "#172554"), line(15 + f.centerZ * 1.8, 10, 15 + f.centerZ * 1.8, 195, "#be123c", 2));
  top.unshift(box(15 + d.base.x * 1.8, 15 + d.base.z * 1.5, d.base.w * 1.8, d.base.depth * 1.5, "#e2e8f0"));
  top.push(oval(12 + f.centerX * 1.8, 12 + f.centerZ * 1.5, 6, 6, "#be123c"));
  const out = [panel(d.subject + ": front", front, ["Dark strip: base. Red line: where the model's mass falls.", "Wide parts contribute more mass when material is the same."]), panel("Side view", side, ["Check the base from this side too."]), panel("Top view", top, ["The dot marks the projected center of mass."])];
  if (d.focus === "armature") out.push(panel("Inside supports and cover", [line(20, 180, 220, 180), box(15 + d.cover[0] * 1.8, 45, (d.cover[1] - d.cover[0]) * 1.8, 12, "#fbbf24"), ...d.supports.map(x => box(12 + x * 1.8, 57, 6, 123, "#172554"))], ["The gold cover needs support at both ends."]));
  if (stage === 0 && !f.stable) out.push(panel("Simulated tip before repair", [line(20, 185, 225, 185), path("M90 180 L155 90 L210 130 L145 195 Z", "#be123c", 2, "#fecaca"), line(180, 60, 215, 100, "#be123c", 3)], ["The model tips toward the unsupported side.", "This is a virtual test, not a physical safety check."]));
  return out;
}
export const formModelSchema = workshopSchema({ kind: "form_builder", studio: "sculpture", taskStage: 1, focuses: [...FORM_FOCUSES], data: dataSchema, facts: factsSchema, derive: deriveForm, render: renderForm, answer: formAnswer, createValid: (d, focus) => deriveForm(d).stable && (focus !== "armature" || deriveForm(d).supported) && (focus !== "mass_void" || deriveForm(d).emptyMiddle) }).schema;
function formCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = deriveForm(d), a = formAnswer(d, d.focus);
  const c = d.focus === "stability" ? {
    prompt: "Look at the mass line and base. Where does the mass fall?",
    caption: "I widen the base under the heavy part. I check the front, side and top views. The mass line now lands over the base.",
    why: "A large top can pull the mass beyond a small base. Height alone does not decide this model's balance.",
    labels: ["Mass falls over the base", "Mass falls beyond the base", "Height alone decides balance"],
    reasons: [f.stable ? "The mass line lands on the dark base, not beside it." : "The mass line lands beside the dark base. The heavy part needs more support.", "This model uses both part size and placement. A tall form can balance on a broad base."],
    ids: ["ignore_mass_projection", "height_alone_decides_stability"],
    create: d.base.depth > d.base.w ? "place a deep base under the heavy part" : "spread a wide front base under the heavy part", reflection: "My base supports… I checked the side view because…"
  } : d.focus === "armature" ? {
    prompt: "Look inside the cover. Which edges have support?",
    caption: "I add an inside support under each end of the cover. The cover keeps its planned span in this model.",
    why: "An armature is an inside support. Covering a gap does not add a support underneath it.",
    labels: ["Both cover edges have support", "One cover edge lacks support", "The cover replaces every support"],
    reasons: [f.supported ? "The two dark posts reach the two gold cover edges." : "The gold cover extends beyond the last dark post.", "The cover spans the posts. It does not become a post just because it hides the inside."],
    ids: ["cover_hides_missing_support", "skin_is_armature"],
    create: "support both cover edges with " + d.supports.length + " posts", reflection: "The hidden support carries… My safe material plan uses…"
  } : {
    prompt: "Look through the middle. What is solid and what is open?",
    caption: "I build around a gap. I keep that opening clear when I add the top. The empty space becomes part of the form.",
    why: "A void is a real opening, not a dark mark on a solid surface.",
    labels: ["An opening passes through the form", "The middle is filled", "Any dark surface is a hole"],
    reasons: [f.emptyMiddle ? "The side pieces and top surround an empty middle." : "A solid block occupies the middle of this version.", "The opening is shown by missing material in the front view, not by its color."],
    ids: ["ignore_enclosed_empty_space", "dark_patch_is_void"],
    create: d.base.depth > d.base.w ? "frame an opening on a deep base" : "frame an opening on a wide front base", reflection: "The opening changes… I kept the form supported by…"
  };
  return { prompt: c.prompt, caption: c.caption, why: c.why, hints: d.focus === "armature" ? ["Follow each cover end down to a post.", "A cover can hide the inside without supporting it."] : d.focus === "mass_void" ? ["Trace the sides around the middle.", "A painted dark patch is different from missing material."] : ["Check the dark base in more than one view.", "Compare the heavy parts with what sits below them."], wrong: c.labels.filter(l => l !== a).map((label, i) => ({ label, misconception: c.ids[i]!, feedback: c.reasons[i]! })), create: d.subject + ": " + c.create, reflection: c.reflection };
}
function makeData(spec: MuseSpec, variant: number): Data {
  const odd = variant % 2 === 1, subject = sceneFor(spec).subject;
  const blocks: Data["blocks"] = spec.focus === "mass_void" && !odd ? [{ x: 20, z: 20, y: 0, w: 60, depth: 30, h: 10, density: 1 }, { x: 20, z: 20, y: 10, w: 10, depth: 30, h: 50, density: 1 }, { x: 70, z: 20, y: 10, w: 10, depth: 30, h: 50, density: 1 }, { x: 20, z: 20, y: 60, w: 60, depth: 30, h: 10, density: 1 }] : [{ x: 35, z: 30, y: 0, w: 20, depth: 25, h: 25, density: 1 }, { x: 35, z: 30, y: 25, w: 60, depth: 25, h: 35, density: 1 }];
  return { focus: spec.focus as Data["focus"], subject, blocks, base: { x: odd ? 15 : 10, z: 10, w: odd ? 25 : 85, depth: 70 }, supports: odd ? [20, 45] : [20, 80], cover: [20, 80] };
}
function valid(d: Data): Data { const v = structuredClone(d); v.base = d.base.w < 50 ? { x: 0, z: 10, w: 100, depth: 65 } : { x: 10, z: 0, w: 85, depth: 100 }; v.supports = d.supports.length === 2 && d.supports[1]! < 80 ? [20, 50, 80] : [20, 80]; if (v.focus === "mass_void") v.blocks = [{ x: 20, z: 20, y: 0, w: 60, depth: 30, h: 10, density: 1 }, { x: 20, z: 20, y: 10, w: 10, depth: 30, h: 50, density: 1 }, { x: 70, z: 20, y: 10, w: 10, depth: 30, h: 50, density: 1 }, { x: 20, z: 20, y: 60, w: 60, depth: 30, h: 10, density: 1 }]; return v; }
export function generateFormModel(spec: MuseSpec, id: string, variant = 0) {
  const next = nextScene(spec), data = makeData(spec, variant), fresh = makeData(next, variant + 1);
  const state = (s: MuseSpec, d: Data, stage = 1): State => ({ studio: "sculpture", title: sceneFor(s).title, stage, data: d, visual: renderForm(d, stage), derived: deriveForm(d), notes: ["MUSE made these model plans.", "Virtual balance is not proof that a real sculpture is safe.", "Use digital blocks or school-approved soft parts. No sharp tools are needed. Point, tap or direct each choice."] });
  const broken = makeData(spec, 1), repaired = valid(data);
  return formModelSchema.parse(workshopModel({ kind: "form_builder", family: "art_sculpture_structure", spec, id, guided: state(spec, data), fresh: state(next, fresh), copy: formCopy, answer: s => formAnswer(s.data, spec.focus), beats: [{ state: state(spec, broken, 0), caption: "I test the first model. Its narrow base leaves heavy parts without support. Watch the tip before I change it." }, { state: state(spec, repaired), caption: formCopy(state(spec, repaired)).caption, why: formCopy(state(spec, repaired)).why }], create: [state(spec, repaired), state(next, valid(fresh))], prompt: "Plan a new form. Choose its base and explain what supports it." }));
}
