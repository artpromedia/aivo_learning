import { z } from "zod";

const finite = z.number().finite().min(-10000).max(10000);
const positive = z.number().finite().positive().max(1000);
export const functionFamilySchema = z.enum(["linear", "quadratic", "cubic", "absolute", "exponential", "logarithmic", "rational", "sine", "cosine"]);
export type FunctionFamily = z.infer<typeof functionFamilySchema>;
export const mathModelSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("ratio"), first: positive, second: positive }).strict(),
  z.object({ mode: z.literal("rational"), left: finite, right: finite }).strict(),
  z.object({ mode: z.literal("equation"), leftCoefficient: finite, leftConstant: finite, rightCoefficient: finite, rightConstant: finite }).strict(),
  z.object({ mode: z.literal("function"), family: functionFamilySchema, points: z.array(z.tuple([finite, finite])).min(2).max(10) }).strict(),
  z.object({ mode: z.literal("geometry"), shape: z.enum(["prism", "cylinder", "rightTriangle", "circle"]), dimensions: z.tuple([positive, positive, positive]) }).strict(),
  z.object({ mode: z.literal("statistics"), data: z.array(finite).min(2).max(60), plot: z.enum(["dot", "histogram", "box"]) }).strict(),
  z.object({ mode: z.literal("probability"), outcomes: z.number().int().min(2).max(12), favourable: z.number().int().min(1).max(12), seed: z.number().int().min(0).max(2147483646) }).strict(),
  z.object({ mode: z.literal("trigonometry"), radius: positive }).strict(),
  z.object({ mode: z.literal("proof"), cards: z.array(z.object({ id: z.string().regex(/^[a-z][a-z0-9-]*$/), statement: z.string().min(1).max(500), reason: z.string().min(1).max(500) }).strict()).min(2).max(12) }).strict(),
]);
export const mathWorkbenchSchema = z.object({ kind: z.literal("mathlab"), model: mathModelSchema, calculator: z.enum(["allowed", "not-allowed"]), precision: z.number().int().min(0).max(6) }).strict();
export type MathModel = z.infer<typeof mathModelSchema>;
export type MathWorkbench = z.infer<typeof mathWorkbenchSchema>;

export const proofGraphSchema = z.object({
  nodes: z.array(z.object({ id: z.string().min(1), requires: z.array(z.string().min(1)).max(12) }).strict()).min(2).max(12),
  goals: z.array(z.string().min(1)).min(1).max(12),
}).strict();
export type ProofGraph = z.infer<typeof proofGraphSchema>;

export function validProofGraph(graph: ProofGraph): boolean {
  const ids = new Set(graph.nodes.map(n => n.id));
  if (ids.size !== graph.nodes.length || graph.goals.some(id => !ids.has(id))) return false;
  const remaining = new Set(ids);
  while (remaining.size) {
    const available = graph.nodes.filter(n => remaining.has(n.id) && n.requires.every(id => ids.has(id) && !remaining.has(id)));
    if (!available.length) return false;
    available.forEach(n => remaining.delete(n.id));
  }
  return true;
}

export function validProofOrder(graph: ProofGraph, steps: readonly string[]): boolean {
  if (!validProofGraph(graph) || steps.length > graph.nodes.length) return false;
  const seen = new Set<string>();
  for (const id of steps) {
    const node = graph.nodes.find(n => n.id === id);
    if (!node || seen.has(id) || node.requires.some(prerequisite => !seen.has(prerequisite))) return false;
    seen.add(id);
  }
  return graph.goals.every(id => seen.has(id));
}

export function canonicalProofOrder(graph: ProofGraph): string[] {
  if (!validProofGraph(graph)) return [];
  const steps: string[] = [];
  while (steps.length < graph.nodes.length) {
    const node = graph.nodes.find(n => !steps.includes(n.id) && n.requires.every(id => steps.includes(id)));
    if (!node) return [];
    steps.push(node.id);
  }
  return steps;
}

export function functionValue(family: FunctionFamily, x: number, a = 1, b = 1, h = 0, k = 0): number | null {
  const u = b * (x - h);
  let base: number;
  switch (family) {
    case "linear": base = u; break;
    case "quadratic": base = u * u; break;
    case "cubic": base = u * u * u; break;
    case "absolute": base = Math.abs(u); break;
    case "exponential": base = 2 ** u; break;
    case "logarithmic": if (u <= 0) return null; base = Math.log2(u); break;
    case "rational": if (u === 0) return null; base = 1 / u; break;
    case "sine": base = Math.sin(u); break;
    case "cosine": base = Math.cos(u); break;
  }
  const result = a * base + k;
  return Number.isFinite(result) ? result : null;
}

export function sampleFunction(family: FunctionFamily, a: number, b: number, h: number, k: number) {
  return Array.from({ length: 97 }, (_, i) => {
    const x = -6 + i / 8;
    return { x, y: functionValue(family, x, a, b, h, k) };
  });
}

export function summarizeData(data: readonly number[]) {
  const sorted = [...data].sort((a, b) => a - b);
  const medianOf = (values: readonly number[]) => values.length % 2 ? values[Math.floor(values.length / 2)] : (values[values.length / 2 - 1] + values[values.length / 2]) / 2;
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const median = medianOf(sorted);
  const half = Math.floor(sorted.length / 2);
  const q1 = medianOf(sorted.slice(0, half));
  const q3 = medianOf(sorted.slice(Math.ceil(sorted.length / 2)));
  return { mean, median, mad: data.reduce((total, value) => total + Math.abs(value - mean), 0) / data.length, min: sorted[0], q1, q3, max: sorted[sorted.length - 1] };
}

