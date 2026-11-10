import { z } from "zod";
import { vigorModelSchemaForKind, type VigorSpec } from "./vigor-schema.js";
import { buildVigorModel } from "./vigor-generator.js";
const nutrients = z.object({ sugar: z.number().nonnegative(), fiber: z.number().nonnegative(), protein: z.number().nonnegative(), sodium: z.number().nonnegative() }).strict();
const food = z.object({ name: z.string().min(1), servingLabel: z.string().min(1), servingsPerPack: z.number().int().min(1).max(12), servingsEaten: z.number().min(0).max(12), perServing: nutrients }).strict();
const facts = z.object({ perServingComparison: z.enum(["First food", "Second food", "Same amount"]), packTotals: z.array(nutrients).length(2), eatenTotals: z.array(nutrients).length(2), difference: nutrients }).strict();
export const labelStateSchema = z.object({ title: z.string(), foods: z.array(food).length(2), nutrient: z.enum(["sugar", "fiber", "protein", "sodium"]), derived: facts }).strict().superRefine((s,ctx) => { if (s.foods.some(f => f.servingsEaten > f.servingsPerPack)) ctx.addIssue({ code: "custom", message: "Eaten servings exceed package" }); });
export type LabelState = z.infer<typeof labelStateSchema>;
export const LABEL_FOCUSES = ["per-serving", "pack-total", "eaten-total"] as const;
export const LABEL_SCENARIOS = ["snack-labels", "picnic-labels", "pantry-labels"] as const;
export function deriveLabel(s: Omit<LabelState, "derived">): LabelState["derived"] {
  const scale = (f: z.infer<typeof food>, n: number) => ({ sugar: f.perServing.sugar * n, fiber: f.perServing.fiber * n, protein: f.perServing.protein * n, sodium: f.perServing.sodium * n });
  const a = s.foods[0]!, b = s.foods[1]!;
  return { perServingComparison: a.perServing[s.nutrient] === b.perServing[s.nutrient] ? "Same amount" : a.perServing[s.nutrient] > b.perServing[s.nutrient] ? "First food" : "Second food", packTotals: s.foods.map(f => scale(f, f.servingsPerPack)), eatenTotals: s.foods.map(f => scale(f, f.servingsEaten)), difference: { sugar: Math.abs(a.perServing.sugar-b.perServing.sugar), fiber: Math.abs(a.perServing.fiber-b.perServing.fiber), protein: Math.abs(a.perServing.protein-b.perServing.protein), sodium: Math.abs(a.perServing.sodium-b.perServing.sodium) } };
}
export function labelAnswer(s: LabelState, ask: string): string {
  const d = deriveLabel(s);
  if (ask === "per-serving") return d.perServingComparison === "Same amount" ? "Same amount" : s.foods[d.perServingComparison === "First food" ? 0 : 1]!.name;
  if (ask !== "pack-total" && ask !== "eaten-total") throw new Error("Unsupported label question");
  return `${(ask === "pack-total" ? d.packTotals : d.eatenTotals)[0]![s.nutrient]} ${s.nutrient === "sodium" ? "mg" : "g"}`;
}
export const labelClaim = (s: LabelState, c: { type: string; params: Record<string,string|number> }): boolean => labelAnswer(s,c.type) === c.params.answer;
export const labelModelSchema = vigorModelSchemaForKind("label_compare", { state: labelStateSchema, asks: [...LABEL_FOCUSES], focuses: [...LABEL_FOCUSES], claims: [...LABEL_FOCUSES], derive: deriveLabel, answer: labelAnswer, claim: labelClaim, applyValid: () => true });
export function labelScene(scenario: string, variant: number): LabelState {
  const names = scenario === "snack-labels" ? ["Oat bites", "Seed bites"] : scenario === "picnic-labels" ? ["Bean cups", "Lentil cups"] : ["Rice cups", "Corn cups"];
  const raw = { title: scenario === "snack-labels" ? "Snack labels" : scenario === "picnic-labels" ? "Picnic labels" : "Pantry labels", nutrient: "fiber" as const, foods: names.map((name,i) => ({ name, servingLabel: "One cup", servingsPerPack: i ? 4 : 3, servingsEaten: i ? 1 : 2, perServing: { sugar: 2+i, fiber: i ? 4 : 2 + variant % 3 * 3, protein: 3+i, sodium: 80+i*20 } })) };
  return { ...raw, derived: deriveLabel(raw) };
}
export function labelExplain(s: LabelState, focus: string): string {
  const a = s.foods[0]!, b = s.foods[1]!, d = deriveLabel(s);
  if (focus === "per-serving") return `In these ${s.title.toLowerCase()}, one cup of ${a.name.toLowerCase()} has ${a.perServing.fiber} g of fiber, and one cup of ${b.name.toLowerCase()} has ${b.perServing.fiber} g. ${labelAnswer(s, focus)} has more fiber in the same amount of food.`;
  const servings = focus === "pack-total" ? a.servingsPerPack : a.servingsEaten;
  return `The ${a.name.toLowerCase()} label in these ${s.title.toLowerCase()} says ${a.perServing.fiber} g of fiber in one cup. Count ${servings} cups ${focus === "pack-total" ? "in the whole pack" : "eaten"}: ${a.perServing.fiber} times ${servings} gives ${focus === "pack-total" ? d.packTotals[0]!.fiber : d.eatenTotals[0]!.fiber} g.`;
}
export function generateLabelModel(spec: VigorSpec, id: string, variant = 0) {
  return labelModelSchema.parse(buildVigorModel(spec,id,variant,{ kind: "label_compare", family: "health_nutrition_food", scenarios: LABEL_SCENARIOS, scene: labelScene, wrong: (s, f, label) => f === "per-serving" ? `${s.title}: ${label === "Same amount" ? "Matching cup sizes do not mean matching fiber amounts." : `Choosing ${label.toLowerCase()} overlooks the smaller fiber number on its label.`} The cups show ${s.foods[0]!.perServing.fiber} g and ${s.foods[1]!.perServing.fiber} g of fiber.` : `${s.title}: ${label === `${s.foods[0]!.perServing.fiber} g` ? "That counts just one cup, not all the cups." : "That multiplies by four cups, but the plan uses a different number."} Use ${f === "pack-total" ? s.foods[0]!.servingsPerPack : s.foods[0]!.servingsEaten} cups, each with ${s.foods[0]!.perServing.fiber} g of fiber.`, explain: s => labelExplain(s, spec.focus), why: s => spec.focus === "per-serving" ? `Both serving labels say one cup. Compare ${s.foods[0]!.perServing.fiber} g with ${s.foods[1]!.perServing.fiber} g, not the sizes of their packs.` : `One cup has ${s.foods[0]!.perServing.fiber} g of fiber. Each of the ${spec.focus === "pack-total" ? s.foods[0]!.servingsPerPack : s.foods[0]!.servingsEaten} cups adds that amount again.`, claimPrompt: (s, answer) => spec.focus === "per-serving" ? `Mia says ${answer.toLowerCase()} has more fiber per cup in these ${s.title.toLowerCase()}. Is she right?` : `Mia says ${answer} is the fiber in ${spec.focus === "pack-total" ? "the whole pack" : "the cups eaten"} of ${s.foods[0]!.name.toLowerCase()}. Is she right?`, answer: labelAnswer, derive: deriveLabel, choices: (s,f) => f === "per-serving" ? [...s.foods.map(x => x.name), "Same amount"] : [labelAnswer(s,f), `${s.foods[0]!.perServing.fiber} g`, `${s.foods[0]!.perServing.fiber * 4} g`], prompt: f => f === "per-serving" ? "Which food has more fiber per serving? Compare matching serving labels." : f === "pack-total" ? "How much fiber is in the first food's whole pack?" : "How much fiber is in the servings eaten of the first food?", evidence: s => spec.focus === "per-serving" ? `${s.title}: per cup, the ${s.foods[0]!.name} label shows ${s.foods[0]!.perServing.fiber} g fiber and the ${s.foods[1]!.name} label shows ${s.foods[1]!.perServing.fiber} g. Compare the same amount of food.` : `${s.title}: the ${s.foods[0]!.name} label shows ${s.foods[0]!.perServing.fiber} g fiber per cup. Multiply by ${spec.focus === "pack-total" ? s.foods[0]!.servingsPerPack : s.foods[0]!.servingsEaten} cups ${spec.focus === "pack-total" ? "in the pack" : "eaten"}.`, hint: "Read the serving label first. A pack and a serving are not the same amount." }));
}
