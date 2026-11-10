import { supportMessage, supportSatisfies, strengthMessage, strengthSatisfies, goalMessage, goalSatisfies, type SupportState, type StrengthState, type GoalState } from "./harmony-development-engine.js";
import { consentMessage, consentSatisfies, conversationMessage, conversationSatisfies, perspectiveMessage, perspectiveSatisfies, negotiationMessage, negotiationSatisfies, type ConsentState, type ConversationState, type PerspectiveState, type NegotiationState } from "./harmony-interaction-engine.js";
import { decisionMessage, decisionSatisfies, requestMessage, requestSatisfies, shareMessage, shareSatisfies, settingMessage, settingSatisfies, type DecisionState, type RequestState, type ShareState, type SettingState } from "./harmony-choice-engine.js";

export const HARMONY_FAMILIES = ["har-01", "har-02", "har-03", "har-04", "har-05", "har-06", "har-07", "har-08", "har-09", "har-10"] as const;
export type HarmonyFamilyId = typeof HARMONY_FAMILIES[number];
export const HARMONY_MODEL_KINDS = ["feeling_explorer", "support_menu", "strength_evidence", "goal_plan", "consent_check", "conversation_repair", "perspective_board", "negotiation_table", "decision_board", "request_composer", "share_check", "setting_guide"] as const;
export type HarmonyModelKind = typeof HARMONY_MODEL_KINDS[number];
export const FEELING_MISCONCEPTIONS = ["face_proves_feeling", "one_feeling_only", "single_clue_certainty"] as const;
export interface FeelingState {
  scene: string;
  clues: { id: string; text: string }[];
  candidates: { word: string; supportedBy: string[]; contradictedBy: string[] }[];
  plausibleWords: string[];
  clarifyingQuestion: string;
  goal: "feelings" | "question";
  selected: { type: "feelings"; words: string[] } | { type: "question"; text: string };
  intensity?: "small" | "medium" | "big" | "skip";
}
export function plausibleFeelings(state: FeelingState): string[] {
  return state.candidates.filter(c => c.supportedBy.length > 0 && c.contradictedBy.length === 0).map(c => c.word);
}
export function feelingMessage(state: FeelingState): string {
  const name = state.scene.split(" ")[0]!.replace(/'s$/, "");
  return state.selected.type === "question" ? state.selected.text : `${name} may feel ${state.selected.words.length ? state.selected.words.join(" and ") : "more than one way"}.`;
}
export function feelingSatisfies(task: FeelingState, response: FeelingState): boolean {
  const context = (s: FeelingState) => JSON.stringify([s.scene, s.clues, s.candidates, s.clarifyingQuestion, s.goal]);
  if (context(task) !== context(response)) return false;
  if (task.goal === "question") return response.selected.type === "question" && response.selected.text === task.clarifyingQuestion;
  const expected = plausibleFeelings(task);
  return response.selected.type === "feelings" && expected.length > 0 && response.selected.words.length === expected.length &&
    new Set(response.selected.words).size === expected.length && expected.every(w => response.selected.type === "feelings" && response.selected.words.includes(w));
}
interface HarmonyEngine { message: (s: unknown) => string; satisfies: (t: unknown, r: unknown) => boolean; claimHolds: (s: unknown) => boolean }
const ENGINES: Partial<Record<HarmonyModelKind, HarmonyEngine>> = {
  decision_board: { message: s => decisionMessage(s as DecisionState), satisfies: (t, r) => decisionSatisfies(t as DecisionState, r as DecisionState), claimHolds: s => decisionSatisfies(s as DecisionState, s as DecisionState) },
  request_composer: { message: s => requestMessage(s as RequestState), satisfies: (t, r) => requestSatisfies(t as RequestState, r as RequestState), claimHolds: s => requestSatisfies(s as RequestState, s as RequestState) },
  share_check: { message: s => shareMessage(s as ShareState), satisfies: (t, r) => shareSatisfies(t as ShareState, r as ShareState), claimHolds: s => shareSatisfies(s as ShareState, s as ShareState) },
  setting_guide: { message: s => settingMessage(s as SettingState), satisfies: (t, r) => settingSatisfies(t as SettingState, r as SettingState), claimHolds: s => settingSatisfies(s as SettingState, s as SettingState) },
  consent_check: { message: s => consentMessage(s as ConsentState), satisfies: (t, r) => consentSatisfies(t as ConsentState, r as ConsentState), claimHolds: s => consentSatisfies(s as ConsentState, s as ConsentState) },
  conversation_repair: { message: s => conversationMessage(s as ConversationState), satisfies: (t, r) => conversationSatisfies(t as ConversationState, r as ConversationState), claimHolds: s => conversationSatisfies(s as ConversationState, s as ConversationState) },
  perspective_board: { message: s => perspectiveMessage(s as PerspectiveState), satisfies: (t, r) => perspectiveSatisfies(t as PerspectiveState, r as PerspectiveState), claimHolds: s => perspectiveSatisfies(s as PerspectiveState, s as PerspectiveState) },
  negotiation_table: { message: s => negotiationMessage(s as NegotiationState), satisfies: (t, r) => negotiationSatisfies(t as NegotiationState, r as NegotiationState), claimHolds: s => negotiationSatisfies(s as NegotiationState, s as NegotiationState) },
  support_menu: { message: s => supportMessage(s as SupportState), satisfies: (t, r) => supportSatisfies(t as SupportState, r as SupportState), claimHolds: s => supportSatisfies(s as SupportState, s as SupportState) },
  strength_evidence: { message: s => strengthMessage(s as StrengthState), satisfies: (t, r) => strengthSatisfies(t as StrengthState, r as StrengthState), claimHolds: s => strengthSatisfies(s as StrengthState, s as StrengthState) },
  goal_plan: { message: s => goalMessage(s as GoalState), satisfies: (t, r) => goalSatisfies(t as GoalState, r as GoalState), claimHolds: s => goalSatisfies(s as GoalState, s as GoalState) },
  feeling_explorer: { message: s => feelingMessage(s as FeelingState), satisfies: (t, r) => feelingSatisfies(t as FeelingState, r as FeelingState), claimHolds: s => feelingSatisfies(s as FeelingState, s as FeelingState) },
};
export function harmonyMessage(kind: HarmonyModelKind, state: unknown): string {
  const engine = ENGINES[kind];
  if (!engine) throw new Error(`Unsupported Harmony engine: ${kind}`);
  return engine.message(state);
}
export function harmonyChoiceSatisfies(kind: HarmonyModelKind, task: unknown, choice: { state?: unknown }): boolean {
  return !!choice.state && (ENGINES[kind]?.satisfies(task, choice.state) ?? false);
}
export function harmonyClaimHolds(kind: HarmonyModelKind, state: unknown): boolean { return ENGINES[kind]?.claimHolds(state) ?? false; }
