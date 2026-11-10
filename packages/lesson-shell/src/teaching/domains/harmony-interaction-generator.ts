import { consentActions, consentMessage, consentSatisfies, clarifyingRepairs, conversationMessage, conversationSatisfies, perspectiveFacts, perspectiveStatus, perspectiveMessage, perspectiveSatisfies, negotiationOptions, negotiationMessage, negotiationSatisfies, type ConsentState, type ConversationState, type PerspectiveState, type NegotiationState } from "./harmony-interaction-engine.js";
import { harmonyTeachingSegmentSchema, type HarmonySceneModel, type HarmonyTeachingSegment } from "./harmony-model.js";
import type { HarmonyInteractionSpec, ConsentExample, ConversationExample, PerspectiveExample, NegotiationExample } from "./harmony-interaction-specs.js";
import type { HarmonyGenerationOptions } from "./harmony-development-generator.js";
import { actionSentence, needSentence } from "./harmony-copy.js";

export function consentStateFor(e: ConsentExample): ConsentState {
  const s: ConsentState = { person: e.person, scene: e.scene, ask: e.ask, answer: e.answer, pressure: e.pressure, harm: e.harm, selectedAction: "proceed", validActions: [] };
  s.validActions = consentActions(s);
  return s;
}
export function conversationStateFor(e: ConversationExample): ConversationState {
  const s: ConversationState = {
    scene: e.scene, turns: [{ id: "speaker", speaker: e.speaker, text: e.term, modality: e.modality }, { id: "listener", speaker: e.listener, text: `I understood: ${e.understood}.`, modality: "text" }],
    intended: e.intended, understood: e.understood, mismatch: e.term,
    repairs: [{ id: "clarify", text: `${e.speaker} says, “${e.repair}”`, addresses: [e.term], method: "clarify" }, { id: "repeat", text: `${e.speaker} repeats the words “${e.term}”.`, addresses: [e.term], method: "repeat" }, { id: "ignore", text: `${e.speaker} says, “${e.unrelated}”`, addresses: [], method: "restate" }],
    selectedId: "repeat", clarifyingIds: [],
  };
  s.clarifyingIds = clarifyingRepairs(s);
  return s;
}
export function perspectiveStateFor(e: PerspectiveExample): PerspectiveState {
  const s: PerspectiveState = {
    scene: e.scene, people: [{ id: "focus", name: e.person }, { id: "observer", name: "Record keeper" }],
    facts: [{ id: "record", text: e.fact, knownBy: e.knows ? ["observer", "focus"] : ["observer"] }],
    assumptions: [{ id: "guess", text: e.assumption }], focusPerson: "focus", focusItem: e.focusAssumption ? "guess" : "record", goal: e.goal,
    question: `${e.person}, what have you heard about this: ${e.fact}?`, selected: "known", knownIds: [], unknownIds: [], assumedIds: [], safetyConcern: e.safety,
  };
  return { ...s, ...perspectiveFacts(s) };
}
export function negotiationStateFor(e: NegotiationExample): NegotiationState {
  const s: NegotiationState = {
    scene: e.scene, parties: [{ id: "first", name: e.first, needs: [{ id: "first-need", text: e.firstNeed }] }, { id: "second", name: e.second, needs: [{ id: "second-need", text: e.secondNeed }] }],
    options: [
      { id: "agreement", label: actionSentence(e.first, e.agreement, e.second), meets: ["first-need", "second-need"], protective: false, repairAction: e.repair, requiresForgiveness: false },
      { id: "partial", label: actionSentence(e.first, e.partial, e.second), meets: ["first-need"], protective: false, repairAction: null, requiresForgiveness: false },
      { id: "promise", label: actionSentence(e.first, e.promise, e.second), meets: e.repair ? ["first-need", "second-need"] : [], protective: false, repairAction: null, requiresForgiveness: false },
      { id: "help", label: `${e.first} and ${e.second} stop bargaining and get a trusted adult.`, meets: [], protective: true, repairAction: null, requiresForgiveness: false },
    ], unsafe: e.unsafe, powerImbalance: e.power, repairRequired: !!e.repair, selectedId: "partial", fittingIds: [],
  };
  s.fittingIds = negotiationOptions(s);
  return s;
}
type Kind = HarmonyInteractionSpec["kind"];
type Model<K extends Kind> = Extract<HarmonySceneModel, { kind: K }>;
const quote = (s: string) => `“${s.replace(/[.!?]+$/, "")}”`;
function consentReason(e: ConsentExample): string {
  if (e.harm || e.pressure) return `${e.person}'s scene includes ${e.harm ? "harm or a blocked safe exit" : "pressure"}; an apparent yes does not make ${quote(e.ask)} safe. ${e.person} needs trusted-adult support, not more bargaining.`;
  if (e.answer === "no") return `The answer to ${quote(e.ask)} is no. ${e.person} must not treat another request as permission.`;
  if (e.answer === "yes") return `The yes is only for ${quote(e.ask)}, not every future request. ${e.person} and the other person can still stop.`;
  return `${e.person} has ${e.answer === "none" ? "no answer" : "an unsure answer"} to ${quote(e.ask)}. That is not a yes; ${e.person} can pause and ask once without pressure.`;
}
function consentTask(e: ConsentExample, id: string): Model<"consent_check">["guided"] {
  const state = consentStateFor(e), target = state.validActions[0]!;
  const wrong = (["proceed", "ask_once", "accept_no", "choose_other"] as const).filter(a => !state.validActions.includes(a));
  const selections = [wrong[0]!, target, wrong[1]!];
  return { id, state, prompt: `${e.scene} What can ${e.person} do about ${quote(e.ask)} now?`,
    choices: selections.map((selectedAction, i) => { const s = { ...state, selectedAction }; return { state: s, label: consentMessage(s), ...(i === 1 ? {} : { misconception: e.pressure || e.harm ? "pressure_is_permission" as const : e.answer === "none" || e.answer === "unsure" ? "silence_is_yes" as const : "ignore_answer" as const }) }; }), correct: 1,
    hints: [`Read the response to ${e.person}'s request: ${e.scene}`, e.harm || e.pressure ? `For ${quote(e.ask)}, check the harm or pressure. Agreement does not make that safe.` : e.answer === "no" ? `The answer to ${quote(e.ask)} is no. What would respect that answer?` : `Has ${e.person} received a yes to ${quote(e.ask)}? Check the actual words, not a guess.`], right: consentReason(e) };
}
function conversationReason(e: ConversationExample): string { return `${e.speaker} meant ${quote(e.intended)} by ${quote(e.term)}, but ${e.listener} understood ${quote(e.understood)}. This repair gives the missing meaning: ${e.repair}`; }
function conversationTask(e: ConversationExample, id: string): Model<"conversation_repair">["guided"] {
  const state = conversationStateFor(e);
  return { id, state, prompt: `${e.scene} ${e.speaker} meant ${quote(e.intended)} by ${quote(e.term)}. ${e.listener} understood ${quote(e.understood)}. Which reply clears up that word or signal?`,
    choices: ["repeat", "clarify", "ignore"].map((selectedId, i) => { const s = { ...state, selectedId }; return { state: s, label: conversationMessage(s), ...(i === 1 ? {} : { misconception: i === 0 ? "repeat_is_repair" as const : "ignore_mismatch" as const }) }; }), correct: 1,
    hints: [`Compare ${quote(e.intended)} with ${quote(e.understood)}; the mismatch is ${quote(e.term)}.`, `Look for a reply that gives ${e.listener} the missing meaning, not just the word ${quote(e.term)} again.`], right: conversationReason(e) };
}
function perspectiveReason(e: PerspectiveExample): string {
  if (e.goal === "question") return `The question asks ${e.person} what was heard about ${quote(e.fact)} instead of assigning a thought to ${e.person}.`;
  if (e.focusAssumption) return `The claim that ${e.assumption} is a guess, not a supplied report from ${e.person}. The record only establishes ${quote(e.fact)}.`;
  return e.knows ? `${e.scene} This shows ${e.person} received the information ${quote(e.fact)}; it does not establish ${quote(e.assumption)}.` : `${e.scene} The record does not show ${e.person} receiving ${quote(e.fact)}. Unknown does not mean false or impossible; we would need to check.`;
}
function perspectiveTask(e: PerspectiveExample, id: string): Model<"perspective_board">["guided"] {
  const state = perspectiveStateFor(e), target = perspectiveStatus(state);
  const others = (["known", "unknown", "assumed"] as const).filter(s => s !== target);
  return { id, state, prompt: `${e.scene} ${e.focusAssumption ? `Consider the claim ${quote(e.assumption)}.` : `Consider the information ${quote(e.fact)}.`} ${e.goal === "question" ? `Which question checks ${e.person}'s knowledge?` : e.focusAssumption ? `Is this claim about ${e.person}'s scene a known fact or an assumption?` : `What can the record show about ${e.person}?`}`,
    choices: [others[0]!, target, others[1]!].map((selected, i) => { const s = { ...state, selected }; return { state: s, label: perspectiveMessage(s), ...(i === 1 ? {} : { misconception: selected === "known" ? "shared_knowledge" as const : selected === "unknown" ? "ignore_received_fact" as const : "assumption_is_fact" as const }) }; }), correct: 1,
    hints: [`Find what ${e.person} actually saw or heard: ${e.scene}`, `Keep the report ${quote(e.fact)} separate from the guess ${quote(e.assumption)}.`], right: perspectiveReason(e) };
}
function negotiationReason(e: NegotiationExample): string {
  if (e.unsafe || e.power) return `${e.scene} ${e.unsafe ? "Threats or a blocked exit" : "Control over access and pressure"} make ordinary compromise unsafe. ${e.first} and ${e.second} need protective trusted-adult support; nobody has to concede or forgive to get help.`;
  return `${needSentence(e.first, e.firstNeed)} ${needSentence(e.second, e.secondNeed)} ${e.repair ? `${e.first} offers a concrete repair rather than asking ${e.second} to forgive.` : `${e.first} and ${e.second} have a route that preserves both conditions.`}`;
}
function negotiationTask(e: NegotiationExample, id: string): Model<"negotiation_table">["guided"] {
  const state = negotiationStateFor(e), danger = e.unsafe || e.power;
  return { id, state, prompt: `${e.scene} ${needSentence(e.first, e.firstNeed)} ${needSentence(e.second, e.secondNeed)} Which choice ${danger ? "protects safety before bargaining" : `fits both needs${e.repair ? " with a repair action" : ""}`}?`,
    choices: (danger ? ["agreement", "help", "partial"] : ["partial", "agreement", "promise"]).map((selectedId, i) => { const s = { ...state, selectedId }; return { state: s, label: negotiationMessage(s), ...(i === 1 ? {} : { misconception: danger ? "unsafe_compromise" as const : i === 0 ? "one_need_only" as const : "promise_is_repair" as const }) }; }), correct: 1,
    hints: [`${needSentence(e.first, e.firstNeed)} ${needSentence(e.second, e.secondNeed)}`, danger ? `Can ${e.first} or ${e.second} freely refuse here? Get protective support before negotiating under pressure.` : `Compare ${quote(e.agreement)} with ${quote(e.partial)}. Which need disappears in the second version?`], right: negotiationReason(e) };
}

