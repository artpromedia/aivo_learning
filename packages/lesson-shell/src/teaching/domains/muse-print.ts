import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { MUSE_SCENES } from "./muse-scenes.js";
import { box, oval, path, line, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopMark, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const PRINT_FOCUSES = ["repeat", "two_attribute_repeat", "transfer", "edition", "registration"] as const;
const cellSchema = z.tuple([z.number().int().min(0).max(5), z.number().int().min(0).max(5)]);
const motifSchema = z.object({ shape: z.enum(["Leaf", "Sun"]), size: z.enum(["Large", "Small"]) }).strict();
const pullSchema = z.object({ dx: z.number().int().min(-2).max(2), dy: z.number().int().min(-2).max(2), ink: z.array(cellSchema).min(1).max(36) }).strict();
const dataSchema = z.object({ focus: z.enum(PRINT_FOCUSES), subject: z.string(), feature: z.string(), matrix: z.array(cellSchema).min(1).max(36), layer: z.array(cellSchema).min(1).max(36),
  dx: z.number().int().min(-2).max(2), dy: z.number().int().min(-2).max(2), sequence: z.array(motifSchema).min(6).max(12),
  pulls: z.array(pullSchema).min(3).max(5), targetEdition: z.number().int().min(3).max(5), source: z.string().min(1) }).strict().superRefine((d, ctx) => {
    if (new Set(d.matrix.map(c => c.join(","))).size !== d.matrix.length) ctx.addIssue({ code: "custom", message: "Matrix cells must be unique" });
});
type Data = z.infer<typeof dataSchema>;
const signature = (cells: number[][]) => cells.map(c => c.join(",")).sort().join(";");
export const reversePrint = (matrix: number[][]) => matrix.map(([x, y]) => [5 - x!, y!] as [number, number]);
const motifName = (m: Data["sequence"][number]) => m.size + " " + m.shape.toLowerCase();
export function printUnit(sequence: Data["sequence"]) {
  for (let n = 1; n <= sequence.length; n++) if (sequence.every((m, i) => motifName(m) === motifName(sequence[i % n]!))) return sequence.slice(0, n);
  return sequence;
}
const factsSchema = z.object({ impression: z.array(cellSchema), period: z.number(), repeats: z.number(), matchingPulls: z.number(), deficientPulls: z.number(), registrationDistance: z.number(), asymmetry: z.string(), totalStamps: z.number(), unitShapes: z.array(z.enum(["Leaf", "Sun"])) }).strict();
export function derivePrint(d: Data) {
  const impression = reversePrint(d.matrix), right = impression.filter(c => c[0] >= 3).length, left = impression.length - right;
  const matchingPulls = d.pulls.filter(p => p.dx === 0 && p.dy === 0 && signature(p.ink) === signature(d.matrix)).length;
  const period = printUnit(d.sequence).length;
  return { impression, period, repeats: Math.floor(d.sequence.length / period), matchingPulls, deficientPulls: d.pulls.length - matchingPulls,
    registrationDistance: Math.hypot(d.dx, d.dy), asymmetry: right > left ? "More ink on right" : right < left ? "More ink on left" : "Equal ink shares", totalStamps: d.sequence.length, unitShapes: printUnit(d.sequence).map(m => m.shape) };
}
type State = WorkshopState<Data, ReturnType<typeof derivePrint>>;
export function printAnswer(d: Data, focus: string) {
  if (focus !== d.focus) throw new Error("Print focus mismatch");
  const f = derivePrint(d);
  switch (focus) {
    case "repeat": return printUnit(d.sequence).map(m => m.shape).join(" then ");
    case "two_attribute_repeat": return printUnit(d.sequence).map(motifName).join(", ");
    case "transfer": return f.matchingPulls + " matching impressions";
    case "edition": return d.pulls.length < d.targetEdition ? "More pulls are needed" : f.deficientPulls === 0 ? "All pulls match the guide" : f.deficientPulls === 1 ? "One pull needs registration repair" : f.deficientPulls + " pulls need registration repair";
    case "registration": return d.dx > 0 ? "Move second layer left" : d.dx < 0 ? "Move second layer right" : "Keep layers aligned";
    default: throw new Error("Unknown print question");
  }
}
const cellWords = (cells: number[][]) => ["Top", "Upper", "Upper-middle", "Lower-middle", "Lower", "Bottom"].map((row, y) => row + " row: " + cells.filter(c => c[1] === y).map(([x]) => ["left edge", "inner left", "left of center", "right of center", "inner right", "right edge"][x!]).join(", ") + ".");
function grid(cells: number[][], fill: string, size = 22, x = 35, y = 15, dx = 0, dy = 0): WorkshopMark[] {
  return cells.map(([cx, cy]) => box(x + (cx! + dx) * size, y + (cy! + dy) * size, size - 1, size - 1, fill, "none", 0));
}
export function renderPrint(d: Data, stage: number) {
  const f = derivePrint(d), out = [panel(d.subject + ": matrix face", [box(30, 10, 140, 140, "#f1f5f9"), ...grid(d.matrix, "#172554")], ["Matrix source: " + d.source, ...cellWords(d.matrix)])];
  if (stage === 0) return out;
  const dx = d.dx, dy = d.dy;
  out.push(panel("Paper impression and second layer", [box(30, 10, 140, 140, "#f8fafc"), ...grid(f.impression, "#1d4ed8"), ...grid(reversePrint(d.layer), "#be123c", 22, 35, 15, dx, dy),
    line(30, 155, 170, 155, "#172554"), line(30, 10, 30, 155, "#172554")], [...cellWords(f.impression), "Second-layer shift: " + dx + " columns, " + dy + " rows.", "Blue first layer; red second layer. Edge guides show registration."]));
  const marks = d.sequence.flatMap((m, i) => {
    const x = 15 + i % 6 * 37, y = 30 + Math.floor(i / 6) * 70, r = m.size === "Large" ? 28 : 16;
    return [m.shape === "Sun" ? oval(x, y, r, r, "#fbbf24") : path("M" + x + " " + (y + r) + " Q" + x + " " + y + " " + (x + r) + " " + y + " Q" + (x + r) + " " + (y + r) + " " + x + " " + (y + r) + " Z", "#172554", 1, "#86efac")];
  });
  marks.push(line(15, 140, 15 + f.period * 37 - 7, 140, "#be123c", 2), line(15, 135, 15, 145), line(15 + f.period * 37 - 7, 135, 15 + f.period * 37 - 7, 145));
  out.push(panel("Repeated stamp strip", marks, ["Positions: " + d.sequence.map((m, i) => (i + 1) + " " + motifName(m)).join("; ") + ".", "Read from the upper left across each row.", "Bracket one repeating unit. Both size and shape are recorded in the motifs."]));
  out.push(panel("Edition against an edge guide", d.pulls.flatMap((p, i) => [...grid(reversePrint(p.ink), "#172554", 5, 12 + i % 3 * 78, 15 + Math.floor(i / 3) * 75, p.dx, p.dy), box(10 + i % 3 * 78, 13 + Math.floor(i / 3) * 75, 34, 34, "none", "#be123c")]), ["Required edition: " + d.targetEdition + ".", "Each small frame is the same placement guide."]));
  return out;
}
function makeData(spec: MuseSpec, variant: number): Data {
  const odd = variant % 2 === 1;
  const templates: { subject: string; feature: string; matrix: [number, number][] }[] = [
    { subject: "Bird stamp", feature: "off-center beak", matrix: [[1,1],[1,2],[1,3],[1,4],[2,1],[2,4],[3,1],[3,4],[4,2],[4,3],[5,2]] },
    { subject: "Boat stamp", feature: "off-center sail", matrix: [[1,4],[2,5],[3,5],[4,4],[5,4],[3,0],[3,1],[3,2],[3,3],[2,2],[1,3]] },
    { subject: "Apple stamp", feature: "side leaf", matrix: [[2,1],[3,1],[1,2],[4,2],[1,3],[4,3],[2,4],[3,4],[3,0],[4,0]] },
    { subject: "Kite stamp", feature: "bent tail", matrix: [[2,0],[1,1],[3,1],[0,2],[4,2],[1,3],[3,3],[2,4],[3,5],[4,5]] },
    { subject: "Umbrella stamp", feature: "hooked handle", matrix: [[1,0],[2,0],[3,0],[0,1],[4,1],[1,1],[2,1],[3,1],[2,2],[2,3],[2,4],[3,5],[4,4]] },
    { subject: "Lantern stamp", feature: "side handle", matrix: [[1,1],[2,1],[3,1],[1,2],[3,2],[1,3],[3,3],[1,4],[2,4],[3,4],[4,2],[5,2],[5,3],[4,3]] },
  ];
  const template = templates[Math.max(0, MUSE_SCENES.indexOf(spec.scenario as typeof MUSE_SCENES[number]))]!, matrix = template.matrix;
  const plate = odd ? reversePrint(matrix) : matrix;
  const unit: Data["sequence"] = spec.focus === "two_attribute_repeat" ? odd ? [{ shape: "Sun", size: "Small" }, { shape: "Leaf", size: "Large" }, { shape: "Leaf", size: "Large" }] : [{ shape: "Leaf", size: "Large" }, { shape: "Leaf", size: "Large" }, { shape: "Sun", size: "Small" }] :
    odd ? [{ shape: "Sun", size: "Large" }, { shape: "Leaf", size: "Large" }] : [{ shape: "Leaf", size: "Large" }, { shape: "Sun", size: "Large" }];
  const count = spec.focus === "transfer" ? odd ? 4 : 3 : spec.gradeBand === "68" || spec.gradeBand === "912" ? 5 : 3;
  return { focus: spec.focus as Data["focus"], subject: template.subject, feature: template.feature, matrix: plate, layer: [plate[0]!, plate[1]!],
    dx: spec.focus === "registration" ? odd ? -1 : 1 : 0, dy: 0,
    sequence: Array.from({ length: unit.length * 3 }, (_, i) => unit[i % unit.length]!),
    pulls: Array.from({ length: count }, (_, i) => ({ dx: spec.focus === "edition" && odd && i === count - 1 ? 1 : 0, dy: 0, ink: plate.map(c => [...c] as [number, number]) })),
    targetEdition: count, source: "MUSE original asymmetric motif diagram; no imported image" };
}
function printCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = derivePrint(d), a = printAnswer(d, d.focus);
  let prompt: string, caption: string, why: string, labels: string[], reasons: string[], ids: string[];
  if (d.focus === "repeat" || d.focus === "two_attribute_repeat") {
    const detailed = d.focus === "two_attribute_repeat";
    prompt = detailed ? "Start at the upper left. Bracket one unit. Which size-and-shape sequence repeats from that start?" : "Read the strip and bracket one two-part unit. Which sequence starts again?";
    caption = "I bracket " + printUnit(d.sequence).map(motifName).join(", ") + " and repeat that whole unit three times. I check " + (detailed ? "both size and shape" : "the two shapes") + " at each restart.";
    why = "A repeat unit is the smallest sequence that regenerates the strip, not any two neighboring marks.";
    const unit = printUnit(d.sequence), first = unit[0]!.shape, second = unit[1]!.shape;
    labels = detailed ? [a, "Large leaf, small sun, large leaf", "Small sun, small sun, large leaf"] : [a, first + " only", first + " then " + second + " then " + first];
    reasons = detailed ? ["The marked start begins " + motifName(unit[0]!) + ", then " + motifName(unit[1]!) + ". A shifted unit does not follow that starting point.", "Compare both sizes and shapes: this unit contains " + unit.filter(m => m.shape === "Leaf").length + " large leaves and " + unit.filter(m => m.shape === "Sun").length + " small suns."] : ["The strip alternates leaf and sun. Repeating " + first.toLowerCase() + " alone cannot regenerate those alternations.", "Restarting that three-mark group doubles " + first.toLowerCase() + " at the join. This strip restarts after two marks, not three."];
    ids = detailed ? ["cyclic_shift_ignores_marked_start", "ignore_joint_attribute_counts"] : ["one_motif_is_whole_unit", "any_neighbors_form_unit"];
  } else if (d.focus === "transfer") {
    prompt = "Compare the pulls with the one retained matrix. How many impressions preserve its recognizable motif?";
    caption = "I use the same safe stamp for " + d.pulls.length + " pulls, reloading when coverage needs it. The impression reverses, but its recognizable motif still comes from this one matrix.";
    why = "Repeated transfer keeps the shared image; reversal is not a new stamp design.";
    labels = [a, d.pulls.length === 3 ? "Four matching impressions" : "Three matching impressions", "No matching impressions"];
    reasons = ["Count all " + d.pulls.length + " separate framed impressions. A color layer belongs to its sheet; do not add a layer or omit the last sheet.", "These pulls retain the same matrix cells after reversal. A mirrored motif is still a transfer from that matrix."];
    ids = [d.pulls.length === 3 ? "color_layer_is_extra_pull" : "ignore_last_framed_pull", "mirror_means_different_stamp"];
  } else if (d.focus === "edition") {
    prompt = "Compare every pull with the fixed coverage and placement guide. What does this edition need?";
    caption = "I compare all " + d.targetEdition + " pulls with one guide. " + (f.deficientPulls ? "The last pull has a one-column placement shift; I replace or repair that pull." : "They retain the same image, coverage and placement.") + " I do not count a deficient pull as finished.";
    why = "An edition needs consistent coverage and registration, not merely the right number of sheets.";
    labels = ["All pulls match the guide", "One pull needs registration repair", "Every pull needs a new matrix"];
    reasons = ["The edge guide exposes " + f.deficientPulls + (f.deficientPulls === 1 ? " shifted pull. " : " shifted pulls. ") + "Check every pull, not just the count.", "The same matrix motif remains in all pulls. A placement error does not require redesigning every matrix cell."];
    ids = [f.deficientPulls === 0 ? "assume_error_without_guide_comparison" : "right_count_means_consistent_edition", "registration_error_requires_new_matrix"];
  } else {
    prompt = "Compare the second color with the edge guides. Which horizontal correction aligns it?";
    caption = "I retain the mirrored first impression and move only the second layer. Its horizontal offset is " + d.dx + " columns. I use edge guides instead of turning the matrix until the colors happen to meet.";
    why = "Registration corrects layer placement; it does not undo the matrix-to-paper reversal.";
    labels = ["Move second layer left", "Move second layer right", "Keep layers aligned"];
    reasons = ["The second layer is shifted " + d.dx + " columns. Correction must oppose that horizontal displacement.", "A nonzero shift is not aligned with the fixed guide. Leaving it does not register the second color."];
    ids = ["correct_in_same_direction_as_error", "same_matrix_means_registered"];
  }
  return { prompt, caption, why, hints: ["Compare the matrix, strip and paper guides.", "Trace each repeated shape or displaced cell."],
    wrong: labels.filter(l => l !== a).slice(0, 2).map((label, i) => ({ label, misconception: ids[i]!, feedback: reasons[i]! })),
    create: d.subject + ": print " + d.targetEdition + " aligned pulls with a " + printUnit(d.sequence).map(m => m.shape.toLowerCase()).join("–") + " strip",
    reflection: "My matrix becomes… on paper. I kept the unit or edition consistent by… The second layer aligns because…" };
}
const factory = workshopSchema({ kind: "print_matrix", studio: "printing", taskStage: 2, focuses: [...PRINT_FOCUSES], data: dataSchema, facts: factsSchema, derive: derivePrint, render: renderPrint, answer: printAnswer,
  createValid: (d, focus) => d.focus === focus && derivePrint(d).registrationDistance === 0 && derivePrint(d).deficientPulls === 0 && d.pulls.length >= d.targetEdition && derivePrint(d).repeats >= 3 });
