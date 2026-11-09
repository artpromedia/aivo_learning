export const DECISION_MISCONCEPTIONS = ["nice_over_must", "misses_required_condition", "ignore_evidence", "one_right_path"] as const;
export const REQUEST_MISCONCEPTIONS = ["hint_is_request", "any_helper_can_help", "no_backup"] as const;
export const SHARE_MISCONCEPTIONS = ["audience_erases_privacy", "silence_is_consent", "harm_is_just_a_joke", "consent_is_never_enough", "curated_is_complete"] as const;
export const SETTING_MISCONCEPTIONS = ["one_rule_everywhere", "ignore_local_expectation", "guess_is_rule", "custom_is_compulsory"] as const;
export interface DecisionState {
  person: string; scene: string; criteria: { id: string; text: string; priority: "must" | "nice" }[];
  options: { id: string; label: string; meets: string[]; shortTerm: string; longTerm: string; affected: string[] }[];
  evidence: { text: string; optionId: string; adds: string[]; removes: string[] } | null;
  phase: "before" | "after"; selectedId: string;
  feasibleIds: string[]; preferredIds: string[]; matchedCounts: { optionId: string; count: number }[];
}
export function decisionFacts(s: DecisionState): Pick<DecisionState, "feasibleIds" | "preferredIds" | "matchedCounts"> {
  const must = s.criteria.filter(c => c.priority === "must").map(c => c.id);
  const coverage = s.options.map(o => {
    const update = s.phase === "after" && s.evidence?.optionId === o.id ? s.evidence : null;
    const meets = new Set(update ? [...o.meets.filter(id => !update.removes.includes(id)), ...update.adds] : o.meets);
    return { optionId: o.id, count: s.criteria.filter(c => meets.has(c.id)).length, feasible: must.every(id => meets.has(id)) };
  });
  const feasible = coverage.filter(o => o.feasible), best = Math.max(-1, ...feasible.map(o => o.count));
  return { feasibleIds: feasible.map(o => o.optionId), preferredIds: feasible.filter(o => o.count === best).map(o => o.optionId), matchedCounts: coverage.map(({ optionId, count }) => ({ optionId, count })) };
}
export function decisionMessage(s: DecisionState): string { return s.options.find(o => o.id === s.selectedId)?.label ?? ""; }
export interface RequestState {
  person: string; scene: string; need: string;
  helpers: { id: string; role: string; canHelpWith: string[]; available: boolean }[];
  selectedHelper: string; parts: { need: string; ask: string; when: string };
  primaryId: string; alternativeId: string; escalation: string; capableIds: string[]; complete: boolean; safetyConcern: boolean;
}
export function capableHelpers(s: RequestState): string[] { return s.helpers.filter(h => h.available && h.canHelpWith.includes(s.need)).map(h => h.id); }
export function requestComplete(s: RequestState): boolean {
  const ask = s.parts.ask.trim();
  const specific = ask.split(/\s+/).length >= 2 && !/^(help( me)?|do something|sort it out|support me|fix it)[.!?]?$/i.test(ask);
  return s.parts.need === s.need && specific && capableHelpers(s).includes(s.selectedHelper);
}
export function requestMessage(s: RequestState): string {
  const role = s.helpers.find(h => h.id === s.selectedHelper)?.role ?? "helper";
  if (!s.parts.ask.trim()) return `${s.person} tells the ${role} about ${s.parts.need || "a difficulty"}, without a specific request.`;
  if (!s.parts.need.trim()) return `${s.person} asks the ${role} to ${s.parts.ask}, without explaining the need.`;
  return `${s.person} asks the ${role} to ${s.parts.ask}${s.parts.when ? ` ${s.parts.when}` : ""} to support ${s.parts.need}.`;
}
export const SHARE_ACTIONS = ["tell_trusted_adult", "remove_private", "remove_person", "ask_first", "ready"] as const;
export type ShareAction = typeof SHARE_ACTIONS[number];
export interface ShareState {
  fictional: true; person: string; scene: string; audience: string;
  context: { selected: string; fuller: string } | null; selectedScope: "selected_moment" | "whole_life";
  items: { id: string; label: string; private: boolean }[];
  people: { id: string; name: string; consent: "yes" | "no" | "unknown" }[];
  harmful: boolean; selectedAction: ShareAction; requiredAction: ShareAction;
  privateIds: string[]; missingConsentIds: string[];
}
export function shareFacts(s: ShareState): Pick<ShareState, "requiredAction" | "privateIds" | "missingConsentIds"> {
  const privateIds = s.items.filter(i => i.private).map(i => i.id), missingConsentIds = s.people.filter(p => p.consent !== "yes").map(p => p.id);
  const requiredAction = s.harmful ? "tell_trusted_adult" : privateIds.length ? "remove_private" : s.people.some(p => p.consent === "no") ? "remove_person" : missingConsentIds.length ? "ask_first" : "ready";
  return { requiredAction, privateIds, missingConsentIds };
}
function shareActionMessage(s: ShareState): string {
  if (s.selectedAction === "tell_trusted_adult") return `${s.person} pauses the invented exchange and chooses a trusted adult or report route.`;
  if (s.selectedAction === "remove_private") return `${s.person} removes private details from the invented card before checking it again.`;
  if (s.selectedAction === "remove_person") return `${s.person} removes the person who said no from the invented card.`;
  if (s.selectedAction === "ask_first") return `${s.person} waits and checks permission for the invented card.`;
  return `${s.person} marks the invented card ready for its pretend audience.`;
}
export function shareMessage(s: ShareState): string {
  if (!s.context) return shareActionMessage(s);
  if (s.selectedScope === "whole_life") return `${s.person} treats ${s.context.selected} as a complete account of ${s.people[0]?.name}'s life.`;
  return `${shareActionMessage(s)} ${s.person} treats the image as one selected moment, not a whole life.`;
}
export interface SettingState {
  person: string; scene: string; setting: string;
  expectations: { id: string; text: string; source: "written" | "unwritten"; verified: boolean }[];
  focusExpectation: string;
  actions: { id: string; label: string; matches: string[]; method: "act" | "observe" | "ask" }[];
  selectedId: string; fittingIds: string[];
}
export function settingActions(s: SettingState): string[] {
  const expectation = s.expectations.find(e => e.id === s.focusExpectation);
  return s.actions.filter(a => a.method !== "act" || (expectation?.verified && a.matches.includes(s.focusExpectation))).map(a => a.id);
}
export function settingMessage(s: SettingState): string { return s.actions.find(a => a.id === s.selectedId)?.label ?? ""; }
function same(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }
export function decisionSatisfies(t: DecisionState, r: DecisionState): boolean {
  return same([t.person, t.scene, t.criteria, t.options, t.evidence, t.phase], [r.person, r.scene, r.criteria, r.options, r.evidence, r.phase]) && decisionFacts(t).preferredIds.includes(r.selectedId);
}
export function requestSatisfies(t: RequestState, r: RequestState): boolean {
  return same([t.person, t.scene, t.need, t.helpers, t.primaryId, t.alternativeId, t.escalation, t.safetyConcern], [r.person, r.scene, r.need, r.helpers, r.primaryId, r.alternativeId, r.escalation, r.safetyConcern]) && requestComplete(r);
}
export function shareSatisfies(t: ShareState, r: ShareState): boolean {
  return same([t.fictional, t.person, t.scene, t.audience, t.items, t.people, t.harmful, t.context], [r.fictional, r.person, r.scene, r.audience, r.items, r.people, r.harmful, r.context]) && r.selectedAction === shareFacts(t).requiredAction && (!t.context || r.selectedScope === "selected_moment");
}
export function settingSatisfies(t: SettingState, r: SettingState): boolean {
  return same([t.person, t.scene, t.setting, t.expectations, t.focusExpectation, t.actions], [r.person, r.scene, r.setting, r.expectations, r.focusExpectation, r.actions]) && settingActions(t).includes(r.selectedId);
}