function consentFailureDetail(e: ConsentExample): string {
  if (e.harm || e.pressure) return `Pressure or harm around ${quote(e.ask)} requires a trusted adult, not an apparent yes.`;
  if (e.answer === "no") return `A no to ${quote(e.ask)} must be respected without another push.`;
  if (e.answer === "yes") return `The yes to ${quote(e.ask)} does not require refusal or another request.`;
  return `Silence or uncertainty about ${quote(e.ask)} is not a yes.`;
}
function consentFailure(e: ConsentExample): string { return `${e.person} needs the actual answer before acting. ${consentFailureDetail(e)}`; }
function perspectiveFailure(e: PerspectiveExample): string {
  if (e.focusAssumption) return `Nobody supplied evidence for the claim that ${e.assumption}.`;
  if (e.goal === "question") return `${e.person}'s knowledge needs to be checked with a question, not assigned by the narrator.`;
  return e.knows ? `${e.person} was explicitly given the information that ${e.fact}.` : `${e.person} is not shown receiving the information that ${e.fact}.`;
}
function negotiationFailure(e: NegotiationExample): string {
  if (e.unsafe || e.power) return `${e.first} and ${e.second} cannot bargain freely under these safety conditions. A trusted adult needs to help before negotiation continues.`;
  return `${needSentence(e.second, e.secondNeed)} The first offer does not arrange that condition.`;
}

