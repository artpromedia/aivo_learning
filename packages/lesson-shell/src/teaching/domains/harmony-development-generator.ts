import { SUPPORT_ALLOWANCES, fittingStrategies, supportMessage, supportedStatements, goalIssues, goalMessage, goalDate, type SupportState, type StrengthState, type GoalState } from "./harmony-development-engine.js";
import { actionSentence } from "./harmony-copy.js";
import { harmonyTeachingSegmentSchema, type HarmonySceneModel, type HarmonyTeachingSegment } from "./harmony-model.js";
import type { HarmonySupportSpec, SupportExample } from "./harmony-support-specs.js";
import type { HarmonyStrengthSpec, StrengthExample } from "./harmony-strength-specs.js";
import type { HarmonyGoalSpec, GoalExample } from "./harmony-goal-specs.js";

type SupportModel = Extract<HarmonySceneModel, { kind: "support_menu" }>;
type StrengthModel = Extract<HarmonySceneModel, { kind: "strength_evidence" }>;
type GoalModel = Extract<HarmonySceneModel, { kind: "goal_plan" }>;
export interface HarmonyGenerationOptions { segmentId: string; avoid?: readonly string[] }
function quote(text: string): string { return `“${text.replace(/[.!?]+$/, "")}”`; }
function finish(model: HarmonySceneModel, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  const demo = JSON.stringify(model.beats).toLowerCase();
  if (options.avoid?.some(t => t.trim() && demo.includes(t.trim().toLowerCase()))) return null;
  const parsed = harmonyTeachingSegmentSchema.safeParse({ version: "teaching-segment/v1", segmentId: options.segmentId, domain: "sel", model });
  return parsed.success ? parsed.data : null;
}
export function supportStateFor(e: SupportExample): SupportState {
  const s: SupportState = {
    person: e.person, scene: e.scene, need: e.need, allowances: SUPPORT_ALLOWANCES.filter(a => a !== e.unavailable),
    strategies: [
      { id: "matched", label: actionSentence(e.person, e.tool), requirements: /ask|show|request/i.test(e.tool) ? ["adult"] : ["materials"], helpsWith: [e.need], mode: e.immediateDanger ? "adult_help" : "other" },
      { id: "unavailable", label: actionSentence(e.person, e.blocked), requirements: [e.unavailable], helpsWith: [e.need], mode: "other" },
      { id: "earn", label: `${e.person} finishes work before asking for ${e.need}.`, requirements: [], helpsWith: ["finishing work first"], mode: "other" },
    ], selectedId: "", fittingIds: [], optOut: `${e.person} may skip this tool or ask for another option.`,
    helpRoute: `${e.person} can ask a trusted adult for help now, without trying a tool first.`, immediateDanger: e.immediateDanger ?? false,
  };
  s.fittingIds = fittingStrategies(s);
  return s;
}
function supportTask(e: SupportExample, id: string): SupportModel["guided"] {
  const state = supportStateFor(e), select = (selectedId: string) => ({ ...state, selectedId });
  const boundary = supportBoundary(e);
  return {
    id, prompt: `${e.scene} ${e.person} wants ${e.need}. ${boundary} Which option fits? You may skip.`, state,
    choices: [
      { label: supportMessage(select("unavailable")), state: select("unavailable"), misconception: "any_tool_fits" },
      { label: supportMessage(select("matched")), state: select("matched") },
      { label: supportMessage(select("earn")), state: select("earn"), misconception: "support_must_be_earned" },
    ], correct: 1,
    hints: [`${e.person} wants ${e.need}. ${boundary}`, `Compare ${quote(e.tool)} with ${quote(e.blocked)}: which can ${e.person} use here?`],
    right: `${e.person} can use this option for ${e.need}: ${quote(e.tool)}. ${e.why} ${e.person} may pass or ask a trusted adult now.`,
  };
}
function supportBoundary(e: SupportExample): string {
  if (e.unavailable === "sound") return `${e.person}'s space needs quiet; extra sound would disturb others.`;
  if (e.unavailable === "movement") return `${e.person}'s space has no safe room for walking around.`;
  if (e.unavailable === "leaving") return `${e.person} needs an adult to arrange any trip out.`;
  if (e.unavailable === "adult") return `${e.person}'s usual adult is away; another trusted adult can still be contacted for help.`;
  return `${e.person}'s usual supplies are elsewhere.`;
}
export function generateHarmonySupportSegment(spec: HarmonySupportSpec, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  const e = spec.demo, start = supportStateFor(e), chosen = { ...start, selectedId: "matched" };
  const g = spec.guided, guided = supportTask(g, "together"), wrong = guided.choices[0]!.state;
  return finish({
    kind: "support_menu", family: "har-02", construct: spec.construct,
    beats: [
      { id: "need", caption: `${e.scene} ${e.person} wants ${e.need}. ${supportBoundary(e)}`, state: start },
      { id: "match", caption: `For ${e.person}, I compare ${quote(e.tool)} with ${quote(e.blocked)}. I model ${quote(e.tool)}.`, why: e.why, state: chosen },
      { id: "choice", caption: `${e.person} may pass on ${quote(e.tool)} or request a different support. ${e.person} can ask a trusted adult now.`, state: { ...start, selectedId: "opt-out" } },
    ], guided,
    misconception: {
      id: "any_tool_fits", prompt: `${supportBoundary(g)} Would “${g.blocked}” fit ${g.person}'s request for ${g.need} here?`, state: wrong, claimHolds: false,
      feedbackYes: `${g.person} cannot use that option under these conditions. ${supportBoundary(g)}`,
      feedbackNo: `${g.person}'s need for ${g.need} does not remove the setting's limits. ${supportBoundary(g)}`,
      reteach: [{ id: "fit", caption: `${g.person} needs ${g.need}. ${supportBoundary(g)} ${quote(g.tool)} uses what is available. ${g.person} can pass instead.`, why: `${g.person} needs an available tool for ${g.need}, not a promise to finish work first.`, state: guided.choices[1]!.state }],
      fresh: supportTask(spec.fresh, "new-scene"),
    },
    practice: { prompt: `Invent another option for ${e.person}, who wants ${e.need}, or skip. ${e.person} never has to earn a pause.`, modes: ["choose", "typed", "symbols"], skippable: true },
    support: "If there is danger, get a trusted adult now. You do not have to try a tool first.",
  }, options);
}
export function strengthStateFor(e: StrengthExample): StrengthState {
  const s: StrengthState = {
    person: e.person, scene: e.scene, evidence: [{ id: "artifact", text: e.evidence, shows: [e.claim] }],
    statements: [
      { id: "bounded", text: e.claim, evidenceIds: ["artifact"] },
      { id: "global", text: e.global, evidenceIds: ["artifact"] },
      { id: "mismatch", text: e.mismatch, evidenceIds: ["artifact"] },
    ], selectedId: "", supportedIds: [],
  };
  s.supportedIds = supportedStatements(s);
  return s;
}
function strengthTask(e: StrengthExample, id: string): StrengthModel["guided"] {
  const state = strengthStateFor(e), select = (selectedId: string) => ({ ...state, selectedId });
  return {
    id, prompt: `${e.scene} Record: ${e.evidence} Which sentence fits ${e.person}'s record?`, state,
    choices: [
      { label: e.global, state: select("global"), misconception: "global_label" },
      { label: e.claim, state: select("bounded") },
      { label: e.mismatch, state: select("mismatch"), misconception: "evidence_mismatch" },
    ], correct: 1,
    hints: [`Find the action in ${e.person}'s record: ${e.evidence}`, `Compare ${quote(e.claim)} with ${quote(e.global)}. What does ${e.person}'s record show?`],
    right: `${quote(e.claim)} matches ${e.person}'s record: ${e.evidence} This tells us about ${e.person}'s example, not every future task.`,
  };
}
export function generateHarmonyStrengthSegment(spec: HarmonyStrengthSpec, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  const e = spec.demo, start = strengthStateFor(e), selected = { ...start, selectedId: "bounded" };
  const g = spec.guided, guided = strengthTask(g, "together");
  return finish({
    kind: "strength_evidence", family: "har-03", construct: spec.construct,
    beats: [
      { id: "artifact", caption: `${e.scene} I look at this record: ${e.evidence}`, state: start },
      { id: "bounded", caption: `I connect ${quote(e.claim)} to ${e.person}'s record, rather than ${quote(e.global)}.`, why: `${e.evidence} This supports a specific claim about ${e.person}, not an always-or-never label.`, state: selected },
    ], guided,
    misconception: {
      id: "global_label", prompt: `Does ${g.person}'s record show ${quote(g.global)}? Record: ${g.evidence}`, state: guided.choices[0]!.state, claimHolds: false,
      feedbackYes: `${g.evidence} One event cannot prove the rule ${quote(g.global)}.`,
      feedbackNo: `${g.person}'s always-or-never claim goes beyond this event. ${g.evidence}`,
      reteach: [{ id: "cite", caption: `Match ${g.person}'s words to the record: ${g.evidence} ${quote(g.claim)} names what it shows; ${quote(g.mismatch)} names something else.`, why: `An evidence citation must show the action claimed for ${g.person}.`, state: guided.choices[1]!.state }],
      fresh: strengthTask(spec.fresh, "new-scene"),
    },
    practice: { prompt: `Invent another record for ${e.person} and a sentence it supports, or skip. You can use ${e.person}'s fictional work instead of sharing your own.`, modes: ["choose", "typed", "symbols"], skippable: true },
  }, options);
}
export function goalStateFor(e: GoalExample): GoalState {
  const s: GoalState = {
    person: e.person, scene: e.scene, goal: e.goal, measure: { unit: e.unit, target: e.target }, deadline: e.deadline, recoveryRequired: e.recovery,
    plan: { label: "", steps: e.actions.map((action, i) => ({ day: Math.floor(i * e.deadline / e.actions.length), action })), checkpoint: e.checkpoint, support: e.support, recoveryDays: e.recovery ? [Array.from({ length: e.deadline }, (_, i) => i).find(d => d !== e.checkpoint && !e.actions.some((_, i) => Math.floor(i * e.deadline / e.actions.length) === d)) ?? 0] : [] },
    planWorks: false, planIssues: [],
  };
  return updateGoalFacts(s);
}
function updateGoalFacts(s: GoalState): GoalState { const issues = goalIssues(s); return { ...s, plan: { ...s.plan, label: goalMessage(s) }, planWorks: issues.length === 0, planIssues: issues }; }
function goalAlternatives(e: GoalExample): [GoalState, GoalState, GoalState] {
  const target = goalStateFor(e);
  const rushed = updateGoalFacts({ ...target, plan: { ...target.plan, steps: target.plan.steps.map((s, i) => i === 0 ? { ...s, day: e.deadline } : s) } });
  const omitted = updateGoalFacts({ ...target, plan: { ...target.plan, checkpoint: e.recovery ? target.plan.checkpoint : null, recoveryDays: [] } });
  return [rushed, target, omitted];
}
function planDescription(s: GoalState): string { return s.plan.steps.map(step => `${goalDate(step.day)}: ${step.action}`).join(". "); }
function goalTask(e: GoalExample, id: string): GoalModel["guided"] {
  const [rushed, target, omitted] = goalAlternatives(e);
  return {
    id, prompt: `${e.scene} ${e.person} plans to ${e.goal}. Finish before ${goalDate(e.deadline)}. Which plan gives ${e.person} steps, a check and help${e.recovery ? ", with recovery time" : ""}?`, state: target,
    choices: [
      { label: rushed.plan.label, state: rushed, misconception: "deadline_only" },
      { label: target.plan.label, state: target },
      { label: omitted.plan.label, state: omitted, misconception: e.recovery ? "erase_recovery" : "skip_checkpoint" },
    ], correct: 1,
    hints: [`${e.person}'s first step is “${target.plan.steps[0]!.action}”. Does the plan begin before ${goalDate(e.deadline)}?`, `Look for ${e.person}'s progress check ${goalDate(e.checkpoint)}${e.recovery ? ` and rest ${goalDate(target.plan.recoveryDays[0]!)}` : ""}. Help: ${e.support}.`],
    right: `${e.person}'s finish is to ${e.goal}. ${planDescription(target)}. Check progress ${goalDate(e.checkpoint)}${e.recovery ? `; protect rest ${goalDate(target.plan.recoveryDays[0]!)}` : ""}. ${e.support}.`,
  };
}
export function generateHarmonyGoalSegment(spec: HarmonyGoalSpec, options: HarmonyGenerationOptions): HarmonyTeachingSegment | null {
  const e = spec.demo, [draft, target] = goalAlternatives(e), g = spec.guided, guided = goalTask(g, "together");
  const wrong = guided.choices[2]!.state, issue = g.recovery ? "erase_recovery" : "skip_checkpoint";
  return finish({
    kind: "goal_plan", family: "har-03", construct: spec.construct,
    beats: [
      { id: "aim", caption: `${e.scene} ${e.person} plans to ${e.goal} before ${goalDate(e.deadline)}.`, state: draft },
      { id: "sequence", caption: `I revise ${e.person}'s plan. ${planDescription(target)}. I check progress ${goalDate(e.checkpoint)}.`, why: `${e.person} needs time to begin before ${goalDate(e.deadline)}; the check leaves room to change the next step.`, state: target },
      { id: "fallback", caption: `${e.person}'s support: ${e.support}.${e.recovery ? ` Rest stays on ${goalDate(target.plan.recoveryDays[0]!)}; work does not replace it.` : ` ${e.person} can still pause or ask for help.`}`, state: target },
    ], guided,
    misconception: {
      id: issue, prompt: `${g.person} plans to ${g.goal}. Does this uninterrupted plan work${g.recovery ? " when recovery is required" : " without a review point"}?`, state: wrong, claimHolds: false,
      feedbackYes: `${g.person} aims to ${g.goal}, but this version ${g.recovery ? "removes the required recovery time" : "has no review before the finish"}. Checking progress ${goalDate(g.checkpoint)}${g.recovery ? " and protecting rest" : ""} keeps ${g.person}'s plan adjustable.`,
      feedbackNo: `You noticed what ${g.person}'s plan omits: ${g.recovery ? "required recovery" : "a checkpoint"}. To ${g.goal}, ${g.person} needs a workable route, not just a promise to push through.`,
      reteach: [{ id: "restore", caption: `For ${g.person}, check progress ${goalDate(g.checkpoint)}${g.recovery ? ` and protect rest ${goalDate(guided.choices[1]!.state.plan.recoveryDays[0]!)}` : ""}. Then use this support: ${g.support}.`, why: `To ${g.goal}, ${g.person} needs a route that preserves these conditions.`, state: guided.choices[1]!.state }],
      fresh: goalTask(spec.fresh, "new-scene"),
    },
    practice: { prompt: `Try another fictional route to ${e.goal}, or skip. Dates can be revised; a missed step is not a judgment of ${e.person}.`, modes: ["choose", "typed", "symbols"], skippable: true },
  }, options);
}
