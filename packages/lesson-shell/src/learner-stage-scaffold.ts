import { ScaffoldPatchV1Schema, type ScaffoldPatchV1, type StageReceipt, type LearnerStageCapabilities } from "@aivo/tutor-surface-protocol";
import { scoredAnswersOfSteps, teachingChoiceIdentifiers, teachingIdentifiesCorrectChoice, teachingShowsAnswer } from "./teaching-isolation.js";
import type { ClientStep, Lesson, Step } from "./types.js";
import { isLearnerStageStep } from "./learner-stage-projection.js";
export { LearnerStageCapabilitiesSchema } from "@aivo/tutor-surface-protocol";

export type LearnerStageSupportUnavailable = Pick<Extract<StageReceipt, { kind: "support-unavailable" }>, "kind" | "reason" | "practiceOnly"> & { serverSelectedNextStep?: true };
export type LearnerStageScaffoldResult = ScaffoldPatchV1 | LearnerStageSupportUnavailable;
export interface LearnerStageScaffoldInput {
  sessionId: string;
  lesson: Lesson;
  step: Step;
  stepIndex: number;
  basePlanVersion: number;
  planVersion: number;
  locale: string;
  requestId: string;
  revisionId: string;
  action: string;
  disposition: "in_place" | "inserted" | "refused";
  supportText?: string | null;
  insertedSteps?: readonly Step[];
  accommodationRevision?: string | null;
  policyId: string;
  exposesAnswer?: boolean;
  requiredSupportUnmet?: boolean;
  parentConcept?: string;
  capabilities?: LearnerStageCapabilities;
}

