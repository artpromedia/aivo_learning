import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema, type ChronoDisplay } from "./chrono-display-schema.js";

type Value = number | string | boolean;
export type CaseExpression = { literal: number | string } | { fact: string } | { op: "add" | "sub" | "mul" | "div" | "min" | "max" | "eq" | "lt" | "lte" | "gt" | "gte" | "and" | "or"; args: [CaseExpression, CaseExpression] };
const text = z.string().trim().min(1).max(2200);
const expression: z.ZodType<CaseExpression> = z.lazy(() => z.union([
  z.object({ literal: z.union([z.number().finite(), text]) }).strict(), z.object({ fact: text }).strict(),
  z.object({ op: z.enum(["add", "sub", "mul", "div", "min", "max", "eq", "lt", "lte", "gt", "gte", "and", "or"]), args: z.tuple([expression, expression]) }).strict(),
]));
const fragment = z.string().min(1).max(2200);
const parts = z.array(z.union([fragment, expression])).min(1).max(32);
const source = z.object({ title: text, author: text, citation: text, original: fragment.refine((value) => value.trim().length > 0), provenance: text }).strict();
const record = z.object({
  title: text, context: text, question: text, point: text, limit: text,
  givens: z.array(z.object({ id: text, label: text, value: z.union([z.number().finite(), text]), unit: text.optional() }).strict()).min(1).max(20),
  claims: z.array(z.object({ id: text, label: parts, predicate: expression, reason: parts, misconception: text }).strict()).min(2).max(5),
  sources: z.array(source).max(5),
}).strict();
export type ChronoCaseRecord = z.infer<typeof record>;
export function evaluateChronoCase(node: CaseExpression, facts: ReadonlyMap<string, number | string>, depth = 0): Value {
  if (depth > 16) throw new Error("Case expressions must be bounded");
  if ("literal" in node) return node.literal;
  if ("fact" in node) { if (!facts.has(node.fact)) throw new Error("Unknown case fact"); return facts.get(node.fact)!; }
  const a = evaluateChronoCase(node.args[0], facts, depth + 1); const b = evaluateChronoCase(node.args[1], facts, depth + 1);
  if (node.op === "eq") return typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-8 : a === b;
  if (node.op === "and" || node.op === "or") { if (typeof a !== "boolean" || typeof b !== "boolean") throw new Error("Logical claims require comparisons"); return node.op === "and" ? a && b : a || b; }
  if (typeof a !== "number" || typeof b !== "number") throw new Error("Arithmetic claims require numeric facts");
  if (node.op === "lt") return a < b; if (node.op === "lte") return a <= b; if (node.op === "gt") return a > b; if (node.op === "gte") return a >= b;
  const value = node.op === "add" ? a + b : node.op === "sub" ? a - b : node.op === "mul" ? a * b : node.op === "div" ? a / b : node.op === "min" ? Math.min(a, b) : Math.max(a, b);
  if (!Number.isFinite(value)) throw new Error("Case arithmetic must be finite"); return value;
}
const values = (input: ChronoCaseRecord) => new Map(input.givens.map((given) => [given.id, given.value]));
function realize(input: ChronoCaseRecord, pieces: z.infer<typeof parts>): string {
  const facts = values(input);
  return pieces.map((piece) => { const value = typeof piece === "string" ? piece : evaluateChronoCase(piece, facts); if (typeof value === "boolean") throw new Error("Claim labels cannot expose evaluated decisions"); return typeof value === "number" ? String(Math.round(value * 10000) / 10000) : value; }).join("");
}
export const chronoCaseRecordSchema = record.superRefine((input, ctx) => {
  try {
    if (new Set(input.givens.map((given) => given.id)).size !== input.givens.length || new Set(input.claims.map((claim) => claim.id)).size !== input.claims.length) throw new Error("Case IDs must be unique");
    const results = input.claims.map((claim) => { realize(input, claim.label); realize(input, claim.reason); const result = evaluateChronoCase(claim.predicate, values(input)); if (typeof result !== "boolean") throw new Error("Claims require a comparison"); return result; });
    if (!results.includes(true) || !results.includes(false)) throw new Error("A case needs supported and misconception-based readings");
  } catch (error) { ctx.addIssue({ code: "custom", message: error instanceof Error ? error.message : "Invalid case" }); }
});
export function chronoCaseChoices(input: ChronoCaseRecord) { return input.claims.map((claim) => ({ id: claim.id, label: realize(input, claim.label) })); }
export function chronoCaseFeedback(input: ChronoCaseRecord, id: string) {
  const claim = input.claims.find((candidate) => candidate.id === id);
  if (!claim) return { accepted: false, explanation: "Choose one of the readings provided for this record." };
  const accepted = evaluateChronoCase(claim.predicate, values(input)) === true;
  const supported = input.claims.find((candidate) => evaluateChronoCase(candidate.predicate, values(input)) === true);
  return { accepted, explanation: `${realize(input, claim.reason)} ${accepted ? "This fits what is shown here." : `That does not fit the question. The record that fits says: ${supported ? realize(input, supported.reason) : "no supported reading"}`} ${input.limit}` };
}
export function chronoCaseDisplay(input: ChronoCaseRecord, view: "inputs" | "worked"): ChronoDisplay {
  const supported = input.claims.find((claim) => chronoCaseFeedback(input, claim.id).accepted)!;
  return chronoDisplaySchema.parse({ title: input.title, context: `${input.context} ${input.question}`, rows: input.givens.map((given) => ({ label: given.label, detail: `${given.value}${given.unit ? ` ${given.unit}` : ""}` })), notes: view === "worked" ? [chronoCaseFeedback(input, supported.id).explanation] : [], sources: input.sources.map((entry) => ({ title: entry.title, byline: entry.author, citation: entry.citation, original: entry.original, provenance: entry.provenance })), lanes: [] });
}
const state = z.object({ title: text, caseRecord: chronoCaseRecordSchema, view: z.enum(["inputs", "worked"]), display: chronoDisplaySchema.optional() }).strict();
const beat = z.object({ id: text, caption: text, why: text.optional(), state }).strict();
const task = z.object({ id: text, action: z.literal("evaluate-evidence"), prompt: text, state, hints: z.tuple([text, text]), presentation: chronoTaskPresentationSchema.optional() }).strict();
export const chronoCaseModelSchema = z.object({ kind: z.enum(["chrono-civic-process", "chrono-economic-choice"]), construct: text, beats: z.array(beat).min(2).max(6), guided: task, fresh: task, misconception: z.object({ name: text, claim: text, explanation: text, reteach: z.array(beat).min(1).max(3) }).strict() }).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "Case teaching requires a reason" });
  if (model.guided.state.view !== "inputs" || model.fresh.state.view !== "inputs") ctx.addIssue({ code: "custom", message: "Case choices must not expose evaluated readings" });
  if (model.beats[0]?.state.caseRecord.question === model.fresh.state.caseRecord.question && JSON.stringify(model.beats[0]?.state.caseRecord.givens) === JSON.stringify(model.fresh.state.caseRecord.givens)) ctx.addIssue({ code: "custom", message: "Fresh case content must differ" });
});
export type ChronoCaseModel = z.infer<typeof chronoCaseModelSchema>;
export interface ChronoCaseExample { kind: ChronoCaseModel["kind"]; familyId: "CHR-09" | "CHR-10"; construct: string; cases: readonly [ChronoCaseRecord, ChronoCaseRecord, ChronoCaseRecord] }
export function generateChronoCaseModel(example: ChronoCaseExample): ChronoCaseModel {
  const [demo, guided, fresh] = example.cases.map((item) => chronoCaseRecordSchema.parse(item)) as [ChronoCaseRecord, ChronoCaseRecord, ChronoCaseRecord];
  const displayState = (item: ChronoCaseRecord, view: "inputs" | "worked") => ({ title: item.title, caseRecord: item, view });
  const supported = demo.claims.find((claim) => chronoCaseFeedback(demo, claim.id).accepted)!;
  const misconception = demo.claims.find((claim) => !chronoCaseFeedback(demo, claim.id).accepted)!;
  const reason = chronoCaseFeedback(demo, supported.id).explanation;
  const taskFor = (item: ChronoCaseRecord, id: string) => ({ id, action: "evaluate-evidence" as const, prompt: item.question, hints: [item.point, item.limit] as [string, string], state: displayState(item, "inputs") });
  return chronoCaseModelSchema.parse({ kind: example.kind, construct: example.construct, beats: [{ id: "record", caption: demo.question, state: displayState(demo, "inputs") }, { id: "reason", caption: reason, why: demo.point, state: displayState(demo, "worked") }], guided: taskFor(guided, "guided"), fresh: taskFor(fresh, "fresh"), misconception: { name: misconception.misconception, claim: `Someone says: “I would choose ‘${realize(demo, misconception.label)}’ for this question: ${demo.question}” Is that right?`, explanation: chronoCaseFeedback(demo, misconception.id).explanation, reteach: [{ id: "check-record", caption: reason, why: demo.point, state: displayState(demo, "worked") }] } });
}
