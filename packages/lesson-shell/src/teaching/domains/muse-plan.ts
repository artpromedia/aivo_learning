import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { box, line, panel, textMark, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const PLAN_FOCUSES = ["plan_check", "scale_dimensions", "path_clearance"] as const;
const feature = z.enum(["roof", "seat", "window"]);
const dataSchema = z.object({ focus: z.enum(PLAN_FOCUSES), subject: z.string(), width: z.number().int().min(4).max(10), depth: z.number().int().min(4).max(8), metresPerSquare: z.number().int().min(1).max(3), pathSquares: z.number().int().min(1).max(3), neededMetres: z.number().positive().max(6), seats: z.number().int().min(1).max(4), neededSeats: z.number().int().min(1).max(4), planned: z.array(feature).length(3), built: z.array(feature).min(1).max(3) }).strict().superRefine((d, c) => { if (new Set(d.planned).size !== 3 || new Set(d.built).size !== d.built.length) c.addIssue({ code: "custom", message: "List each planned feature once" }); });
type Data = z.infer<typeof dataSchema>;
export function derivePlan(d: Data) {
  const widthMetres = d.width * d.metresPerSquare, depthMetres = d.depth * d.metresPerSquare, pathMetres = d.pathSquares * d.metresPerSquare;
  return { widthMetres, depthMetres, pathMetres, matchingParts: d.planned.filter(p => d.built.includes(p)), clearance: pathMetres >= d.neededMetres, enoughSeats: d.seats >= d.neededSeats };
}
const facts = z.object({ widthMetres: z.number(), depthMetres: z.number(), pathMetres: z.number(), matchingParts: z.array(feature), clearance: z.boolean(), enoughSeats: z.boolean() }).strict();
type State = WorkshopState<Data, ReturnType<typeof derivePlan>>;
export function planAnswer(d: Data, focus: string): string {
  const f = derivePlan(d);
  return focus === "scale_dimensions" ? f.widthMetres + " metres wide" : focus === "path_clearance" ? f.clearance && f.enoughSeats ? "The stated path and seat needs are met" : "The path needs more clear width" : f.matchingParts.length === 3 ? "All three planned parts match" : "Two planned parts match";
}
export function renderPlan(d: Data, stage: number) {
  const f = derivePlan(d), grid = 18;
  const marks = [box(15, 25, d.width * grid, d.depth * grid, "#f8fafc")];
  for (let x = 1; x < d.width; x++) marks.push(line(15 + x * grid, 25, 15 + x * grid, 25 + d.depth * grid, "#94a3b8", .5));
  for (let y = 1; y < d.depth; y++) marks.push(line(15, 25 + y * grid, 15 + d.width * grid, 25 + y * grid, "#94a3b8", .5));
  marks.push(box(15 + grid, 25, d.pathSquares * grid, d.depth * grid, "#bae6fd"));
  for (let i = 0; i < d.seats; i++) marks.push(box(15 + (d.width - 2) * grid, 35 + i * 28, 25, 16, "#fbbf24"));
  const model = [textMark(30, 20, "Plan", 12), textMark(150, 20, "Model", 12)];
  [d.planned, d.built].forEach((parts, i) => {
    const x = i * 120;
    model.push(box(15 + x, 80, 85, 70, i ? "#e2e8f0" : "#f8fafc"));
    if (parts.includes("roof")) model.push(line(10 + x, 80, 60 + x, 35), line(60 + x, 35, 110 + x, 80));
    if (parts.includes("window")) model.push(box(30 + x, 95, 20, 20, "#93c5fd"));
    if (parts.includes("seat")) for (let seat = 0; seat < d.seats; seat++) {
      const bx = 25 + x + seat * 20;
      model.push(box(bx, 125, 12, 6, "#fbbf24"), line(bx + 2, 131, bx + 2, 140), line(bx + 10, 131, bx + 10, 140));
    }
  });
  return [panel(d.subject + ": scaled space plan", marks, ["Each grid square stands for " + d.metresPerSquare + (d.metresPerSquare === 1 ? " metre." : " metres."), "Count " + d.width + " squares across and " + d.depth + " squares deep.", "The blue path has " + d.pathSquares + " clear squares across.", "Supplied user needs: path at least " + d.neededMetres + " metres wide; " + d.neededSeats + " seats.", "These example sizes do not show that a real building is safe or accessible."]), panel("Picture plan and made model", model, ["Picture plan: " + d.planned.join(", ") + ".", "Made model: " + d.built.join(", ") + ".", "Point to the parts in both records."])];
}
function valid(d: Data): Data { const v = structuredClone(d); v.built = [...v.planned]; v.pathSquares = Math.ceil(v.neededMetres / v.metresPerSquare); v.seats = Math.max(v.seats, v.neededSeats); return v; }
export const planModelSchema = workshopSchema({ kind: "plan_model", studio: "planning", taskStage: 1, focuses: [...PLAN_FOCUSES], data: dataSchema, facts, derive: derivePlan, render: renderPlan, answer: planAnswer, createValid: d => { const f = derivePlan(d); return f.clearance && f.enoughSeats && f.matchingParts.length === 3; } }).schema;
function planCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = derivePlan(d), a = planAnswer(d, d.focus);
  const c = d.focus === "plan_check" ? {
    prompt: "Look at the plan and model. Which parts match?",
    caption: "I point to the roof, seat and window in my plan. I check for each part in the model. I add a missing part before I finish.",
    why: "A plan helps only if I look back at it while making.",
    wrong: [f.matchingParts.length === 3 ? "Two planned parts match" : "All three planned parts match", "No planned parts match"],
    reasons: [f.matchingParts.length === 3 ? "The roof, seat and window are each shown in both records." : "The model has the roof and seat, but no window yet.", "The roof and seat are easy to find in both the plan and model."],
    ids: ["assume_plan_is_completed_model", "ignore_matching_parts"],
    create: "keep roof, seat and window across " + d.width + "-square-wide plan", reflection: "My plan and model both have… I checked them by…"
  } : d.focus === "scale_dimensions" ? {
    prompt: "Use the scale key and count the squares across. How wide is the real planned space?",
    caption: "I count " + d.width + " squares across. Each stands for " + d.metresPerSquare + (d.metresPerSquare === 1 ? " metre" : " metres") + ", so the planned width is " + f.widthMetres + " metres. I keep that unit with the dimension.",
    why: "A scale converts drawing distance into planned real distance; the screen's size does not decide it.",
    wrong: [f.widthMetres + " centimetres wide", (f.widthMetres + d.metresPerSquare) + " metres wide"],
    reasons: ["The key names metres, not centimetres. Changing the unit changes the planned real size.", "Count the spaces across, not the extra boundary line at the far edge."],
    ids: ["ignore_scale_unit", "count_grid_lines_not_spaces"],
    create: "plan " + f.widthMetres + "-metre-wide space with a clear path", reflection: "The scale tells me… I converted the path width by…"
  } : {
    prompt: "Use the scale and the supplied user needs. Which plan statement is supported?",
    caption: "I measure only the unobstructed blue path. I convert its grid width to metres, then compare it with the stated need. I check the seat count separately.",
    why: "Clearance is usable empty width, not the width of the whole room.",
    wrong: [f.clearance ? "The path needs more clear width" : "The stated path and seat needs are met", "The room width proves the path is clear"],
    reasons: [f.clearance ? "The blue path reaches the stated minimum and the supplied seat count is met." : "The blue path is narrower than the stated minimum even though the room itself is wide.", "Furniture and other zones do not count as clear path width."],
    ids: ["ignore_stated_clearance_need", "room_width_is_path_width"],
    create: "keep a " + f.pathMetres + "-metre clear path with " + d.seats + " seats", reflection: "The stated user need is… I kept the route usable by…"
  };
  return { prompt: c.prompt, caption: c.caption, why: c.why, hints: d.focus === "plan_check" ? ["Find the roof, seat and window in each picture.", "Check each part before calling the model finished."] : d.focus === "scale_dimensions" ? ["Count squares across, not grid lines.", "Multiply the square count by the metres in the key."] : ["Count only the clear blue path width.", "Use the scale, then check the path and seat needs separately."], wrong: c.wrong.map((label, i) => ({ label, feedback: c.reasons[i]!, misconception: c.ids[i]! })), create: d.subject + ": " + c.create, reflection: c.reflection };
}
function makeData(spec: MuseSpec, v: number): Data { const odd = v % 2 === 1; return { focus: spec.focus as Data["focus"], subject: sceneFor(spec).subject, width: odd ? 6 : 8, depth: odd ? 5 : 6, metresPerSquare: odd ? 2 : 1, pathSquares: odd ? 1 : 2, neededMetres: odd ? 3 : 2, seats: odd ? 3 : 2, neededSeats: 2, planned: ["roof", "seat", "window"], built: odd ? ["roof", "seat", "window"] : ["roof", "seat"] }; }
export function generatePlanModel(spec: MuseSpec, id: string, variant = 0) {
  const next = nextScene(spec), a = makeData(spec, variant), b = makeData(next, variant + 1);
  const state = (s: MuseSpec, d: Data, stage = 1): State => ({ studio: "planning", title: sceneFor(s).title, stage, data: d, derived: derivePlan(d), visual: renderPlan(d, stage), notes: ["MUSE made these fictional plans.", "Choose, point or direct the parts. No construction tools are needed.", "Do not build a real structure from this screen plan. Ask a qualified adult."] });
  const before = makeData(spec, 0), repaired = valid(a);
  return planModelSchema.parse(workshopModel({ kind: "plan_model", family: "art_design_environment", spec, id, guided: state(spec, a), fresh: state(next, b), copy: planCopy, answer: s => planAnswer(s.data, spec.focus), beats: [{ state: state(spec, before, 0), caption: "I keep my picture plan beside the first model. I look for missing parts and blocked space." }, { state: state(spec, repaired), caption: planCopy(state(spec, repaired)).caption, why: planCopy(state(spec, repaired)).why }], create: [state(spec, repaired), state(next, valid(b))], prompt: "Plan a new small space. Keep the matching parts and show how it meets the stated needs." }));
}
