export const CONSENT_ACTIONS = ["proceed", "accept_no", "ask_once", "choose_other", "get_trusted_adult"] as const;
export type ConsentAction = typeof CONSENT_ACTIONS[number];
export const CONSENT_MISCONCEPTIONS = ["silence_is_yes", "pressure_is_permission", "ignore_answer"] as const;
export const CONVERSATION_MISCONCEPTIONS = ["repeat_is_repair", "ignore_mismatch", "blame_listener"] as const;
export const PERSPECTIVE_MISCONCEPTIONS = ["shared_knowledge", "assumption_is_fact", "ignore_received_fact", "mind_reading"] as const;
export const NEGOTIATION_MISCONCEPTIONS = ["one_need_only", "promise_is_repair", "unsafe_compromise"] as const;
export interface ConsentState {
  person: string; scene: string; ask: string; answer: "yes" | "no" | "unsure" | "none"; pressure: boolean; harm: boolean;
  selectedAction: ConsentAction; validActions: ConsentAction[];
}
export function consentActions(s: ConsentState): ConsentAction[] {
  if (s.harm || s.pressure) return ["get_trusted_adult"];
  if (s.answer === "yes") return ["proceed"];
  if (s.answer === "no") return ["accept_no", "choose_other"];
  return ["ask_once"];
}
export function consentMessage(s: ConsentState): string {
  const ask = `“${s.ask}”`;
  switch (s.selectedAction) {
    case "proceed": return `${s.person} can go ahead with ${ask} now, and can still stop.`;
    case "accept_no": return `${s.person} respects the no to ${ask}.`;
    case "choose_other": return `${s.person} chooses another activity instead of ${ask}.`;
    case "ask_once": return `${s.person} pauses and checks once about ${ask}, without pressure.`;
    case "get_trusted_adult": return `${s.person} stops ${ask} and gets a trusted adult.`;
  }
}
export interface ConversationState {
  scene: string; turns: { id: string; speaker: string; text: string; modality: "text" | "AAC" | "gesture" }[];
  intended: string; understood: string; mismatch: string;
  repairs: { id: string; text: string; addresses: string[]; method: "clarify" | "restate" | "check" | "repeat" | "blame" }[];
  selectedId: string; clarifyingIds: string[];
}
export function clarifyingRepairs(s: ConversationState): string[] {
  return s.repairs.filter(r => ["clarify", "restate", "check"].includes(r.method) && r.addresses.includes(s.mismatch)).map(r => r.id);
}
export function conversationMessage(s: ConversationState): string { return s.repairs.find(r => r.id === s.selectedId)?.text ?? ""; }
export interface PerspectiveState {
  scene: string; people: { id: string; name: string }[];
  facts: { id: string; text: string; knownBy: string[] }[]; assumptions: { id: string; text: string }[];
  focusPerson: string; focusItem: string; goal: "status" | "question"; question: string;
  selected: "known" | "unknown" | "assumed" | "question";
  knownIds: string[]; unknownIds: string[]; assumedIds: string[]; safetyConcern: boolean;
}
export function perspectiveFacts(s: PerspectiveState): { knownIds: string[]; unknownIds: string[]; assumedIds: string[] } {
  return { knownIds: s.facts.filter(f => f.knownBy.includes(s.focusPerson)).map(f => f.id), unknownIds: s.facts.filter(f => !f.knownBy.includes(s.focusPerson)).map(f => f.id), assumedIds: s.assumptions.map(a => a.id) };
}
export function perspectiveStatus(s: PerspectiveState): PerspectiveState["selected"] {
  if (s.goal === "question") return "question";
  if (s.assumptions.some(a => a.id === s.focusItem)) return "assumed";
  return s.facts.find(f => f.id === s.focusItem)!.knownBy.includes(s.focusPerson) ? "known" : "unknown";
}
export function perspectiveMessage(s: PerspectiveState): string {
  if (s.selected === "question") return s.question;
  const name = s.people.find(p => p.id === s.focusPerson)?.name ?? "";
  const item = [...s.facts, ...s.assumptions].find(f => f.id === s.focusItem)?.text ?? "";
  if (s.selected === "known") return `${name} has heard that ${item}.`;
  if (s.selected === "unknown") return `The record does not show whether ${name} has heard that ${item}.`;
  return `The claim that ${item} is an unverified guess.`;
}
export interface NegotiationState {
  scene: string; parties: { id: string; name: string; needs: { id: string; text: string }[] }[];
  options: { id: string; label: string; meets: string[]; protective: boolean; repairAction: string | null; requiresForgiveness: false }[];
  unsafe: boolean; powerImbalance: boolean; repairRequired: boolean; selectedId: string; fittingIds: string[];
}
export function negotiationOptions(s: NegotiationState): string[] {
  const needs = s.parties.flatMap(p => p.needs.map(n => n.id));
  return s.options.filter(o => s.unsafe || s.powerImbalance ? o.protective : !o.protective && needs.every(n => o.meets.includes(n)) && (!s.repairRequired || !!o.repairAction?.trim())).map(o => o.id);
}
export function negotiationMessage(s: NegotiationState): string { return s.options.find(o => o.id === s.selectedId)?.label ?? ""; }
function same(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }
export function consentSatisfies(t: ConsentState, r: ConsentState): boolean {
  return same([t.person, t.scene, t.ask, t.answer, t.pressure, t.harm], [r.person, r.scene, r.ask, r.answer, r.pressure, r.harm]) && consentActions(t).includes(r.selectedAction);
}
export function conversationSatisfies(t: ConversationState, r: ConversationState): boolean {
  return same([t.scene, t.turns, t.intended, t.understood, t.mismatch, t.repairs], [r.scene, r.turns, r.intended, r.understood, r.mismatch, r.repairs]) && clarifyingRepairs(t).includes(r.selectedId);
}
export function perspectiveSatisfies(t: PerspectiveState, r: PerspectiveState): boolean {
  return same([t.scene, t.people, t.facts, t.assumptions, t.focusPerson, t.focusItem, t.goal, t.question, t.safetyConcern], [r.scene, r.people, r.facts, r.assumptions, r.focusPerson, r.focusItem, r.goal, r.question, r.safetyConcern]) && r.selected === perspectiveStatus(t);
}
export function negotiationSatisfies(t: NegotiationState, r: NegotiationState): boolean {
  return same([t.scene, t.parties, t.options, t.unsafe, t.powerImbalance, t.repairRequired], [r.scene, r.parties, r.options, r.unsafe, r.powerImbalance, r.repairRequired]) && negotiationOptions(t).includes(r.selectedId);
}
