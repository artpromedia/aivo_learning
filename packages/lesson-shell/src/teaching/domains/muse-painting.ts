import { z } from "zod";
import { hueWord } from "./muse-language.js";
import type { MuseSpec } from "./muse-schema.js";
import { MUSE_SCENES } from "./muse-scenes.js";
import { box, line, oval, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopMark, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const PAINT_FOCUSES = ["cross_media_harmony", "optical_mixing", "process_recovery", "controlled_trial", "colored_illumination", "proof_trial", "wax_resist", "technique_trial", "saturation_mixing", "target_mixture", "watercolor_effects", "observed_neutrals", "hue_value_family", "acrylic_stages", "restricted_gamut", "temperature_modeling", "medium_choice", "sampled_palette", "palette_recipes", "studio_safety", "tonal_translation", "brush_clean", "tool_exploration"] as const;
const rgbSchema = z.tuple([z.number().min(0).max(255), z.number().min(0).max(255), z.number().min(0).max(255)]);
type RGB = z.infer<typeof rgbSchema>;
const sampleSchema = z.object({ name: z.string(), rgb: rgbSchema, hue: z.number().min(0).max(360), value: z.number().min(0).max(10), saturation: z.number().min(0).max(1), area: z.number().min(1).max(100), recipe: z.string() }).strict();
const trialSchema = z.object({ medium: z.string(), alpha: z.number().min(0).max(1), wet: z.boolean(), load: z.number().min(0).max(1) }).strict();
const layerSchema = z.object({ x: z.number().int().min(0).max(11), y: z.number().int().min(0).max(7), w: z.number().int().min(1).max(12), h: z.number().int().min(1).max(8), rgb: rgbSchema, alpha: z.number().min(0).max(1), wet: z.boolean(), broken: z.boolean() }).strict();
const dataSchema = z.object({
  focus: z.enum(PAINT_FOCUSES), subject: z.string(), first: rgbSchema, second: rgbSchema,
  layers: z.array(layerSchema).length(4), trials: z.array(trialSchema).length(3), samples: z.array(sampleSchema).min(3).max(12),
  target: rgbSchema, references: z.array(rgbSchema).length(3), wax: z.boolean(), clean: z.boolean(), separate: z.boolean(), extraPigment: z.boolean(),
  harmonyA: z.array(z.number()).length(3), harmonyB: z.array(z.number()).length(3),
  valuesA: z.array(z.number().min(0).max(10)).length(3), valuesB: z.array(z.number().min(0).max(10)).length(3),
  light: z.enum(["left", "right"]), lamp: rgbSchema, candidates: z.array(z.array(rgbSchema).length(3)).length(3),
  completed: z.number().int().min(0).max(4), coolSide: z.enum(["left", "right"]),
}).strict().superRefine((d, ctx) => {
  for (const sample of d.samples) { const actual = paintMetrics(sample.rgb); if (sample.hue !== actual.hue || sample.value !== actual.value || sample.saturation !== actual.saturation) ctx.addIssue({ code: "custom", message: "Swatch measurements must match RGB" }); }
});
type Data = z.infer<typeof dataSchema>;
export const mixPaintRGB = (a: RGB, b: RGB, amount: number): RGB => a.map((v, i) => Math.round(v * (1 - amount) + b[i]! * amount)) as RGB;
const css = (c: RGB) => "rgb(" + c.join(",") + ")";
const distance = (a: RGB, b: RGB) => Math.hypot(...a.map((v, i) => v - b[i]!));
const saturation = (c: RGB) => (Math.max(...c) - Math.min(...c)) / Math.max(1, Math.max(...c));
const rank = (values: number[]) => values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!).join(",");
const relation = (a: number[], b: number[]) => a.slice(1).every((v, i) => Math.abs((v - a[0]!) - (b[i + 1]! - b[0]!)) < .01);
const stationSteps = ["Check material and station instructions", "Protect the work area", "Wipe and rinse tools as instructed", "Store and dispose as the station requires", "Wash hands"];
const factsSchema = z.object({ leastSaturated: z.string(), closest: z.string(), darkest: z.string(), dominant: z.string(), hueRelation: z.boolean(), valueOrder: z.boolean(), changedFactors: z.number(), trialAccepted: z.boolean(), nextStep: z.string(), illuminatedStudy: z.string() }).strict();
export function derivePaint(d: Data) {
  const expected = [1, .65, .3].map(v => d.lamp.map(c => Math.round(c * .7 * v)) as RGB);
  const best = d.candidates.map((c, i) => ({ i, error: c.reduce((sum, rgb, j) => sum + distance(rgb, expected[j]!), 0) })).sort((a, b) => a.error - b.error)[0]!.i;
  return { leastSaturated: [...d.samples].sort((a, b) => saturation(a.rgb) - saturation(b.rgb))[0]!.name,
    closest: [...d.samples].sort((a, b) => distance(a.rgb, d.target) - distance(b.rgb, d.target))[0]!.name,
    darkest: [...d.samples].sort((a, b) => a.value - b.value)[0]!.name,
    dominant: [...d.samples].sort((a, b) => b.area - a.area)[0]!.name,
    hueRelation: relation(d.harmonyA, d.harmonyB), valueOrder: rank(d.valuesA) === rank(d.valuesB),
    changedFactors: Number(new Set(d.trials.map(t => t.medium)).size > 1) + Number(new Set(d.trials.map(t => t.alpha)).size > 1) + Number(new Set(d.trials.map(t => t.wet)).size > 1) + Number(new Set(d.trials.map(t => t.load)).size > 1),
    trialAccepted: d.trials[0]!.alpha <= .5 && !d.trials[0]!.wet,
    nextStep: stationSteps[d.completed]!, illuminatedStudy: "Study " + (best + 1) };
}
type State = WorkshopState<Data, ReturnType<typeof derivePaint>>;
export function paintAnswer(d: Data, focus: string): string {
  if (focus !== d.focus) throw new Error("Painting focus mismatch");
  const f = derivePaint(d), t = d.trials[0]!;
  switch (focus) {
    case "saturation_mixing": return f.leastSaturated;
    case "target_mixture": case "observed_neutrals": return f.closest;
    case "hue_value_family": case "palette_recipes": return f.darkest;
    case "sampled_palette": return f.dominant;
    case "cross_media_harmony": return f.hueRelation && f.valueOrder ? "Hue gaps and value order" : f.valueOrder ? "Only value order" : "Neither recorded relation";
    case "optical_mixing": return d.separate ? "Parent marks stay separate" : "Paint mixed before placement";
    case "controlled_trial": return f.changedFactors === 0 ? "Nothing changes" : f.changedFactors === 1 ? "One factor changes" : "More than one factor changes";
    case "process_recovery": return d.trials[1]!.wet !== t.wet ? "Paper moisture changed" : "Paint opacity changed";
    case "proof_trial": case "technique_trial": return f.trialAccepted ? "Use the tested transparent setting" : "Revise the trial before final work";
    case "wax_resist": return d.wax ? "Wax keeps its mark" : "Wash reaches the paper";
    case "watercolor_effects": return t.wet ? "Wet-on-wet spreading" : t.load < .4 ? "Broken dry-brush marks" : "Graded wash";
    case "acrylic_stages": return d.layers[3]!.alpha < 1 || d.layers[3]!.broken ? "Earlier forms remain visible" : "Earlier forms are covered";
    case "restricted_gamut": return d.extraPigment ? "An extra pigment was used" : "Within the recorded palette";
    case "temperature_modeling": return d.coolSide === "left" ? "Left plane" : "Right plane";
    case "medium_choice": case "tool_exploration": return "Trial " + (d.trials.map((t, i) => ({ i, alpha: t.alpha })).sort((a, b) => a.alpha - b.alpha)[0]!.i + 1);
    case "studio_safety": return f.nextStep;
    case "tonal_translation": return f.valueOrder ? "All regions keep their order" : "Some regions exchange order";
    case "brush_clean": return d.clean ? "Recorded new paint stays separate" : "Old paint enters the new mark";
    case "colored_illumination": return f.illuminatedStudy;
    default: throw new Error("Unknown painting question");
  }
}
function pigmentStrip(d: Data, stage: number): WorkshopMark[] {
  const cells: WorkshopMark[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
    let rgb: RGB = y === 4 && x > 1 && x < 10 ? [35, 35, 35] : [250, 250, 250];
    if (d.focus === "wax_resist" && d.wax && x === 5) rgb = [245, 215, 80];
    for (const layer of d.layers.slice(0, stage)) {
      const inside = x >= layer.x && x < layer.x + layer.w && y >= layer.y && y < layer.y + layer.h;
      const bleed = layer.wet && x >= layer.x - 1 && x <= layer.x + layer.w && y >= layer.y - 1 && y <= layer.y + layer.h;
      if (d.focus === "wax_resist" && d.wax && x === 5) { rgb = [245, 215, 80]; continue; }
      if (layer.broken && (x + y) % 3 === 0) continue;
      if (inside || bleed) rgb = mixPaintRGB(rgb, layer.rgb, inside ? layer.alpha : layer.alpha * .2);
    }
    cells.push(box(12 + x * 18, 12 + y * 18, 18, 18, css(rgb), "none", 0));
  }
  return cells;
}
export function renderPaint(d: Data, stage: number) {
  const out = [panel(d.subject + ": stroke groups", pigmentStrip(d, Math.min(stage, 4)), d.layers.slice(0, stage).map((l, i) => "Group " + (i + 1) + ": opacity " + l.alpha + ", paper " + (l.wet ? "wet" : "dry") + "."))];
  if (["watercolor_effects", "medium_choice", "tool_exploration", "proof_trial", "technique_trial", "controlled_trial", "process_recovery"].includes(d.focus)) {
    d.trials.forEach((t, i) => {
      const marks: WorkshopMark[] = [line(15, 85, 220, 85, "#172554", 3)];
      const rgb = mixPaintRGB([245, 245, 245], d.first, t.alpha);
      for (let x = 0; x < 10; x++) {
        if (!t.wet && t.load < .4 && x % 2) continue;
        marks.push(box(20 + x * 19, t.wet ? 58 - x % 2 * 5 : 60, 19, t.wet ? 65 + x % 2 * 8 : 60, css(rgb), "none", 0));
      }
      if (t.alpha < 1) marks.push(line(20, 85, 210, 85, css(mixPaintRGB([35, 35, 35], d.first, t.alpha)), 3));
      if (i === 2 && d.focus === "watercolor_effects") for (let x = 0; x < 10; x++) marks.push(box(20 + x * 19, 60, 19, 60, css(mixPaintRGB([255, 255, 255], d.first, (x + 1) / 12)), "none", 0));
      out.push(panel("Trial " + (i + 1), stage ? marks : [line(15, 85, 220, 85)], [t.medium, "Opacity " + t.alpha + "; load " + t.load + "; paper " + (t.wet ? "wet" : "dry") + "."]));
    });
  } else if (d.focus === "colored_illumination") {
    out.push(panel("Neutral reference under documented lamp", [box(15, 30, 45, 50, css(d.lamp)), ...(d.light === "left" ? [1, .65, .3] : [.3, .65, 1]).map((v, i) => box(80 + i * 45, 70, 45, 70, css(d.lamp.map(c => Math.round(c * .7 * v)) as RGB)))], ["Lamp RGB " + d.lamp.join(", ") + "; one light from the " + d.light + ".", ...(d.light === "left" ? [1, .65, .3] : [.3, .65, 1]).map((v, i) => ["Left", "Center", "Right"][i] + " reference region RGB " + d.lamp.map(c => Math.round(c * .7 * v)).join("/"))]));
    d.candidates.forEach((colors, i) => { const planes = d.light === "left" ? colors : [...colors].reverse(); out.push(panel("Study " + (i + 1), planes.map((c, j) => box(35 + j * 55, 60, 55, 80, css(c))), planes.map((c, j) => ["Left", "Center", "Right"][j] + " region RGB " + c.join("/")))); });
  } else if (d.focus === "cross_media_harmony" || d.focus === "tonal_translation") {
    [d.valuesA, d.valuesB].forEach((values, j) => out.push(panel(j ? "Second medium plan" : "Reference plan", values.map((v, i) => box(20 + i * 70, 60, 65, 70, "hsl(" + (j ? d.harmonyB : d.harmonyA)[i] + ", " + (d.focus === "tonal_translation" && j === 0 ? 0 : 55) + "%, " + v * 10 + "%)")), values.map((v, i) => "Hue " + (j ? d.harmonyB : d.harmonyA)[i] + "; value " + v + "."))));
  } else if (d.focus === "optical_mixing") {
    const colors = d.separate ? [d.first, d.second] : [mixPaintRGB(d.first, d.second, .5), mixPaintRGB(d.first, d.second, .5)];
    out.push(panel("Near view: separate marks or mixed paint", Array.from({ length: 60 }, (_, i) => oval(20 + i % 10 * 20, 35 + Math.floor(i / 10) * 20, 8, 8, css(colors[i % 2]!)))));
    out.push(panel("Reduced view and mixed reference", [box(30, 65, 65, 65, css(mixPaintRGB(d.first, d.second, .5))), box(145, 65, 65, 65, css(mixPaintRGB(d.first, d.second, .5)))], ["The reduced screen sample averages pixels. A viewer's optical response is not prescribed."]));
  } else if (["wax_resist", "brush_clean", "studio_safety", "acrylic_stages", "restricted_gamut", "temperature_modeling"].includes(d.focus)) {
    const notes = d.focus === "studio_safety" ? stationSteps.map((s, i) => (i < d.completed ? "Done: " : "Pending: ") + s) :
      d.focus === "wax_resist" ? ["Marked lane: " + (d.wax ? "wax drawing before wash" : "unwaxed control paper") + ".", "Adjacent paper is the comparison control."] :
      d.focus === "restricted_gamut" ? ["Allowed starting pigments: red, yellow, blue and white.", d.extraPigment ? "Recipe also uses fluorescent green." : "Recipes use only the listed starting paints.", "Neon green target is outside this bounded screen mixture."] :
      d.focus === "brush_clean" ? ["Brush before the new color: " + (d.clean ? "rinsed and wiped" : "still carries old paint") + "."] :
      d.focus === "temperature_modeling" ? ["Red-orange variant and red-violet variant; no black in this plan.", "Left and right planes are compared below, under the same chosen lighting plan."] :
      ["Block-in, midtone, details, final pass.", "The underlayer is allowed to dry before the final pass."];
    out.push(panel("Recorded process", [], notes));
    if (d.focus === "temperature_modeling") out.push(panel("Red-family planes", [box(25, 50, 85, 100, d.coolSide === "left" ? "hsl(340,60%,65%)" : "hsl(20,60%,75%)"), box(110, 50, 85, 100, d.coolSide === "right" ? "hsl(340,60%,35%)" : "hsl(20,60%,30%)")], ["Left plane hue " + (d.coolSide === "left" ? 340 : 20) + "; right plane hue " + (d.coolSide === "right" ? 340 : 20) + ".", "Hue 20: red-orange; hue 340: red-violet."]));
    if (d.focus === "brush_clean") out.push(panel("New-color line and filled shape", [line(25, 45, 210, 45, css(d.clean ? d.second : mixPaintRGB(d.first, d.second, .5)), 5), box(65, 75, 100, 70, css(d.clean ? d.second : mixPaintRGB(d.first, d.second, .5)))], ["Old paint RGB " + d.first.join(",") + "; new paint RGB " + d.second.join(",") + "."]));
  }
  if (["saturation_mixing", "target_mixture", "observed_neutrals", "hue_value_family", "sampled_palette", "palette_recipes"].includes(d.focus)) {
    out.push(panel("Reference sample", [box(75, 50, 90, 90, css(d.target))], ["Reference RGB " + d.target.join(", ") + "; same viewing conditions."]));
    const samples = stage === 0 ? d.samples.slice(0, 1) : d.samples;
    out.push(panel("Recorded swatches", samples.map((s, i) => box(10 + i % 4 * 57, 10 + Math.floor(i / 4) * 55, 50, 45, css(s.rgb))), samples.map(s => s.name + ": RGB " + s.rgb.join("/") + ", hue " + s.hue + ", value " + s.value + ", intensity " + s.saturation + "; " + s.recipe + ".")));
    if (d.focus === "sampled_palette") { let x = 10; out.push(panel("Original reference color areas", d.samples.map(sample => { const mark = box(x, 35, sample.area * 2, 100, css(sample.rgb)); x += sample.area * 2; return mark; }), d.samples.map(sample => sample.name + ": " + sample.area + "% of the reference area; MUSE original diagram."))); }
    if (d.focus === "observed_neutrals") out.push(panel("Three neutral references", d.references.map((c, i) => box(15 + i * 75, 60, 65, 75, css(c))), ["Observed diagram samples: stone, wood and cloth. No racial color labels.", ...d.references.map((c, i) => ["Stone", "Wood", "Cloth"][i] + " reference RGB " + c.join("/"))]));
  }
  return out;
}
function paintMetrics(rgb: RGB) {
  const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255, high = Math.max(r, g, b), low = Math.min(r, g, b), delta = high - low;
  const light = (high + low) / 2;
  const hue = delta === 0 ? 0 : high === r ? 60 * (((g - b) / delta + 6) % 6) : high === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
  return { hue: Math.round(hue), value: Math.round(light * 100) / 10, saturation: Math.round((delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1))) * 100) / 100 };
}
function makeData(spec: MuseSpec, variant: number): Data {
  const odd = variant % 2 === 1, names = sceneFor(spec), sceneIndex = MUSE_SCENES.indexOf(spec.scenario as typeof MUSE_SCENES[number]);
  const palettes: [RGB, RGB][] = [[[225,40,35],[40,170,70]], [[35,75,210],[230,130,35]], [[235,205,45],[110,65,185]], [[190,75,70],[65,150,90]], [[75,110,190],[210,145,70]], [[215,190,85],[130,100,170]]];
  const pair = palettes[sceneIndex]!, first = pair[odd ? 1 : 0], second = pair[odd ? 0 : 1];
  const weights = odd ? [.4, .2, 0] : [0, .2, .4];
  let samples = weights.map((amount, i) => ({ name: names.subject + " mix " + (i + 1), rgb: mixPaintRGB(first, second, amount), hue: odd ? 230 : 5, value: 2 + i * 2, saturation: Math.round(saturation(mixPaintRGB(first, second, amount)) * 100) / 100, area: i === (odd ? 1 : 0) ? 60 : 20, recipe: "Starting paint plus " + Math.round(amount * 100) + " screen parts of opposite paint" }));
  let target = samples[odd ? 2 : 1]!.rgb;
  if (spec.focus === "hue_value_family") samples = [2, 5, 8].map((v, i) => ({ ...samples[i]!, name: names.subject + (i === 0 ? " left" : i === 1 ? " center" : " right"), value: odd ? 10 - v : v, rgb: mixPaintRGB([0, 0, 0], first, (odd ? 10 - v : v) / 10), recipe: "One hue family; recorded light-middle-dark mixture" }));
  if (spec.focus === "palette_recipes") samples = Array.from({ length: 12 }, (_, i) => ({ ...samples[i % 3]!, name: names.subject + " swatch " + (i + 1), hue: i % 3 * 60, value: 1 + (i % 4) * 2, saturation: .3 + Math.floor(i / 4) * .2, rgb: mixPaintRGB([first, second, mixPaintRGB(first, second, .5)][Math.floor(i / 4)]!, [245, 245, 245], (i % 4) / 4), recipe: "Record " + (4 - i % 4) + " starting parts and " + (i % 4) + " white parts" }));
  const neutral = (weights: number[]): RGB => [0, 1, 2].map(channel => Math.round([[225, 40, 35], [240, 210, 35], [35, 75, 210], [245, 245, 245]].reduce((sum, pigment, i) => sum + pigment[channel]! * weights[i]!, 0) / weights.reduce((sum, n) => sum + n, 0))) as RGB;
  const referenceRecipes = odd ? [[1, 1, 4, 3], [1, 2, 4, 2], [2, 1, 5, 2]] : [[1, 1, 1, 3], [2, 1, 1, 1], [1, 1, 2, 4]];
  const neutralReferences = referenceRecipes.map(neutral);
  if (spec.focus === "observed_neutrals") {
    const recipes = [0, 1, 2].map(i => [...referenceRecipes[0]!.slice(0, 3), referenceRecipes[0]![3]! + i - (odd ? 2 : 1)]);
    samples = recipes.map((weights, i) => ({ ...samples[i]!, rgb: neutral(weights), recipe: "Red/yellow/blue/white screen parts " + weights.join("/") }));
    target = neutralReferences[0]!;
  }
  samples = samples.map(sample => ({ ...sample, ...paintMetrics(sample.rgb) }));
  const trials = [{ medium: "Watercolor sample", alpha: .35, wet: false, load: .7 }, { medium: "Tempera sample", alpha: .9, wet: false, load: .7 }, { medium: "Lightly loaded watercolor", alpha: .6, wet: false, load: .7 }];
  if (["proof_trial", "technique_trial"].includes(spec.focus)) { trials[0]!.alpha = odd ? .9 : .35; }
  if (spec.focus === "watercolor_effects") { trials.forEach(t => { t.medium = "Watercolor sample"; }); trials[0]!.wet = !odd; trials[0]!.load = odd ? .2 : .7; trials[1]!.wet = odd; trials[1]!.load = odd ? .7 : .2; }
  if (spec.focus === "controlled_trial") { trials.forEach((t, i) => { t.medium = "Same watercolor"; t.alpha = .2 + i * .3; t.wet = odd && i === 2; }); }
  if (spec.focus === "process_recovery") { trials.forEach(t => { t.medium = "Same watercolor"; }); trials[0]!.wet = true; trials[1]!.wet = odd; trials[1]!.alpha = odd ? .9 : .35; }
  if (["medium_choice", "tool_exploration"].includes(spec.focus) && odd) { trials[0]!.alpha = .9; trials[1]!.alpha = .35; }
  const lamp: RGB = odd ? [70, 100, 255] : [255, 110, 65];
  const lit = [1, .65, .3].map(v => lamp.map(c => Math.round(c * .7 * v)) as RGB);
  const badWhite: RGB[] = [[240, 240, 240], [160, 160, 160], [80, 80, 80]], flat: RGB[] = [lit[0]!, lit[0]!, lit[0]!];
  return { focus: spec.focus as Data["focus"], subject: names.subject, first, second, samples, target,
    references: neutralReferences, wax: !odd, clean: !odd, separate: !odd, extraPigment: odd,
    layers: [{ x: 1, y: 1, w: 10, h: 6, rgb: first, alpha: .4, wet: spec.focus === "watercolor_effects", broken: false }, { x: 3, y: 2, w: 5, h: 4, rgb: second, alpha: .6, wet: false, broken: false }, { x: 4, y: 3, w: 3, h: 2, rgb: [245, 220, 160], alpha: 1, wet: false, broken: false }, { x: 2, y: 2, w: 7, h: 4, rgb: first, alpha: odd ? 1 : .25, wet: false, broken: spec.focus === "watercolor_effects" }],
    trials, harmonyA: [0, 30, 60], harmonyB: odd ? [5, 100, 195] : [5, 35, 65], valuesA: [2, 5, 8], valuesB: spec.focus === "tonal_translation" && odd ? [8, 5, 2] : [3, 6, 9],
    light: odd ? "right" : "left", lamp, candidates: odd ? [badWhite, lit, flat] : [lit, badWhite, flat], completed: odd ? 3 : 2, coolSide: odd ? "left" : "right" };
}
function paintCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = derivePaint(d), a = paintAnswer(d, d.focus), names = d.samples.map(s => s.name);
  let prompt = "", caption = "", why = "", labels: string[] = [], reasons: string[] = [], ids = ["ignore_process_evidence", "judge_by_name_not_sample"];
  switch (d.focus) {
    case "saturation_mixing":
      prompt = "Compare the opposite-paint mixture strip. Which recorded swatch has the lowest intensity?";
      caption = "I add small opposite-paint portions in order and keep each swatch. " + f.leastSaturated + " has the smallest channel spread in this screen model. I would test real pigments separately.";
      why = "Neutralizing a hue concerns saturation, not simply adding white.";
      labels = names; reasons = ["Compare the channel spread in " + names.join(", ") + ". More similar channels give a quieter screen color.", "The white reference is not an added ingredient here. Read the recorded opposite-paint portions instead."]; ids = ["lighter_means_less_saturated", "neutral_requires_white"]; break;
    case "target_mixture": case "observed_neutrals":
      prompt = "Compare the attainable reference with the recorded mixtures under one viewing condition. Which sample is closest?";
      caption = "I retain the first mixture, then change its recorded proportions. I compare hue and value separately with the reference RGB " + d.target.join(", ") + ". " + f.closest + " is the closest screen sample.";
      why = "A correction needs an attainable reference and a consistent comparison, not a color name alone.";
      labels = names; reasons = ["The target records " + d.target.join(", ") + ". Compare this swatch's hue and value, not which recipe was made first.", "The unchanged name does not establish a match. Its hue and value differ from the reference."]; ids = ["first_mix_is_final", "color_name_guarantees_match"]; break;
    case "hue_value_family": case "palette_recipes":
      prompt = "Read the hue, value and mixture records. Which swatch has the lowest recorded value?";
      caption = d.focus === "palette_recipes" ? "I keep twelve project swatches, recording hue, lightness, intensity and repeatable mixture notes. I compare each dimension separately under the same viewing conditions." : "I retain one hue family while placing light, middle and dark mixtures across " + d.subject + ". I keep the mixtures beside the work instead of replacing every shadow with black.";
      why = "Hue identity does not fix lightness; a recipe record makes comparisons repeatable.";
      labels = [f.darkest, ...d.samples.filter(x => x.name !== f.darkest).slice(-2).map(x => x.name)];
      reasons = ["The lowest recorded value belongs to " + f.darkest + ". Read the value column separately from hue.", "A larger swatch number is not a lightness measurement. Compare the recorded values in this actual chart."]; ids = ["same_hue_same_value", "swatch_number_is_value"]; break;
    case "sampled_palette":
      prompt = "Compare the color areas in the reference plan. Which swatch has the dominant area rather than merely drawing attention?";
      caption = "I sample " + d.subject + "'s reference plan and record areas beside its mixtures. " + f.dominant + " occupies the largest share. A small vivid accent can attract attention without dominating area.";
      why = "Dominant area and accent emphasis are different color jobs.";
      labels = names; reasons = ["The recorded areas are " + d.samples.map(x => x.area).join(", ") + ". Compare area rather than vividness.", "A memorable accent need not occupy most of the reference. The largest area belongs to " + f.dominant + "."]; ids = ["brightest_is_dominant_area", "accent_means_largest"]; break;
    case "cross_media_harmony": case "tonal_translation":
      prompt = "Compare the two medium plans using the same three regions. Which measured relationship survives?";
      caption = "I compare hue intervals and light-dark ordering, not identical material appearance. The first values are " + d.valuesA.join(", ") + "; the second values are " + d.valuesB.join(", ") + ". I document drift before revising.";
      why = "Screen and paint have different limits. A measured relationship can survive even when individual colors shift.";
      labels = d.focus === "tonal_translation" ? ["All regions keep their order", "Some regions exchange order", "Color names determine order"] : ["Hue gaps and value order", "Only value order", "Neither recorded relation"];
      reasons = ["Compare the displayed values " + d.valuesA.join(", ") + " with " + d.valuesB.join(", ") + " in the same region order.", "The first range is " + d.harmonyA.map(hueWord).join(" to ") + "; the second is " + d.harmonyB.map(hueWord).join(" to ") + ". Compare the hue steps as well as the light-dark order."]; ids = ["same_names_mean_same_relationship", "all_media_have_same_gamut"]; break;
    case "optical_mixing":
      prompt = "Inspect the close-up marks beside the physically mixed reference diagram. What happened before placement?";
      caption = "I compare separate small marks at close and reduced views with a mixed reference. " + (d.separate ? "The parent marks remain separate" : "This control was premixed") + ". I record whether a viewer perceives blending without requiring a particular response.";
      why = "Optical blending is a viewing effect, not proof that separate parent paints were physically mixed.";
      labels = ["Parent marks stay separate", "Paint mixed before placement", "Distance chemically changes paint"];
      reasons = ["The close-up shows " + (d.separate ? "alternating parent marks" : "one uniform mixed color") + ". Reduction does not rewrite how those marks were made.", "The reduced view changes viewing scale, not the paint's ingredients. Compare it with the retained close-up."]; ids = ["perceived_mix_is_physical_mix", "distance_changes_ingredients"]; break;
    case "controlled_trial": case "process_recovery":
      prompt = d.focus === "controlled_trial" ? "Compare medium, opacity, paper moisture and load across the three trials. How many factors changed?" : "Compare the failed first trial with trial two. Which change was actually tested?";
      caption =  "I keep trial records before changing the final work. I compare each mark's transparency and the paper's wet or dry state. " + (d.focus === "process_recovery" ? "A crisp-edge goal needs a dry-paper retest, not an unexplained restart." : "Only a one-factor comparison supports attributing a difference to that factor.");
      why = "A cause or capability claim needs a controlled comparison and an observable criterion.";
      labels = d.focus === "controlled_trial" ? ["One factor changes", "More than one factor changes", "Nothing changes"] : ["Paper moisture changed", "Paint opacity changed", "No process setting changed"];
      reasons = ["Read the three actual opacity and moisture entries. They are not interchangeable labels.", "At least opacity or paper state differs in this record. An unchanged scene name does not mean an unchanged process."]; ids = ["ignore_confounded_variables", "same_picture_same_process"]; break;
    case "proof_trial": case "technique_trial":
      prompt = "The trial criterion is a dry-paper transparent pass with opacity at most one half. What does this test support next?";
      caption = "I reserve the final material. This sample has opacity " + d.trials[0]!.alpha + " on " + (d.trials[0]!.wet ? "wet" : "dry") + " paper. I compare it with the stated criterion before using or revising the process.";
      why = "A proof governs a later decision; finishing the small sample does not automatically validate it.";
      labels = ["Use the tested transparent setting", "Revise the trial before final work", "Ignore the trial and commit"];
      reasons = ["The goal needs see-through paint on dry paper. This trial uses " + (d.trials[0]!.alpha <= .5 ? "see-through" : "mostly covering") + " paint on " + (d.trials[0]!.wet ? "wet" : "dry") + " paper.", "The final material was deliberately reserved. Discarding the trial evidence defeats that safeguard."]; ids = ["completed_trial_means_passed", "trial_is_decoration"]; break;
    case "wax_resist":
      prompt = "Compare the marked lane with its adjacent control. What happens where the wash meets that lane?";
      caption = "I make a wax mark before a watery wash and keep an unwaxed control. The marked lane here is " + (d.wax ? "wax protected" : "unwaxed control paper") + ". I compare where the wash reaches the paper.";
      why = "This is a resist diagram, not evidence that a learner handled wax or watercolor physically.";
      labels = ["Wax keeps its mark", "Wash reaches the paper", "Every wash becomes opaque"];
      reasons = ["The lane is recorded as " + (d.wax ? "wax protected" : "unwaxed") + ". Follow that preparation instead of treating both lanes alike.", "The wash remains transparent in the model. A protected mark is not proof that every wash turned opaque."]; ids = ["ignore_surface_preparation", "resist_is_opaque_covering"]; break;
    case "watercolor_effects":
      prompt = "Compare paper moisture and brush load with the first sample's edge. Which tested method does it illustrate?";
      caption = "I compare soft spreading marks on wet paper, broken marks from a lightly loaded brush on dry paper, and a graded wash. I choose effects by their edges and transitions, not by the picture's title.";
      why = "These diagrams illustrate effects. Real paper, paint and tools need a separate supervised trial.";
      labels = ["Wet-on-wet spreading", "Broken dry-brush marks", "Graded wash"];
      reasons = ["Trial one records " + (d.trials[0]!.wet ? "wet" : "dry") + " paper and load " + d.trials[0]!.load + ". Match those conditions to its visible edge.", "The gradual-value strip is a separate sample. A broken or spreading edge is not automatically a graded wash."]; ids = ["all_watercolor_edges_match", "edge_texture_is_value_gradient"]; break;
    case "acrylic_stages":
      prompt = "At the overlap with the final pass, compare the retained earlier forms. What does its opacity do?";
      caption = "I block in, develop midtones, add details, then test a final pass after drying. This pass is " + (d.layers[3]!.alpha < 1 ? "see-through." : "opaque.") + " I compare the earlier area before and after rather than calling every final pass a glaze.";
      why = "A transparent glaze modifies earlier forms; an opaque pass covers them.";
      labels = ["Earlier forms remain visible", "Earlier forms are covered", "Layer order never matters"];
      reasons = ["The final pass is " + (d.layers[3]!.alpha < 1 ? "see-through" : "opaque") + ". Compare the same earlier area through that pass.", "The final group sits above the earlier groups. Reversing the order changes which contribution remains visible."]; ids = ["all_final_layers_are_glazes", "layer_order_irrelevant"]; break;
    case "restricted_gamut":
      prompt = "Audit the mixture records against the listed starting paints. Which statement fits this plan?";
      caption = "I limit starting paints to three pigments plus white and keep mixture records. I flag the neon target as beyond this bounded screen mixture instead of inventing a new available pigment.";
      why = "A restricted palette includes documented limits; a screen color blend is not a physical pigment guarantee.";
      labels = ["Within the recorded palette", "An extra pigment was used", "White automatically invalidates the plan"];
      reasons = ["The record " + (d.extraPigment ? "adds fluorescent green" : "uses only red, yellow, blue and white") + ". Compare actual ingredients, not the number of final swatches.", "White is explicitly allowed in this starting set. It is not an unlisted fourth colored pigment."]; ids = ["result_count_equals_pigment_count", "white_breaks_declared_palette"]; break;
    case "temperature_modeling":
      prompt = "Which plane uses the cooler red-violet variant in this documented lighting plan?";
      caption = "I use red-orange and red-violet variants with value changes to turn " + d.subject + ". The cooler variant lies on the " + d.coolSide + ". I keep a stated lighting plan rather than prescribing warm highlights everywhere.";
      why = "Temperature modeling can stay within a hue family and need not add black.";
      labels = ["Left plane", "Right plane", "Both planes are identical"];
      reasons = ["The cooler variant is recorded on the " + d.coolSide + ". Follow that documented placement, not a universal warm-light rule.", "The two variants differ in hue angle and value. One shared red family does not make their settings identical."]; ids = ["warm_highlight_is_universal", "one_hue_family_has_no_variants"]; break;
    case "medium_choice": case "tool_exploration":
      prompt = "The intention is to keep an earlier line visible. Which recorded trial has the most transparent pass?";
      caption = "I compare three paint samples over the same line. I look for the sample that lets the old line show most. I choose a tested property, not a favorite medium name.";
      why = "A medium choice needs a property relevant to the intention and a small test.";
      labels = ["Trial 1", "Trial 2", "Trial 3"];
      reasons = ["Look through each mark at the old line. A see-through sample keeps that line clearer than a mostly covering one.", "The medium's name alone is not the test. Different loads can change how much of that line remains."]; ids = ["favorite_medium_always_fits", "medium_name_guarantees_effect"]; break;
    case "studio_safety":
      prompt = "Use this washable-paint station's ordered checklist. Which required step is first still pending?";
      caption = "I read the actual material and station instructions, protect the area, then follow cleanup, storage and handwashing checks. Only school-approved nonhazardous water-based materials belong in this example.";
      why = "A screen checklist is planning practice, not verified safe physical handling.";
      labels = [a, stationSteps[(d.completed + 1) % 5]!, "Reopen paint for an unplanned layer"];
      reasons = ["The record has " + d.completed + " completed checks. Finish its first pending requirement before jumping to another stage.", "Reopening paint adds a new process instead of completing this station's pending cleanup checks."]; ids = ["skip_pending_station_check", "new_layer_replaces_cleanup"]; break;
    case "brush_clean":
      prompt = "Read the brush preparation record before the new color. Which result does that preparation support?";
      caption = "I retain one painted line and one filled shape. Before a new color I rinse or wipe as instructed and inspect the brush. Here the brush " + (d.clean ? "was cleaned" : "still carries old paint") + ", so I compare the next mark.";
      why = "A color change needs preparation; the new paint's label does not remove old paint from a brush.";
      labels = ["Recorded new paint stays separate", "Old paint enters the new mark", "The paint label cleans the brush"];
      reasons = ["The brush record says " + (d.clean ? "rinsed and wiped" : "old paint remains") + ". That preparation, not the label alone, affects the new mark.", "A label identifies the new paint but cannot remove the old paint recorded on a brush."]; ids = ["ignore_brush_carryover", "label_cleans_brush"]; break;
    default:
      prompt = "Compare the colored-light reference and three studies. Which study keeps both the color response and the form's value turn?";
      caption = "I document the lamp RGB " + d.lamp.join(", ") + " on a neutral reference. I match its lit, turning and shadow regions instead of painting every white object with unchanged white.";
      why = "Local color, illumination and form values interact. This controlled diagram is not a photograph of physical paint.";
      labels = ["Study 1", "Study 2", "Study 3"];
      reasons = ["The documented lamp is " + d.lamp.join(", ") + ". Compare all three reference regions, not just the word neutral.", "A flat field can match a hue while losing the reference's light-to-shadow differences. Compare the three region values."]; ids = ["white_object_stays_white", "matching_hue_replaces_form"]; break;
  }
  return { prompt, caption, why, hints: ["Read the recorded setup before judging the effect.", "Compare the same region or property across samples."],
    wrong: labels.filter(x => x !== a).slice(0, 2).map((label, i) => ({ label, misconception: ids[i]!, feedback: reasons[i]! })),
    create: d.subject + ": " + ({
      saturation_mixing: "quiet the starting hue with ordered opposite-paint portions",
      target_mixture: "retain a first mix and compare a corrected recipe with this reference",
      observed_neutrals: d.light === "left" ? "record three warm-neutral reference recipes" : "record three cool-neutral reference recipes",
      hue_value_family: "turn the form with one hue and three values under " + d.light + " light",
      palette_recipes: "record twelve hue, value and intensity swatches",
      sampled_palette: "separate the largest color area from the smaller vivid accent",
      cross_media_harmony: "preserve neighboring hue gaps in a " + (d.harmonyA[0] === 0 ? "warm" : "cool") + " cross-media plan",
      tonal_translation: "keep gray-region value order in a " + (d.harmonyA[0] === 0 ? "warm" : "cool") + " color version",
      optical_mixing: d.separate ? "compare unmixed parent dots with a mixed control" : "compare the premixed control with retained parent colors",
      controlled_trial: "vary opacity only; hold moisture and load fixed",
      process_recovery: "retain failed wet sample; retest on dry paper",
      proof_trial: "proof a transparent pass before using final material",
      technique_trial: "test a transparent pass on scrap, then plan its use",
      wax_resist: "keep a wax mark through this colored wash beside an unwaxed control",
      watercolor_effects: d.trials[0]!.wet ? "use spreading wet marks, then broken dry marks with a graded wash" : "use broken dry marks, then spreading wet marks with a graded wash",
      acrylic_stages: d.layers[3]!.broken ? "finish dry acrylic stages with a broken dry-brush pass" : "finish dry acrylic stages with a transparent glaze",
      restricted_gamut: "keep three pigments plus white; record the gamut limit",
      temperature_modeling: "turn a red form with the cooler variant on its " + d.coolSide,
      medium_choice: "retain the earlier line with the most transparent trial",
      tool_exploration: "compare three water-based passes over an earlier line",
      studio_safety: "continue the safe station: " + f.nextStep.toLowerCase(),
      brush_clean: "rinse or wipe before the recorded color change",
      colored_illumination: "retain neutral form values under a lamp RGB " + d.lamp.join("/"),
    }[d.focus]),
    reflection: ({
      saturation_mixing: "I quieted intensity by… The ordered mixtures show…",
      target_mixture: "My correction changes hue or value by… The retained first mix shows…",
      observed_neutrals: "Under the same light, each neutral reference differs in… My recorded recipes…",
      hue_value_family: "The lit and turning planes keep their hue identity because… Their values…",
      palette_recipes: "My hue, value and intensity records differ in… Another painter could retest the recipe by…",
      sampled_palette: "The dominant color occupies… The accent draws attention through…",
      cross_media_harmony: "The relationship I preserved across media is… The gamut limit or drift is…",
      tonal_translation: "My gray and colored regions retain… I checked their value ordering by…",
      optical_mixing: "Close up I observe… At a reduced view I perceive… Compared with the mixed control…",
      controlled_trial: "My single changed factor is… I held… fixed and compared…",
      process_recovery: "The failure evidence was… I tested… The retest did or did not meet…",
      proof_trial: "My acceptance criterion is… This trial supports… The final material remains…",
      technique_trial: "The scrap trial shows… I would apply that tested effect to…",
      wax_resist: "The wax lane differs from the unwaxed control because… I kept the preparation order…",
      watercolor_effects: "I use spreading edges for… Broken marks for… The graded wash contributes…",
      acrylic_stages: "My final glaze or dry-brush pass changes the earlier layer by… I checked drying by…",
      restricted_gamut: "My allowed pigments are… Their mixture limits are… I would document an unavailable target by…",
      temperature_modeling: "My warmer and cooler variants stay in one hue family because… The lighting plan…",
      medium_choice: "My intention is… The material trial supports this choice because…",
      tool_exploration: "I tried… The earlier line remained or changed because… I want to explore…",
      studio_safety: "My station instructions require… The next physical check would be… The support I request is…",
      brush_clean: "Before changing colors I would… The next mark tells me…",
      colored_illumination: "The neutral object shifts under this lamp by… Its form values remain coherent because…",
    }[d.focus]),
  };
}
function createData(d: Data): Data {
  const out = structuredClone(d);
  if (d.focus !== "watercolor_effects") out.trials.forEach(t => { t.wet = false; t.load = .7; });
  if (["controlled_trial", "proof_trial", "technique_trial"].includes(d.focus)) out.trials[0]!.alpha = .35;
  if (d.focus === "process_recovery") { out.trials[0]!.wet = true; out.trials[1]!.wet = false; out.trials[1]!.alpha = out.trials[0]!.alpha; }
  if (d.focus === "observed_neutrals") out.samples = d.references.map((rgb, i) => ({ ...d.samples[i]!, rgb, ...paintMetrics(rgb), recipe: "Screen RGB recipe " + rgb.join("/") }));
  out.layers[3]!.alpha = .25; out.layers[3]!.broken = d.focus === "watercolor_effects" || d.focus === "acrylic_stages" && d.light === "right"; out.clean = true; out.extraPigment = false; out.wax = true;
  out.valuesB = out.valuesA.map(v => v + .5); out.harmonyA = d.light === "left" ? [0, 30, 60] : [180, 210, 240]; out.harmonyB = out.harmonyA.map(v => v + 5);
  if (d.focus === "saturation_mixing" && d.light === "right") out.samples.reverse();
  return out;
}
const factory = workshopSchema({ kind: "paint_layers", studio: "painting", taskStage: 4, focuses: [...PAINT_FOCUSES], data: dataSchema, facts: factsSchema, derive: derivePaint, render: renderPaint, answer: paintAnswer,
  createValid: (d, focus) => d.focus === focus && (!["proof_trial", "technique_trial"].includes(focus) || derivePaint(d).trialAccepted) &&
    (focus !== "controlled_trial" || derivePaint(d).changedFactors === 1) &&
    (focus !== "observed_neutrals" || d.references.every((r, i) => d.samples[i]?.rgb.every((c, j) => c === r[j]))) &&
    (focus !== "process_recovery" || d.trials[0]!.wet && !d.trials[1]!.wet && d.trials[0]!.alpha === d.trials[1]!.alpha && d.trials[0]!.medium === d.trials[1]!.medium) && (focus !== "acrylic_stages" || d.layers[3]!.alpha < 1 || d.layers[3]!.broken) &&
    (focus !== "restricted_gamut" || !d.extraPigment) && (focus !== "brush_clean" || d.clean) && (focus !== "wax_resist" || d.wax) &&
    (focus !== "watercolor_effects" || d.layers.some(l => l.wet) && d.layers.some(l => l.broken) && d.trials.some(t => t.wet) && d.trials.some(t => !t.wet && t.load < .4)) &&
    (!["cross_media_harmony", "tonal_translation"].includes(focus) || derivePaint(d).hueRelation && derivePaint(d).valueOrder) });
