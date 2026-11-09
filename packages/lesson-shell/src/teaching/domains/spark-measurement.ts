import { z } from "zod";
import { sparkModelSchemaForKind, type SparkGradeBand } from "./spark-schema.js";
import { sparkChoicePosition, sparkCopy } from "./spark-copy.js";

export const MEASUREMENT_ASKS = ["read", "tick_value", "mean", "range", "outlier", "convert", "best_tool"] as const;
export const MEASUREMENT_CLAIMS = ["tick_is_one_unit", "more_digits_more_accurate", "outlier_keep_silently"] as const;
export const MEASUREMENT_FOCUSES = ["nonstandard_length", "read_ruler", "ruler_mm", "read_cylinder", "read_thermometer", "read_balance", "read_spring_scale", "read_stopwatch", "tick_value", "mean", "range", "outlier", "convert", "best_tool", "graph", "precision"] as const;
export const MEASUREMENT_FOCUS_ASK = { nonstandard_length: "read", read_ruler: "read", ruler_mm: "read", read_cylinder: "read", read_thermometer: "read", read_balance: "read", read_spring_scale: "read", read_stopwatch: "read", tick_value: "tick_value", mean: "mean", range: "range", outlier: "outlier", convert: "convert", best_tool: "best_tool", graph: "mean", precision: "tick_value" } as const;
const tools = ["ruler", "cylinder", "thermometer", "balance", "spring_scale", "stopwatch"] as const;
export const MEASUREMENT_TOOL_NAMES = { ruler: "Ruler", cylinder: "Graduated cylinder", thermometer: "Thermometer", balance: "Balance", spring_scale: "Spring scale", stopwatch: "Stopwatch" } as const;
const units = ["cm", "mm", "m", "mL", "L", "g", "kg", "N", "s", "min", "°C", "cubes"] as const;
const factors = { mm: [1, "length"], cm: [10, "length"], m: [1000, "length"], mL: [1, "volume"], L: [1000, "volume"], g: [1, "mass"], kg: [1000, "mass"], s: [1, "time"], min: [60, "time"] } as const;
const number = z.number().finite();
const text = z.string().min(1).max(160);
const instrument = z.object({ type: z.enum(tools), min: number, max: number, majorStep: number.positive(), minorPerMajor: z.number().int().min(1).max(20), value: number, start: number, unit: z.enum(units) }).strict();
const derived = z.object({
  minorStep: number, precision: z.number().int(), readingValue: number, reading: text, tickReading: text,
  ticks: z.array(z.object({ value: number, label: z.string(), major: z.boolean(), position: number }).strict()),
  pointer: number, startPosition: number, toolName: text,
  rows: z.array(z.object({ name: text, count: z.number().int(), mean: number, range: number, median: number, mad: number, outliers: z.array(z.number().int()) }).strict()),
  converted: number, convertedReading: text,
}).strict();
export const measurementStateSchema = z.object({
  view: z.enum(["instrument", "table", "convert", "best_tool", "graph"]), gradeBand: z.enum(["prek2", "35", "68", "912"]), scenario: text, title: text,
  source: z.enum(["simulated", "sample", "learner"]), instrument, unit: z.enum(units), quantity: text,
  datasets: z.array(z.object({ name: text, values: z.array(number.nullable()).min(1).max(12) }).strict()).min(1).max(4),
  conversion: z.object({ value: number, from: z.enum(units), to: z.enum(units) }).strict(), derived,
}).strict().superRefine((s, ctx) => {
  const i = s.instrument, step = i.majorStep / i.minorPerMajor;
  const onTick = (v: number) => Math.abs((v - i.min) / step - Math.round((v - i.min) / step)) < 1e-7;
  const allowed = { ruler: ["cm", "mm", "cubes"], cylinder: ["mL"], thermometer: ["°C"], balance: ["g"], spring_scale: ["N"], stopwatch: ["s"] };
  if (i.max <= i.min || i.value < i.min || i.value > i.max || i.start < i.min || i.start > i.value || !onTick(i.value) || !onTick(i.start) || !onTick(i.max) || (i.max - i.min) / step > 200 || !allowed[i.type].includes(i.unit)) ctx.addIssue({ code: "custom", message: "Invalid instrument scale, tick or unit" });
  if (s.datasets.some(row => !row.values.some(v => v !== null))) ctx.addIssue({ code: "custom", message: "Each dataset needs a present reading; missing is not zero" });
  if (s.view === "convert") {
    const from = factors[s.conversion.from as keyof typeof factors], to = factors[s.conversion.to as keyof typeof factors];
    if (!from || !to || from[1] !== to[1]) ctx.addIssue({ code: "custom", message: "Conversion must preserve the measured dimension" });
  }
});
export type MeasurementState = z.infer<typeof measurementStateSchema>;
export type MeasurementAsk = typeof MEASUREMENT_ASKS[number];
export type MeasurementFocus = typeof MEASUREMENT_FOCUSES[number];
export interface MeasurementSpec { focus: MeasurementFocus; scenario: string; gradeBand: SparkGradeBand }
const rounded = (n: number) => Math.round(n * 1e8) / 1e8;
function convertMetric(value: number, numerator: number, denominator: number): number {
  const [coefficient, exponent = "0"] = String(value).toLowerCase().split("e");
  const decimals = coefficient!.split(".")[1]?.length ?? 0;
  const power = Number(exponent) - decimals;
  let n = BigInt(coefficient!.replace(".", "")) * BigInt(numerator), d = BigInt(denominator);
  if (power >= 0) n *= 10n ** BigInt(power);
  else d *= 10n ** BigInt(-power);
  return Number(n) / Number(d);
}
function precision(step: number): number {
  for (let p = 0; p < 7; p++) if (Math.abs(step * 10 ** p - Math.round(step * 10 ** p)) < 1e-7) return p;
  return 7;
}
function median(xs: number[]): number {
  const sorted = [...xs].sort((a, b) => a - b), n = sorted.length;
  return n % 2 ? sorted[Math.floor(n / 2)]! : (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2;
}
export function deriveMeasurement(s: MeasurementState): MeasurementState["derived"] {
  const i = s.instrument, minorStep = i.majorStep / i.minorPerMajor, p = precision(minorStep), span = i.max - i.min;
  const rows = s.datasets.map(row => {
    const values = row.values.filter((v): v is number => v !== null), med = median(values), mad = median(values.map(v => Math.abs(v - med)));
    return { name: row.name, count: values.length, mean: rounded(values.reduce((a, b) => a + b, 0) / values.length), range: rounded(Math.max(...values) - Math.min(...values)), median: med, mad,
      outliers: row.values.flatMap((v, j) => v !== null && Math.abs(v - med) > 2 * mad ? [j] : []) };
  });
  const from = factors[s.conversion.from as keyof typeof factors], to = factors[s.conversion.to as keyof typeof factors];
  const converted = from && to && from[1] === to[1] ? convertMetric(s.conversion.value, from[0], to[0]) : 0;
  const readingValue = rounded(i.type === "ruler" ? i.value - i.start : i.value);
  return { minorStep, precision: p, readingValue, reading: `${readingValue.toFixed(p)} ${i.unit}`, tickReading: `${minorStep.toFixed(p)} ${i.unit}`,
    ticks: Array.from({ length: Math.min(201, Math.max(0, Math.round(span / minorStep) + 1)) }, (_, j) => {
      const value = rounded(i.min + j * minorStep), major = j % i.minorPerMajor === 0;
      return { value, label: major ? value.toFixed(p) : "", major, position: j * minorStep / span };
    }), pointer: (i.value - i.min) / span, startPosition: (i.start - i.min) / span, toolName: MEASUREMENT_TOOL_NAMES[i.type], rows, converted, convertedReading: `${converted} ${s.conversion.to}` };
}
export function measurementAnswer(s: MeasurementState, ask: MeasurementAsk): string {
  const d = deriveMeasurement(s), row = d.rows[0]!;
  switch (ask) {
    case "read": return d.reading;
    case "tick_value": return d.tickReading;
    case "mean": return `${row.mean.toFixed(1)} ${s.unit}`;
    case "range": return `${row.range} ${s.unit}`;
    case "outlier": return row.outliers.length ? row.outliers.map(j => `${s.datasets[0]!.values[j]} ${s.unit}`).join(" and ") : "No reading is flagged";
    case "convert": return d.convertedReading;
    case "best_tool": return d.toolName;
  }
}
export function measurementClaim(s: MeasurementState, claim: { type: typeof MEASUREMENT_CLAIMS[number] }): boolean {
  if (claim.type === "tick_is_one_unit") return Math.abs(deriveMeasurement(s).minorStep - 1) < 1e-8;
  return false;
}
export const measurementModelSchema = sparkModelSchemaForKind("measurement_lab", { state: measurementStateSchema.innerType(), focuses: [...MEASUREMENT_FOCUSES], asks: [...MEASUREMENT_ASKS], claims: [...MEASUREMENT_CLAIMS], derive: deriveMeasurement, answer: measurementAnswer, claim: measurementClaim }).superRefine((m, ctx) => {
  for (const state of [...m.beats.map(b => b.state), m.guided.state, m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state]) if (!measurementStateSchema.safeParse(state).success) ctx.addIssue({ code: "custom", message: "Invalid measurement state" });
});
export type MeasurementModel = z.infer<typeof measurementModelSchema>;

type Scenario = { id: string; title: string; tool: typeof tools[number]; unit: typeof units[number]; value: number; major: number; minor: number; max: number; min?: number; start?: number; quantity: string; base: number; conversion?: [number, keyof typeof factors, keyof typeof factors] };
export const MEASUREMENT_SCENARIOS: readonly Scenario[] = [
  { id: "leaf-length-in-snap-cubes", title: "Leaf in equal cubes", tool: "ruler", unit: "cubes", value: 5, major: 1, minor: 1, max: 10, quantity: "leaf length", base: 4 },
  { id: "ribbon-in-snap-cubes", title: "Ribbon in equal cubes", tool: "ruler", unit: "cubes", value: 7, major: 1, minor: 1, max: 10, quantity: "ribbon length", base: 6 },
  { id: "block-in-snap-cubes", title: "Block in equal cubes", tool: "ruler", unit: "cubes", value: 3, major: 1, minor: 1, max: 10, quantity: "block length", base: 2 },
  { id: "pencil-at-12-cm", title: "Pencil on a ruler", tool: "ruler", unit: "cm", value: 12, major: 2, minor: 2, max: 20, quantity: "pencil length", base: 10 },
  { id: "ribbon-at-8-cm", title: "Ribbon on a ruler", tool: "ruler", unit: "cm", value: 10, start: 2, major: 2, minor: 2, max: 20, quantity: "ribbon length", base: 6 },
  { id: "leaf-at-6-cm", title: "Leaf on a ruler", tool: "ruler", unit: "cm", value: 6, major: 2, minor: 2, max: 20, quantity: "leaf length", base: 4 },
  ...[13, 27, 41].map((value, j): Scenario => ({ id: `ruler-mm-${j}`, title: ["Seed on a millimeter ruler", "Clip on a millimeter ruler", "Twig on a millimeter ruler"][j]!, tool: "ruler", unit: "mm", value, major: 10, minor: 10, max: 60, quantity: "object length", base: value })),
  ...[26, 34, 42].map((value, j): Scenario => ({ id: ["water-volume-in-a-cylinder", "juice-volume-in-a-cylinder", "dye-volume-in-a-cylinder"][j]!, title: ["Water in a cylinder", "Juice in a cylinder", "Dye in a cylinder"][j]!, tool: "cylinder", unit: "mL", value, major: 10, minor: 5, max: 60, quantity: "liquid volume", base: value })),
  ...[-4, 12, 26].map((value, j): Scenario => ({ id: `thermometer-${j}`, title: ["Cool water temperature", "Room water temperature", "Warm water temperature"][j]!, tool: "thermometer", unit: "°C", value, min: -10, major: 10, minor: 5, max: 40, quantity: "water temperature", base: value })),
  ...[12.5, 17.5, 22.5].map((value, j): Scenario => ({ id: ["one-shifted-balance-reading", "pebble-balance-reading", "seed-balance-reading"][j]!, title: ["Clay on a balance", "Pebble on a balance", "Seeds on a balance"][j]!, tool: "balance", unit: "g", value, major: 10, minor: 20, max: 60, quantity: "object mass", base: 10 + j * 5 })),
  ...[1.2, 2.4, 3.6].map((value, j): Scenario => ({ id: `spring-scale-${j}`, title: ["Small pull in the model", "Medium pull in the model", "Large pull in the model"][j]!, tool: "spring_scale", unit: "N", value, major: 2, minor: 10, max: 16, quantity: "pulling force", base: value })),
  ...[2.5, 4.5, 6.5].map((value, j): Scenario => ({ id: `stopwatch-${j}`, title: ["Cart travel time", "Ball travel time", "Spinner travel time"][j]!, tool: "stopwatch", unit: "s", value, major: 5, minor: 10, max: 20, quantity: "travel time", base: value })),
  ...[10, 20, 30].map((base, j): Scenario => ({ id: ["three-seedling-height-trials", "three-plant-growth-means", "three-stem-height-readings"][j]!, title: ["Seedling heights", "Plant growth", "Stem heights"][j]!, tool: "ruler", unit: "cm", value: 12 + j, major: 5, minor: 5, max: 50, quantity: "plant height", base })),
  ...[[2.5, "cm", "mm"], [0.75, "L", "mL"], [1500, "g", "kg"]].map((c, j): Scenario => ({ id: `metric-conversion-${j}`, title: ["Length in two units", "Volume in two units", "Mass in two units"][j]!, tool: "ruler", unit: "cm", value: 12, major: 5, minor: 5, max: 20, quantity: "metric measurement", base: 10, conversion: c as [number, keyof typeof factors, keyof typeof factors] })),
];
const byTool = (tool: Scenario["tool"], unit?: Scenario["unit"]) => MEASUREMENT_SCENARIOS.filter(s => s.tool === tool && (!unit || s.unit === unit)).slice(0, 3).map(s => s.id);
export const MEASUREMENT_FOCUS_SCENARIOS: Record<MeasurementFocus, readonly string[]> = {
  nonstandard_length: byTool("ruler", "cubes"), read_ruler: byTool("ruler", "cm"), ruler_mm: byTool("ruler", "mm"),
  read_cylinder: byTool("cylinder"), read_thermometer: byTool("thermometer"), read_balance: byTool("balance"), read_spring_scale: byTool("spring_scale"), read_stopwatch: byTool("stopwatch"),
  tick_value: ["water-volume-in-a-cylinder", "one-shifted-balance-reading", "spring-scale-0"], precision: ["one-shifted-balance-reading", "spring-scale-0", "stopwatch-0"], mean: ["three-seedling-height-trials", "three-plant-growth-means", "three-stem-height-readings"],
  range: ["one-shifted-balance-reading", "three-seedling-height-trials", "stopwatch-0"], outlier: byTool("balance"), convert: ["metric-conversion-0", "metric-conversion-1", "metric-conversion-2"],
  best_tool: ["water-volume-in-a-cylinder", "pencil-at-12-cm", "thermometer-0"], graph: ["three-plant-growth-means", "three-seedling-height-trials", "three-stem-height-readings"],
};
export function measurementScenario(spec: MeasurementSpec, scenario: string, offset = 0): MeasurementState {
  const c = MEASUREMENT_SCENARIOS.find(s => s.id === scenario);
  if (!c) throw new Error("Unknown measurement scenario");
  const view = spec.focus === "graph" ? "graph" : ["mean", "range", "outlier"].includes(spec.focus) ? "table" : spec.focus === "convert" ? "convert" : spec.focus === "best_tool" ? "best_tool" : "instrument";
  const conversion = c.conversion ?? [c.base, "cm", "mm"];
  const datasets = [0, 1, 2].map(j => ({ name: `${c.title}, set ${j + 1}`, values: spec.focus === "outlier" ? [c.base + j, c.base + j + 1, c.base + j, c.base + j + 20 + offset] : [c.base + j + offset, c.base + j + offset + 1, c.base + j + offset + 2] }));
  const state = { view, gradeBand: spec.gradeBand, scenario, title: spec.focus === "best_tool" ? `Choosing a tool for ${c.quantity}` : c.title, source: "simulated", instrument: { type: c.tool, min: c.min ?? 0, max: c.max, majorStep: c.major, minorPerMajor: c.minor, value: c.value, start: c.start ?? c.min ?? 0, unit: c.unit }, unit: c.unit, quantity: c.quantity, datasets,
    conversion: { value: conversion[0], from: conversion[1], to: conversion[2] } } as MeasurementState;
  return { ...state, derived: deriveMeasurement(state) };
}
function measurementTask(state: MeasurementState, ask: MeasurementAsk, segmentId: string, id: string): MeasurementModel["guided"] {
  const d = state.derived, i = state.instrument, row = d.rows[0]!, values = state.datasets[0]!.values.filter((v): v is number => v !== null);
  const answer = measurementAnswer(state, ask), copy = (v: string) => sparkCopy(v, state.gradeBand);
  const from = factors[state.conversion.from as keyof typeof factors], to = factors[state.conversion.to as keyof typeof factors];
  const ratio = from && to ? convertMetric(1, from[0], to[0]) : 0;
  const sum = values.reduce((a, b) => a + b, 0), count = Math.round((i.value - i.min) / d.minorStep);
  const options: Record<MeasurementAsk, { label: string; feedback: string }[]> = {
    read: [
      { label: `${(count === d.readingValue ? count - 1 : count).toFixed(d.precision)} ${i.unit}`, feedback: `There are ${count} small spaces from the first mark; each is ${d.tickReading}, so count spaces rather than tick lines.` },
      { label: `${(i.type === "cylinder" ? i.value + d.minorStep : i.start ? i.value : d.readingValue + i.majorStep).toFixed(d.precision)} ${i.unit}`, feedback: i.type === "cylinder" ? `The upper edge is ${(i.value + d.minorStep).toFixed(d.precision)} ${i.unit}; read the bottom of the curved surface instead.` : i.start ? `The end mark is ${i.value} ${i.unit}, but the object starts at ${i.start} ${i.unit}, not zero.` : `Adding a whole ${i.majorStep} ${i.unit} interval moves past the object's endpoint.` },
      { label: `${d.readingValue} ${i.unit === "cm" ? "mm" : "cm"}`, feedback: `The scale is labeled ${i.unit}; changing the unit symbol without changing the count does not record this reading.` },
    ],
    tick_value: [
      { label: `${i.majorStep === 1 ? 2 : 1} ${i.unit}`, feedback: `Assuming one whole unit per mark ignores the ${i.minorPerMajor} equal spaces between numbered marks.` },
      { label: `${i.majorStep} ${i.unit}`, feedback: `${i.majorStep} ${i.unit} spans a full numbered interval, not one small space.` },
    ],
    mean: [
      { label: `${sum.toFixed(1)} ${state.unit}`, feedback: `${sum} ${state.unit} adds all ${values.length} readings but does not divide by their count.` },
      { label: `${Math.max(...values).toFixed(1)} ${state.unit}`, feedback: `${Math.max(...values)} ${state.unit} is only the largest reading, not a summary using every reading.` },
    ],
    range: [
      { label: `${(Math.max(...values) + Math.min(...values))} ${state.unit}`, feedback: `Adding the endpoints ${Math.min(...values)} and ${Math.max(...values)} does not measure their separation.` },
      { label: `${row.mean} ${state.unit}`, feedback: `${row.mean} ${state.unit} describes the center; the range describes the distance from smallest to largest.` },
    ],
    outlier: [
      { label: `${values[0]} ${state.unit}`, feedback: `${values[0]} ${state.unit} is at the median of ${row.median} ${state.unit}, so it is not unusually far from the center.` },
      { label: "No reading is flagged", feedback: `The last reading differs from the median by ${Math.abs(values.at(-1)! - row.median)} ${state.unit}, more than twice the median absolute deviation.` },
    ],
    convert: [
      { label: `${state.conversion.value} ${state.conversion.to}`, feedback: `Changing only the symbol from ${state.conversion.from} to ${state.conversion.to} leaves the size unconverted.` },
      { label: `${rounded(state.conversion.value * state.conversion.value / (d.converted || 1))} ${state.conversion.to}`, feedback: `Using the unit ratio backwards makes ${state.conversion.value} ${state.conversion.from} change size rather than just change units.` },
    ],
    best_tool: tools.filter(t => t !== i.type).map(t => ({ label: MEASUREMENT_TOOL_NAMES[t], feedback: `${MEASUREMENT_TOOL_NAMES[t]} is not calibrated to measure ${state.quantity} in ${i.unit}.` })),
  };
  const wrong = options[ask].filter(c => c.label !== answer);
  const unique = [...new Map(wrong.map(c => [c.label, c])).values()].slice(0, 2);
  if (unique.length !== 2) throw new Error("Measurement task needs two distinct misconceptions");
  const correct = sparkChoicePosition(segmentId, id), choices: MeasurementModel["guided"]["choices"] = unique.map(c => ({ label: copy(c.label), feedback: copy(c.feedback) }));
  choices.splice(correct, 0, { label: answer });
  const prompts: Record<MeasurementAsk, string> = { read: `What reading does this ${d.toolName.toLowerCase()} show?`, tick_value: "How much does one small space represent?", mean: `What is the mean for ${state.datasets[0]!.name}?`, range: `What is the range for ${state.datasets[0]!.name}?`, outlier: "Which reading is flagged by the stated outlier rule?", convert: `Express ${state.conversion.value} ${state.conversion.from} in ${state.conversion.to}.`, best_tool: `Which tool measures ${state.quantity} in ${i.unit}?` };
  const reasons: Record<MeasurementAsk, string> = {
    read: i.type === "ruler" && i.start !== 0 ? `Subtract the start at ${i.start} ${i.unit} from the end at ${i.value} ${i.unit}: the length is ${d.reading}.` : i.type === "cylinder" ? `At the bottom of the curved surface, the scale reaches ${d.reading}; each small space is ${d.tickReading}.` : `Numbered marks differ by ${i.majorStep} ${i.unit}; dividing into ${i.minorPerMajor} spaces gives ${d.tickReading} per space, so the reading is ${d.reading}.`,
    tick_value: `${i.majorStep} divided by ${i.minorPerMajor} gives ${d.tickReading} for each equal space.`,
    mean: `(${values.join(" + ")}) ÷ ${values.length} = ${row.mean.toFixed(1)} ${state.unit}.`,
    range: `${Math.max(...values)} minus ${Math.min(...values)} gives ${row.range} ${state.unit}.`,
    outlier: `The median is ${row.median} ${state.unit}; the flagged reading exceeds twice the median absolute deviation, ${row.mad} ${state.unit}.`,
    convert: `1 ${state.conversion.from} = ${ratio} ${state.conversion.to}; ${state.conversion.value} × ${ratio} = ${d.convertedReading}, with the same measured quantity.`,
    best_tool: `${d.toolName} has a scale for ${state.quantity}, with ${d.tickReading} spaces.`,
  };
  return { id, state, ask, prompt: copy(`${state.title}: ${prompts[ask]}`), choices, correct,
    hints: [copy(ask === "convert" ? "Use the ratio between the two unit sizes." : ask === "best_tool" ? "Match the measured quantity to the tool's scale." : ask === "mean" ? "An average uses every present reading once." : ask === "range" ? "Compare the smallest and largest readings." : ask === "outlier" ? "Measure each reading's distance from the median." : "Separate the size of one space from the number of spaces."),
      copy(ask === "convert" ? `Look at the starting unit ${state.conversion.from} and the requested unit ${state.conversion.to} in the conversion line.` : ask === "best_tool" ? `Look at ${state.quantity} and its unit, ${i.unit}, above the choices.` : ["mean", "range", "outlier"].includes(ask) ? `Look at every reading in the first data row, including ${values.at(-1)} ${state.unit}.` : `Look at the numbered marks and the ${i.minorPerMajor} spaces between them.`)],
    right: copy(reasons[ask]) };
}
export function generateMeasurementModel(spec: MeasurementSpec, scenario: string, freshScenario: string, segmentId: string, offset = 0): MeasurementModel {
  const state = measurementScenario(spec, scenario, offset), fresh = measurementScenario(spec, freshScenario, offset), d = state.derived;
  const ask = MEASUREMENT_FOCUS_ASK[spec.focus], copy = (v: string) => sparkCopy(v, spec.gradeBand);
  const table = { ...state, view: state.view === "table" || state.view === "graph" ? "instrument" as const : "table" as const };
  const type = ["mean", "range", "outlier", "graph"].includes(spec.focus) ? "outlier_keep_silently" : spec.focus === "precision" ? "more_digits_more_accurate" : "tick_is_one_unit";
  const claimState = type === "tick_is_one_unit" && d.minorStep === 1 ? measurementScenario({ focus: "read_cylinder", scenario: "water-volume-in-a-cylinder", gradeBand: spec.gradeBand }, "water-volume-in-a-cylinder") : state;
  const claimDerived = claimState.derived;
  const claim = { type, params: {} } as MeasurementModel["misconception"]["claim"], holds = measurementClaim(claimState, claim);
  const claimText = type === "outlier_keep_silently" ? "An unusual reading can be kept without recording any concern." : type === "more_digits_more_accurate" ? "Writing extra digits makes the measurement more accurate." : "Each small space is exactly one unit.";
  const explanation = type === "outlier_keep_silently" ? `The readings ${state.datasets[0]!.values.join(", ")} ${state.unit} must remain recorded; flag unusual values and investigate rather than hiding the concern.` : type === "more_digits_more_accurate" ? `The smallest space is ${d.tickReading}; extra digits do not add information to this scale.` : `A ${claimState.instrument.majorStep} ${claimState.instrument.unit} interval has ${claimState.instrument.minorPerMajor} spaces, so each represents ${claimDerived.tickReading}, not one whole unit.`;
  return measurementModelSchema.parse({
    kind: "measurement_lab", family: "S02", focus: spec.focus, construct: spec.gradeBand === "prek2" ? "Look at the marks. Count equal spaces and keep the unit." : "Read the scale, keep the unit, and check the evidence.",
    beats: [
      { id: "inspect", state, caption: copy(`${state.title}. These data are simulated, not measurements you made. We measure ${state.quantity}.`) },
      { id: "scale", state, caption: copy(state.view === "convert" ? `Changing units must preserve the quantity: ${state.conversion.value} ${state.conversion.from} equals ${d.convertedReading}.` : state.view === "table" || state.view === "graph" ? `The first set records ${state.datasets[0]!.values.join(", ")} ${state.unit}. Its mean is ${d.rows[0]!.mean.toFixed(1)} ${state.unit}, and its range is ${d.rows[0]!.range} ${state.unit}.` : `The numbered interval is ${state.instrument.majorStep} ${state.instrument.unit}, split into ${state.instrument.minorPerMajor} equal spaces. Each space is ${d.tickReading}.`), why: "Use the scale's spacing and unit, not the apparent size of the drawing." },
      { id: "check", state, caption: copy(state.view === "instrument" ? `The scale begins at ${state.instrument.min} ${state.instrument.unit}. ${state.instrument.type === "cylinder" ? "Read the bottom of the curved liquid surface at eye level in the model." : state.instrument.start ? `The object starts at ${state.instrument.start} ${state.instrument.unit}, so subtract its starting mark from its end mark.` : "Check the starting mark before recording the reading."}` : `Flag readings more than twice the median absolute deviation from the median. Missing readings are not zero.`) },
      { id: "record", state, caption: copy(spec.gradeBand === "prek2" ? `Record ${measurementAnswer(state, ask)}. Count spaces from the start, not all the tick lines.` : `Record ${measurementAnswer(state, ask)} with its unit or tool name. Extra digits do not make a scale more accurate.`) },
    ],
    guided: measurementTask(state, ask, segmentId, "guided"),
    misconception: { id: "scale-claim", prompt: `Claim: ${claimText} Do you agree?`, state: claimState, claim, claimHolds: holds,
      feedbackYes: copy(`You agreed. ${holds ? "The scale supports that claim" : "The scale does not support that claim"}: ${explanation}`),
      feedbackNo: copy(`You disagreed. ${holds ? "Check the equal spaces again" : "That rejects the unsupported claim"}: ${explanation}`),
      reteach: [{ id: "alternate-record", state: { ...claimState, view: table.view }, caption: copy(explanation), why: "A second representation lets us check the reading without relying on the original drawing." }],
      fresh: measurementTask(fresh, ask, segmentId, "fresh") },
    themes: [{ variant: "plain", label: "Plain version", nouns: {} }],
  });
}