/** Park–Miller stream: one explicit learner action per trial, never a timer. */
export function probabilityTrials(outcomes: number, seed: number, count: number): number[] {
  let state = seed || 1;
  return Array.from({ length: Math.min(1000, Math.max(0, Math.floor(count))) }, () => {
    state = (state * 16807) % 2147483647;
    return (state % outcomes) + 1;
  });
}

export function geometryMeasure(model: Extract<MathModel, { mode: "geometry" }>) {
  const [a, b, c] = model.dimensions;
  switch (model.shape) {
    case "prism": return { value: a * b * c, surface: 2 * (a * b + a * c + b * c) };
    case "cylinder": return { value: Math.PI * a * a * b, surface: 2 * Math.PI * a * (a + b) };
    case "rightTriangle": return { value: Math.hypot(a, b), surface: a * a + b * b };
    case "circle": return { value: Math.PI * a * a, surface: 2 * Math.PI * a };
  }
}

export function geometryDimensions(model: Extract<MathModel, { mode: "geometry" }>): number[] {
  return model.dimensions.slice(0, model.shape === "prism" ? 3 : model.shape === "circle" ? 1 : 2);
}

export function rounded(value: number, precision: number): number {
  return Number(value.toFixed(precision));
}

export function functionFormula(family: FunctionFamily): string {
  return ({linear:"u",quadratic:"u²",cubic:"u³",absolute:"|u|",exponential:"2^u",logarithmic:"log₂(u)",rational:"1/u",sine:"sin(u)",cosine:"cos(u)"})[family];
}

export function histogram(data: readonly number[]) {
  const min=Math.min(...data), max=Math.max(...data);
  const count=min===max?1:Math.ceil(Math.sqrt(data.length));
  const width=min===max?1:(max-min)/count;
  return Array.from({length:count},(_,i)=>({start:min+i*width,end:min+(i+1)*width,count:data.filter(value=>value>=min+i*width&&(i===count-1?value<=max:value<min+(i+1)*width)).length}));
}

export type MathRow = { label: string; x: number; y: number | null };
export function mathControls(model: MathModel): { key: string; min: number; max: number; initial: number }[] {
  switch (model.mode) {
    case "ratio": return [{ key: "factor", min: 1, max: 12, initial: 4 }];
    case "equation": return [{ key: "x", min: -20, max: 20, initial: 0 }];
    case "function": return ["a", "b", "h", "k"].map(key => ({ key, min: -6, max: 6, initial: key === "a" || key === "b" ? 1 : 0 }));
    case "trigonometry": return [{ key: "angle", min: 0, max: 360, initial: 0 }];
    default: return [];
  }
}

export function initialMathWork(model: MathModel): Record<string, number> {
  return Object.fromEntries(mathControls(model).map(field => [field.key, field.initial]));
}

export type Notation = { kind: "fraction" | "power" | "root" | "subscript"; first: number; second: number };
export const notationSchema = z.object({ kind: z.enum(["fraction", "power", "root", "subscript"]), first: finite, second: finite }).strict();
export function notationText(notation: Notation): string {
  switch (notation.kind) {
    case "fraction": return `(${notation.first}) / (${notation.second})`;
    case "power": return `(${notation.first}) ^ (${notation.second})`;
    case "root": return `√(${notation.first})`;
    case "subscript": return `${notation.first}_[${notation.second}]`;
  }
}

export function mathRows(model: MathModel, work: Record<string, number>): MathRow[] {
  switch (model.mode) {
    case "ratio": return [1, 2, 3, work.factor ?? 4].map(factor => ({ label: String(factor), x: model.first * factor, y: model.second * factor }));
    case "rational": return [{ label: "left", x: 0, y: model.left }, { label: "right", x: model.left, y: model.left + model.right }];
    case "equation": return [{ label: "left", x: work.x ?? 0, y: model.leftCoefficient * (work.x ?? 0) + model.leftConstant }, { label: "right", x: work.x ?? 0, y: model.rightCoefficient * (work.x ?? 0) + model.rightConstant }];
    case "function": return [-2, -1, 0, 1, 2].map(x => ({ label: String(x), x, y: functionValue(model.family, x, work.a ?? 1, work.b ?? 1, work.h ?? 0, work.k ?? 0) }));
    case "geometry": return geometryDimensions(model).map((value, i) => ({ label: String(i + 1), x: i + 1, y: value }));
    case "statistics": return model.data.map((value, i) => ({ label: String(i + 1), x: i + 1, y: value }));
    case "probability": {
      const trials = probabilityTrials(model.outcomes, model.seed, work.trials ?? 0);
      return Array.from({ length: model.outcomes }, (_, i) => ({ label: String(i + 1), x: i + 1, y: trials.filter(n => n === i + 1).length }));
    }
    case "trigonometry": {
      const radians = (work.angle ?? 0) * Math.PI / 180;
      return [{ label: "cos", x: work.angle ?? 0, y: model.radius * Math.cos(radians) }, { label: "sin", x: work.angle ?? 0, y: model.radius * Math.sin(radians) }];
    }
    case "proof": return [];
  }
}
