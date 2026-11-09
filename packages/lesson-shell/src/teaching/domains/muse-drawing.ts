import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { MUSE_SCENES } from "./muse-scenes.js";
import { box, oval, path, line, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopMark, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const DRAWING_FOCUSES = ["line_weight", "pressure_value", "viewpoint", "implied_texture", "overlap_depth", "three_grounds", "near_far", "leading_line", "light_form", "lighting_regions", "one_point", "hatching", "depth_cues", "two_point", "reserved_highlights", "compositional_armature", "expressive_proportion", "dramatic_scale", "atmospheric_depth", "two_media_observation", "line_type", "proportion_observation"] as const;
const objectSchema = z.object({ name: z.string(), x: z.number().min(0).max(240), y: z.number().min(0).max(160), size: z.number().min(8).max(90), layer: z.number().int(), detail: z.number().int().min(1).max(8) }).strict().refine(o => o.x + o.size <= 240 && o.y + o.size <= 180, "Objects must fit the drawing canvas");
const pointSchema = z.object({ x: z.number().min(0).max(240), y: z.number().min(0).max(180) }).strict();
const dataSchema = z.object({
  focus: z.enum(DRAWING_FOCUSES), reference: z.string(), referenceUnits: z.number().int().min(2).max(4),
  drawnUnits: z.number().min(1).max(5), outer: z.number().min(1).max(6), detail: z.number().min(1).max(6),
  pressures: z.tuple([z.number().min(1).max(4), z.number().min(1).max(4)]),
  light: z.enum(["left", "right"]), eyeHeight: z.number().min(10).max(180),
  objects: z.array(objectSchema).length(3), guidePoints: z.array(pointSchema).min(1).max(2),
  route: z.array(pointSchema).min(2).max(5), armature: z.enum(["Triangle", "L-shaped", "S-shaped"]),
  mark: z.enum(["Parallel lines", "Crossed lines", "Dots"]), firstPath: z.enum(["Straight", "Curved", "Zigzag"]),
  values: z.array(z.number().min(0).max(10)).min(7).max(9),
}).strict().superRefine((d, ctx) => {
  if (d.focus === "one_point" && (d.guidePoints.length !== 1 || d.guidePoints[0]!.x <= 15 || d.guidePoints[0]!.x >= 225 || d.guidePoints[0]!.y <= 25 || d.guidePoints[0]!.y >= 165)) ctx.addIssue({ code: "custom", message: "The room uses one interior vanishing point" });
  if (d.focus === "two_point" && (d.guidePoints.length !== 2 || d.guidePoints[0]!.y !== d.guidePoints[1]!.y || d.guidePoints[0]!.x >= d.guidePoints[1]!.x)) ctx.addIssue({ code: "custom", message: "Two distinct points share the eye-level line" });
});
type Data = z.infer<typeof dataSchema>;
const factsSchema = z.object({ correction: z.number(), firstPressureDarker: z.boolean(), near: z.string(), front: z.string(), routeTarget: z.string(), castSide: z.string(), valueCount: z.number(), guideCount: z.number() }).strict();
export function deriveDrawing(d: Data) {
  const near = [...d.objects].sort((a, b) => b.size - a.size)[0]!;
  const end = d.route.at(-1)!;
  return { correction: d.referenceUnits - d.drawnUnits, firstPressureDarker: d.pressures[0] > d.pressures[1],
    near: near.name, front: [...d.objects].sort((a, b) => b.layer - a.layer)[0]!.name,
    routeTarget: [...d.objects].sort((a, b) => Math.hypot(a.x + a.size / 2 - end.x, a.y + a.size / 2 - end.y) - Math.hypot(b.x + b.size / 2 - end.x, b.y + b.size / 2 - end.y))[0]!.name,
    castSide: d.light === "left" ? "Right side" : "Left side", valueCount: new Set(d.values).size, guideCount: d.guidePoints.length };
}
type State = WorkshopState<Data, ReturnType<typeof deriveDrawing>>;
const guideLabel = (p: { x: number; y: number }) => p.y >= 150 ? "Floor-level point" : p.x <= 20 ? "Left vanishing point" : p.x >= 200 ? "Right vanishing point" : p.x < 120 ? "Vanishing point left of center" : "Vanishing point right of center";
export function drawingAnswer(d: Data, focus: string): string {
  if (focus !== d.focus) throw new Error("Drawing focus mismatch");
  const f = deriveDrawing(d);
  switch (focus) {
    case "line_weight": return d.outer === d.detail ? "Both have equal width" : d.outer > d.detail ? "Outer contour" : "Interior details";
    case "pressure_value": return f.firstPressureDarker ? "First stroke" : "Second stroke";
    case "viewpoint": return d.eyeHeight < 65 ? "Top plane visible" : d.eyeHeight > 145 ? "Underside visible" : "Front plane only";
    case "implied_texture": return d.mark === "Dots" ? "Pebbled surface" : "Fuzzy surface";
    case "overlap_depth": case "three_grounds": return f.front;
    case "near_far": case "depth_cues": case "dramatic_scale": case "atmospheric_depth": return f.near;
    case "leading_line": return f.routeTarget;
    case "light_form": return d.light === "left" ? "Left side" : "Right side";
    case "lighting_regions": return f.castSide;
    case "one_point": return guideLabel(d.guidePoints[0]!);
    case "two_point": return guideLabel(d.guidePoints[d.light === "right" ? 0 : 1] ?? d.guidePoints[0]!);
    case "hatching": return d.mark === "Parallel lines" ? "Hatching" : d.mark === "Crossed lines" ? "Cross-hatching" : "Stippling";
    case "reserved_highlights": return f.valueCount + " distinct values";
    case "compositional_armature": return d.armature + " route";
    case "expressive_proportion": return d.drawnUnits > d.referenceUnits ? "Enlarged feature" : d.drawnUnits < d.referenceUnits ? "Reduced feature" : "Unchanged feature";
    case "line_type": return d.firstPath + " path";
    case "two_media_observation": return d.drawnUnits === d.referenceUnits ? "Both studies keep the reference ratio" : "Both studies change the reference ratio";
    default: return d.referenceUnits + " handle units";
  }
}
function cup(name: string, units: number, outer: number, detail: number): WorkshopMark[] {
  const height = units * 22;
  const top = 150 - height;
  const body = name === "Teapot" || name === "Handled vase" ? oval(65, top, 65, height, "#f1f5f9") : name === "Pitcher" || name === "Basket" ? path("M65 " + top + " L130 " + top + " L120 150 L75 150 Z", "#172554", outer, "#f1f5f9") : box(65, top, 65, height, "#f1f5f9", "#172554", outer);
  body.width = outer;
  const marks = [body, line(72, top + 6, 120, top + 6, "#172554", detail), line(42, 150, 42, 128, "#be123c", 2), line(38, 150, 46, 150), line(38, 128, 46, 128)];
  if (name === "Basket") marks.push(path("M70 " + (top + 8) + " Q100 " + (top - 36) + " 125 " + (top + 8), "#172554", outer));
  else marks.push({ ...oval(120, top + 8, 30, 22), width: outer });
  if (name === "Watering can" || name === "Teapot") marks.push(path("M68 " + (top + 15) + " L25 " + (top - 2) + " L38 " + (top + 30) + " L70 " + (top + 32) + " Z", "#172554", outer, "#f1f5f9"));
  if (name === "Handled vase") marks.push(box(85, top - 8, 25, 20, "#f1f5f9", "#172554", outer));
  return marks;
}
function textureMarks(kind: string, x: number, count = 7): WorkshopMark[] {
  if (kind === "Dots") return Array.from({ length: count * 2 }, (_, i) => oval(x + i % 5 * 10, 75 + Math.floor(i / 5) * 13, 3, 3, "#172554"));
  const marks = Array.from({ length: count }, (_, i) => line(x + i * 6, 70, x + i * 6 - 10, 130, "#172554", 1));
  if (kind === "Crossed lines") marks.push(...Array.from({ length: count }, (_, i) => line(x - 10, 75 + i * 7, x + 45, 75 + i * 7, "#172554", 1)));
  return marks;
}
export function renderDrawing(d: Data, stage: number) {
  const drawn = d.drawnUnits;
  const out = [panel(d.reference + ": reference", cup(d.reference, d.referenceUnits, 2, 1), ["Body height: " + d.referenceUnits + " handle units.", "Reference: MUSE original diagram."]),
    panel(d.reference + (stage === 0 ? ": first construction" : ": revised construction"), cup(d.reference, drawn, stage >= 2 ? d.outer : 1, stage >= 2 ? d.detail : 1), ["Drawn body height: " + drawn + " handle units."])];
  if (stage < 2) return out;
  const focus = d.focus, f = deriveDrawing(d);
  if (["overlap_depth", "three_grounds", "near_far", "depth_cues", "dramatic_scale", "atmospheric_depth", "leading_line", "compositional_armature"].includes(focus)) {
    const marks: WorkshopMark[] = [];
    if (focus === "compositional_armature") marks.push(path(d.armature === "Triangle" ? "M30 150 L120 25 L210 150 Z" : d.armature === "L-shaped" ? "M45 25 L45 150 L210 150" : "M35 150 C220 150 20 25 210 25", "#be123c", 2));
    for (const o of [...d.objects].sort((a, b) => a.layer - b.layer)) {
      const far = o.size < 35, fill = focus === "atmospheric_depth" ? far ? "#cbd5e1" : "#7c2d12" : ["#94a3b8", "#64748b", "#334155"][o.layer % 3]!;
      marks.push(box(o.x, o.y, o.size, o.size, fill, "#172554", far && focus === "atmospheric_depth" ? .2 : 2));
      if (!far || focus !== "atmospheric_depth") for (let i = 0; i < o.detail; i++) marks.push(line(o.x + 3 + i * 4, o.y + 5, o.x + 3 + i * 4, o.y + 12, "#f8fafc"));
    }
    if (focus === "leading_line") marks.push(path(d.route.map((p, i) => (i ? "L" : "M") + p.x + " " + p.y).join(" "), "#be123c", 3));
    out.push(panel("Scene construction", marks, d.objects.map(o => o.name + ": width " + o.size + ", baseline " + (o.y + o.size) + ", detail marks " + o.detail + ".")));
  } else if (["one_point", "two_point", "viewpoint"].includes(focus)) {
    const y = d.focus === "viewpoint" ? d.eyeHeight : d.guidePoints[0]!.y;
    const marks = [line(0, y, 240, y, "#be123c"), ...(focus === "two_point" ? [line(120, 65, 120, 145)] : focus === "one_point" ? [] : [box(85, 65, 70, 80)])];
    (focus === "viewpoint" || focus === "one_point" ? [] : d.guidePoints).forEach((p, i) => { marks.push(oval(p.x - 3, p.y - 3, 6, 6, "#be123c"), line(focus === "two_point" ? 120 : 85, 65, p.x, p.y), line(focus === "two_point" ? 120 : 85, 145, p.x, p.y)); });
    if (focus === "one_point") {
      const p = d.guidePoints[0]!, left = p.x + (15 - p.x) * .4, top = p.y + (25 - p.y) * .4;
      marks.push(box(15, 25, 210, 140, "none"), box(left, top, 84, 56, "none"), oval(p.x - 3, p.y - 3, 6, 6, "#be123c"));
      for (const [x, y] of [[15,25],[225,25],[15,165],[225,165]]) {
        const bx = p.x + (x! - p.x) * .4, by = p.y + (y! - p.y) * .4;
        marks.push(line(x!, y!, bx, by), line(bx, by, p.x, p.y, "#64748b", .7));
      }
    }
    if (focus === "viewpoint") marks.push(path(d.eyeHeight < 75 ? "M85 65 L120 45 L155 65" : "M85 145 L120 165 L155 145", "#172554", 2), line(5, d.eyeHeight, 60, d.eyeHeight, "#2563eb", 3));
    out.push(panel("Construction guides", marks, ["Red line: eye level.", ...d.guidePoints.map(guideLabel), ...(focus === "viewpoint" ? ["The eye marker is " + (d.eyeHeight < 65 ? "above the form." : d.eyeHeight > 145 ? "below the form." : "level with the front.")] : [])]));
  } else if (["implied_texture", "hatching"].includes(focus)) {
    const kinds = [d.mark, ...["Parallel lines", "Crossed lines", "Dots"].filter(k => k !== d.mark)];
    const marks = focus === "implied_texture" ? kinds.flatMap((k, i) => k === "Dots" ? textureMarks(k, 20 + i * 75, 5) : k === "Parallel lines" ? Array.from({ length: 12 }, (_, j) => line(20 + i * 75 + j % 4 * 12, 65 + Math.floor(j / 4) * 20, 24 + i * 75 + j % 4 * 12, 74 + Math.floor(j / 4) * 20)) : [path("M" + (20 + i * 75) + " 70 Q" + (50 + i * 75) + " 40 " + (65 + i * 75) + " 120"), path("M" + (25 + i * 75) + " 70 Q" + (50 + i * 75) + " 50 " + (60 + i * 75) + " 120")]) : kinds.flatMap((k, i) => textureMarks(k, 20 + i * 75, i + 4));
    out.push(panel("Three mark samples", marks, kinds.map((k, i) => "Patch " + (i + 1) + ": " + (focus === "implied_texture" && k === "Crossed lines" ? "smooth contour arcs" : focus === "implied_texture" && k === "Parallel lines" ? "short directional dashes" : k.toLowerCase()) + ".").concat(["Marks are flat; no touching is needed."])));
  } else if (focus === "line_type") {
    const marks = d.firstPath === "Straight" ? [line(15, 55, 210, 55)] : d.firstPath === "Curved" ? [path("M15 75 C65 5 155 145 210 75")] : [path("M15 75 L60 25 L105 125 L155 25 L210 75")];
    out.push(panel("First line path", marks, [d.firstPath === "Curved" ? "The path bends smoothly without corners." : d.firstPath === "Zigzag" ? "The path alternates sharp corners." : "The path keeps one direction without bending."]));
    out.push(panel("Other line paths", [line(15, 25, 210, 25), path("M15 75 C65 5 155 145 210 75"), path("M15 135 L65 105 L115 165 L165 105 L210 135")]));
  } else if (focus === "pressure_value") {
    out.push(panel("Same pencil, same stroke width", d.pressures.map((p, i) => line(20, 65 + i * 50, 215, 65 + i * 50, "rgb(" + [220 - p * 45, 220 - p * 45, 220 - p * 45].map(Math.round).join(",") + ")", 3)), d.pressures.map((p, i) => "Stroke " + (i + 1) + (p > 2 ? ": firm pressure." : ": light pressure."))));
  } else if (focus === "reserved_highlights") {
    out.push(panel("Value plan with reserved paper", d.values.map((v, i) => box(10 + i * 25, 70, 23, 55, "rgb(" + [v * 25.5, v * 25.5, v * 25.5].map(Math.round).join(",") + ")")), d.values.map(v => "Value " + v + ".")));
  } else if (["light_form", "lighting_regions"].includes(focus)) {
    const left = d.light === "left";
    out.push(panel("Single-light reference", [line(left ? 10 : 230, 20, 120, 60, "#be123c", 3),
      ...[2, 5, 8].map((v, i) => box(75 + i * 28, 65, 28, 70, "rgb(" + [25.5 * (left ? 10 - v : v), 25.5 * (left ? 10 - v : v), 25.5 * (left ? 10 - v : v)].map(Math.round).join(",") + ")")),
      oval(left ? 82 : 138, 75, 9, 14, "#f8fafc"), oval(left ? 155 : 25, 140, 60, 12, "#64748b")], ["Light arrives from the " + d.light + ".", "Facing plane, turning plane and cast-shadow area are shown."]));
  }
  if (focus === "two_media_observation") out.push(panel(d.reference + ": wash plan", [box(65, 150 - d.drawnUnits * 22, 65, d.drawnUnits * 22, "#93c5fd"), oval(120, 158 - d.drawnUnits * 22, 30, 22), oval(135, 150, 70, 12, "#cbd5e1")], ["Body: " + d.drawnUnits + " handle units; handle is the same reference unit.", "Broad wash tones group the body and shadow; this is a material plan."]));
  return out;
}
function makeData(spec: MuseSpec, variant: number): Data {
  const i = Math.max(0, MUSE_SCENES.indexOf(spec.scenario as typeof MUSE_SCENES[number])), odd = variant % 2 === 1;
  const reference = ["Mug", "Watering can", "Teapot", "Pitcher", "Handled vase", "Basket"][i]!;
  let positions = odd ? [{ x: 15, y: 90, size: 65 }, { x: 50, y: 60, size: 45 }, { x: 80, y: 40, size: 25 }] : [{ x: 80, y: 40, size: 25 }, { x: 50, y: 60, size: 45 }, { x: 15, y: 90, size: 65 }];
  if (spec.focus === "compositional_armature") positions = odd ? [{ x: 20, y: 130, size: 24 }, { x: 104, y: 75, size: 24 }, { x: 196, y: 13, size: 24 }] : [{ x: 18, y: 138, size: 24 }, { x: 108, y: 13, size: 24 }, { x: 198, y: 138, size: 24 }];
  const objects = positions.map((p, j) => ({ ...p, name: reference + " " + (j + 1), layer: odd ? 2 - j : j, detail: p.size < 35 ? 1 : p.size < 50 ? 3 : 6 }));
  const target = objects[spec.focus === "leading_line" && odd ? 2 : odd ? 0 : 2]!;
  return { focus: spec.focus as Data["focus"], reference, referenceUnits: odd ? 3 : 2,
    drawnUnits: spec.focus === "expressive_proportion" ? odd ? 1 : 4 : spec.focus === "two_media_observation" && odd ? 4 : odd ? 3 : 2,
    outer: odd ? 1 : 4, detail: odd ? 4 : 1, pressures: odd ? [4, 1] : [1, 4], light: odd ? "right" : "left", eyeHeight: odd ? 165 : 25,
    objects, guidePoints: spec.focus === "two_point" ? [{ x: 15, y: 35 }, { x: odd ? 225 : 210, y: 35 }] : spec.focus === "one_point" ? [{ x: odd ? 100 : 140, y: 95 }] : [{ x: odd ? 70 : 165, y: 35 }],
    route: [{ x: 225, y: 170 }, { x: 160, y: 100 }, { x: target.x + target.size / 2, y: target.y + target.size / 2 }],
    armature: odd ? "S-shaped" : "Triangle", mark: odd ? "Dots" : "Parallel lines", firstPath: odd ? "Zigzag" : "Curved",
    values: Array.from({ length: odd ? 8 : 7 }, (_, j) => Math.round(j * 10 / (odd ? 7 : 6) * 10) / 10),
  };
}
function drawingCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = deriveDrawing(d), a = drawingAnswer(d, d.focus);
  let prompt = "", caption = "", why = "", labels: string[] = [], reasons: string[] = [], ids = ["ignore_measured_relation", "substitute_object_name"];
  switch (d.focus) {
    case "line_weight":
      prompt = "Compare stroke widths. Which group of lines is bolder?";
      caption = d.outer > d.detail ? "I trace " + d.reference + " with a bold outer contour and thin inside details. The edge stays easy to follow." : "The inside lines are heavier here. I would exchange the widths to separate the outer contour from fine detail.";
      why = "Line width can organize parts without changing their position.";
      labels = ["Outer contour", "Interior details", "Both have equal width"];
      reasons = ["The outer line is " + d.outer + (d.outer === 1 ? " unit" : " units") + " wide; inside lines are " + d.detail + ". Compare measured widths, not names.", "Widths " + d.outer + " and " + d.detail + " are unequal. One drawing can use more than one line width."];
      ids = [d.outer > d.detail ? "details_are_always_bolder" : "outlines_are_always_bolder", "same_tool_means_equal_width"]; break;
    case "pressure_value":
      prompt = "The tool and width stay fixed. Which stroke is darker?";
      caption = "I use one pencil setting. I try " + (d.pressures[0] > d.pressures[1] ? "a firm mark, then a light mark." : "a light mark, then a firm mark.") + " I compare the marks, not another person's hand strength.";
      why = "This slider illustrates pressure; real tools and paper need their own safe trial.";
      labels = ["First stroke", "Second stroke", "Both strokes must match"];
      reasons = ["One mark uses light pressure and the other firm pressure. The pencil and width stay the same.", "The different pressure settings leave different darkness here. One pencil can make more than one value."];
      ids = ["same_tool_means_same_value", "pressure_requires_new_tool"]; break;
    case "viewpoint":
      prompt = "Compare the eye marker with the form. Which plane can this viewpoint reveal?";
      caption =  "I place the eye marker " + (d.eyeHeight < 65 ? "above the form" : d.eyeHeight > 145 ? "below the form" : "level with the front") + ". This view reveals the " + (d.eyeHeight < 65 ? "top" : d.eyeHeight > 145 ? "underside" : "front") + ". I can discuss its effect without prescribing a feeling.";
      why = "Viewpoint changes visible planes; it is not just a larger copy.";
      labels = ["Top plane visible", "Underside visible", "Front plane only"];
      reasons = ["The eye marker is " + (d.eyeHeight < 65 ? "above" : "below") + " the form, not at the opposite height. Trace the slanting plane edges.", "The eye is not level with the front. That view reveals an additional sloping plane."];
      ids = ["viewpoint_only_changes_size", "viewpoint_reveals_every_surface"]; break;
    case "implied_texture": case "hatching": {
      const texture = d.focus === "implied_texture";
      prompt = texture ? "Match the first flat mark sample to an intended surface. Which reading fits its marks?" : "Name the mark system in the first sample.";
      caption = texture ? "I use short lines for fur, dots for pebbles and smooth contours for a smooth pot. These marks suggest surfaces; the paper remains flat." : "I place parallel lines, crossing line sets and dots in separate patches. More marks in an area deepen its tone without changing the chosen system.";
      why = texture ? "Implied texture is a visual suggestion, not a material texture test." : "Hatching uses one line family; cross-hatching crosses families; stippling builds tone from dots.";
      labels = texture ? ["Fuzzy surface", "Pebbled surface", "Actual raised fur"] : ["Hatching", "Cross-hatching", "Stippling"];
      reasons = ["The first patch contains " + d.mark.toLowerCase() + ". Trace those marks rather than matching its position to a memorized label.", texture ? "The diagram is a flat drawing. Its " + d.mark.toLowerCase() + " suggest texture but do not attach real fur." : "The first patch uses " + d.mark.toLowerCase() + ", not the other sample's mark system."];
      ids = ["sample_position_decides_technique", texture ? "drawn_texture_is_actual" : "all_shading_is_hatching"]; break;
    }
    case "one_point": case "two_point": {
      const target = d.guidePoints[d.focus === "two_point" && d.light === "right" ? 0 : d.guidePoints.length - 1]!;
      prompt = d.focus === "one_point" ? "Follow the receding room edges. Which guide should that family reach?" : "Follow the " + (d.light === "right" ? "left" : "right") + " receding edge family. Which point should it reach?";
      caption = d.focus === "two_point" ? "I keep verticals upright. The left and right receding edge families meet separate points on one eye-level line. I do not force receding top edges to stay horizontal." : "I keep the back wall horizontal and vertical. The room edges extend to one point on the eye-level line. I leave vertical edges parallel.";
      why = "A vanishing point organizes a parallel receding edge family, not every line in the drawing.";
      labels = [a, guideLabel(d.focus === "two_point" ? d.guidePoints[d.light === "right" ? 1 : 0]! : { x: 15, y: target.y }), guideLabel({ x: target.x, y: 160 })];
      reasons = ["These lines end at the " + guideLabel(target).toLowerCase() + ". The other point does not follow their shared direction.", "The floor-level point is below the eye-level line. These receding edges meet on the eye-level line."];
      ids = [d.focus === "two_point" ? "all_edge_families_share_one_point" : "every_edge_has_own_vanishing_point", "vanishing_point_on_floor"]; break;
    }
    case "light_form": case "lighting_regions":
      prompt = d.focus === "light_form" ? "Read the single light arrow. Which side faces it and receives the lighter plane?" : "Read the single light arrow. Which side receives the cast shadow?";
      caption = "Light arrives from the " + d.light + ". I reserve a highlight facing it, turn through a midtone into core shadow, and place the cast shadow on the " + f.castSide.toLowerCase() + ".";
      why = "Highlight, midtone, core shadow and cast shadow have different roles under one light.";
      labels = ["Left side", "Right side", "Both sides equally"];
      reasons = ["The arrow comes from the " + d.light + ". The cast shadow extends away from that arrow, not toward its source.", "Only one light is marked. Equal bright planes or equal opposite cast shadows would need different evidence."];
      ids = ["shadow_toward_light", "every_side_has_same_light"]; break;
    case "reserved_highlights":
      prompt = "Count distinct values in the plan, including reserved bright paper. How broad is this range?";
      caption = "I plan " + f.valueCount + " values and reserve small untouched paper accents nearest the chosen light. I do not leave every pale area blank.";
      why = "Reserved highlights work within a broad range, not as accidental unworked areas.";
      labels = [a, "Five distinct values", "One unchanged value"];
      reasons = ["The plan records " + d.values.join(", ") + ". Five groups would merge distinct steps.", "These values differ. The reserved paper accent is one end of the range, not the entire drawing."];
      ids = ["collapse_neighboring_values", "white_paper_replaces_all_values"]; break;
    case "compositional_armature":
      prompt = "Trace the overlay through the three main masses. Which organizing route does it use?";
      caption = "I place three main masses along the " + d.armature.toLowerCase() + " overlay. I can move detail later without losing that large organizing route.";
      why = "An armature is a visible underlying structure, not a rule that every object must share an outline.";
      labels = ["Triangle route", "L-shaped route", "S-shaped route"];
      reasons = ["Follow the whole " + d.armature.toLowerCase() + " overlay through the masses, not one isolated bend.", "The border does not establish the structure. The interior overlay connects the three masses."];
      ids = ["one_bend_decides_armature", "page_border_is_armature"]; break;
    case "expressive_proportion":
      prompt = "Compare the changed feature with its retained reference. What proportional decision is visible?";
      caption = "I first correct an accidental measurement error. Then I deliberately change " + d.reference + " from " + d.referenceUnits + " to " + d.drawnUnits + " handle units. I can explain an intended meaning without calling distortion a mistake.";
      why = "Expressive exaggeration retains a comparison reference and an intention; it need not imitate realism.";
      labels = ["Enlarged feature", "Reduced feature", "Unchanged feature"];
      reasons = ["The reference measures " + d.referenceUnits + " units and the chosen version " + d.drawnUnits + ". Compare those measures.", "A recognizable object can still have changed proportions. Its name does not erase that measured difference."];
      ids = ["recognizable_means_unchanged", "all_distortion_is_accidental"]; break;
    case "line_type":
      prompt = "Follow the first path. Which kind of line does it demonstrate?";
      caption = "I draw a straight road, a curved bend and a zigzag route as separate line paths. I point to each change in direction; a switch or pointer can direct the same construction.";
      why = "A path's changes in direction distinguish it; the object's name does not.";
      labels = ["Straight path", "Curved path", "Zigzag path"];
      reasons = ["The first path is " + d.firstPath.toLowerCase() + ". Follow its actual changes in direction rather than its place on the sheet.", "Making a path longer or shorter does not replace its bends with the other line type."];
      ids = ["position_names_line_type", "length_names_line_type"]; break;
    case "two_media_observation":
      prompt = "Compare both medium studies with the retained reference. Which proportional relationship is supported?";
      caption = (d.drawnUnits === d.referenceUnits ? "Both plans retain " + d.referenceUnits + " handle heights." : "Both plans span " + d.drawnUnits + " units; the reference spans " + d.referenceUnits + ". I would re-measure both.") + " Pencil isolates edges; wash groups tone. The medium name cannot establish proportion.";
      why = "Two media can behave differently while their measured spatial relationships remain comparable.";
      labels = ["Both studies keep the reference ratio", "Both studies change the reference ratio", "Medium names prove a proportion match"];
      reasons = ["The retained reference spans " + d.referenceUnits + " units and both studies span " + d.drawnUnits + ". Compare those measures in each plan.", "Pencil and wash describe media, not body-to-handle proportions. Read the same unit in each actual study."];
      ids = ["skip_comparing_reference_ratios", "medium_name_guarantees_proportion"]; break;
    case "proportion_observation":
      prompt = "Compare the reference body with the handle unit. How many handle heights fit its body?";
      caption = "I compare " + d.reference + "'s body and handle before adding detail. The body fits " + d.referenceUnits + " handle heights, so I revise my first longer construction.";
      why = "An observed part supplies a repeatable unit; guessing from an object name does not.";
      labels = [a, "One handle unit", "Five handle units"];
      reasons = ["The reference body spans " + d.referenceUnits + " marked handle heights. One unit stops before the body ends.", "Five units would extend beyond the pictured body. Use the marked unit instead of a memorized object size."];
      ids = ["name_supplies_proportion", "count_without_reference_unit"]; break;
    default:
      prompt = ["overlap_depth", "three_grounds"].includes(d.focus) ? "Follow the three overlapping objects. Which one keeps an unbroken front edge?" : d.focus === "leading_line" ? "Trace the indicated route to its endpoint. Which object does it reach?" : "Compare size, ground position and detail. Which pictured copy is nearer in this chosen depth plan?";
      caption = d.focus === "leading_line" ? "I trace the cloth-fold route to " + f.routeTarget + ". Its endpoint guides attention; the object nearest the starting point need not be the destination." :
        d.focus === "atmospheric_depth" ? "I make distant forms cooler, paler and less detailed with softer edges. The nearer " + f.near + " stays darker and sharper. This is a hazy-reference convention, not every landscape's rule." :
        d.focus === "dramatic_scale" ? "I exaggerate " + f.near + "'s near scale, keeping it lower and overlapping the smaller distant copies. I can discuss drama without scoring a viewer's feeling." :
        "I build far, middle and near groups. " + f.front + " keeps the front edge. Larger, lower forms carry more detail in this receding-ground convention.";
      why = "Coordinate several visible cues rather than deciding depth from a name or one isolated feature.";
      labels = d.objects.map(o => o.name);
      reasons = ["Trace the crossing edges and compare baselines. " + f.front + " has the unbroken front outline; " + f.near + " has the largest scale.", "The route ends at " + f.routeTarget + "; the smaller distant copy has fewer detail marks. A page position alone is not the whole depth plan."];
      ids = ["ignore_occlusion_and_scale", "one_cue_overrules_scene"]; break;
  }
  const wrongLabels = labels.filter(l => l !== a);
  const plans: Record<Data["focus"], [string, string]> = {
    line_weight: ["give the outer contour width " + d.outer + " and fine details width " + d.detail, "My contour stands apart from details because…"],
    pressure_value: ["use one light mark and one firm mark with the same pencil", "My faint and strong marks differ because… My tool trial would…"],
    viewpoint: [d.eyeHeight < 65 ? "look down from above the form" : "look up from below the form", "This viewpoint reveals… It may suggest… because the visible planes…"],
    implied_texture: [d.mark === "Dots" ? "suggest pebble bumps with dots" : "suggest fur with short directional dashes", "The flat marks suggest… because… This is implied rather than actual texture because…"],
    overlap_depth: ["bring " + f.front + " across the other edges", "The uninterrupted edge of… shows… Size alone would not…"],
    three_grounds: ["build three grounds ending with " + f.front + " in front", "My foreground… overlaps… My middle and background remain legible because…"],
    near_far: ["make " + f.near + " larger and lower on the ground", "My equal-sized subjects appear at different distances because…"],
    leading_line: ["lead a cloth-fold line to " + f.routeTarget, "The route leads attention toward… because its endpoint…"],
    light_form: ["light the form from the " + d.light + " and turn into a darker plane", "My facing plane is lighter because… My turning plane…"],
    lighting_regions: ["place highlight, midtone, core and cast shadow under " + d.light + " light", "My core shadow differs from the cast shadow because…"],
    one_point: ["converge receding edges at " + guideLabel(d.guidePoints[0]!), "My receding edge family meets… Vertical and front-facing edges…"],
    two_point: ["keep two eye-level points; trace the " + (d.light === "right" ? "left" : "right") + " edge family", "My two receding families… My verticals stay…"],
    hatching: ["shade with " + drawingAnswer(d, d.focus).toLowerCase() + " beside the other two systems", "I deepen tone by… The difference between my three mark systems is…"],
    depth_cues: ["align overlap, scale, height and detail for " + f.near, "My depth cues agree because… A conflicting cue would…"],
    reserved_highlights: ["reserve a small paper highlight within " + f.valueCount + " values", "My reserved accent is deliberate because… The wider value range…"],
    compositional_armature: ["place the main masses on a " + d.armature.toLowerCase() + " route", "My masses follow… This structure guides attention by…"],
    expressive_proportion: ["change a " + d.referenceUnits + "-unit reference to " + d.drawnUnits + " units intentionally", "I changed the measured feature to suggest… The retained reference shows…"],
    dramatic_scale: ["enlarge " + f.near + "; coordinate depth cues", "My scale jump may suggest… The depth evidence is…"],
    atmospheric_depth: ["keep " + f.near + " sharp against cooler paler distant forms", "The distant edges, values and detail support depth because… My reference conditions…"],
    two_media_observation: ["compare a " + d.referenceUnits + "-unit pencil contour with a wash-tone study", "Both media retain… Pencil contributes… Wash contributes…"],
    line_type: ["begin with a " + d.firstPath.toLowerCase() + " path and compare the other line types", "This path changes direction by… Another kind of line would…"],
    proportion_observation: ["measure the body against " + d.referenceUnits + " repeated handle heights", "My reference unit is… I revised… after comparing…"],
  };
  const plan = plans[d.focus];
  return { prompt, caption, why, hints: ["one_point", "two_point"].includes(d.focus) ? ["Trace one receding edge family.", "Follow its lines to their shared point on the red eye-level line."] : ["Compare the reference with the construction.", "Trace the relevant marks before choosing."],
    wrong: wrongLabels.slice(0, 2).map((label, i) => ({ label, misconception: ids[i]!, feedback: reasons[i]! })),
    create: d.reference + ": " + plan[0], reflection: plan[1],
  };
}
const factory = workshopSchema({ kind: "drawing_stages", studio: "drawing", taskStage: 2, focuses: [...DRAWING_FOCUSES], data: dataSchema, facts: factsSchema, derive: deriveDrawing, render: renderDrawing, answer: drawingAnswer,
  createValid: (d, focus) => d.focus === focus && (focus === "expressive_proportion" ? d.drawnUnits !== d.referenceUnits : d.drawnUnits === d.referenceUnits) && (focus !== "line_weight" || d.outer > d.detail) && (focus !== "reserved_highlights" || new Set(d.values).size >= 7) });
