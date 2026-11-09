import { z } from "zod";
import { museModelSchemaForKind, type MuseModel, type MuseSpec, type MuseTask } from "./muse-schema.js";
import { museChoicePosition, museCopy } from "./muse-copy.js";

export const COLOR_WHEEL = ["Red", "Red-orange", "Orange", "Yellow-orange", "Yellow", "Yellow-green", "Green", "Blue-green", "Blue", "Blue-violet", "Violet", "Red-violet"] as const;
const hue = z.enum(COLOR_WHEEL);
const facts = z.object({ mixture: hue, complement: hue, temperature: z.enum(["Warm group", "Cool group"]), values: z.array(z.number().min(0).max(10)), contrast: z.number(), shadow: z.enum(["Left side", "Right side"]), adjustment: z.enum(["Lighter value", "Darker value", "Same value"]) }).strict();
export const colorStateSchema = z.object({ title: z.string().min(1).max(80), wheel: z.array(hue).length(12), first: hue, second: hue, baseValue: z.number().int().min(1).max(9), addition: z.enum(["white", "black", "none"]), light: z.enum(["left", "right"]), steps: z.number().int().min(2).max(5), derived: facts }).strict().superRefine((s, ctx) => {
  if (s.wheel.some((h, i) => h !== COLOR_WHEEL[i])) ctx.addIssue({ code: "custom", message: "Wheel must preserve hue order" });
});
export type ColorState = z.infer<typeof colorStateSchema>;
export const COLOR_FOCUSES = ["mix", "complement", "tint", "shade", "temperature", "contrast", "shadow"] as const;
export const COLOR_SCENARIOS = ["paint-swatches", "paper-lantern", "painted-pot"] as const;
export function deriveColor(s: Omit<ColorState, "derived"> | ColorState): ColorState["derived"] {
  const a = COLOR_WHEEL.indexOf(s.first), b = COLOR_WHEEL.indexOf(s.second);
  let distance = (b - a + 12) % 12; if (distance > 6) distance -= 12;
  const mixture = COLOR_WHEEL[((a + Math.round(distance / 2)) % 12 + 12) % 12]!;
  const direction = s.addition === "white" ? 1 : s.addition === "black" ? -1 : 0;
  const values = Array.from({ length: s.steps }, (_, i) => Math.round((s.baseValue + direction * (direction > 0 ? 10 - s.baseValue : s.baseValue) * i / (s.steps - 1)) * 10) / 10);
  return { mixture, complement: COLOR_WHEEL[(a + 6) % 12]!, temperature: a <= 5 || a === 11 ? "Warm group" : "Cool group", values, contrast: Math.max(...values) - Math.min(...values), shadow: s.light === "left" ? "Right side" : "Left side", adjustment: direction > 0 ? "Lighter value" : direction < 0 ? "Darker value" : "Same value" };
}
export function colorAnswer(s: ColorState, focus: string): string {
  const d = deriveColor(s);
  switch (focus) {
    case "mix": return d.mixture;
    case "complement": return d.complement;
    case "tint": case "shade": return d.adjustment;
    case "temperature": return d.temperature;
    case "contrast": return d.contrast >= 5 ? "Strong value difference" : d.contrast > 0 ? "Small value difference" : "No value difference";
    case "shadow": return d.shadow;
    default: throw new Error("Unknown color question");
  }
}
export const colorClaim = (s: ColorState, c: { type: string; params: Record<string, string | number> }): boolean => colorAnswer(s, c.type) === c.params.answer;
export const colorModelSchema = museModelSchemaForKind("color_lab", { state: colorStateSchema, asks: [...COLOR_FOCUSES], focuses: [...COLOR_FOCUSES], claims: [...COLOR_FOCUSES], derive: deriveColor, answer: colorAnswer, claim: colorClaim, createValid: (s, focus) => colorStateSchema.safeParse(s).success && (focus !== "tint" || s.addition === "white") && (focus !== "shade" || s.addition === "black") });
function scene(scenario: string, variant: number, focus: string): ColorState {
  const raw = { title: scenario === "paper-lantern" ? "Paper lantern study" : scenario === "painted-pot" ? "Painted pot study" : "Paint swatch study", wheel: [...COLOR_WHEEL], first: variant % 2 ? "Blue" : "Red", second: "Yellow", baseValue: variant % 2 ? 8 : 3, addition: variant % 2 ? "black" : "white", light: variant % 2 ? "right" : "left", steps: 4 } as Omit<ColorState, "derived">;
  if (focus === "shade") raw.addition = variant % 2 ? "white" : "black";
  if (focus === "contrast") { raw.addition = "white"; raw.baseValue = variant % 2 ? 8 : 3; }
  raw.steps = scenario === "paper-lantern" ? 3 : scenario === "painted-pot" ? 5 : 4;
  return { ...raw, derived: deriveColor(raw) };
}
const questions: Record<typeof COLOR_FOCUSES[number], string> = {
  mix: "In this simplified red-yellow-blue paint wheel, what hue lies halfway between these two labeled parent colors?",
  complement: "Which hue sits directly opposite the first color on this wheel?",
  tint: "What happens to the value when the labeled addition is mixed into this color?",
  shade: "Compare the starting swatch with the addition shown. How does the value change?",
  temperature: "Which temperature family contains the first color on this wheel?",
  contrast: "The starting value moves toward white at ten or black at zero. How large is the gap? Use five as the boundary between small and strong.",
  shadow: "Light shines from the labeled side. On which side of the pot does its cast shadow fall?",
};
function choicesFor(s: ColorState, focus: string): string[] {
  if (focus === "mix") return [colorAnswer(s, focus), s.first, s.second];
  if (focus === "complement") return [colorAnswer(s, focus), s.first, COLOR_WHEEL[(COLOR_WHEEL.indexOf(s.first) + 1) % 12]!];
  if (["tint", "shade"].includes(focus)) return ["Lighter value", "Darker value", "Same value"];
  if (focus === "temperature") return ["Warm group", "Cool group", "Neither group"];
  if (focus === "contrast") return ["Strong value difference", "Small value difference", "No value difference"];
  return ["Left side", "Right side", "Both sides equally"];
}
export function generateColorModel(spec: MuseSpec, segment: string, variant = 0): MuseModel<ColorState> {
  if (!COLOR_FOCUSES.includes(spec.focus as typeof COLOR_FOCUSES[number]) || !COLOR_SCENARIOS.includes(spec.scenario as typeof COLOR_SCENARIOS[number])) throw new Error("Unsupported color spec");
  const focus = spec.focus as typeof COLOR_FOCUSES[number], copy = (s: string) => museCopy(s, spec.gradeBand);
  const a = scene(spec.scenario, variant, focus), b = scene(COLOR_SCENARIOS[(COLOR_SCENARIOS.indexOf(spec.scenario as typeof COLOR_SCENARIOS[number]) + 1) % 3]!, variant + 1, focus);
  const evidence = (s: ColorState) => focus === "shadow" ? `the light comes from the ${s.light}; the pot blocks it on the opposite side` : focus === "mix" ? `the parent swatches are ${s.first} and ${s.second}; the new hue sits between them` : focus === "complement" ? `the first swatch is ${s.first}; its complement is six steps around the twelve-part wheel` : focus === "temperature" ? `the first swatch is ${s.first}; this wheel groups red through yellow with warmth and blue with coolness` : `the starting value is ${s.baseValue} and the addition is ${s.addition}, moving value toward ${s.addition === "white" ? "ten" : "zero"}`;
  const task = (state: ColorState, id: string): MuseTask<ColorState> => {
    const answer = colorAnswer(state, focus), correct = museChoicePosition(segment, id);
    const choices = choicesFor(state, focus).filter(c => c !== answer).map((label, i) => ({ label, misconception: i ? "ignore_changed_variable" : "confuse_input_with_result", feedback: copy(`In this ${state.title.toLowerCase()}, ${evidence(state)}. This rules out “${label}”.`) }));
    choices.splice(correct, 0, { label: answer } as typeof choices[number]);
    const hints = {
      mix: ["Read the two parent swatch names.", "Find both parents on the wheel.", "Follow the shorter arc between them and find its middle."],
      complement: ["Find the first swatch on the wheel.", "An opposite hue is across the center, not beside its neighbor.", "Count six positions around the twelve-part wheel."],
      tint: ["Read the addition label.", "White moves a value toward ten; black moves it toward zero.", "Compare the starting number with the endpoint, not with a favorite hue."],
      shade: ["Read the addition label.", "Black moves a value toward zero; white moves it toward ten.", "Ask whether that endpoint is brighter or darker than the start."],
      temperature: ["Read the first swatch name.", "Find it on the wheel, not just in the picture.", "This model places red through yellow with warmth, and blue with coolness."],
      contrast: ["Find the starting number and read the addition.", "White ends at ten; black ends at zero in this model.", "Subtract the smaller endpoint from the larger. Compare the gap with five."],
      shadow: ["Follow the arrow toward the pot.", "The pot blocks the light from continuing straight through it.", "Look beyond the pot, away from the light source."],
    }[focus];
    return { id, prompt: copy(questions[focus]), state, ask: focus, choices, correct, hints: hints.map(copy), right: copy(`Here ${evidence(state)}, so the result is ${answer}. This is a model relationship, not a judgment of taste.`) };
  };
  const start = { ...a };
  if (focus === "mix") start.second = a.first;
  else if (focus === "complement" || focus === "temperature") start.first = a.first === "Red" ? "Blue" : "Red";
  else if (focus === "shadow") start.light = a.light === "left" ? "right" : "left";
  else start.addition = "none";
  start.derived = deriveColor(start);
  const claim = { type: focus, params: { answer: colorAnswer(b, focus) } };
  const createStates = [a, b].map(state => { const next = { ...state, addition: focus === "tint" ? "white" as const : focus === "shade" ? "black" as const : state.addition }; return { ...next, derived: deriveColor(next) }; });
  return colorModelSchema.parse({ kind: "color_lab", family: "art_color_value_light", focus, construct: copy("Change one color or light variable, then compare."),
    beats: [{ id: "start", state: start, caption: copy(`Start with ${start.first}. The numbers label value from dark zero to light ten, not paint amounts.`) }, { id: "change", state: a, caption: copy(`Now ${evidence(a)}. The result is ${colorAnswer(a, focus)}.`), why: copy("Changing one thing lets us explain the difference. Screen swatches only model relationships; real pigments can mix differently.") }], guided: task(a, "guided"),
    misconception: { id: "claim", prompt: copy(`Someone predicts “${claim.params.answer}” for these inputs. Does this model support that prediction?`), state: a, claim, claimHolds: colorClaim(a, claim), feedbackYes: copy(`Check these inputs: ${evidence(a)}. They give ${colorAnswer(a, focus)}, not the result of a different mixture.`), feedbackNo: copy(`Follow these inputs: ${evidence(a)}. This model gives ${colorAnswer(a, focus)}.`), reteach: [{ id: "reset", state: start, caption: copy("Return to the starting color. Read its label and value.") }, { id: "retry", state: a, caption: copy(`Make the shown change again: ${evidence(a)}. Compare the result: ${colorAnswer(a, focus)}.`), why: copy("The labeled inputs determine this result. A different set of inputs can give a different result.") }], fresh: task(b, "fresh") },
    create: { prompt: copy("Make a color study of your own. Pick a starting plan and say what you would change next. Both plans can work."), options: createStates.map((state, i) => ({ id: i ? "second" : "first", label: copy(`Start from the ${state.first.toLowerCase()} color study`), state })), reflectionStems: [copy("I chose this starting color because…"), copy("I would change just… to explore…")] }, themes: [{ variant: "plain", label: "Color study", nouns: {} }],
  });
}
