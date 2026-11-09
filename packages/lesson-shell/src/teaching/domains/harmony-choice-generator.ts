import { decisionFacts, decisionMessage, decisionSatisfies, capableHelpers, requestComplete, requestMessage, requestSatisfies, shareFacts, shareMessage, shareSatisfies, settingActions, settingMessage, settingSatisfies, type DecisionState, type RequestState, type ShareState, type SettingState } from "./harmony-choice-engine.js";
import { harmonyTeachingSegmentSchema, type HarmonySceneModel, type HarmonyTeachingSegment } from "./harmony-model.js";
import type { HarmonyChoiceSpec, DecisionExample, RequestExample, ShareExample, SettingExample } from "./harmony-choice-specs.js";
import type { HarmonyGenerationOptions } from "./harmony-development-generator.js";
import { actionSentence } from "./harmony-copy.js";
type Model<K extends HarmonySceneModel["kind"]> = Extract<HarmonySceneModel, { kind: K }>;

export function decisionStateFor(e: DecisionExample, phase: DecisionState["phase"] = "before"): DecisionState {
  const affected = [e.person, `people relying on ${e.person}'s plan`];
  const s: DecisionState = { person: e.person, scene: e.scene,
    criteria: [{ id: "required", text: e.must, priority: "must" }, { id: "preferred", text: e.nice, priority: "nice" }],
    options: [
      { id: "best", label: actionSentence(e.person, e.best), meets: ["required", "preferred"], shortTerm: phase === "after" && e.evidence ? e.evidence : `${e.person} can ${e.must}.`, longTerm: phase === "after" ? `${e.person} needs another way to ${e.must}.` : `Later, ${e.person} can also ${e.nice}.`, affected },
      { id: "alternative", label: actionSentence(e.person, e.alternative), meets: e.tied ? ["required", "preferred"] : ["required"], shortTerm: `${e.person} can still ${e.must}.`, longTerm: e.tied ? `${e.person} can also ${e.nice}.` : `This route does not also let ${e.person} ${e.nice}.`, affected },
      { id: "rejected", label: actionSentence(e.person, e.rejected), meets: e.rejectedMeetsNice ? ["preferred"] : [], shortTerm: `This route does not let ${e.person} ${e.must}.`, longTerm: e.rejectedMeetsNice ? `The listed benefit would be the chance to ${e.nice}.` : `This route also fails to let ${e.person} ${e.nice}.`, affected },
    ], evidence: e.evidence ? { text: e.evidence, optionId: "best", adds: [], removes: ["required"] } : null,
    phase, selectedId: "", feasibleIds: [], preferredIds: [], matchedCounts: [] };
  return { ...s, ...decisionFacts(s) };
}
function decisionTask(e: DecisionExample, id: string): Model<"decision_board">["guided"] {
  const state = decisionStateFor(e), choose = (selectedId: string) => ({ ...state, selectedId });
  const target = choose(state.preferredIds[0]!);
  return { id, state, prompt: `${e.scene} ${e.person} must ${e.must}. ${e.person} would also like to ${e.nice}. Which of these options fits the stated conditions best?`,
    choices: [{ state: choose("rejected"), label: decisionMessage(choose("rejected")), misconception: e.rejectedMeetsNice ? "nice_over_must" : "misses_required_condition" }, { state: target, label: decisionMessage(target) }], correct: 1,
    hints: [`Check whether each route lets ${e.person} ${e.must} before comparing extras.`, `After that check, compare which route also lets ${e.person} ${e.nice}.`],
    right: `${e.person} can ${e.must} and ${e.nice} with this route. ${e.tied ? `${e.person} could also ${e.alternative}; both options meet the stated criteria.` : `The other feasible route still lets ${e.person} ${e.must}, but does not also let ${e.person} ${e.nice}.`}` };
}
function decisionFailure(e: DecisionExample): string { return `The first option does not let ${e.person} ${e.must}. Being able to ${e.nice} cannot replace that requirement.`; }

