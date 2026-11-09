import { z } from "zod";

const integer = z.number().int().min(0).max(1_000_000);
const small = z.number().int().min(1).max(20);
export const novaMathModelSchema = z.discriminatedUnion("tool", [
  z.object({ tool: z.literal("count"), view: z.enum(["tag", "peek", "ten-frame", "double-frame"]), quantity: small }).strict(),
  z.object({ tool: z.literal("line"), view: z.enum(["track", "open", "decimal"]), start: z.number().finite(), end: z.number().finite(), step: z.number().positive().max(1_000_000), from: z.number().finite() }).strict(),
  z.object({ tool: z.literal("bond"), total: small }).strict(),
  z.object({ tool: z.literal("place"), view: z.enum(["blocks", "regroup", "chart"]), quantity: integer, minPower: z.number().int().min(-2).max(0), maxPower: z.number().int().min(1).max(6) }).strict(),
  z.object({ tool: z.literal("array"), view: z.enum(["multiply", "divide"]), rows: small, columns: small, remainder: z.number().int().min(0).max(19) }).strict(),
  z.object({ tool: z.literal("tape"), parts: z.array(small).min(2).max(6) }).strict(),
  z.object({ tool: z.literal("fraction"), view: z.enum(["strip", "wall", "area", "set", "mixed", "add", "multiply", "decimal-grid"]), denominator: z.number().int().min(2).max(100), numerator: z.number().int().min(0).max(100), secondNumerator: z.number().int().min(0).max(100).default(0), secondDenominator: z.number().int().min(1).max(100).default(1) }).strict(),
  z.object({ tool: z.literal("shape"), view: z.enum(["sort", "compose", "symmetry", "coordinate"]), rows: z.number().int().min(2).max(8), columns: z.number().int().min(2).max(8), given: z.array(z.number().int().min(0).max(63)).max(64) }).strict(),
  z.object({ tool: z.literal("measure"), view: z.enum(["length", "balance", "units", "clock", "coins", "ruler-cm", "ruler-inch", "protractor", "scale", "liquid", "elapsed"]), left: integer, right: integer, unit: z.enum(["unit", "cm", "inch", "gram", "millilitre", "minute", "degree", "cent"]), step: z.number().positive().max(1000).default(1) }).strict(),
  z.object({ tool: z.literal("data"), view: z.enum(["picture", "tally", "bar", "line-plot"]), data: z.array(z.number().int().min(0).max(20)).min(2).max(6), step: z.number().positive().max(10).default(1) }).strict(),
  z.object({ tool: z.literal("solid"), view: z.enum(["area", "perimeter", "volume"]), rows: small, columns: small, depth: z.number().int().min(1).max(10).default(1) }).strict(),
  z.object({ tool: z.literal("machine"), operation: z.enum(["add", "multiply"]), operand: small, inputs: z.array(integer).min(2).max(6) }).strict(),
]).superRefine((model, ctx) => {
  const issue = (message: string) => ctx.addIssue({code:z.ZodIssueCode.custom,message});
  if (model.tool === "line" && (model.end <= model.start || model.from < model.start || model.from > model.end || (model.end-model.start)/model.step > 1000)) issue("Number-line bounds must contain the start and at most 1000 increments");
  if (model.tool === "array" && model.remainder >= model.columns) issue("Remainder must be less than the divisor");
  if (model.tool === "shape" && (new Set(model.given).size !== model.given.length || model.given.some(i => i >= model.rows*model.columns))) issue("Grid cells must be unique and in bounds");
});
export const novaMathActivitySchema = z.object({
  kind: z.literal("novaMath"),
  density: z.enum(["prek2", "g35"]),
  model: novaMathModelSchema,
}).strict();
export type NovaMathModel = z.infer<typeof novaMathModelSchema>;
export type NovaMathActivity = z.infer<typeof novaMathActivitySchema>;
export type NovaDraft = { values: Record<string, number>; cells: number[]; selected: number | null; placements: Record<string, number>; peek: boolean };
export type NovaAction = { type: "value"; key: string; value: number } | { type: "cell"; index: number } | { type: "select"; index: number } | { type: "place"; target: number } | { type: "peek" } | { type: "exchange"; power: number; direction: 1 | -1 };