export function projectLearnerStageScaffold(input: LearnerStageScaffoldInput): LearnerStageScaffoldResult {
  const unavailable = (reason: LearnerStageSupportUnavailable["reason"], practiceOnly = false): LearnerStageSupportUnavailable => ({ kind: "support-unavailable", reason, practiceOnly });
  if (input.requiredSupportUnmet) return unavailable("required-support-unmet", true);
  if (input.disposition === "refused") return unavailable("policy-refused");
  const inserted = input.insertedSteps ?? [];
  if (inserted.some((step) => step.kind !== "teach" && (step.isCheck || step.purpose === "independent_check" || step.choices?.some((choice) => choice.correct) || step.answer || step.scene?.answer))) {
    return { ...unavailable("material-unavailable"), serverSelectedNextStep: true };
  }
  const structural = input.disposition === "inserted";
  const access = input.action.startsWith("access_") || input.action === "response_mode_change";
  const representation = input.action === "diagram_model" || input.action === "representation";
  const support: ScaffoldPatchV1["support"] = structural ? representation ? "representation" : input.action === "worked_example" ? "worked-example" : "walkthrough" : access ? "access" : "hint";
  const patchId = `scaffold:${input.requestId}`;
  const cue = (text: string, index: number) => ({ id: `${patchId}:cue:${index}`, text, lang: input.locale });
  let authored: NonNullable<ScaffoldPatchV1["walkthrough"]> = structural
    ? inserted.map((step, index) => ({
      id: `${patchId}:step:${index}`,
      cue: cue([...new Set([step.prompt, ...(step.chunks ?? [])].filter(Boolean))].join("\n"), index),
      ...(step.scene?.sceneId ? { sceneId: step.scene.sceneId } : {}),
    }))
    : input.supportText ? [{ id: `${patchId}:step:0`, cue: cue(input.supportText, 0) }] : [];
  if (!authored.length) return unavailable("material-unavailable");
  const identifiers = new Set(teachingChoiceIdentifiers(input.step));
  const answers = scoredAnswersOfSteps(input.lesson, input.lesson.steps).filter((answer) => !identifiers.has(String(answer)));
  const leaks = (copy: unknown) => teachingShowsAnswer({ ...input.lesson, steps: [] }, answers, { additionalMaterial: [copy] });
  if (authored.some((step) => leaks(step.cue.text))) return unavailable("material-unavailable");
  const identifiesChoice = authored.some((step) => teachingIdentifiesCorrectChoice(input.step, step.cue.text));
  const modelShowsAnswer = teachingShowsAnswer({ ...input.lesson, steps: [...inserted] }, scoredAnswersOfSteps(input.lesson, [input.step]));
  const showsAnswer = input.exposesAnswer === true || identifiesChoice || modelShowsAnswer;
  if ((input.exposesAnswer === true || modelShowsAnswer) && support !== "worked-example" && support !== "walkthrough") return unavailable("material-unavailable");
  let workspace: ScaffoldPatchV1["workspace"];
  let anchors: string[] | undefined;
  let prompt: ScaffoldPatchV1["prompt"];
  let parentConcept: string | undefined;
  if (representation && (input.step.visual?.type === "bars" || input.action === "representation")) {
    const visual = input.step.visual;
    if (visual?.type !== "bars" || visual.bars.length < 2 || visual.bars.some((bar) => bar.fill > bar.den)) return unavailable("material-unavailable");
    const wholeId = `${input.step.id}:equal-whole`;
    if (input.capabilities?.inputKinds.includes("manipulation")) workspace = { kind: "fraction-bar", surfaceId: `${input.step.id}:fraction-bar`, wholeId, divisions: visual.bars.map((bar) => bar.den), transferKey: `${input.step.id}:fractions` };
    anchors = [wholeId, ...visual.bars.map((_, index) => `${input.step.id}:bar:${index}`)];
    prompt = [cue(input.step.simplePrompt ?? input.step.prompt, authored.length)];
    if (leaks(prompt.map((entry) => entry.text))) return unavailable("material-unavailable");
    authored = authored.map((step) => ({ ...step, sceneId: step.sceneId ?? wholeId }));
    authored[0] = { ...authored[0], model: { kind: "fraction-bars", wholeId, bars: visual.bars.map((bar, index) => ({ id: `${input.step.id}:bar:${index}`, den: bar.den, fill: bar.fill })) } };
    parentConcept = input.parentConcept ?? input.step.constructId ?? input.lesson.skillCode.split(/\s/)[0];
  }
  const patch: ScaffoldPatchV1 = {
    version: 1, sessionId: input.sessionId, problemId: input.step.id, patchId, decisionId: input.revisionId,
    baseRevision: input.basePlanVersion, revision: input.planVersion, support, draftPolicy: workspace ? "park" : "retain",
    provenance: { source: anchors ? "deterministic-representation" : "authored-variant", policyId: input.policyId, accommodationRevision: input.accommodationRevision ?? null, requestId: input.requestId, stepId: input.step.id, basePlanVersion: input.basePlanVersion, structural },
    walkthrough: authored, exposesAnswer: showsAnswer,
    ...(workspace && isLearnerStageStep(input.step) ? { originalViewRestorable: true } : {}),
    ...(workspace ? { workspace } : {}), ...(anchors ? { anchors, prompt, parentConcept } : {}),
  };
  const parsed = ScaffoldPatchV1Schema.safeParse(patch);
  return parsed.success ? parsed.data : unavailable("material-unavailable");
}

export function projectLearnerStageRepresentation(input: { sessionId: string; step: ClientStep; basePlanVersion: number; planVersion: number; requestId: string; revisionId: string; locale: string; text: string; kind: string }): ScaffoldPatchV1 | null {
  const patchId = `representation:${input.requestId}`;
  const parsed = ScaffoldPatchV1Schema.safeParse({
    version: 1, sessionId: input.sessionId, problemId: input.step.id, patchId, decisionId: input.revisionId,
    baseRevision: input.basePlanVersion, revision: input.planVersion, draftPolicy: "retain",
    support: input.kind === "read_aloud" ? "access" : input.kind === "show_me" ? "worked-example" : "representation",
    exposesAnswer: input.kind === "show_me",
    provenance: { source: "authored-variant", policyId: "representation.v1", requestId: input.requestId, stepId: input.step.id, basePlanVersion: input.basePlanVersion, structural: input.planVersion > input.basePlanVersion },
    walkthrough: [{ id: `${patchId}:step`, cue: { id: `${patchId}:cue`, lang: input.locale, text: input.text } }],
  });
  return parsed.success ? parsed.data : null;
}
