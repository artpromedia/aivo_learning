import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { MUSE_SCENES } from "./muse-scenes.js";
import { box, oval, path, line, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopMark, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const COLLAGE_FOCUSES = ["repair", "outline_families", "spacing", "two_media_jobs", "cut_space", "texture_kinds", "arrange_before_glue", "shape_assembly", "adhesion", "rubbing_sources"] as const;
const pieceSchema = z.object({ name: z.string().min(1), form: z.enum(["rectangle", "circle", "triangle", "leaf"]),
  x: z.number().min(0).max(100), y: z.number().min(0).max(100), w: z.number().min(1).max(100), h: z.number().min(1).max(100),
  layer: z.number().int().min(0).max(20), source: z.string().min(1), material: z.string(), texture: z.enum(["smooth", "ribs", "mesh", "drawn"]),
  glue: z.enum(["none", "thin", "puddle"]), pressed: z.boolean(), cornerFlat: z.boolean(), cutout: z.string(),
}).strict();
const dataSchema = z.object({ focus: z.enum(COLLAGE_FOCUSES), subject: z.string(), pieces: z.array(pieceSchema).min(3).max(8),
  tear: z.object({ x: z.number(), y: z.number() }).strict(), cutouts: z.array(z.string()).min(3).max(4),
  rubbing: z.enum(["ribs", "mesh"]), originalKept: z.literal(true), remainder: pieceSchema.nullable() }).strict().superRefine((d, ctx) => {
    if (d.focus === "repair" && (d.pieces[0]?.name !== "Original sky drawing" || d.pieces.find(p => p.name.includes("patch"))?.form !== "rectangle")) ctx.addIssue({ code: "custom", message: "Retain the original and use the rectangular repair patch" });
    if (d.focus === "spacing" && d.pieces.some(p => p.form !== "rectangle")) ctx.addIssue({ code: "custom", message: "Spacing model uses rectangular picture cards" });
    if (d.focus === "cut_space" && (!d.remainder || d.remainder.form !== "rectangle" || d.remainder.w !== d.remainder.h || new Set(d.cutouts).size !== d.cutouts.length || d.cutouts.some(id => d.pieces.filter(p => p.cutout === id && p.form === "circle" && p.w === p.h).length !== 1))) ctx.addIssue({ code: "custom", message: "Retain the attributed square and one matching circular piece for each opening" });
    if (new Set(d.pieces.map(p => p.layer)).size !== d.pieces.length || new Set(d.pieces.map(p => p.name)).size !== d.pieces.length)
      ctx.addIssue({ code: "custom", message: "Pieces need unique names and layers" });
});
type Data = z.infer<typeof dataSchema>;
type Piece = Data["pieces"][number];
const intersects = (a: Piece, b: Piece) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (p: Piece, x: number, y: number) => p.form === "circle" ? ((x - p.x - p.w / 2) / (p.w / 2)) ** 2 + ((y - p.y - p.h / 2) / (p.h / 2)) ** 2 <= 1 : x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
const factsSchema = z.object({ front: z.string(), tearCovered: z.boolean(), gaps: z.boolean(), margins: z.boolean(), cutoutsPresent: z.number(), organic: z.boolean(), geometric: z.boolean(), flat: z.boolean(), sourceCount: z.number() }).strict();
export function deriveCollage(d: Data) {
  const pieces = d.pieces, patch = pieces.find(p => p.name.includes("patch"));
  return { front: [...pieces].sort((a, b) => b.layer - a.layer)[0]!.name,
    tearCovered: !!patch && inside(patch, d.tear.x, d.tear.y),
    gaps: pieces.every((p, i) => pieces.slice(i + 1).every(q => !intersects(p, q) && !(p.x + p.w === q.x || q.x + q.w === p.x))),
    margins: pieces.every(p => p.x > 0 && p.y > 0 && p.x + p.w < 100 && p.y + p.h < 100),
    cutoutsPresent: new Set(pieces.filter(p => d.cutouts.includes(p.cutout)).map(p => p.cutout)).size,
    organic: pieces.some(p => p.form === "leaf"), geometric: pieces.some(p => p.form !== "leaf"),
    flat: pieces.every(p => p.glue === "thin" && p.pressed && p.cornerFlat), sourceCount: pieces.filter(p => p.source.length > 0).length };
}
type State = WorkshopState<Data, ReturnType<typeof deriveCollage>>;
export function collageAnswer(d: Data, focus: string) {
  if (focus !== d.focus) throw new Error("Collage focus mismatch");
  const f = deriveCollage(d);
  switch (focus) {
    case "repair": return f.tearCovered && d.originalKept ? "Tear covered; first picture kept" : "Tear still visible; first picture kept";
    case "outline_families": return f.organic && f.geometric ? "Regular and free outlines together" : "Only regular outlines";
    case "spacing": return !f.gaps ? "A pair touches or overlaps" : f.margins ? "Gaps and margins remain" : "A page margin is missing";
    case "two_media_jobs": return d.pieces.some(p => p.material === "painted paper") ? "Painted color and cloth texture" : "Drawn line and paper texture";
    case "cut_space": return f.cutoutsPresent + " matching cutout and opening pairs";
    case "texture_kinds": return d.pieces[1]!.texture === "drawn" ? "Implied texture from marks" : "Material texture recorded";
    case "arrange_before_glue": return f.front;
    case "shape_assembly": return d.pieces.filter(p => p.form === "triangle").length === 2 ? "Two pointed ears and a round head" : "Triangular sail and straight hull";
    case "adhesion": return f.flat ? "Flat, pressed and corner-checked" : d.pieces.some(p => p.glue === "puddle") ? "Glue amount needs revision" : "A corner still needs checking";
    case "rubbing_sources": return d.rubbing === "ribs" ? "Ribbed cardboard source" : "Mesh source";
    default: throw new Error("Unknown collage question");
  }
}
function pieceMarks(p: Piece): WorkshopMark[] {
  const x = p.x * 2, y = p.y * 2, w = p.w * 2, h = p.h * 2, fill = p.layer % 2 ? "#fbbf24" : "#93c5fd";
  const marks = [p.form === "circle" ? oval(x, y, w, h, fill) : p.form === "triangle" ? path("M" + x + " " + (y + h) + " L" + (x + w / 2) + " " + y + " L" + (x + w) + " " + (y + h) + " Z", "#172554", 1, fill) :
    p.form === "leaf" ? path("M" + x + " " + (y + h) + " C" + (x - 6) + " " + y + " " + (x + w) + " " + (y - 5) + " " + (x + w) + " " + y + " C" + (x + w + 6) + " " + (y + h) + " " + x + " " + (y + h + 5) + " " + x + " " + (y + h) + " Z", "#172554", 1, fill) : box(x, y, w, h, fill)];
  if (p.texture !== "smooth") {
    for (let i = 1; i < 5; i++) marks.push(line(x + i * w / 5, y + 2, x + i * w / 5, y + h - 2, "#172554", p.texture === "drawn" ? .5 : 2));
    if (p.texture === "mesh") for (let i = 1; i < 5; i++) marks.push(line(x + 2, y + i * h / 5, x + w - 2, y + i * h / 5, "#172554"));
  }
  if (!p.cornerFlat) marks.push(path("M" + (x + w - 9) + " " + y + " L" + (x + w - 9) + " " + (y + 9) + " L" + (x + w) + " " + (y + 9), "#be123c", 2));
  return marks;
}
export function renderCollage(d: Data, stage: number) {
  const marks: WorkshopMark[] = [box(0, 0, 200, 200, "#f8fafc")];

  const pieces = [...d.pieces].sort((a, b) => a.layer - b.layer);
  pieces.forEach((p, i) => {
    marks.push(...pieceMarks(p));
    if (d.focus === "repair" && i === 0) marks.push(path("M" + (d.tear.x * 2 - 8) + " " + (d.tear.y * 2) + " l6 -6 l5 12 l6 -10", "#be123c", 3));
  });
  const out = [panel(d.subject + ": layered board", marks, d.pieces.map(p => p.name + ": " + p.material + ", " + (p.glue === "none" ? "no glue" : p.glue + " glue") + (p.pressed ? ", pressed" : ", not pressed") + "."))];
  if (d.focus === "cut_space") {
    const square = d.remainder!;
    const holes = d.cutouts.map((name, i) => ({ piece: d.pieces.find(p => p.cutout === name)!, x: square.x * 2 + 15 + i % 2 * 50, y: square.y * 2 + 20 + Math.floor(i / 2) * 50 }));
    out.push(panel("Original square and remaining openings", [box(square.x * 2, square.y * 2, square.w * 2, square.h * 2, "#172554"), ...holes.map(p => oval(p.x, p.y, p.piece.w * 2, p.piece.h * 2, "#f8fafc"))], ["Source: MUSE original vector square and openings.", "Every removed circle matches an opening; retain the remaining square too.", ...d.cutouts]));
  }
  if (d.focus === "rubbing_sources") {
    out.push(panel("Ribbed cardboard source", [box(15, 15, 200, 140, "#cbd5e1"), ...Array.from({ length: 10 }, (_, i) => line(25 + i * 19, 20, 25 + i * 19, 150, "#172554", 2))]));
    out.push(panel("Mesh source", [box(15, 15, 200, 140), ...Array.from({ length: 10 }, (_, i) => line(25 + i * 19, 20, 25 + i * 19, 150)), ...Array.from({ length: 7 }, (_, i) => line(20, 25 + i * 19, 210, 25 + i * 19))]));
    out.push(panel("Rubbing to match", [box(15, 15, 200, 140, "#e2e8f0"), ...Array.from({ length: 10 }, (_, i) => line(25 + i * 19, 20, 25 + i * 19, 150, "#64748b", 2)), ...(d.rubbing === "mesh" ? Array.from({ length: 7 }, (_, i) => line(20, 25 + i * 19, 210, 25 + i * 19, "#64748b", 2)) : [])]));
  }
  return out;
}
function makeData(spec: MuseSpec, variant: number): Data {
  const odd = variant % 2 === 1, names = sceneFor(spec);
  const piece = (name: string, x: number, y: number, w: number, h: number, layer: number, form: Piece["form"] = "rectangle"): Piece => ({ name, x, y, w, h, layer, form, source: "MUSE original vector cutout; no imported image", material: "paper", texture: "smooth", glue: "none", pressed: false, cornerFlat: true, cutout: "" });
  let pieces = [piece(names.setting, 5, 10, 25, 35, 0), piece("Leaf cutout", 38, 25, 25, 35, 1, "leaf"), piece(names.accent, 72, 55, 20, 30, 2, "circle")];
  if (spec.focus === "repair") pieces = [piece("Original sky drawing", 3, 3, 90, 90, 0), piece(names.subject + " patch", odd ? 65 : 35, 35, 25, 25, 1), piece(names.accent, 10, 65, 15, 15, 2, "circle")];
  if (spec.focus === "spacing") { pieces.forEach(p => { p.form = "rectangle"; }); if (odd) pieces[1]!.x = 20; }
  if (spec.focus === "outline_families" && odd) pieces[1]!.form = "triangle";
  if (spec.focus === "two_media_jobs") { pieces[1]!.form = "rectangle"; pieces[0]!.material = odd ? "ink drawing" : "painted paper"; pieces[1]!.material = odd ? "corrugated paper" : "cloth"; pieces[1]!.texture = "ribs"; }
  if (spec.focus === "texture_kinds") { pieces[0]!.texture = odd ? "ribs" : "drawn"; pieces[0]!.material = odd ? "corrugated paper" : "flat paper with drawn stripes"; pieces[1]!.form = "rectangle"; pieces[1]!.texture = odd ? "drawn" : "ribs"; pieces[1]!.material = odd ? "flat paper with drawn stripes" : "corrugated paper"; }
  if (spec.focus === "arrange_before_glue") { pieces[1]!.x = 18; pieces[2]!.x = 30; pieces[2]!.y = 30; if (odd) { pieces[0]!.layer = 3; } }
  if (spec.focus === "shape_assembly") pieces = odd ?
    [piece("Boat hull", 15, 65, 65, 20, 0), piece("Boat sail", 40, 20, 35, 40, 1, "triangle"), piece("Boat mast", 38, 15, 3, 55, 2)] :
    [piece("Cat head", 25, 35, 50, 45, 0, "circle"), piece("Cat left ear", 25, 15, 20, 30, 1, "triangle"), piece("Cat right ear", 55, 15, 20, 30, 2, "triangle")];
  const cutouts = Array.from({ length: odd ? 4 : 3 }, (_, i) => "Removed circle " + (i + 1));
  if (spec.focus === "cut_space") pieces = cutouts.map((id, i) => ({ ...piece(id, 8 + i * 22, 40, 11, 11, i, "circle"), cutout: id, source: "Cut from the retained MUSE square; original vector diagram" }));
  if (spec.focus === "adhesion") pieces.forEach((p, i) => { p.glue = odd && i === 1 ? "puddle" : "thin"; p.pressed = true; p.cornerFlat = true; });
  return { focus: spec.focus as Data["focus"], subject: spec.focus === "shape_assembly" ? odd ? "Boat" : "Cat" : names.subject, pieces, tear: { x: 45, y: 45 }, cutouts, rubbing: odd ? "mesh" : "ribs", originalKept: true, remainder: spec.focus === "cut_space" ? { ...piece("Remaining square", 5, 5, 60, 60, 10), source: "MUSE original vector square; openings retained with all cutouts" } : null };
}
function collageCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = deriveCollage(d), a = collageAnswer(d, d.focus);
  const definitions: Record<Data["focus"], { prompt: string; caption: string; why: string; labels: string[]; reasons: string[]; ids: string[]; create: string; reflection: string }> = {
    repair: { prompt: "Does the " + d.subject.toLowerCase() + " patch cover the tear?", caption: "I keep the original sky drawing. I place " + d.subject + " over the damaged spot, then check whether the patch actually reaches it. A repair can become part of the picture instead of discarding everything.", why: "A useful repair addresses the damaged area while retaining meaningful original work.", labels: ["Tear covered; first picture kept", "Tear still visible; first picture kept", "Whole first picture thrown away"], reasons: [f.tearCovered ? "The patch reaches both sides of the tear. The torn edge no longer shows." : "The patch sits beside the tear. Part of the torn edge still shows.", "The original drawing remains as the bottom piece. Adding a patch does not discard it."], ids: ["patch_anywhere_repairs_tear", "repair_means_start_over"], create: "keep the sky; cover the tear with a " + d.pieces[1]!.w + "-unit patch", reflection: "I retained… I turned the damaged area into… because…" },
    outline_families: { prompt: "Compare the cutout outlines. Which families are present?", caption: "I compare a measured-looking cutout with a free leaf outline. I combine them deliberately instead of sorting by color. In this version I check which outline families remain.", why: "Geometric and organic refer to outlines, not whether a material came from nature.", labels: ["Regular and free outlines together", "Only regular outlines", "Color decides the outline family"], reasons: ["The middle cutout is a " + d.pieces[1]!.form + ". Compare its outline with the regular circle and straight-sided piece.", "Changing blue paper to yellow paper would not change a leaf outline into a regular polygon."], ids: ["material_origin_decides_shape", "color_decides_shape"], create: "combine a leaf with regular shapes", reflection: "My organic outline is… My geometric outline is… Their combination…" },
    spacing: { prompt: "Check all three pieces and the page boundary. Which spacing statement fits?", caption: "I move three pieces before attaching them. I check the gaps between pieces and the margins around the page, not just one empty corner.", why: "Breathing room needs both inter-piece gaps and intentional page margins.", labels: ["Gaps and margins remain", "A pair touches or overlaps", "A page margin is missing"], reasons: [f.gaps ? "A clear gap separates the nearest paper edges. Shared height does not mean they touch." : "The first two paper edges overlap. Different starting corners do not make a gap.", "All piece bounds remain inside the page. A missing gap between two pieces is different from losing a page margin."], ids: [f.gaps ? "vertical_overlap_means_pieces_touch" : "different_starts_guarantee_a_gap", "interior_gap_is_page_margin"], create: d.pieces[0]!.y < d.pieces[2]!.y ? "leave gaps on a falling diagonal; keep margins" : "leave gaps on a rising diagonal; keep margins", reflection: "I leave breathing room between… I checked the page edges by…" },
    two_media_jobs: { prompt: "Read the material records and compare their visible effects. Which two jobs are combined?", caption: "I assign a color or line job to the background and a texture job to the added material. " + d.pieces[0]!.material + " and " + d.pieces[1]!.material + " make different contributions to one plan.", why: "Two media should contribute visible, intended effects rather than merely two labels.", labels: ["Painted color and cloth texture", "Drawn line and paper texture", "Only one material contributes"], reasons: ["The background is " + d.pieces[0]!.material + "; the added piece is " + d.pieces[1]!.material + ". Match the recorded effects to those actual media.", "Both media are retained on the board with separate jobs. The top piece does not erase the whole background."], ids: ["material_names_are_interchangeable", "top_layer_erases_all_media"], create: "assign separate color or line and texture jobs", reflection: "One medium contributes… The other contributes… Together they…" },
    cut_space: { prompt: "Match each removed circle with an opening in the remaining square. How many filled-and-empty pairs are retained?", caption: "I retain the square with its openings and every removed circle. I move the cutouts beside it so filled and empty shapes work together. I count pieces before discarding any scraps.", why: "Notan uses both removed and remaining shapes; every removed piece must be accounted for.", labels: [a, "Two matching cutout and opening pairs", "No matching cutout and opening pairs"], reasons: ["The inventory lists " + d.cutouts.length + " removed circles and the board retains " + f.cutoutsPresent + ". Two would leave some unaccounted for.", "The remaining square is not the entire design. The removed circles are visibly retained beside it."], ids: ["some_cutouts_are_disposable", "negative_space_is_the_whole_design"], create: "retain all " + f.cutoutsPresent + " cutouts and their openings", reflection: "My removed shapes relate to the openings by… I accounted for…" },
    texture_kinds: { prompt: "Read the middle piece's material record. What kind of texture evidence does it provide?", caption: "I compare a ribbed material with stripes drawn on flat paper. Both can suggest the same surface. I label the recorded material separately from the visual suggestion; touch is not required.", why: "Actual material texture and implied drawn texture are different evidence, not different quality levels.", labels: ["Material texture recorded", "Implied texture from marks", "A picture proves how it feels"], reasons: ["The middle piece records " + d.pieces[1]!.material + ". Check the material record rather than assuming stripes are raised.", "A screen picture cannot verify touch. Its source record and marks support a narrower description."], ids: ["stripes_always_mean_raised", "screen_image_proves_touch"], create: "compare drawn and material texture", reflection: "The marks imply… The material record establishes… I do not infer…" },
    arrange_before_glue: { prompt: "All pieces are still movable. At the overlap, which piece is in front?", caption: "I try top and bottom placements, then a clear overlap. I compare the arrangement while every piece is still movable. My preferred version is an unscored choice, not a universal best picture.", why: "Dry arrangement preserves the option to revise before glue is applied.", labels: d.pieces.map(p => p.name), reasons: ["At the crossing, " + f.front + " keeps its unbroken edge. A lower page position does not decide layer order.", "Every piece still records no glue. Preference can change the arrangement; it does not change the current crossing."], ids: ["lower_on_page_means_front", "preferred_means_already_attached"], create: "try a movable overlap before attaching", reflection: "Before attaching, I compared… I prefer… because…" },
    shape_assembly: { prompt: "Compare the pieces that build the planned subject. Which combination is visible?", caption: "I combine named picture parts rather than scattering unrelated shapes. This " + d.subject + " plan keeps each part movable so I can direct a different arrangement.", why: "A recognizable subject can be built from several outlines; a shape name alone does not identify its picture job.", labels: ["Two pointed ears and a round head", "Triangular sail and straight hull", "Only one uncombined circle"], reasons: ["The actual piece names are " + d.pieces.map(p => p.name).join(", ") + ". Match those parts to their outlines.", "There are " + d.pieces.length + " combined parts, not one isolated circle."], ids: ["shape_name_is_subject", "one_piece_is_whole_assembly"], create: "assemble the named picture parts", reflection: "This shape becomes… These parts make the subject recognizable because…" },
    adhesion: { prompt: "Compare glue amount, pressing and the corner check. What does this attachment record support?", caption: "I spread a thin layer of school-approved glue, press the paper flat and check a corner. A puddle is not a stronger plan. This diagram does not verify physical attachment.", why: "Amount, contact and a checked edge matter; completion of a screen step is not a bond test.", labels: ["Flat, pressed and corner-checked", "Glue amount needs revision", "A corner still needs checking"], reasons: ["The piece records show " + d.pieces.map(p => p.glue).join(", ") + " glue. Read the amount instead of assuming more is better.", "The corners are recorded flat and checked here. An glue puddle is a different issue from an unchecked corner."], ids: ["more_glue_is_stronger", "all_attachment_failures_are_corners"], create: "use thin glue and check corners", reflection: "My attachment plan uses… I would check physical contact by…" },
    rubbing_sources: { prompt: "Compare the rubbing's repeated marks with the two safe source diagrams. Which source matches?", caption: "I stabilize paper over a safe texture and use the side of a crayon in the plan. I compare the transferred pattern with its source instead of choosing by color. A helper can hold paper without choosing the match.", why: "A rubbing records a source pattern; the paper's color does not identify that source.", labels: ["Ribbed cardboard source", "Mesh source", "The blank paper itself"], reasons: ["This rubbing has " + (d.rubbing === "ribs" ? "one family of repeated ribs" : "crossing line families") + ". Compare that structure with the two sources.", "The blank sheet did not supply those repeated ridges. The retained source diagram supplies the pattern."], ids: ["match_by_color_not_pattern", "paper_is_texture_source"], create: "match a rubbing to its retained source", reflection: "My rubbing matches… because the repeated marks… The support I used was…" },
  };
  const c = definitions[d.focus];
  return { prompt: c.prompt, caption: c.caption, why: c.why, hints: ["Compare the piece edges and source records.", "Check every relevant piece, not just the first."],
    wrong: c.labels.filter(l => l !== a).slice(0, 2).map((label, i) => ({ label, misconception: c.ids[i]!, feedback: c.reasons[i]! })),
    create: d.subject + ": " + c.create, reflection: c.reflection };
}
function validData(d: Data): Data {
  const copy = structuredClone(d);
  if (d.focus === "repair") { const wide = copy.pieces[1]!.x > 50; copy.pieces[1]!.x = wide ? 30 : 35; copy.pieces[1]!.w = wide ? 35 : 25; copy.originalKept = true; }
  if (d.focus === "spacing") { const rising = !deriveCollage(d).gaps; copy.pieces.forEach((p, i) => { p.x = 5 + i * 32; p.w = 23; p.y = rising ? 55 - i * 20 : 10 + i * 20; }); }
  if (d.focus === "outline_families") copy.pieces[1]!.form = "leaf";
  if (d.focus === "adhesion") copy.pieces.forEach(p => { p.glue = "thin"; p.pressed = true; p.cornerFlat = true; });
  return copy;
}
const factory = workshopSchema({ kind: "collage_board", studio: "collage", taskStage: 1, focuses: [...COLLAGE_FOCUSES], data: dataSchema, facts: factsSchema, derive: deriveCollage, render: renderCollage, answer: collageAnswer,
  createValid: (d, focus) => d.focus === focus && deriveCollage(d).sourceCount === d.pieces.length &&
    (focus !== "repair" || deriveCollage(d).tearCovered && d.originalKept) && (focus !== "spacing" || deriveCollage(d).gaps && deriveCollage(d).margins) &&
    (focus !== "outline_families" || deriveCollage(d).organic && deriveCollage(d).geometric) &&
    (focus !== "cut_space" || deriveCollage(d).cutoutsPresent === d.cutouts.length) &&
    (focus !== "adhesion" || deriveCollage(d).flat) && (focus !== "arrange_before_glue" || d.pieces.every(p => p.glue === "none")) });