function requestFacts(s: RequestState): RequestState { return { ...s, capableIds: capableHelpers(s), complete: requestComplete(s) }; }
export function requestStateFor(e: RequestExample): RequestState {
  return requestFacts({ person: e.person, scene: e.scene, need: e.need,
    helpers: [{ id: "primary", role: e.helper, canHelpWith: [e.need], available: !e.unavailable }, { id: "backup", role: e.alternative, canHelpWith: [e.need], available: true }, { id: "other", role: "equipment stockroom assistant", canHelpWith: ["equipment inventory"], available: true }],
    selectedHelper: e.unavailable ? "backup" : "primary", parts: { need: e.need, ask: e.ask, when: e.when }, primaryId: "primary", alternativeId: "backup",
    escalation: `${e.person} can ask a trusted adult or support coordinator to arrange another capable helper if these routes are unavailable.`, capableIds: [], complete: false, safetyConcern: e.safety });
}
function requestTask(e: RequestExample, id: string): Model<"request_composer">["guided"] {
  const state = requestStateFor(e), hint = requestFacts({ ...state, parts: { ...state.parts, ask: "" } }), wrongRole = requestFacts({ ...state, selectedHelper: "other" });
  const choices: Model<"request_composer">["guided"]["choices"] = [{ state: hint, label: requestMessage(hint), misconception: "hint_is_request" }, { state, label: requestMessage(state) }];
  if (!e.safety) choices.push({ state: wrongRole, label: requestMessage(wrongRole), misconception: "any_helper_can_help" });
  return { id, state, prompt: `${e.scene} ${e.person} needs ${e.need}. The supplied role map says the ${e.helper} and ${e.alternative} can help; the equipment assistant handles inventory only.${e.unavailable ? ` The ${e.helper} is unavailable in this scene.` : ""} Which request gives an available, capable helper a specific action?`, choices, correct: 1,
    hints: [`Look for an action that would address ${e.person}'s need for ${e.need}.`, `Check the helper's role and availability, then look for the request to ${e.ask}.`],
    right: `${e.person} explains the need for ${e.need} and asks the ${e.unavailable ? e.alternative : e.helper} to ${e.ask} ${e.when}. ${e.unavailable ? `The ${e.helper} is unavailable here; if the ${e.alternative} also cannot help, ${e.person} can ask a trusted adult or coordinator to arrange another route.` : `If the ${e.helper} is unavailable or declines, ${e.person} can ask the ${e.alternative} or use the trusted-adult escalation route.`}` };
}
function requestFailure(e: RequestExample): string { return `Naming ${e.need} does not tell the helper what to do. ${e.person} needs to request an action such as asking the helper to ${e.ask}.`; }