export const drawingModelSchema = factory.schema;
export function generateDrawingModel(spec: MuseSpec, id: string, variant = 0) {
  if (!DRAWING_FOCUSES.includes(spec.focus as Data["focus"]) || !MUSE_SCENES.includes(spec.scenario as typeof MUSE_SCENES[number])) throw new Error("Unsupported drawing spec");
  const make = (s: MuseSpec, v: number, stage = 2): State => {
    const data = makeData(s, v), scene = sceneFor(s);
    return factory.state.parse({ studio: "drawing", title: data.reference + ": " + scene.title, stage, data, visual: renderDrawing(data, stage), notes: ["Reference and marks: MUSE original diagrams, not learner-authored work.", "Point, switch or direct the marks. Physical tool control is not inferred."], derived: deriveDrawing(data) });
  };
  const a = make(spec, variant), b = make(nextScene(spec), variant + 1);
  const wrongData = { ...a.data, drawnUnits: a.data.referenceUnits + 1 }, repairData = { ...a.data, drawnUnits: a.data.referenceUnits };
  const initial = { ...a, data: wrongData, derived: deriveDrawing(wrongData), stage: 0, visual: renderDrawing(wrongData, 0) }, repair = { ...a, data: repairData, derived: deriveDrawing(repairData), stage: 1, visual: renderDrawing(repairData, 1) };
  const valid = (s: State) => { const data = { ...s.data, drawnUnits: s.data.focus === "two_media_observation" ? s.data.referenceUnits : s.data.drawnUnits, outer: s.data.referenceUnits === 3 ? 5 : 4, detail: s.data.referenceUnits === 3 ? 2 : 1 }; return { ...s, data, visual: renderDrawing(data, 2), derived: deriveDrawing(data) }; };
  return drawingModelSchema.parse(workshopModel({ kind: "drawing_stages", family: "art_drawing_observation", spec, id, guided: a, fresh: b,
    beats: [{ state: initial, caption: "I block in " + a.data.reference + ". I made its body " + (a.data.referenceUnits + 1) + " handle units high. I keep that first attempt visible for comparison." },
      { state: repair, caption: "The reference is " + a.data.referenceUnits + " units. I shorten the body to match it before adding marks. Revision is part of drawing, not a hidden failure." },
      { state: a, caption: drawingCopy(a).caption, why: drawingCopy(a).why }],
    copy: drawingCopy, answer: s => drawingAnswer(s.data, spec.focus), create: [valid(a), valid(b)],
    prompt: "Choose a new drawing plan, then describe the reference, marks and revision you will use. These are unscored starting points.",
  }));
}
