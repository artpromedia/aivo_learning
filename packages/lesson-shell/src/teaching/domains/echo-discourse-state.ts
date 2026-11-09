import { z } from "zod";
import { CONVERSATION_FUNCTIONS } from "./echo-discourse-engine.js";
const text = (max = 120) => z.string().min(1).max(max);
const refs = z.array(text(40)).max(8);
const unique = (values: readonly string[]) => new Set(values).size === values.length;
const safeCopy = (s: unknown) => !/eye contact|act normal|normal voice|good children|must obey|wrong accent|wrong dialect|speak properly|socially appropriate|normal social/i.test(JSON.stringify(s));
export const conversationStateSchema = z.object({
  situation: text(200), turns: z.array(z.object({ id: text(40), speaker: z.enum(["you", "partner"]), text: text(200), topic: text(60) }).strict()).min(1).max(8),
  sharedFacts: z.array(z.object({ id: text(40), text: text(160), knownBy: z.enum(["you", "partner", "both"]) }).strict()).min(1).max(8), breakdown: z.boolean(),
  candidates: z.array(z.object({ id: text(40), text: text(60), function: z.enum(CONVERSATION_FUNCTIONS), topic: text(60), facts: refs, refersTo: text(40).nullable(), partnerReply: text(160) }).strict()).min(2).max(4),
  goal: z.object({ function: z.enum(CONVERSATION_FUNCTIONS), topic: text(60), requiredFacts: refs, respondTo: text(40).nullable(), addNew: z.boolean() }).strict(), selectedTurn: text(40).nullable(),
}).strict().superRefine((s, ctx) => {
  const fact = (id: string) => s.sharedFacts.some(f => f.id === id);
  const turn = (id: string | null) => id === null || s.turns.some(t => t.id === id);
  if (!unique(s.turns.map(t => t.id)) || !unique(s.sharedFacts.map(f => f.id)) || !unique(s.candidates.map(c => c.id)) || s.candidates.some(c => !unique(c.facts) || c.facts.some(id => !fact(id)) || !turn(c.refersTo)) || s.goal.requiredFacts.some(id => !fact(id)) || !turn(s.goal.respondTo) || s.selectedTurn !== null && !s.candidates.some(c => c.id === s.selectedTurn)) ctx.addIssue({ code: "custom", message: "Invalid conversation references" });
  if (!safeCopy(s)) ctx.addIssue({ code: "custom", message: "Conversation teaching must respect communication autonomy" });
});
const link = z.object({ from: text(40), to: text(40), type: z.enum(["then", "because", "so", "but"]) }).strict();
export const storyStateSchema = z.object({
  situation: text(200), events: z.array(z.object({ id: text(40), text: text(24), detail: text(200), facts: refs, medium: z.enum(["text", "picture", "chart"]) }).strict()).min(2).max(6),
  constraints: z.array(z.object({ from: text(40), to: text(40) }).strict()).max(12), causalLinks: z.array(link).max(8),
  claims: z.array(z.object({ id: text(40), text: text(60), requires: refs, audience: text(60) }).strict()).min(1).max(4),
  plans: z.array(z.object({ id: text(40), order: refs, links: z.array(link).max(8), organizer: z.object({ claim: text(40), evidence: refs, audience: text(60) }).strict() }).strict()).min(2).max(4),
  goal: z.object({ mode: z.enum(["sequence", "causal", "evidence", "audience"]), audience: text(60), requiredFacts: refs }).strict(), selectedPlan: text(40).nullable(),
}).strict().superRefine((s, ctx) => {
  const event = (id: string) => s.events.some(e => e.id === id);
  const fact = (id: string) => s.events.some(e => e.facts.includes(id));
  const validLink = (l: { from: string; to: string }) => event(l.from) && event(l.to) && l.from !== l.to;
  if (!unique(s.events.map(e => e.id)) || !unique(s.claims.map(c => c.id)) || !unique(s.plans.map(p => p.id)) || [...s.constraints, ...s.causalLinks].some(l => !validLink(l)) || s.claims.some(c => c.requires.some(id => !fact(id))) || s.goal.requiredFacts.some(id => !fact(id)) || s.plans.some(p => !unique(p.order) || p.order.some(id => !event(id)) || !unique(p.organizer.evidence) || p.organizer.evidence.some(id => !event(id)) || !s.claims.some(c => c.id === p.organizer.claim) || p.links.some(l => !validLink(l))) || s.selectedPlan !== null && !s.plans.some(p => p.id === s.selectedPlan)) ctx.addIssue({ code: "custom", message: "Invalid story references" });
  if (!safeCopy(s)) ctx.addIssue({ code: "custom", message: "Story teaching must respect communication autonomy" });
});