export function createNovaDraft(model: NovaMathModel): NovaDraft {
  const values: Record<string, number> = {};
  if (model.tool === "place") for (let p = model.minPower; p <= model.maxPower; p++) values[`p${p}`] = 0;
  if (model.tool === "line") values.position = model.from;
  if (model.tool === "fraction") { values.numerator = 0; values.denominator = model.denominator; }
  if (model.tool === "bond") { values.left = 0; values.right = 0; }
  if (model.tool === "array") { values.answer = 0; values.quotient = 0; values.remainder = 0; }
  if (model.tool === "tape" || model.tool === "measure" || model.tool === "solid") values.answer = 0;
  if (model.tool === "machine") model.inputs.forEach((_,i) => { values[`row${i}`] = 0; });
  if (model.tool === "data") model.data.forEach((_,i) => { values[`row${i}`] = 0; });
  return { values, cells: [], selected: null, placements: {}, peek: false };
}

export function novaReduce(model: NovaMathModel, draft: NovaDraft, action: NovaAction): NovaDraft {
  switch (action.type) {
    case "value":
      return Number.isFinite(action.value) && Math.abs(action.value) <= 1_000_000
        ? { ...draft, values: { ...draft.values, [action.key]: action.value } } : draft;
    case "peek": return { ...draft, peek: !draft.peek };
    case "select": return model.tool === "shape" && model.view === "sort" && Number.isInteger(action.index) && action.index >= 0 && action.index < 6 ? { ...draft, selected: action.index } : draft;
    case "place": return draft.selected === null || !Number.isInteger(action.target) || action.target < 0 || action.target > 2 ? draft : { ...draft, placements: { ...draft.placements, [draft.selected]: action.target }, selected: null };
    case "cell": {
      const limit = model.tool === "count" ? model.view === "double-frame" ? 20 : model.view === "ten-frame" ? 10 : model.quantity : model.tool === "shape" ? model.rows*model.columns : model.tool === "array" || model.tool === "solid" ? model.rows*model.columns : 0;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= limit) return draft;
      const cells = draft.cells.includes(action.index) ? draft.cells.filter(x => x !== action.index) : [...draft.cells, action.index];
      return { ...draft, cells };
    }
    case "exchange": {
      if (model.tool !== "place" || action.power < model.minPower || action.power >= model.maxPower) return draft;
      const low = `p${action.power}`, high = `p${action.power + 1}`;
      const a = draft.values[low] ?? 0, b = draft.values[high] ?? 0;
      if ((action.direction === 1 && a < 10) || (action.direction === -1 && b < 1)) return draft;
      return { ...draft, values: { ...draft.values, [low]: a - 10 * action.direction, [high]: b + action.direction } };
    }
  }
}

export function novaResponse(model: NovaMathModel, draft: NovaDraft): { values: Record<string, number> } {
  const values = { ...draft.values };
  if (model.tool === "bond") values.sum = (values.left ?? 0) + (values.right ?? 0);
  if (model.tool === "count") { values.tagged = model.view==="peek" ? draft.values.tagged ?? 0 : draft.cells.length; }
  if (model.tool === "shape") {
    if (model.view === "sort") Object.entries(draft.placements).forEach(([key, value]) => { values[`item${key}`] = value; });
    else for (let i = 0; i < model.rows * model.columns; i++) values[`cell${i}`] = Number(draft.cells.includes(i));
  }
  if (model.tool === "place") values.total = Number(Object.entries(draft.values).reduce((sum, [key, n]) => sum + n * 10 ** Number(key.slice(1)), 0).toFixed(2));
  return { values };
}

export function novaFractionCorrect(expected: Record<string, number>, got: Record<string, number>): boolean {
  const a = expected.numerator, b = expected.denominator, c = got.numerator, d = got.denominator;
  return [a,b,c,d].every(n => Number.isSafeInteger(n) && Math.abs(n) <= 1_000_000) && b > 0 && d > 0 && a * d === c * b;
}

export function novaPatternId(model: NovaMathModel): string {
  return model.tool === "count" && (model.view === "ten-frame" || model.view === "double-frame") ? "frames" : model.tool;
}

/** Validate the raw manipulatives, not a client-computed total. */
export function novaRepresentationCorrect(model: NovaMathModel, got: Record<string, number>): boolean | null {
  if (model.tool === "bond") return Number.isSafeInteger(got.left) && Number.isSafeInteger(got.right) && got.left >= 0 && got.right >= 0 && got.left + got.right === model.total;
  if (model.tool === "place") {
    let total = 0;
    for (let p = model.minPower; p <= model.maxPower; p++) {
      const digit = got[`p${p}`];
      if (!Number.isSafeInteger(digit) || digit < 0 || digit > 99) return false;
      total += digit * 10 ** p;
    }
    return Math.abs(total-model.quantity) < 0.00001;
  }
  return null;
}
