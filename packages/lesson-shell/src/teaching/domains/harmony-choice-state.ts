import { z } from "zod";
import { decisionFacts, capableHelpers, requestComplete, SHARE_ACTIONS, shareFacts, settingActions } from "./harmony-choice-engine.js";
const text = (max = 250) => z.string().trim().min(1).max(max);
const ids = z.array(text(40)).max(12);
const unique = (values: string[]) => new Set(values).size === values.length;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const decisionStateSchema = z.object({
  person: text(40), scene: text(700), criteria: z.array(z.object({ id: text(40), text: text(), priority: z.enum(["must", "nice"]) }).strict()).min(1).max(8),
  options: z.array(z.object({ id: text(40), label: text(), meets: ids, shortTerm: text(), longTerm: text(), affected: z.array(text(60)).min(1).max(8) }).strict()).min(2).max(6),
  evidence: z.object({ text: text(), optionId: text(40), adds: ids, removes: ids }).strict().nullable(), phase: z.enum(["before", "after"]), selectedId: z.string().max(40),
  feasibleIds: ids, preferredIds: ids, matchedCounts: z.array(z.object({ optionId: text(40), count: z.number().int().min(0).max(8) }).strict()).max(6),
}).strict().superRefine((s, c) => {
  const criteria = s.criteria.map(v => v.id), options = s.options.map(v => v.id), e = s.evidence;
  if (!unique(criteria) || !unique(options) || !s.criteria.some(v => v.priority === "must") || (s.selectedId && !options.includes(s.selectedId)) || s.options.some(o => !unique(o.meets) || o.meets.some(id => !criteria.includes(id)) || !unique(o.affected)) || (e && (!options.includes(e.optionId) || !unique(e.adds) || !unique(e.removes) || [...e.adds, ...e.removes].some(id => !criteria.includes(id)) || e.adds.some(id => e.removes.includes(id)))) || (s.phase === "after" && !e)) c.addIssue({ code: "custom", message: "Invalid decision references" });
  const derived = decisionFacts(s);
  if (!same([s.feasibleIds, s.preferredIds, s.matchedCounts], [derived.feasibleIds, derived.preferredIds, derived.matchedCounts])) c.addIssue({ code: "custom", message: "Decision display must match criteria and evidence" });
});
export const requestStateSchema = z.object({
  person: text(40), scene: text(700), need: text(), helpers: z.array(z.object({ id: text(40), role: text(80), canHelpWith: z.array(text()).max(8), available: z.boolean() }).strict()).min(2).max(6),
  selectedHelper: text(40), parts: z.object({ need: z.string().trim().max(250), ask: z.string().trim().max(250), when: z.string().trim().max(100) }).strict(),
  primaryId: text(40), alternativeId: text(40), escalation: text(), capableIds: ids, complete: z.boolean(), safetyConcern: z.boolean(),
}).strict().superRefine((s, c) => {
  const alternative = s.helpers.find(h => h.id === s.alternativeId), primary = s.helpers.find(h => h.id === s.primaryId);
  if (!primary || !primary.canHelpWith.includes(s.need) || s.primaryId === s.alternativeId || primary.role === alternative?.role || /https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{3}[- ]?\d{3}[- ]?\d{4}\b/i.test(JSON.stringify(s))) c.addIssue({ code: "custom", message: "Use distinct helper roles, not real contacts" });
  if (!unique(s.helpers.map(h => h.id)) || !s.helpers.some(h => h.id === s.selectedHelper) || !alternative?.available || !alternative.canHelpWith.includes(s.need) || s.helpers.some(h => !unique(h.canHelpWith) || !/teacher|librarian|counsell?or|nurse|coordinator|supervisor|mentor|coach|advis[oe]r|adult|staff|assistant|tutor|leader|caregiver|worker/i.test(h.role)) || !/trusted adult/i.test(s.escalation)) c.addIssue({ code: "custom", message: "Requests require valid helper roles and an available fallback" });
  if (!same(s.capableIds, capableHelpers(s)) || s.complete !== requestComplete(s)) c.addIssue({ code: "custom", message: "Request display must match helper capacity and request parts" });
});
export const shareStateSchema = z.object({
  fictional: z.literal(true), person: text(40), scene: text(700), audience: text(100),
  context: z.object({ selected: text(100), fuller: text(150) }).strict().nullable(), selectedScope: z.enum(["selected_moment", "whole_life"]),
  items: z.array(z.object({ id: text(40), label: text(), private: z.boolean() }).strict()).min(1).max(8),
  people: z.array(z.object({ id: text(40), name: text(40), consent: z.enum(["yes", "no", "unknown"]) }).strict()).max(8),
  harmful: z.boolean(), selectedAction: z.enum(SHARE_ACTIONS), requiredAction: z.enum(SHARE_ACTIONS), privateIds: ids, missingConsentIds: ids,
}).strict().superRefine((s, c) => {
  if ((!s.context && s.selectedScope !== "selected_moment") || (s.context && (s.context.selected === s.context.fuller || !s.people.length))) c.addIssue({ code: "custom", message: "Curated comparisons require a distinct fuller account and a fictional person" });
  if (!unique(s.items.map(i => i.id)) || !unique(s.people.map(p => p.id)) || /https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{3}[- ]?\d{3}[- ]?\d{4}\b/i.test(JSON.stringify(s))) c.addIssue({ code: "custom", message: "Use fictional cards without account, contact or publishing links" });
  const facts = shareFacts(s);
  if (!same([s.requiredAction, s.privateIds, s.missingConsentIds], [facts.requiredAction, facts.privateIds, facts.missingConsentIds])) c.addIssue({ code: "custom", message: "Sharing display must match privacy, consent and harm" });
});
export const settingStateSchema = z.object({
  person: text(40), scene: text(700), setting: text(100),
  expectations: z.array(z.object({ id: text(40), text: text(), source: z.enum(["written", "unwritten"]), verified: z.boolean() }).strict()).min(1).max(8), focusExpectation: text(40),
  actions: z.array(z.object({ id: text(40), label: text(), matches: ids, method: z.enum(["act", "observe", "ask"]) }).strict()).min(2).max(6), selectedId: z.string().max(40), fittingIds: ids,
}).strict().superRefine((s, c) => {
  const expectations = s.expectations.map(e => e.id);
  if (!unique(expectations) || !unique(s.actions.map(a => a.id)) || !expectations.includes(s.focusExpectation) || (s.selectedId && !s.actions.some(a => a.id === s.selectedId)) || s.actions.some(a => !unique(a.matches) || a.matches.some(id => !expectations.includes(id))) || !s.actions.some(a => a.method === "ask") || !s.actions.some(a => a.method === "observe")) c.addIssue({ code: "custom", message: "Settings require valid expectations and ways to ask or observe" });
  if (!same(s.fittingIds, settingActions(s))) c.addIssue({ code: "custom", message: "Setting display must match verified expectations" });
});