export const collageModelSchema = factory.schema;
export function generateCollageModel(spec: MuseSpec, id: string, variant = 0) {
  if (!COLLAGE_FOCUSES.includes(spec.focus as Data["focus"]) || !MUSE_SCENES.includes(spec.scenario as typeof MUSE_SCENES[number])) throw new Error("Unsupported collage spec");
  const state = (s: MuseSpec, data: Data, stage = 1): State => factory.state.parse({ studio: "collage", title: sceneFor(s).title + ": " + data.subject + " collage", stage, data, visual: renderCollage(data, stage),
    notes: data.pieces.map(p => "Layer " + p.layer + ": " + p.name + " on the " + (p.x < 33 ? "left" : p.x > 66 ? "right" : "middle") + " of the page" + " — " + p.source).concat(data.remainder ? [data.remainder.name + " — " + data.remainder.source] : []).concat(["Use digital pieces or school-approved paper and glue with appropriate support. No sharp tool or personal photograph is required."]), derived: deriveCollage(data) });
  const a = state(spec, makeData(spec, variant)), bSpec = nextScene(spec), b = state(bSpec, makeData(bSpec, variant + 1));
  const initialData = structuredClone(a.data);
  if (spec.focus === "repair") initialData.pieces[1]!.x = 65;
  else initialData.pieces.forEach((p, i) => { p.x = 5 + i * 21; p.y = 10; if (spec.focus === "adhesion") { p.glue = "none"; p.pressed = false; p.cornerFlat = false; } });
  return collageModelSchema.parse(workshopModel({ kind: "collage_board", family: "art_collage_mixed_media", spec, id, guided: a, fresh: b, copy: collageCopy, answer: s => collageAnswer(s.data, spec.focus),
    beats: [{ state: state(spec, initialData, 0), caption: "I keep the first piece and every source record for " + a.data.subject + ". I compare positions before committing the whole arrangement." },
      { state: a, caption: collageCopy(a).caption, why: collageCopy(a).why }],
    create: [state(spec, validData(a.data)), state(bSpec, validData(b.data))], prompt: "Choose a new layered plan and explain its material, placement and source decisions. Your saved plan retains every piece's attribution and is never scored." }));
}
