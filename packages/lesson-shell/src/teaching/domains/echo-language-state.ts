import { z } from "zod";
import { FEATURE_KEYS, sentenceVerb, semanticMatches } from "./echo-language-engine.js";

const text = (max = 120) => z.string().min(1).max(max);
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;
export const directionStateSchema = z.object({
  situation: text(200),
  objects: z.array(z.object({ id: text(40), name: text(30), color: text(20), size: z.enum(["small", "large"]), position: text(40) }).strict()).min(1).max(8),
  instructions: z.array(z.object({ verb: z.enum(["point", "move"]), objectRef: text(40), relation: text(40).optional() }).strict()).min(1).max(4),
  connector: z.enum(["first-then", "before", "after", "if"]), condition: z.boolean(),
  goal: z.object({ mode: z.enum(["follow", "clarify"]), missing: z.enum(["place", "object", "order"]).nullable() }).strict(),
  selectedOrder: z.array(z.number().int().nonnegative()).max(4), question: z.enum(["place", "object", "order"]).nullable(),
  guessedPlace: text(40).optional(),
}).strict().superRefine((s, ctx) => {
  if (!unique(s.objects.map(o => o.id)) || !unique(s.selectedOrder) || s.instructions.some(step => !s.objects.some(o => o.id === step.objectRef)) || s.selectedOrder.some(i => i >= s.instructions.length)) ctx.addIssue({ code: "custom", message: "Invalid direction references" });
  if ((s.goal.mode === "clarify") !== (s.goal.missing !== null)) ctx.addIssue({ code: "custom", message: "Clarification requires an information gap" });
});
const features = z.object({ category: text(), function: text(), parts: text(), location: text(), attribute: text() }).strict();
export const semanticStateSchema = z.object({
  situation: text(200), targetWord: text(40), features,
  candidates: z.array(z.object({ word: text(40), features }).strict()).min(2).max(4),
  relation: z.enum(["category", "synonym", "antonym"]), focus: z.array(z.enum(FEATURE_KEYS)).min(1).max(5), selectedWord: text(40).nullable(),
}).strict().superRefine((s, ctx) => {
  if (!unique(s.candidates.map(c => c.word)) || !unique(s.focus) || (s.selectedWord !== null && !s.candidates.some(c => c.word === s.selectedWord)) || semanticMatches(s).length !== 1) ctx.addIssue({ code: "custom", message: "Semantic task needs one feature-supported candidate" });
});
export const sentenceStateSchema = z.object({
  situation: text(200), units: z.array(z.object({ id: text(40), text: text(60), role: z.enum(["subject", "verb", "object", "connector", "clause", "ending"]) }).strict()).min(2).max(14),
  order: z.array(text(40)).max(8), time: z.enum(["past", "now", "future"]), number: z.enum(["one", "many"]), connectorMeaning: z.enum(["cause", "contrast", "time", "condition"]).nullable(),
  goal: z.object({ mode: z.enum(["plural", "sentence"]), noun: z.string().max(30), subject: z.string().max(40), verb: z.string().max(30), object: z.string().max(40), clause: text(40).nullable() }).strict(),
}).strict().superRefine((s, ctx) => {
  const role = (id: string, expected: string) => s.units.some(u => u.id === id && u.role === expected);
  if (!unique(s.units.map(u => u.id)) || !unique(s.order) || s.order.some(id => !s.units.some(u => u.id === id))) ctx.addIssue({ code: "custom", message: "Invalid sentence references" });
  if (s.goal.mode === "plural" ? !s.goal.noun : !role(s.goal.subject, "subject") || !role(s.goal.object, "object") || !sentenceVerb(s.goal.verb, s.time, s.number) || (s.connectorMeaning !== null && (!s.goal.clause || !role(s.goal.clause, "clause")))) ctx.addIssue({ code: "custom", message: "Invalid sentence goal" });
});
const fact = z.object({ key: text(50), value: text(120) }).strict();
export const listeningStateSchema = z.object({
  situation: text(200), segments: z.array(z.object({ id: text(40), speaker: text(40), text: text(280), facts: z.array(fact).min(1).max(6), medium: z.enum(["text", "chart", "notice"]), checked: z.boolean() }).strict()).min(1).max(6),
  questionType: z.enum(["main idea", "detail", "sequence", "inference", "idiom", "fact-opinion"]),
  meanings: z.array(z.object({ id: text(40), text: text(60), evidenceSegment: z.array(text(40)).min(1).max(6), claim: fact, reading: z.enum(["literal", "intended"]) }).strict()).min(2).max(4),
  rules: z.array(z.object({ when: fact, then: fact }).strict()).max(4),
  goal: z.object({ key: text(50), minimumSources: z.number().int().min(1).max(6), requireChecked: z.boolean() }).strict(), selectedMeaning: text(40).nullable(),
}).strict().superRefine((s, ctx) => {
  if (!unique(s.segments.map(segment => segment.id)) || !unique(s.meanings.map(m => m.id)) || s.meanings.some(m => !unique(m.evidenceSegment) || m.evidenceSegment.some(id => !s.segments.some(segment => segment.id === id))) || (s.selectedMeaning !== null && !s.meanings.some(m => m.id === s.selectedMeaning))) ctx.addIssue({ code: "custom", message: "Invalid listening evidence references" });
});