export const paintModelSchema = factory.schema;
export function generatePaintModel(spec: MuseSpec, id: string, variant = 0) {
  if (!PAINT_FOCUSES.includes(spec.focus as Data["focus"]) || !MUSE_SCENES.includes(spec.scenario as typeof MUSE_SCENES[number])) throw new Error("Unsupported paint spec");
  const state = (s: MuseSpec, d: Data, stage = 4): State => factory.state.parse({ studio: "painting", title: sceneFor(s).title + ": paint trials", data: d, stage, visual: renderPaint(d, stage), notes: ["This screen study does not show physical paint skill. Value runs from 0 for black to 10 for white.", "Use school-approved nonhazardous water-based materials with the local adult or school setup. No solvents, sprays or sharp tools are needed.", "Follow product and station instructions for storage and disposal."], derived: derivePaint(d) });
  const a = state(spec, makeData(spec, variant)), bSpec = nextScene(spec), b = state(bSpec, makeData(bSpec, variant + 1)), copy = paintCopy(a);
  const beats = [0, 1, 2, 3, 4].map(stage => ({ state: state(spec, a.data, stage), caption: stage === 0 ? "I keep a before sample for " + a.data.subject + ". The earlier line is visible before any new stroke group." : stage === 4 ? copy.caption : "I apply stroke group " + stage + " with opacity " + a.data.layers[stage - 1]!.alpha + ". I compare the same area before and after this pass.", ...(stage === 4 ? { why: copy.why } : {}) }));
  return paintModelSchema.parse(workshopModel({ kind: "paint_layers", family: "art_painting_media", spec, id, guided: a, fresh: b, beats, copy: paintCopy, answer: s => paintAnswer(s.data, spec.focus),
    create: [state(spec, createData(a.data)), state(bSpec, createData(b.data))], prompt: "Choose a technique trial for your own painting plan. Explain the intention and evidence before applying it. This is unscored planning, not verified physical handling." }));
}
