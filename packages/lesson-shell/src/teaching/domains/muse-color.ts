import { z } from "zod";
import { museModelSchemaForKind, type MuseModel, type MuseSpec, type MuseTask } from "./muse-schema.js";
import { museChoicePosition, museCopy } from "./muse-copy.js";
import { MUSE_SCENES } from "./muse-scenes.js";

export const COLOR_WHEEL = ["Red", "Red-orange", "Orange", "Yellow-orange", "Yellow", "Yellow-green", "Green", "Blue-green", "Blue", "Blue-violet", "Violet", "Red-violet"] as const;
const hue = z.enum(COLOR_WHEEL);
const facts = z.object({ mixture: hue, complement: hue, temperature: z.enum(["Warm group", "Cool group"]), values: z.array(z.number().min(0).max(10)), contrast: z.number(), shadow: z.enum(["Left side", "Right side"]), adjustment: z.enum(["Lighter value", "Darker value", "Same value"]) }).strict();
export const colorStateSchema = z.object({ title: z.string().min(1).max(80), wheel: z.array(hue).length(12), first: hue, second: hue, samples: z.array(z.number().min(0).max(10)).length(5).optional(), assignments: z.array(z.object({ part: z.string(), hue }).strict()).length(2).optional(), palette: z.array(hue).min(2).max(3).optional(), comparison: z.object({ first: hue, second: hue, backgroundA: hue, backgroundB: hue }).strict().optional(), baseValue: z.number().int().min(1).max(9), addition: z.enum(["white", "black", "none"]), light: z.enum(["left", "right"]), steps: z.number().int().min(2).max(7), derived: facts }).strict().superRefine((s, ctx) => {
  if (s.wheel.some((h, i) => h !== COLOR_WHEEL[i])) ctx.addIssue({ code: "custom", message: "Wheel must preserve hue order" });
});
export type ColorState = z.infer<typeof colorStateSchema>;
export const COLOR_FOCUSES = ["mix", "intermediate_mix", "wheel_order", "complement", "analogous", "palette_plan", "tint", "shade", "value_scale", "value_sort", "color_choice", "monochrome", "temperature", "color_mood", "contrast", "shadow", "simultaneous_contrast"] as const;
export const COLOR_SCENARIOS = [...MUSE_SCENES, "paint-swatches", "paper-lantern", "painted-pot"] as const;
const analogous = (palette: readonly string[] = []) => {
  const indices = new Set(palette.map(h => COLOR_WHEEL.indexOf(h as typeof COLOR_WHEEL[number])));
  return palette.length === 3 && indices.size === 3 && [...indices].some(start => [0, 1, 2].every(offset => indices.has((start + offset) % 12)));
};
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
    case "mix": case "intermediate_mix": return d.mixture;
    case "color_choice": { const parts = s.assignments?.filter(p => p.hue === s.first); if (parts?.length !== 1) throw new Error("Color question needs one matching part"); return parts[0]!.part; }
    case "value_sort": return s.baseValue < 5 ? "Dark value group" : "Light value group";
    case "wheel_order": return COLOR_WHEEL[(COLOR_WHEEL.indexOf(s.first) + 2) % 12]!;
    case "analogous": return analogous(s.palette) ? "Three neighboring hues" : "Hues separated on the wheel";
    case "palette_plan": {
      if (!s.palette?.length) throw new Error("Palette plan needs proposed hues");
      if (new Set(s.palette).size === 1) return "A single-hue palette";
      if (s.palette.length === 2 && (COLOR_WHEEL.indexOf(s.palette[1]!) - COLOR_WHEEL.indexOf(s.palette[0]!) + 12) % 12 === 6) return "Complementary palette";
      if (analogous(s.palette)) return "Analogous palette";
      throw new Error("Palette does not establish a supported scheme");
    }
    case "value_scale": {
      if (!s.samples?.length) throw new Error("Value scale needs patches");
      if (s.samples.every((v, i) => i === 0 || v > s.samples![i - 1]!)) return "Values rise toward light";
      if (s.samples.every((v, i) => i === 0 || v < s.samples![i - 1]!)) return "Values fall toward dark";
      if (new Set(s.samples).size === 1) return "All patches have one value";
      throw new Error("Value patches do not form an ordered scale");
    }
    case "monochrome": {
      if (new Set(s.palette).size === 1 && new Set(s.samples).size < 2) throw new Error("Monochromatic study needs value variation");
      return new Set(s.palette).size === 1 ? "One hue with changing values" : "More than one hue";
    }
    case "color_mood": return d.temperature === "Warm group" ? "A warm palette" : "A cool palette";
    case "simultaneous_contrast": return s.comparison!.first === s.comparison!.second ? "Same paint, different surroundings" : "Different paints and surroundings";
    case "complement": return d.complement;
    case "tint": case "shade": return d.adjustment;
    case "temperature": return d.temperature;
    case "contrast": return d.contrast >= 5 ? "Strong value difference" : d.contrast > 0 ? "Small value difference" : "No value difference";
    case "shadow": return d.shadow;
    default: throw new Error("Unknown color question");
  }
}
export const colorClaim = (s: ColorState, c: { type: string; params: Record<string, string | number> }): boolean => colorAnswer(s, c.type) === c.params.answer;
export const colorModelSchema = museModelSchemaForKind("color_lab", { state: colorStateSchema, asks: [...COLOR_FOCUSES], focuses: [...COLOR_FOCUSES], claims: [...COLOR_FOCUSES], derive: deriveColor, answer: colorAnswer, claim: colorClaim, createValid: (s, focus) => colorStateSchema.safeParse(s).success && (focus !== "value_scale" || colorAnswer(s, focus) !== "All patches have one value") && (focus !== "palette_plan" || Boolean(colorAnswer(s, focus))) && (focus !== "analogous" || analogous(s.palette)) && (focus !== "simultaneous_contrast" || s.comparison?.first === s.comparison?.second) && (focus !== "tint" || s.addition === "white") && (focus !== "shade" || s.addition === "black") && (focus !== "monochrome" || new Set(s.palette).size === 1) });
export { generateColorModel } from "./muse-color-lessons.js";
