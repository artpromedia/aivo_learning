import { z } from "zod";
import { museModelSchemaForKind, type MuseModel, type MuseSpec, type MuseTask } from "./muse-schema.js";
import { museChoicePosition, museCopy } from "./muse-copy.js";
import { MUSE_SCENES, museScene } from "./muse-scenes.js";

const shapeSchema = z.object({ label: z.string().min(1).max(40), shape: z.enum(["rectangle", "ellipse"]), x: z.number().int().min(0).max(9), y: z.number().int().min(0).max(9), w: z.number().int().min(1).max(10), h: z.number().int().min(1).max(10), value: z.number().int().min(0).max(9), layer: z.number().int().min(0).max(20) }).strict();
const factsSchema = z.object({ front: z.array(z.string()), overlaps: z.array(z.string()), leftWeight: z.number(), rightWeight: z.number(), balance: z.enum(["Left side", "Right side", "Equal sides"]), focal: z.string(), positive: z.number(), negative: z.number(), symmetry: z.boolean() }).strict();
const planSchema = z.object({ label: z.string(), subject: z.string(), setting: z.string(), placement: z.enum(["beside", "above", "below"]) }).strict();
export const compositionStateSchema = z.object({ title: z.string().min(1).max(80), shapes: z.array(shapeSchema).min(1).max(8), plans: z.array(planSchema).length(3).optional(), derived: factsSchema }).strict().superRefine((s, ctx) => {
  if (s.shapes.some(p => p.x + p.w > 10 || p.y + p.h > 10) || new Set(s.shapes.map(p => p.layer)).size !== s.shapes.length || new Set(s.shapes.map(p => p.label)).size !== s.shapes.length) ctx.addIssue({ code: "custom", message: "Shapes need distinct labels, layers and in-grid bounds" });
});
type Shape = z.infer<typeof shapeSchema>;
export type CompositionState = { title: string; shapes: Shape[]; plans?: z.infer<typeof planSchema>[]; derived: z.infer<typeof factsSchema> };
const contains = (s: Shape, x: number, y: number) => s.shape === "rectangle" ? x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h : ((x - s.x - s.w / 2) / (s.w / 2)) ** 2 + ((y - s.y - s.h / 2) / (s.h / 2)) ** 2 <= 1;
export function deriveComposition(s: Pick<CompositionState, "shapes">): CompositionState["derived"] {
  const ordered = [...s.shapes].sort((a, b) => a.layer - b.layer), cells: (Shape | undefined)[] = [];
  const overlaps = new Set<string>(); let leftWeight = 0, rightWeight = 0, positive = 0;
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
    const covering = ordered.filter(p => contains(p, x + .5, y + .5));
    for (const back of covering.slice(0, -1)) overlaps.add(`${covering.at(-1)!.label} in front of ${back.label}`);
    const top = covering.at(-1); cells.push(top);
    if (top) { positive++; if (x < 5) leftWeight += 10 - top.value; else rightWeight += 10 - top.value; }
  }
  const strength = (p: Shape) => cells.filter(c => c === p).length * (10 - p.value);
  const focal = [...ordered].sort((a, b) => strength(b) - strength(a) || b.layer - a.layer)[0]!.label;
  const symmetry = cells.every((c, i) => { const mirror = cells[Math.floor(i / 10) * 10 + 9 - i % 10]; return (!c && !mirror) || (!!c && !!mirror && c.value === mirror.value); });
  return { front: ordered.map(p => p.label).reverse(), overlaps: [...overlaps].sort(), leftWeight, rightWeight, balance: leftWeight === rightWeight ? "Equal sides" : leftWeight > rightWeight ? "Left side" : "Right side", focal, positive, negative: 100 - positive, symmetry };
}
export const COMPOSITION_FOCUSES = ["ground_line", "idea_variation", "subject_choice", "movement", "figure_ground", "overlap", "balance", "emphasis", "space", "symmetry", "shape", "placement", "orientation", "rhythm", "unity_variety", "tonal_groups", "tangent"] as const;
export const COMPOSITION_SCENARIOS = [...MUSE_SCENES, "paper-garden", "window-study", "shape-parade"] as const;
export function compositionAnswer(s: CompositionState, ask: string): string {
  const d = deriveComposition(s);
  switch (ask) {
    case "overlap": return d.front[0]!;
    case "balance": return d.balance;
    case "emphasis": return d.focal;
    case "ground_line": { const ground = s.shapes.find(p => p.label === "Ground strip")!; const n = s.shapes.filter(p => p !== ground && p.y + p.h === ground.y).length; return n === 2 ? "Both objects stand on the ground" : n === 1 ? "One object stands on the ground" : "Neither object reaches the ground"; }
    case "idea_variation": { const plans = s.plans!; return plans.find(p => plans.filter(q => q.placement === p.placement).length === 1)!.label; }
    case "subject_choice": return s.plans!.find(p => p.subject === s.shapes[0]!.label)!.label;
    case "movement": return s.shapes[0]!.y === s.shapes[2]!.y ? "Horizontal viewing route" : "Diagonal viewing route";
    case "figure_ground": return s.shapes[1]!.value < s.shapes[0]!.value ? "The central oval is dark" : "The surrounding window is dark";
    case "placement": return s.shapes[0]!.w * s.shapes[0]!.h >= 50 ? "A large subject with room around it" : "A small subject with lots of open space";
    case "orientation": return s.shapes[0]!.w > s.shapes[0]!.h ? "Landscape paper" : "Portrait paper";
    case "tonal_groups": return `${new Set(s.shapes.map(p => p.value)).size} value groups`;
    case "unity_variety": return s.shapes.every(p => p.shape === "ellipse") ? "Round forms repeat" : s.shapes.every(p => p.shape === "rectangle") ? "Straight-sided forms repeat" : "No shared outline across all three";
    case "rhythm": return new Set(s.shapes.map(p => p.w)).size === 1 ? "Regular repetition" : "Progressively larger forms";
    case "tangent": return d.overlaps.length ? "Clear overlap" : "Clear gap";
    case "space": return d.positive > d.negative ? "More filled space" : d.positive < d.negative ? "More empty space" : "Equal filled and empty space";
    case "symmetry": return d.symmetry ? "Mirrored values" : "Different values across the middle";
    case "shape": return s.shapes[0]!.shape === "ellipse" ? "Curved outline" : "Straight sides";
    default: throw new Error("Unknown composition question");
  }
}
export function compositionClaim(s: CompositionState, c: { type: string; params: Record<string, string | number> }): boolean { return compositionAnswer(s, c.type) === c.params.answer; }
export const compositionModelSchema = museModelSchemaForKind("composition_canvas", {
  state: compositionStateSchema, asks: [...COMPOSITION_FOCUSES], focuses: [...COMPOSITION_FOCUSES], claims: [...COMPOSITION_FOCUSES], derive: deriveComposition, answer: compositionAnswer, claim: compositionClaim,
  createValid: (s, focus) => compositionStateSchema.safeParse(s).success && (focus !== "space" || deriveComposition(s).negative > deriveComposition(s).positive) && (focus !== "balance" || deriveComposition(s).balance === "Equal sides") && (focus !== "ground_line" || compositionAnswer(s, focus) === "Both objects stand on the ground") && (focus !== "overlap" || deriveComposition(s).overlaps.length > 0) && (focus !== "symmetry" || deriveComposition(s).symmetry) && (focus !== "placement" || s.shapes[0]!.w * s.shapes[0]!.h >= 50),
});
export { generateCompositionModel } from "./muse-composition-lessons.js";