export function shareStateFor(e: ShareExample): ShareState {
  const state: ShareState = { fictional: true, person: e.person, scene: e.scene, audience: e.audience, context: e.context, selectedScope: "selected_moment",
    items: [{ id: "detail", label: e.item, private: e.private }], people: [{ id: "shown", name: e.shown, consent: e.consent }], harmful: e.harmful,
    selectedAction: "ready", requiredAction: "ready", privateIds: [], missingConsentIds: [] };
  return { ...state, ...shareFacts(state) };
}
function shareActionReason(e: ShareExample): string {
  if (e.harmful) return `${e.person}'s invented exchange contains harm, so protective adult support or a report route comes before any pretend sharing.`;
  if (e.private) return `${e.person}'s invented card includes ${e.item}; that private detail needs removal even if ${e.shown} agreed to appear.`;
  if (e.consent === "no") return `${e.shown} said no to appearing on ${e.person}'s invented card; removing that person respects the answer without asking again.`;
  if (e.consent === "unknown") return `${e.shown}'s permission for ${e.person}'s invented card is missing; a neutral caption does not supply consent.`;
  return `${e.person}'s invented card has no private detail or harmful content, and ${e.shown} agreed to this audience. It can be marked ready in the simulation, not sent anywhere.`;
}
function shareReason(e: ShareExample): string {
  const action = shareActionReason(e);
  return e.context ? `${action} The fuller account includes ${e.context.fuller}; ${e.context.selected} is not a whole life.` : action;
}
function shareTask(e: ShareExample, id: string): Model<"share_check">["guided"] {
  const state = shareStateFor(e), selectedAction = state.requiredAction, wrong = selectedAction === "ready" ? "ask_first" : "ready";
  const target: ShareState = { ...state, selectedAction }, other: ShareState = e.context ? { ...target, selectedScope: "whole_life" } : { ...state, selectedAction: wrong };
  return { id, state, prompt: `${e.scene} The card includes ${e.item} and shows ${e.shown}. ${e.shown} ${e.consent === "yes" ? "agreed to appear for this audience" : e.consent === "no" ? "said no to appearing for this audience" : "has not given permission for this audience"}. This is a paper-only simulation for a ${e.audience}; nothing is sent or posted. What should ${e.person} mark as the next step?`,
    choices: [{ state: other, label: shareMessage(other), misconception: e.context ? "curated_is_complete" : e.harmful ? "harm_is_just_a_joke" : e.private ? "audience_erases_privacy" : selectedAction === "ready" ? "consent_is_never_enough" : "silence_is_consent" }, { state: target, label: shareMessage(target) }], correct: 1,
    hints: [e.context ? `Compare ${e.context.selected} with the fuller record of ${e.context.fuller}.` : `For ${e.person}'s card, check harm first, then private details such as ${e.item}.`, `Check what ${e.shown} actually agreed to; the pretend audience does not replace permission.`], right: shareReason(e) };
}
function shareFailure(e: ShareExample): string {
  if (e.context) return `${e.shown}'s fuller record includes ${e.context.fuller}. ${e.person} cannot turn ${e.context.selected} into a claim about a whole life.`;
  if (e.harmful) return `The harm in ${e.person}'s invented exchange does not disappear when it is called a joke. A trusted adult or report route is needed before anything else.`;
  if (e.private) return `${e.item[0]!.toUpperCase()}${e.item.slice(1)} is still private on ${e.person}'s card. Permission to appear is not permission to expose that detail.`;
  if (e.consent === "no") return `${e.shown}'s no still applies to ${e.person}'s invented card. A neutral caption cannot override it.`;
  if (e.consent === "unknown") return `${e.shown} has not supplied permission for ${e.person}'s card. Waiting for an answer is different from treating silence as agreement.`;
  return `${e.shown} already agreed to appear for this pretend audience. The supplied checks show no missing permission, private detail or harm on ${e.person}'s card.`;
}

export function settingStateFor(e: SettingExample): SettingState {
  const s: SettingState = { person: e.person, scene: e.scene, setting: e.setting,
    expectations: [{ id: "local", text: e.expectation, source: e.source, verified: e.verified }], focusExpectation: "local",
    actions: [{ id: "local-action", label: actionSentence(e.person, e.action), matches: ["local"], method: "act" }, { id: "mismatch", label: actionSentence(e.person, e.mismatch), matches: [], method: "act" }, { id: "ask", label: actionSentence(e.person, e.question), matches: [], method: "ask" }, { id: "observe", label: `${e.person} observes the routine without treating it as a compulsory rule.`, matches: [], method: "observe" }],
    selectedId: "", fittingIds: [] };
  return { ...s, fittingIds: settingActions(s) };
}
function settingTask(e: SettingExample, id: string): Model<"setting_guide">["guided"] {
  const state = settingStateFor(e), target = { ...state, selectedId: e.verified ? "local-action" : "ask" }, wrong = { ...state, selectedId: "mismatch" };
  return { id, state, prompt: `${e.scene} Which action fits what is actually known in this ${e.setting}?`,
    choices: [{ state: wrong, label: settingMessage(wrong), misconception: e.verified ? "ignore_local_expectation" : "guess_is_rule" }, { state: target, label: settingMessage(target) }], correct: 1,
    hints: [`Check whether ${e.person} was given a confirmed expectation or only noticed a possible custom.`, `The local question is how to ${e.expectation}; a rule from another setting is not proof.`],
    right: e.verified ? `${e.person}'s action follows this setting's confirmed expectation to ${e.expectation}. Asking or observing remains available; this is not a rule for every setting.` : `${e.person} has not been given a verified rule about how to ${e.expectation}. Asking checks the local meaning without making a custom compulsory.` };
}
function settingFailure(e: SettingExample): string { return e.verified ? `${e.person}'s first action does not follow the local expectation to ${e.expectation}. A habit from elsewhere cannot replace the supplied instruction.` : `${e.person} has not been given a confirmed expectation to ${e.expectation}. The first option treats a guess as an established rule.`; }

