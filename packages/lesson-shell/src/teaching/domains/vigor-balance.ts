import { z } from "zod";
import { vigorEqual, vigorModelSchemaForKind, type VigorSpec } from "./vigor-schema.js";
import { buildVigorStoryboard } from "./vigor-storyboard.js";

export const BALANCE_FOCUSES = ["most_stable", "tip_reason", "steadier_change"] as const;
export const BALANCE_SCENARIOS = ["steady-stop", "weight-shift", "landing-diagram", "base-diagram"] as const;
export const BALANCE_CONTACTS = ["left foot", "right foot", "left hand", "right hand", "left knee", "right knee", "seat", "wheelchair-seat"] as const;
const position = z.object({ id: z.string().min(1), shape: z.string().min(1).max(60), basePoints: z.array(z.enum(BALANCE_CONTACTS)).min(1).max(8), baseWidth: z.enum(["narrow", "medium", "wide"]), centerHeight: z.enum(["low", "middle", "high"]), centerOverBase: z.boolean() }).strict();
export type BalancePosition = z.infer<typeof position>;
const facts = z.object({ positions: z.array(z.object({ id: z.string(), contactCount: z.number().int(), supportIndex: z.number().int(), rank: z.number().int() }).strict()), mostStable: z.string(), leastStable: z.string(), tipReason: z.string(), steadierChange: z.string() }).strict();
const rawState = z.object({ title: z.string().min(1).max(80), positions: z.array(position).length(3), target: z.string(), changes: z.array(z.object({ id: z.string(), label: z.string().min(1).max(80), position }).strict()).length(3), derived: facts }).strict();
export type BalanceState = z.infer<typeof rawState>;
export function balanceSupportIndex(p: BalancePosition): number {
  return (p.centerOverBase ? 1000 : 0) + ({ narrow: 0, medium: 100, wide: 200 }[p.baseWidth]) + ({ low: 40, middle: 20, high: 0 }[p.centerHeight]) + p.basePoints.length;
}
export function deriveBalance(s: Omit<BalanceState, "derived">): BalanceState["derived"] {
  const target = s.positions.find(p => p.id === s.target);
  if (!target) throw new Error("Target position is missing");
  const ordered = [...s.positions].sort((a, b) => balanceSupportIndex(b) - balanceSupportIndex(a));
  if (new Set(ordered.map(balanceSupportIndex)).size !== ordered.length) throw new Error("Compared positions must have distinct stability ranks");
  const changes = [...s.changes].sort((a, b) => balanceSupportIndex(b.position) - balanceSupportIndex(a.position));
  if (balanceSupportIndex(changes[0]!.position) <= balanceSupportIndex(target) || balanceSupportIndex(changes[0]!.position) === balanceSupportIndex(changes[1]!.position)) throw new Error("A unique improving change is required");
  const tipReason = !target.centerOverBase ? "Its center is outside its base" : target.baseWidth === "narrow" ? "Its base is narrow" : target.centerHeight === "high" ? "Its center is high" : "No limiting base or center feature is shown";
  return { positions: s.positions.map(p => ({ id: p.id, contactCount: p.basePoints.length, supportIndex: balanceSupportIndex(p), rank: ordered.indexOf(p) + 1 })), mostStable: ordered[0]!.id, leastStable: ordered.at(-1)!.id, tipReason, steadierChange: changes[0]!.id };
}
export const balanceStateSchema = rawState.superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(s.positions.map(p => p.id)).size !== 3 || new Set(s.positions.map(p => p.shape)).size !== 3 || new Set(s.changes.map(c => c.id)).size !== 3 || new Set(s.changes.map(c => c.label)).size !== 3) issue("Compared positions and changes must differ");
  for (const p of [...s.positions, ...s.changes.map(c => c.position)]) if (new Set(p.basePoints).size !== p.basePoints.length) issue("Contact supports must be unique");
  try { if (!vigorEqual(s.derived, deriveBalance(s))) issue("Derived stability must match engine"); } catch { issue("Invalid stability comparison"); }
});
export function balanceAnswer(s: BalanceState, focus: string): string {
  const d = deriveBalance(s);
  if (focus === "most_stable") return s.positions.find(p => p.id === d.mostStable)!.shape;
  if (focus === "tip_reason") return d.tipReason;
  if (focus === "steadier_change") return s.changes.find(c => c.id === d.steadierChange)!.label;
  throw new Error("Unknown balance question");
}
export const balanceClaim = (s: BalanceState, c: { type: string; params: Record<string, string | number> }) => {
  if (Object.keys(c.params).join() !== "answer") throw new Error("Invalid claim parameters");
  return balanceAnswer(s, c.type) === c.params.answer;
};
export const balanceModelSchema = vigorModelSchemaForKind("balance_base", { state: balanceStateSchema, asks: [...BALANCE_FOCUSES], focuses: [...BALANCE_FOCUSES], claims: [...BALANCE_FOCUSES], derive: deriveBalance, answer: balanceAnswer, claim: balanceClaim, applyValid: s => s.positions.some(p => p.centerOverBase) });
export function balanceScene(scenario: string, variant: number): BalanceState {
  if (!BALANCE_SCENARIOS.includes(scenario as typeof BALANCE_SCENARIOS[number])) throw new Error("Unknown balance scenario");
  const i = ((variant % 3) + 3) % 3;
  const target: BalancePosition = { id: "target", shape: ["Leaning shape", "Narrow standing shape", "High-center shape"][i]!, basePoints: i === 2 ? ["left foot", "right foot"] : ["left foot"], baseWidth: i === 2 ? "medium" : "narrow", centerHeight: "high", centerOverBase: i !== 0 };
  const best: BalancePosition = i === 0 ? { id: "supported", shape: "Wide seated shape", basePoints: ["seat", "left foot", "right foot"], baseWidth: "wide", centerHeight: "low", centerOverBase: true } : i === 1 ? { id: "supported", shape: "Supported wheelchair shape", basePoints: ["wheelchair-seat"], baseWidth: "wide", centerHeight: "low", centerOverBase: true } : { id: "supported", shape: "Low broad shape", basePoints: ["left knee", "right knee", "left hand", "right hand"], baseWidth: "wide", centerHeight: "low", centerOverBase: true };
  const middle: BalancePosition = { id: "middle", shape: "Middle-height two-foot shape", basePoints: ["left foot", "right foot"], baseWidth: "medium", centerHeight: "middle", centerOverBase: true };
  const changes = i === 0 ? [{ id: "center", label: "Bring the center back over the base", position: { ...target, centerOverBase: true } }, { id: "higher", label: "Keep the center outside and try to hold still", position: { ...target } }, { id: "strength", label: "Keep the same base and rely on strength", position: { ...target } }] : i === 1 ? [{ id: "widen", label: "Widen the base while keeping the center over it", position: { ...target, baseWidth: "wide" as const } }, { id: "one", label: "Keep one contact and try to hold still", position: { ...target } }, { id: "strength", label: "Keep the same base and rely on strength", position: { ...target } }] : [{ id: "lower", label: "Lower the center while keeping it over the base", position: { ...target, centerHeight: "low" as const } }, { id: "narrow", label: "Narrow the base without lowering the center", position: { ...target, baseWidth: "narrow" as const } }, { id: "strength", label: "Keep the same base and rely on strength", position: { ...target } }];
  const raw = { title: ({ "steady-stop": "Steady-stop diagrams", "weight-shift": "Weight-shift diagrams", "landing-diagram": "Safe-stop landing diagrams", "base-diagram": "Base and center diagrams" } as Record<string, string>)[scenario]!, positions: [target, middle, best], target: target.id, changes };
  return { ...raw, derived: deriveBalance(raw) };
}
export function balanceChoices(s: BalanceState, focus: string) {
  const d = deriveBalance(s), answer = balanceAnswer(s, focus), target = s.positions.find(p => p.id === s.target)!;
  const wrong = focus === "most_stable" ? s.positions.filter(p => p.id !== d.mostStable).map(p => ({ label: p.shape, misconception: p.id === s.target ? "height_means_stability" : "strength_only", feedback: `${s.title}: ${p.id === s.target ? !p.centerOverBase ? "The leaning center is outside the base. Trying to hold still cannot put it back over its support." : p.baseWidth === "narrow" ? "One contact with a narrow base and high center is not steadier just because someone holds still." : "Raising the center does not make this shape steadier; the broad, low shape is better supported." : "Two feet give contact supports, but this medium-width, middle-height shape is less supported than the wide, low shape. Strength alone does not change that geometry."}` })) : focus === "tip_reason" ? [{ label: "It needs more strength, not a different base", misconception: "strength_only", feedback: `${s.title}: Strength alone cannot change where the center sits. In ${target.shape}, ${d.tipReason.toLowerCase()}; check that diagram feature instead.` }, { label: "One contact is steadier if the person holds still", misconception: "one_point_is_steadier", feedback: `${s.title}: Holding still does not add supports or lower the center. In ${target.shape}, ${d.tipReason.toLowerCase()}; the drawn base and center still matter.` }] : s.changes.filter(c => c.id !== d.steadierChange).map(c => ({ label: c.label, misconception: c.id === "strength" ? "strength_only" : "ignore_base_and_center", feedback: `${s.title}: “${c.label}” ${c.id === "strength" ? "does not change any base or center feature" : "does not fix the target's limiting base or center feature"}. The useful change is to ${answer[0]!.toLowerCase() + answer.slice(1)}.` }));
  return [{ label: answer }, ...wrong];
}
export function generateBalanceModel(spec: VigorSpec, segment: string, variant = 0) {
  if (!BALANCE_FOCUSES.includes(spec.focus as typeof BALANCE_FOCUSES[number])) throw new Error("Unknown balance focus");
  return balanceModelSchema.parse(buildVigorStoryboard(spec, segment, variant, {
    kind: "balance_base", family: "pe_stability_balance", construct: "Compare support bases and centers in simplified diagrams, not people's strength or physical performance.", scene: balanceScene, answer: balanceAnswer, choices: balanceChoices,
    prompt: (s, f) => f === "most_stable" ? "Which of the three diagram positions is most stable in this simplified model?" : f === "tip_reason" ? `Which feature makes ${s.positions.find(p => p.id === s.target)!.shape.toLowerCase()} easier to tip?` : `Which change would make ${s.positions.find(p => p.id === s.target)!.shape.toLowerCase()} steadier in the diagram?`,
    hints: (s, f) => [`On ${s.title}, mark where each shape touches its support.`, f === "most_stable" ? "Compare the drawn widths and heights, not how strong a person might be." : `Look at the base and center of ${s.positions.find(p => p.id === s.target)!.shape.toLowerCase()}.`, "Check whether the center is over the base, then compare width, height, and contact supports."],
    explain: s => `On ${s.title.toLowerCase()}, ${s.positions.find(p => p.id === deriveBalance(s).mostStable)!.shape.toLowerCase()} is the steadiest. This model compares center-over-base, then width, height, and contact supports; it is not a real-world safety guarantee.`,
    why: s => `In ${s.positions.find(p => p.id === s.target)!.shape}, ${deriveBalance(s).tipReason.toLowerCase()}. The diagram's support base and center matter even if the person tries hard to hold still.`,
    apply: "Describe a change to a drawn shape or watch a worked comparison. Seated and supported wheelchair diagrams are available. You never need to stand, tip, land, or change your wheelchair setup.", knowledge: "These questions check contact supports, base width, center position, and relative diagram stability.", safety: "Use clear space and stop if dizzy or uncomfortable. These diagrams are not instructions to attempt balances or landings; real practice needs suitable support and responsible adult guidance.",
  }));
}