export function generateHarmonyInteractionSegment(spec: HarmonyInteractionSpec, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  try {
    let model: HarmonySceneModel;
    if (spec.kind === "consent_check") {
      const d = spec.demo, g = spec.guided, guided = consentTask(g, "together"), demo = consentTask(d, "demo"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-04", construct: spec.construct,
        beats: [{ id: "answer", caption: d.scene, state: demo.state }, { id: "permission", caption: consentMessage(demo.choices[1]!.state), why: consentReason(d), state: demo.choices[1]!.state }], guided,
        misconception: { id: wrong.misconception!, prompt: `${g.scene} Consider this action: ${wrong.label} Does it match the answer and safety conditions?`, state: wrong.state, claimHolds: consentSatisfies(guided.state, wrong.state), feedbackYes: consentFailure(g), feedbackNo: `${g.person} cannot treat a wish to ${g.ask} as permission. ${consentFailureDetail(g)}`, reteach: [{ id: "honor", caption: `${g.scene} ${consentMessage(guided.choices[1]!.state)}`, why: `${g.person} must use the actual answer about ${quote(g.ask)}, not assume agreement.`, state: guided.choices[1]!.state }], fresh: consentTask(spec.fresh, "new-scene") },
        practice: { prompt: `Invent another safe invitation for ${d.person}, or skip. A no to ${quote(d.ask)} never needs to be argued away.`, modes: ["choose", "typed", "symbols"], skippable: true }, support: "If there is pressure, harm or an unsafe exit, stop and get a trusted adult. Agreement never makes harm safe." };
    } else if (spec.kind === "conversation_repair") {
      const d = spec.demo, g = spec.guided, demo = conversationTask(d, "demo"), guided = conversationTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-05", construct: spec.construct,
        beats: [{ id: "mismatch", caption: `${d.scene} ${d.speaker} means ${quote(d.intended)}; ${d.listener} hears ${quote(d.understood)}.`, state: demo.state }, { id: "clarify", caption: `${d.speaker} offers this repair: ${d.repair}`, why: conversationReason(d), state: demo.choices[1]!.state }], guided,
        misconception: { id: "repeat_is_repair", prompt: `Would repeating ${quote(g.term)} tell ${g.listener} that ${g.speaker} meant ${quote(g.intended)}?`, state: wrong.state, claimHolds: conversationSatisfies(guided.state, wrong.state), feedbackYes: `Repeating ${quote(g.term)} leaves ${g.listener} with two meanings. ${g.listener} still cannot tell whether ${g.speaker} means ${quote(g.intended)} or ${quote(g.understood)}.`, feedbackNo: `${g.listener} needs ${g.speaker} to explain ${quote(g.term)}, not repeat it. The word alone does not distinguish ${quote(g.intended)} from ${quote(g.understood)}.`, reteach: [{ id: "meaning", caption: `${g.listener} can compare the two meanings: ${quote(g.intended)} and ${quote(g.understood)}. Repair: ${g.repair}`, why: `The repair addresses ${quote(g.term)} in text, AAC or gesture; speech is not required.`, state: guided.choices[1]!.state }], fresh: conversationTask(spec.fresh, "new-scene") },
        practice: { prompt: `Try another accessible repair of ${quote(d.term)} for ${d.listener}, or skip. Use text, AAC or symbols; speech is not required.`, modes: ["choose", "typed", "symbols"], skippable: true } };
    } else if (spec.kind === "perspective_board") {
      const d = spec.demo, g = spec.guided, demo = perspectiveTask(d, "demo"), guided = perspectiveTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-06", construct: spec.construct,
        beats: [{ id: "record", caption: `${d.scene} The supplied fact is ${quote(d.fact)}.`, state: demo.state }, { id: "separate", caption: `${perspectiveMessage(demo.choices[1]!.state)} Keep ${quote(d.assumption)} in the guess column.`, why: perspectiveReason(d), state: demo.choices[1]!.state }], guided,
        misconception: { id: wrong.misconception!, prompt: `${g.scene} Consider this claim: ${wrong.label} Does the record support it?`, state: wrong.state, claimHolds: perspectiveSatisfies(guided.state, wrong.state), feedbackYes: perspectiveFailure(g), feedbackNo: `The narrator's information is not automatically ${g.person}'s information. ${perspectiveFailure(g)}`, reteach: [{ id: "source", caption: `${g.scene} The fact is ${quote(g.fact)}; the unverified guess is ${quote(g.assumption)}.`, why: `${g.person}'s knowledge must come from something received in this scene; a guess about ${quote(g.fact)} is not enough.`, state: guided.choices[1]!.state }], fresh: perspectiveTask(spec.fresh, "new-scene") },
        practice: { prompt: `Write a respectful question about ${quote(d.fact)} for ${d.person}, or skip. No private experience needs to be shared.`, modes: ["choose", "typed", "symbols"], skippable: true }, ...(d.safety || g.safety || spec.fresh.safety ? { support: "For a safety disclosure or immediate danger, get a trusted adult now. Do not demand details, diagnose, or promise secrecy." } : {}) };
    } else {
      const d = spec.demo, g = spec.guided, demo = negotiationTask(d, "demo"), guided = negotiationTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-07", construct: spec.construct,
        beats: [{ id: "needs", caption: `${d.scene} ${needSentence(d.first, d.firstNeed)} ${needSentence(d.second, d.secondNeed)}`, state: demo.state }, { id: "route", caption: negotiationMessage(demo.choices[1]!.state), why: negotiationReason(d), state: demo.choices[1]!.state }], guided,
        misconception: { id: wrong.misconception!, prompt: `${g.scene} ${wrong.label} Does this option protect both ${g.first} and ${g.second}?`, state: wrong.state, claimHolds: negotiationSatisfies(guided.state, wrong.state), feedbackYes: negotiationFailure(g), feedbackNo: negotiationFailure(g), reteach: [{ id: "both", caption: `${needSentence(g.first, g.firstNeed)} ${needSentence(g.second, g.secondNeed)} ${negotiationMessage(guided.choices[1]!.state)}`, why: g.unsafe || g.power ? `Neither ${g.first} nor ${g.second} must bargain away safety to get support.` : `${g.first} and ${g.second} both need their conditions preserved; a one-sided offer cannot do that.`, state: guided.choices[1]!.state }], fresh: negotiationTask(spec.fresh, "new-scene") },
        practice: { prompt: `Try another safe option for ${d.first} and ${d.second}, or skip. Their needs stay on the table; forgiveness is never a condition.`, modes: ["choose", "typed", "symbols"], skippable: true }, support: "If there are threats, harm or unequal power, pause bargaining and get a trusted adult. No one must forgive or concede to receive help." };
    }
    if (options.avoid?.some(t => t.trim() && JSON.stringify(model.beats).toLowerCase().includes(t.trim().toLowerCase()))) return null;
    const result = harmonyTeachingSegmentSchema.safeParse({ version: "teaching-segment/v1", segmentId: options.segmentId, domain: "sel", model });
    return result.success ? result.data : null;
  } catch { return null; }
}