export function generateHarmonyChoiceSegment(spec: HarmonyChoiceSpec, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  try {
    let model: HarmonySceneModel;
    if (spec.kind === "decision_board") {
      const d = spec.demo, g = spec.guided, guided = decisionTask(g, "together"), initial = decisionStateFor(d), before = { ...initial, selectedId: initial.preferredIds[0]! }, wrong = guided.choices[0]!;
      const beats: Model<"decision_board">["beats"] = [{ id: "conditions", caption: `${d.scene} ${d.person} must ${d.must}; being able to ${d.nice} is an extra.`, state: initial }, { id: "compare", caption: decisionMessage(before), why: `${d.person}'s selected route meets the requirement to ${d.must} and also allows the preferred outcome.`, state: before }];
      if (d.evidence) { const revised = decisionStateFor(d, "after"), selected = { ...revised, selectedId: revised.preferredIds[0]! }; beats.push({ id: "revise", caption: `${d.evidence} ${decisionMessage(selected)}`, why: `The earlier route no longer lets ${d.person} ${d.must}; the alternative still meets that requirement.`, state: selected }); }
      model = { kind: spec.kind, family: "har-08", construct: spec.construct, beats, guided,
        misconception: { id: wrong.misconception!, prompt: `${wrong.label} Does that route preserve ${g.person}'s requirement to ${g.must}?`, state: wrong.state, claimHolds: decisionSatisfies(guided.state, wrong.state), feedbackYes: decisionFailure(g), feedbackNo: `${g.person}'s preferred outcome cannot excuse losing the requirement to ${g.must}. The first option fails that check.`, reteach: [{ id: "requirement", caption: `${g.person} must ${g.must} before extras are compared. ${decisionMessage(guided.choices[1]!.state)}`, why: `${g.person} must ${g.must}; being able to ${g.nice} is only an extra.`, state: guided.choices[1]!.state }], fresh: decisionTask(spec.fresh, "new-scene") },
        practice: { prompt: `Invent another route that lets ${d.person} ${d.must}, or skip. More than one option may be defensible under the same criteria.`, modes: ["choose", "typed", "symbols"], skippable: true }, support: "For threats, harm or immediate danger, stop and get a trusted adult; do not bargain away safety." };
    } else if (spec.kind === "request_composer") {
      const d = spec.demo, g = spec.guided, demo = requestStateFor(d), guided = requestTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-09", construct: spec.construct,
        beats: [{ id: "need", caption: `${d.scene} ${d.person} chooses to request ${d.need}.`, state: demo }, { id: "request", caption: requestMessage(demo), why: `The ${d.unavailable ? d.alternative : d.helper} is available and can address ${d.need}; the request names an action.`, state: demo }, { id: "backup", caption: `${d.person} can ask the ${d.alternative} if the ${d.helper} is unavailable or declines. ${demo.escalation}`, state: { ...demo, selectedHelper: "backup" } }], guided,
        misconception: { id: "hint_is_request", prompt: `${wrong.label} Does the helper know what ${g.person} is asking them to do?`, state: wrong.state, claimHolds: requestSatisfies(guided.state, wrong.state), feedbackYes: requestFailure(g), feedbackNo: `${g.person}'s need for ${g.need} is clear, but the action is missing. The helper needs a request to ${g.ask}.`, reteach: [{ id: "specific", caption: `${requestMessage(guided.choices[1]!.state)} The ${g.alternative} is a backup role.`, why: `The missing part was the action to ${g.ask}, not more private information about ${g.person}.`, state: guided.choices[1]!.state }], fresh: requestTask(spec.fresh, "new-scene") },
        practice: { prompt: `Rehearse another fictional request for ${d.need}, or skip. Use a helper role, not a real name or contact.`, modes: ["choose", "typed", "symbols"], skippable: true }, support: "If safety is at risk, get a trusted adult now. Text, AAC, symbols or another accessible channel can be used; help is not earned by completing a request." };
    } else if (spec.kind === "share_check") {
      const d = spec.demo, g = spec.guided, demo = shareStateFor(d), target = { ...demo, selectedAction: demo.requiredAction }, guided = shareTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-10", construct: spec.construct,
        beats: [{ id: "card", caption: `${d.scene} This invented card is only for a ${d.audience}; no real account or contact is used.`, state: demo }, { id: "check", caption: shareMessage(target), why: shareReason(d), state: target }], guided,
        misconception: { id: wrong.misconception!, prompt: g.context ? `${wrong.label} Does the fuller account justify that conclusion?` : `${wrong.label} Is that the required next step for ${g.person}'s invented card?`, state: wrong.state, claimHolds: shareSatisfies(guided.state, wrong.state), feedbackYes: shareFailure(g), feedbackNo: g.context ? `${g.shown}'s fuller account includes ${g.context.fuller}, not just ${g.context.selected}. ${g.person}'s first conclusion discards that information.` : `${g.person}'s card needs the actual checks, not a guess about the audience. ${g.harmful ? `The harmful content needs a protective adult route.` : g.private ? `The private detail ${g.item} must stay out.` : g.consent === "yes" ? `${g.shown} already supplied permission for this pretend audience.` : `${g.shown}'s stated permission is the relevant condition.`}`, reteach: [{ id: "separate", caption: `${g.scene} ${shareMessage(guided.choices[1]!.state)}`, why: g.context ? `${g.person} must keep ${g.context.fuller} in view instead of treating ${g.context.selected} as the whole account.` : `${g.person} must check the actual content and ${g.shown}'s permission separately; a pretend audience supplies neither.`, state: guided.choices[1]!.state }], fresh: shareTask(spec.fresh, "new-scene") },
        practice: { prompt: `Change one invented detail on ${d.person}'s paper card and rehearse the checks again, or skip. Do not use real accounts, contacts or posting.`, modes: ["choose", "typed", "symbols"], skippable: true }, support: "For threats or harm, pause the invented exchange and get a trusted adult or supported report route. Nothing in this studio sends or publishes content." };
    } else {
      const d = spec.demo, g = spec.guided, demo = settingTask(d, "demo"), guided = settingTask(g, "together"), wrong = guided.choices[0]!;
      model = { kind: spec.kind, family: "har-10", construct: spec.construct,
        beats: [{ id: "context", caption: d.scene, state: demo.state }, { id: "local", caption: settingMessage(demo.choices[1]!.state), why: d.verified ? `${d.person} has a supplied local expectation to ${d.expectation}, not a universal rule.` : `${d.person} needs clarification about the local expectation to ${d.expectation}.`, state: demo.choices[1]!.state }], guided,
        misconception: { id: wrong.misconception!, prompt: `${wrong.label} Is that rule supported in ${g.person}'s setting?`, state: wrong.state, claimHolds: settingSatisfies(guided.state, wrong.state), feedbackYes: settingFailure(g), feedbackNo: `${g.person} needs local evidence about how to ${g.expectation}, not a rule borrowed from somewhere else. ${g.verified ? "The supplied routine is the relevant source." : "Observation alone has not made a custom compulsory."}`, reteach: [{ id: "verify", caption: `${g.scene} ${settingMessage(guided.choices[1]!.state)}`, why: `${g.person} can ask or observe without treating an unverified expectation as compulsory.`, state: guided.choices[1]!.state }], fresh: settingTask(spec.fresh, "new-scene") },
        practice: { prompt: `Try another respectful question about the ${d.setting} for ${d.person}, or skip. Do not infer intent from eye contact, movement or culture.`, modes: ["choose", "typed", "symbols"], skippable: true } };
    }
    if (options.avoid?.some(token => token.trim() && JSON.stringify(model.beats).toLowerCase().includes(token.trim().toLowerCase()))) return null;
    const result = harmonyTeachingSegmentSchema.safeParse({ version: "teaching-segment/v1", segmentId: options.segmentId, domain: "sel", model });
    return result.success ? result.data : null;
  } catch { return null; }
}