export const printModelSchema = factory.schema;
export function generatePrintModel(spec: MuseSpec, id: string, variant = 0) {
  if (!PRINT_FOCUSES.includes(spec.focus as Data["focus"]) || !MUSE_SCENES.includes(spec.scenario as typeof MUSE_SCENES[number])) throw new Error("Unsupported print spec");
  const state = (s: MuseSpec, data: Data, stage = 2): State => factory.state.parse({ studio: "printing", title: sceneFor(s).title + ": print bench", stage, data, visual: renderPrint(data, stage),
    notes: ["Matrix source: " + data.source, "Use a digital matrix, sponge or school-approved soft foam with accessible noncutting tools. No sharp carving tool is needed."], derived: derivePrint(data) });
  const a = state(spec, makeData(spec, variant)), bSpec = nextScene(spec), b = state(bSpec, makeData(bSpec, variant + 1));
  const valid = (s: State, p: MuseSpec) => { const data = structuredClone(s.data); data.dx = 0; data.dy = 0; data.pulls.forEach(p => { p.dx = 0; p.dy = 0; }); return state(p, data); };
  const worked = spec.focus === "registration" ? valid(a, spec) : a;
  return printModelSchema.parse(workshopModel({ kind: "print_matrix", family: "art_print_pattern", spec, id, guided: a, fresh: b, copy: printCopy, answer: s => printAnswer(s.data, spec.focus),
    beats: [{ state: state(spec, a.data, 0), caption: "I prepare a " + a.data.subject.toLowerCase() + " matrix and keep its " + a.data.feature + " visible. This source surface will make several impressions." },
      { state: state(spec, { ...a.data, dx: 1, dy: 0 }, 1), caption: "I press the matrix face down. The " + a.data.feature + " changes sides on paper. The red second layer is one column off the fixed edge guide.", why: "Contact reverses left and right. A second layer also needs registration; sharing a matrix does not align its placement." },
      { state: worked, caption: printCopy(worked).caption, why: printCopy(worked).why }],
    create: [valid(a, spec), valid(b, bSpec)], prompt: "Choose a new print plan, then describe the mirrored impression, repeat unit and second-layer registration. Your print plan is saved locally and never scored." }));
}
