import { z } from "zod";
import { CONSENT_ACTIONS, consentActions, clarifyingRepairs, perspectiveFacts, negotiationOptions } from "./harmony-interaction-engine.js";

const text = (max = 200) => z.string().trim().min(1).max(max);
const ids = z.array(text(40)).max(12);
const unique = (v: string[]) => new Set(v).size === v.length;
export const consentStateSchema = z.object({ person: text(40), scene: text(500), ask: text(100), answer: z.enum(["yes", "no", "unsure", "none"]), pressure: z.boolean(), harm: z.boolean(), selectedAction: z.enum(CONSENT_ACTIONS), validActions: z.array(z.enum(CONSENT_ACTIONS)).min(1).max(5) }).strict().superRefine((s, c) => {
  if (JSON.stringify(s.validActions) !== JSON.stringify(consentActions(s))) c.addIssue({ code: "custom", message: "Permission display must match engine" });
});
export const conversationStateSchema = z.object({
  scene: text(500), turns: z.array(z.object({ id: text(40), speaker: text(40), text: text(), modality: z.enum(["text", "AAC", "gesture"]) }).strict()).min(2).max(8),
  intended: text(), understood: text(), mismatch: text(60),
  repairs: z.array(z.object({ id: text(40), text: text(), addresses: z.array(text(60)).max(4), method: z.enum(["clarify", "restate", "check", "repeat", "blame"]) }).strict()).min(2).max(4),
  selectedId: text(40), clarifyingIds: ids,
}).strict().superRefine((s, c) => {
  if (!unique(s.turns.map(t => t.id)) || !unique(s.repairs.map(r => r.id)) || !s.repairs.some(r => r.id === s.selectedId) || s.repairs.some(r => !unique(r.addresses) || r.addresses.some(a => a !== s.mismatch))) c.addIssue({ code: "custom", message: "Invalid transcript or repair references" });
  if (JSON.stringify(s.clarifyingIds) !== JSON.stringify(clarifyingRepairs(s))) c.addIssue({ code: "custom", message: "Repair display must match engine" });
});
export const perspectiveStateSchema = z.object({
  scene: text(500), people: z.array(z.object({ id: text(40), name: text(40) }).strict()).min(2).max(8),
  facts: z.array(z.object({ id: text(40), text: text(120), knownBy: ids }).strict()).min(1).max(12),
  assumptions: z.array(z.object({ id: text(40), text: text(120) }).strict()).max(12),
  focusPerson: text(40), focusItem: text(40), goal: z.enum(["status", "question"]), question: text(), selected: z.enum(["known", "unknown", "assumed", "question"]),
  knownIds: ids, unknownIds: ids, assumedIds: ids, safetyConcern: z.boolean(),
}).strict().superRefine((s, c) => {
  const people = s.people.map(p => p.id), items = [...s.facts, ...s.assumptions].map(f => f.id);
  if (!unique(people) || !unique(items) || !people.includes(s.focusPerson) || !items.includes(s.focusItem) || s.facts.some(f => !unique(f.knownBy) || f.knownBy.some(id => !people.includes(id)))) c.addIssue({ code: "custom", message: "Invalid knowledge references" });
  const facts = perspectiveFacts(s);
  if (JSON.stringify([s.knownIds, s.unknownIds, s.assumedIds]) !== JSON.stringify([facts.knownIds, facts.unknownIds, facts.assumedIds])) c.addIssue({ code: "custom", message: "Knowledge display must match engine" });
});
export const negotiationStateSchema = z.object({
  scene: text(500), parties: z.array(z.object({ id: text(40), name: text(40), needs: z.array(z.object({ id: text(40), text: text(100) }).strict()).min(1).max(4) }).strict()).min(2).max(6),
  options: z.array(z.object({ id: text(40), label: text(), meets: ids, protective: z.boolean(), repairAction: text().nullable(), requiresForgiveness: z.literal(false) }).strict()).min(2).max(6),
  unsafe: z.boolean(), powerImbalance: z.boolean(), repairRequired: z.boolean(), selectedId: text(40), fittingIds: ids,
}).strict().superRefine((s, c) => {
  const needs = s.parties.flatMap(p => p.needs.map(n => n.id));
  if (!unique(s.parties.map(p => p.id)) || !unique(needs) || !unique(s.options.map(o => o.id)) || !s.options.some(o => o.id === s.selectedId) || s.options.some(o => !unique(o.meets) || o.meets.some(n => !needs.includes(n)))) c.addIssue({ code: "custom", message: "Invalid negotiation references" });
  if (s.options.some(o => o.protective && !/trusted adult/i.test(o.label))) c.addIssue({ code: "custom", message: "Protective support must name a trusted adult" });
  if (JSON.stringify(s.fittingIds) !== JSON.stringify(negotiationOptions(s))) c.addIssue({ code: "custom", message: "Option display must match engine" });
});
