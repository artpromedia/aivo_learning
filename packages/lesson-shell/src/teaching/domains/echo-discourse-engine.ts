export const CONVERSATION_MISCONCEPTIONS = ["repeat_without_adding", "question_without_reference", "assume_shared_information", "change_topic", "support_requires_disclosure"] as const;
export const STORY_MISCONCEPTIONS = ["reverse_events", "then_means_because", "nearby_fact_supports_claim", "audience_changes_facts"] as const;
export const CONVERSATION_FUNCTIONS = ["share", "question", "repair", "advocate", "boundary", "invite", "summarize"] as const;
export type ConversationFunction = typeof CONVERSATION_FUNCTIONS[number];
export interface ConversationState {
  situation: string;
  turns: { id: string; speaker: "you" | "partner"; text: string; topic: string }[];
  sharedFacts: { id: string; text: string; knownBy: "you" | "partner" | "both" }[];
  breakdown: boolean;
  candidates: { id: string; text: string; function: ConversationFunction; topic: string; facts: string[]; refersTo: string | null; partnerReply: string }[];
  goal: { function: ConversationFunction; topic: string; requiredFacts: string[]; respondTo: string | null; addNew: boolean };
  selectedTurn: string | null;
}
export function conversationTurn(s: ConversationState) { return s.candidates.find(c => c.id === s.selectedTurn); }
export function conversationMessage(s: ConversationState): string { return conversationTurn(s)?.text ?? ""; }
export function conversationNewFacts(s: ConversationState): string[] {
  return conversationTurn(s)?.facts.filter(id => s.sharedFacts.find(f => f.id === id)?.knownBy !== "both") ?? [];
}
function context(s: object, omitted: string): string { return JSON.stringify(Object.fromEntries(Object.entries(s).filter(([key]) => key !== omitted))); }
export function conversationFits(task: ConversationState, response: ConversationState): boolean {
  if (context(task, "selectedTurn") !== context(response, "selectedTurn")) return false;
  const turn = conversationTurn(response);
  return !!turn && turn.function === task.goal.function && turn.topic === task.goal.topic &&
    task.goal.requiredFacts.every(id => turn.facts.includes(id)) &&
    (!task.goal.respondTo || turn.refersTo === task.goal.respondTo) &&
    (!task.goal.addNew || conversationNewFacts(response).length > 0) &&
    (turn.function !== "repair" || task.breakdown);
}
export type StoryLink = "then" | "because" | "so" | "but";
export interface StoryState {
  situation: string;
  events: { id: string; text: string; detail: string; facts: string[]; medium: "text" | "picture" | "chart" }[];
  constraints: { from: string; to: string }[];
  causalLinks: { from: string; to: string; type: StoryLink }[];
  claims: { id: string; text: string; requires: string[]; audience: string }[];
  plans: { id: string; order: string[]; links: { from: string; to: string; type: StoryLink }[]; organizer: { claim: string; evidence: string[]; audience: string } }[];
  goal: { mode: "sequence" | "causal" | "evidence" | "audience"; audience: string; requiredFacts: string[] };
  selectedPlan: string | null;
}
export function storyPlan(s: StoryState) { return s.plans.find(p => p.id === s.selectedPlan); }
export function storyEvidence(s: StoryState): string[] {
  return [...new Set(storyPlan(s)?.organizer.evidence.flatMap(id => s.events.find(e => e.id === id)?.facts ?? []) ?? [])];
}
export function storySequenceFits(s: StoryState): boolean {
  const order = storyPlan(s)?.order ?? [];
  return order.length === s.events.length && s.constraints.every(link => order.indexOf(link.from) < order.indexOf(link.to));
}
export function storyMessage(s: StoryState): string {
  const plan = storyPlan(s); if (!plan) return "";
  if (s.goal.mode === "sequence") return plan.order.map(id => s.events.find(e => e.id === id)!.text).join(" → ");
  if (s.goal.mode === "causal") return plan.links.map(link => `${s.events.find(e => e.id === link.from)!.text} ${link.type} ${s.events.find(e => e.id === link.to)!.text}`).join("; ");
  const claim = s.claims.find(c => c.id === plan.organizer.claim)!;
  return s.goal.mode === "audience" ? claim.text : `${claim.text}: ${plan.organizer.evidence.map(id => s.events.find(e => e.id === id)!.text).join(", ")}`;
}
export function storyFits(task: StoryState, response: StoryState): boolean {
  if (context(task, "selectedPlan") !== context(response, "selectedPlan")) return false;
  const plan = storyPlan(response); if (!plan || !storySequenceFits(response)) return false;
  const claim = task.claims.find(c => c.id === plan.organizer.claim);
  if (!claim || plan.organizer.audience !== task.goal.audience || claim.audience !== task.goal.audience) return false;
  const facts = storyEvidence(response);
  if (![...claim.requires, ...task.goal.requiredFacts].every(id => facts.includes(id))) return false;
  return task.goal.mode !== "causal" || task.causalLinks.length > 0 && task.causalLinks.every(expected => plan.links.some(link => link.from === expected.from && link.to === expected.to && link.type === expected.type)) && plan.links.every(link => task.causalLinks.some(expected => link.from === expected.from && link.to === expected.to && link.type === expected.type));
}
