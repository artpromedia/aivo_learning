import { z } from "zod";
import { museModelSchemaForKind, type MuseModel, type MuseSpec, type MuseTask } from "./muse-schema.js";
import { museChoicePosition, museCopy } from "./muse-copy.js";

const shapeSchema = z.object({ label: z.string().min(1).max(40), shape: z.enum(["rectangle", "ellipse"]), x: z.number().int().min(0).max(9), y: z.number().int().min(0).max(9), w: z.number().int().min(1).max(10), h: z.number().int().min(1).max(10), value: z.number().int().min(0).max(9), layer: z.number().int().min(0).max(20) }).strict();
const factsSchema = z.object({ front: z.array(z.string()), overlaps: z.array(z.string()), leftWeight: z.number(), rightWeight: z.number(), balance: z.enum(["Left side", "Right side", "Equal sides"]), focal: z.string(), positive: z.number(), negative: z.number(), symmetry: z.boolean() }).strict();
export const compositionStateSchema = z.object({ title: z.string().min(1).max(80), shapes: z.array(shapeSchema).min(1).max(8), derived: factsSchema }).strict().superRefine((s, ctx) => {
  if (s.shapes.some(p => p.x + p.w > 10 || p.y + p.h > 10) || new Set(s.shapes.map(p => p.layer)).size !== s.shapes.length || new Set(s.shapes.map(p => p.label)).size !== s.shapes.length) ctx.addIssue({ code: "custom", message: "Shapes need distinct labels, layers and in-grid bounds" });
});
type Shape = z.infer<typeof shapeSchema>;
export type CompositionState = { title: string; shapes: Shape[]; derived: z.infer<typeof factsSchema> };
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
export const COMPOSITION_FOCUSES = ["overlap", "balance", "focal", "space", "symmetry", "shape"] as const;
export const COMPOSITION_SCENARIOS = ["paper-garden", "window-study", "shape-parade"] as const;
export function compositionAnswer(s: CompositionState, ask: string): string {
  const d = deriveComposition(s);
  switch (ask) {
    case "overlap": return d.front[0]!;
    case "balance": return d.balance;
    case "focal": return d.focal;
    case "space": return d.positive > d.negative ? "More filled space" : d.positive < d.negative ? "More empty space" : "Equal filled and empty space";
    case "symmetry": return d.symmetry ? "Mirrored values" : "Different values across the middle";
    case "shape": return s.shapes[0]!.shape === "ellipse" ? "Curved outline" : "Straight sides";
    default: throw new Error("Unknown composition question");
  }
}
export function compositionClaim(s: CompositionState, c: { type: string; params: Record<string, string | number> }): boolean { return compositionAnswer(s, c.type) === c.params.answer; }
export const compositionModelSchema = museModelSchemaForKind("composition_canvas", {
  state: compositionStateSchema, asks: [...COMPOSITION_FOCUSES], focuses: [...COMPOSITION_FOCUSES], claims: [...COMPOSITION_FOCUSES], derive: deriveComposition, answer: compositionAnswer, claim: compositionClaim,
  createValid: (s, focus) => compositionStateSchema.safeParse(s).success && (focus !== "overlap" || deriveComposition(s).overlaps.length > 0) && (focus !== "symmetry" || deriveComposition(s).symmetry),
});
function scene(scenario: string, variant: number): CompositionState {
  const shapes: Shape[] = [
    { label: "Tall panel", shape: variant === 2 ? "ellipse" : "rectangle", x: variant === 1 ? 6 : 1, y: 1, w: 3, h: 6, value: variant === 1 ? 7 : 1, layer: 0 },
    { label: "Small tile", shape: "rectangle", x: variant === 1 ? 1 : 3, y: 3, w: 3, h: 3, value: variant === 1 ? 0 : 6, layer: variant === 1 ? 2 : 1 },
    { label: "Round patch", shape: "ellipse", x: variant === 1 ? 6 : 4, y: 4, w: 3, h: 3, value: 5, layer: variant === 1 ? 1 : 2 },
  ];
  if (variant === 1) shapes[1]!.x = 5;
  if (variant === 2) { shapes[0]!.x = 0; shapes[0]!.w = 8; shapes[0]!.h = 9; shapes[0]!.shape = "ellipse"; }
  const shift = scenario === "window-study" ? 1 : scenario === "shape-parade" ? -1 : 0;
  shapes.forEach(p => { p.y = Math.max(0, Math.min(10 - p.h, p.y + shift)); });
  return { title: scenario === "window-study" ? "Window arrangement" : scenario === "shape-parade" ? "Shape parade" : "Paper garden", shapes, derived: deriveComposition({ shapes }) };
}
const prompts: Record<typeof COMPOSITION_FOCUSES[number], string> = {
  overlap: "Which piece is on the top layer? Follow the unbroken edge where pieces meet.",
  balance: "Which side has more visual weight? Compare visible area and darkness on this white grid.",
  focal: "Which piece has the strongest size and value contrast against this white grid?",
  space: "Compare filled cells with empty cells. Which description fits this grid?",
  symmetry: "Imagine folding the grid down the middle. How do the light and dark areas match?",
  shape: "Look at the first piece in the arrangement. What kind of edge does it have?",
};
function labels(s: CompositionState, focus: string): string[] {
  if (["overlap", "focal"].includes(focus)) return s.shapes.map(p => p.label);
  if (focus === "balance") return ["Left side", "Right side", "Equal sides"];
  if (focus === "space") return ["More filled space", "More empty space", "Equal filled and empty space"];
  if (focus === "symmetry") return ["Mirrored values", "Different values across the middle", "Only the outer border matches"];
  return ["Curved outline", "Straight sides", "Both curved and straight edges"];
}
export function generateCompositionModel(spec: MuseSpec, segment: string, variant = 0): MuseModel<CompositionState> {
  if (!COMPOSITION_FOCUSES.includes(spec.focus as typeof COMPOSITION_FOCUSES[number]) || !COMPOSITION_SCENARIOS.includes(spec.scenario as typeof COMPOSITION_SCENARIOS[number])) throw new Error("Unsupported composition spec");
  const focus = spec.focus as typeof COMPOSITION_FOCUSES[number], copy = (s: string) => museCopy(s, spec.gradeBand);
  let a = scene(spec.scenario, variant % 3), b = scene(COMPOSITION_SCENARIOS[(COMPOSITION_SCENARIOS.indexOf(spec.scenario as typeof COMPOSITION_SCENARIOS[number]) + 1) % 3]!, (variant + 1) % 3);
  if (focus === "overlap") { b.shapes[0]!.layer = 3; b.derived = deriveComposition(b); }
  if (focus === "symmetry") { b.shapes = [{ label: "Wide panel", shape: "rectangle", x: 1, y: 2, w: 8, h: 4, value: 3, layer: 0 }]; b.derived = deriveComposition(b); }
  if (focus === "space" && compositionAnswer(a, focus) === compositionAnswer(b, focus)) { b = scene("window-study", 2); b.shapes[0]!.shape = "rectangle"; b.derived = deriveComposition(b); }
  if (focus === "shape") { b.shapes[0]!.shape = a.shapes[0]!.shape === "ellipse" ? "rectangle" : "ellipse"; b.derived = deriveComposition(b); }
  const task = (state: CompositionState, id: string): MuseTask<CompositionState> => {
    const answer = compositionAnswer(state, focus), wrong = labels(state, focus).filter(l => l !== answer).slice(0, 2), correct = museChoicePosition(segment, id);
    const d = state.derived;
    const evidence = { overlap: `${d.front[0]} has the highest layer number; the number marks stacking, not size`, balance: `the left half has weight ${d.leftWeight} and the right half ${d.rightWeight}; visible dark area counts more`, focal: `${d.focal} has the largest visible-area times darkness value against white`, space: `${d.positive} grid cells are filled and ${d.negative} are empty; covered cells count only once`, symmetry: `the visible values ${d.symmetry ? "match" : "do not match"} across the vertical middle, even if the border does`, shape: `the first piece is ${state.shapes[0]!.shape === "ellipse" ? "an ellipse with a continuous curve" : "a rectangle with four straight sides"}` }[focus];
    const misconceptions = { overlap: "size_is_layer", balance: "count_pieces_not_weight", focal: "top_layer_is_focus", space: "count_hidden_area_twice", symmetry: "border_implies_symmetry", shape: "position_changes_outline" };
    const choices = wrong.map(label => ({ label, misconception: misconceptions[focus], feedback: copy(`In this ${state.title.toLowerCase()}, “${label}” does not fit: ${evidence}.`) }));
    choices.splice(correct, 0, { label: answer } as typeof choices[number]);
    return { id, prompt: copy(prompts[focus]), state, ask: focus, choices, correct, hints: [copy("Trace one piece at a time. Notice what stays visible."), copy("Use the grid squares to compare area; darker squares pull more strongly here."), copy("Check both sides and the edges before choosing.")], right: copy(`In this ${state.title.toLowerCase()}: ${answer}. This describes the arrangement, not whether you like it.`) };
  };
  const start = { ...a, shapes: a.shapes.slice(0, 1) }; start.derived = deriveComposition(start);
  const claim = { type: focus, params: { answer: compositionAnswer(b, focus) } };
  const relation = { overlap: "the top layer", balance: "the heavier side", focal: "the strongest size and value contrast", space: "the filled and empty area", symmetry: "the value pattern across the middle", shape: "the first piece's outline" }[focus];
  const createA = focus === "symmetry" ? { ...b, shapes: b.shapes.map(p => ({ ...p, y: p.y + 1 })) } : a;
  createA.derived = deriveComposition(createA);
  return compositionModelSchema.parse({ kind: "composition_canvas", family: "art_visual_elements", focus, construct: copy("Arrange shapes and explain what the picture shows."),
    beats: [{ id: "place", state: start, caption: copy(`Start with ${start.shapes[0]!.label.toLowerCase()}. The grid makes its position and size visible.`) }, { id: "compare", state: a, caption: copy(`${prompts[focus]} Here the result is ${compositionAnswer(a, focus)}.`), why: copy("Position, visible area and value give us evidence. A preference alone does not explain the arrangement.") }],
    guided: task(a, "guided"), misconception: { id: "check", prompt: copy(`A viewer describes ${relation} as “${claim.params.answer}”. Does the grid support that?`), state: a, claim, claimHolds: compositionClaim(a, claim), feedbackYes: copy(`Check the visible grid: ${compositionAnswer(a, focus)}. Names alone cannot establish position or visual weight.`), feedbackNo: copy(`Compare the actual edges and areas: ${compositionAnswer(a, focus)}. Use those clues to explain your decision.`), reteach: [{ id: "isolate", state: start, caption: copy("Look at just one piece first. Count its visible grid cells.") }, { id: "restore", state: a, caption: copy(`Now restore the other pieces and compare. The evidence gives ${compositionAnswer(a, focus)}.`), why: copy("Adding a piece changes what is visible, so we check the whole arrangement again.") }], fresh: task(b, "fresh") },
    create: { prompt: copy("Make your own version. Choose an arrangement, then explain one choice. Neither version is a score."), options: [{ id: "first", label: copy("Use the first arrangement"), state: createA }, { id: "second", label: copy("Use the second arrangement"), state: b }], reflectionStems: [copy("I placed a shape here because…"), copy("I would change… so that…")] }, themes: [{ variant: "plain", label: "Shapes", nouns: {} }],
  });
}
