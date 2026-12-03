import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack";
import { LEARNER_ADAPTATION_PATCHES, LEARNER_ADAPTATION_SNAPSHOTS, ScaffoldPatchV1Schema, type ScaffoldPatchV1 } from "@aivo/tutor-surface-protocol";
import { composeAdaptation, type AdaptiveContext } from "../src/adaptive-insertion.js";
import { projectLearnerStageScaffold, projectLearnerStageRepresentation, type LearnerStageScaffoldInput } from "../src/learner-stage-scaffold.js";
import { initShellState } from "../src/machine.js";
import { scoredAnswersOfSteps, teachingShowsAnswer } from "../src/teaching-isolation.js";
import { getTemplateById } from "../src/templates/index.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { Lesson, Step } from "../src/types.js";
import { LEARNER_STAGE_CAPABILITIES } from "../src/learner-stage-projection.js";

const item: Step = { id: "item", kind: "mcq", stage: "practice", prompt: "Which material lets light through?", hints: [], choices: [{ t: "Glass", correct: true }, { t: "Wood" }] };
const lesson: Lesson = { title: "Materials", objective: "Observe materials", why: "", already: [], byEnd: "", skillCode: "materials", steps: [item], nextUp: "", homeworkTie: null };
const card: Step = { id: "item~a1-example", kind: "teach", stage: "learn", prompt: "Look at what happens when light reaches each material.", hints: [] };
const base: LearnerStageScaffoldInput = { sessionId: "session", lesson, step: item, stepIndex: 0, basePlanVersion: 0, planVersion: 0, locale: "en", requestId: "help-1", revisionId: "durable-revision-1", action: "alternate_explanation", disposition: "in_place", supportText: card.prompt, policyId: "adaptive-action-policy:1", accommodationRevision: "approved-revision" };
function patch(input: LearnerStageScaffoldInput): ScaffoldPatchV1 {
  const result = projectLearnerStageScaffold(input);
  expect(result).not.toHaveProperty("kind");
  expect(JSON.stringify(result)).not.toMatch(/"correct"|"answerKey"|"expectedAnswer"|<[^>]+>/i);
  const parsed = ScaffoldPatchV1Schema.parse(result);
  const copy = [...(parsed.prompt ?? []).map((cue) => cue.text), ...(parsed.walkthrough ?? []).map((step) => step.cue.text)];
  expect(teachingShowsAnswer({ ...input.lesson, steps: [] }, scoredAnswersOfSteps(input.lesson, input.lesson.steps), { additionalMaterial: copy })).toBe(false);
  return parsed;
}

describe("learner scaffold projection", () => {
  it.each(["ready", "practice"] as const)("marks the authored correct-choice hint as exposed on a %s item", (stage) => {
    const authored = NOVA_TEMPLATES[0].lesson;
    const step = { ...authored.steps.find((entry) => entry.id === "n3")!, stage };
    const result = ScaffoldPatchV1Schema.parse(projectLearnerStageScaffold({ ...base, lesson: { ...authored, steps: [step] }, step, supportText: step.anotherWay }));
    expect(result).toMatchObject({ support: "hint", exposesAnswer: true, revision: 0, draftPolicy: "retain" });
    expect(result.walkthrough![0].cue.text).toBe(step.anotherWay);
  });
  it.each([
    ["Compare Bar A and Bar B before choosing.", false],
    ["Bar A is on the left and Bar B is on the right.", false],
    ["Look at Bar B's equal parts.", false],
    ["Look at Bar AB and Bar AA.", false],
    ["Look at the equal parts.", false],
    ["bar a is cut into two equal parts.", true],
    ["Bar A shows one half; Bar B shows one quarter.", true],
  ])("classifies choice references in %s", (supportText, exposesAnswer) => {
    const step: Step = { ...item, choices: [{ t: "Bar A", correct: true }, { t: "Bar B" }] };
    const result = ScaffoldPatchV1Schema.parse(projectLearnerStageScaffold({ ...base, step, lesson: { ...lesson, steps: [step] }, supportText }));
    expect(result.exposesAnswer).toBe(exposesAnswer);
  });
  it("does not invent support for empty choice-identifying copy", () => {
    expect(projectLearnerStageScaffold({ ...base, supportText: "" })).toMatchObject({ kind: "support-unavailable" });
  });
  it("projects approved representation copy without replacing the original answer surface", () => {
    const input = { sessionId: "session", step: item, basePlanVersion: 0, planVersion: 1, requestId: "representation-request", revisionId: "representation-revision", locale: "en", text: card.prompt, kind: "plain_example" };
    const result = projectLearnerStageRepresentation(input)!;
    expect(result).toMatchObject({ draftPolicy: "retain", problemId: item.id, provenance: { source: "authored-variant" } });
    expect(result.workspace).toBeUndefined();
    expect(projectLearnerStageRepresentation({ ...input, text: "" })).toBeNull();
    expect(projectLearnerStageRepresentation({ ...input, text: "<script>bad</script>" })).toBeNull();
    expect(projectLearnerStageRepresentation({ ...input, planVersion: 0 })).toBeNull();
  });
  it("projects in-place authored hints at the unchanged durable revision", () => {
    const result = patch(base);
    expect(result).toMatchObject({ problemId: item.id, sessionId: "session", baseRevision: 0, revision: 0, support: "hint", draftPolicy: "retain", walkthrough: [{ cue: { text: card.prompt, lang: "en" } }], provenance: { structural: false, accommodationRevision: "approved-revision" } });
    expect(result.workspace).toBeUndefined();
  });
  it("projects one authored step per cue without scored content or internal fields", () => {
    const result = patch({ ...base, disposition: "inserted", planVersion: 1, action: "smaller_chunks", insertedSteps: [card, { ...card, id: "second", prompt: "Take your time.", chunks: ["Look again.", "Then choose."] }] });
    expect(result.support).toBe("walkthrough");
    expect(result.walkthrough).toHaveLength(2);
    expect(result.walkthrough![1].cue.text).toBe("Take your time.\nLook again.\nThen choose.");
    expect(result.problemId).toBe(item.id);
  });
  it("sets exposure truth on safe parallel worked examples and refuses leaking models", () => {
    const input = { ...base, disposition: "inserted" as const, planVersion: 1, action: "worked_example", exposesAnswer: true, insertedSteps: [card] };
    expect(patch(input)).toMatchObject({ support: "worked-example", exposesAnswer: true });
    expect(projectLearnerStageScaffold({ ...input, insertedSteps: [{ ...card, prompt: "The answer is Glass." }] })).toMatchObject({ kind: "support-unavailable", reason: "material-unavailable" });
    expect(projectLearnerStageScaffold({ ...base, supportText: "<b>Choose</b>" })).toMatchObject({ kind: "support-unavailable" });
    expect(projectLearnerStageScaffold({ ...base, supportText: "Glass" })).toMatchObject({ kind: "support-unavailable" });
  });
  it("preserves authored scene anchors without copying scene answers", () => {
    const scene = ALL_TUTORS_SCENES[0];
    const result = patch({ ...base, disposition: "inserted", planVersion: 1, insertedSteps: [{ ...card, scene }] });
    expect(result.walkthrough![0].sceneId).toBe(scene.sceneId);
    expect(result.walkthrough![0]).not.toHaveProperty("answer");
  });
  it("projects the real authored comparison bars with equal whole and original problem identity", () => {
    const source = NOVA_TEMPLATES[0].lesson;
    const step = source.steps.find((step) => step.id === "n6")!;
    const result = patch({ ...base, lesson: source, step, capabilities: { ...LEARNER_STAGE_CAPABILITIES, inputKinds: ["selection", "manipulation"] }, disposition: "inserted", action: "diagram_model", planVersion: 1, insertedSteps: [{ ...card, prompt: step.simplePrompt! }], parentConcept: "compare-fractions" });
    expect(result.workspace).toEqual({ kind: "fraction-bar", surfaceId: "n6:fraction-bar", wholeId: "n6:equal-whole", divisions: [3, 2], transferKey: "n6:fractions" });
    expect(result.problemId).toBe("n6");
    expect(result.draftPolicy).toBe("park");
    expect(result.originalViewRestorable).toBe(true);
    expect(result.anchors).toEqual(["n6:equal-whole", "n6:bar:0", "n6:bar:1"]);
    expect(result.parentConcept).toBe("compare-fractions");
    expect(result.walkthrough![0].sceneId).toBe("n6:equal-whole");
    expect(result.prompt![0].text).toBe(step.simplePrompt);
  });
  it("uses supplied authored denominators, never parses or invents them from question text", () => {
    const step: Step = { ...item, prompt: "Compare 3/4 and 2/3.", simplePrompt: "Compare the shaded parts.", visual: { type: "bars", bars: [{ den: 4, fill: 3, label: "3/4" }, { den: 3, fill: 2, label: "2/3" }] } };
    const result = patch({ ...base, step, lesson: { ...lesson, steps: [step] }, disposition: "inserted", action: "representation", planVersion: 1, insertedSteps: [card] });
    expect(result.workspace).toBeUndefined();
    expect(result.draftPolicy).toBe("retain");
    expect(result.walkthrough![0].model).toEqual({ kind: "fraction-bars", wholeId: "item:equal-whole", bars: [{ id: "item:bar:0", den: 4, fill: 3 }, { id: "item:bar:1", den: 3, fill: 2 }] });
    const limited = patch({ ...base, step, lesson: { ...lesson, steps: [step] }, capabilities: LEARNER_STAGE_CAPABILITIES, disposition: "inserted", action: "representation", planVersion: 1, insertedSteps: [card] });
    expect(limited.workspace).toBeUndefined();
    expect(limited.originalViewRestorable).toBeUndefined();
    expect(limited.draftPolicy).toBe("retain");
    expect(result.parentConcept).toBe(lesson.skillCode);
    expect(projectLearnerStageScaffold({ ...base, action: "representation", disposition: "inserted", planVersion: 1, insertedSteps: [card] })).toEqual({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false });
  });
  it("reports absent material, refusal and required-support barriers honestly", () => {
    expect(projectLearnerStageScaffold({ ...base, supportText: null })).toMatchObject({ kind: "support-unavailable", reason: "material-unavailable" });
    expect(projectLearnerStageScaffold({ ...base, disposition: "inserted", planVersion: 1, insertedSteps: [] })).toMatchObject({ kind: "support-unavailable", reason: "material-unavailable" });
    expect(projectLearnerStageScaffold({ ...base, disposition: "refused" })).toEqual({ kind: "support-unavailable", reason: "policy-refused", practiceOnly: false });
    expect(projectLearnerStageScaffold({ ...base, requiredSupportUnmet: true })).toEqual({ kind: "support-unavailable", reason: "required-support-unmet", practiceOnly: true });
  });
  it("replays the identical patch with request and durable decision IDs", () => {
    expect(projectLearnerStageScaffold(base)).toEqual(projectLearnerStageScaffold(JSON.parse(JSON.stringify(base))));
    expect(patch(base)).toMatchObject({ patchId: "scaffold:help-1", decisionId: "durable-revision-1" });
  });
  it("leaves scored bridge or guided items to the authority rather than absorbing their cursor", () => {
    for (const scored of [{ ...item, objectiveRole: "bridge" as const, isCheck: true }, { ...item, kind: "guided" as const }]) {
      expect(projectLearnerStageScaffold({ ...base, disposition: "inserted", planVersion: 1, insertedSteps: [card, scored] })).toEqual({ kind: "support-unavailable", reason: "material-unavailable", practiceOnly: false, serverSelectedNextStep: true });
    }
  });
  it.each([
    ["ELA", "alternate_explanation", "Listen to the first sound in each word.", "hint"],
    ["Science", "clarify_term", "Look for the material that lets light through.", "hint"],
    ["Speech-AAC", "response_mode_change", "You can choose by tapping.", "access"],
    ["read-aloud", "access_read_aloud", "Listen, then choose.", "access"],
    ["SEL", "alternate_explanation", "Think about what helped you feel ready.", "hint"],
  ])("retains the construct for %s support without manufacturing scoring", (domain, action, text, support) => {
    const step: Step = domain === "SEL" ? { id: "reflection", kind: "reflect", stage: "reflect", prompt: "How do you feel?", hints: [] } : item;
    const result = patch({ ...base, step, lesson: { ...lesson, steps: [step] }, action, supportText: text });
    expect(result.support).toBe(support);
    expect(result.draftPolicy).toBe("retain");
    expect(result.workspace).toBeUndefined();
    expect(result.provenance?.accommodationRevision).toBe("approved-revision");
    expect(result).not.toHaveProperty("verdict");
  });
  it("does not claim an AAC workspace when the existing action supplies no authored alternative", () => {
    expect(projectLearnerStageScaffold({ ...base, action: "response_mode_change", supportText: null })).toMatchObject({ kind: "support-unavailable", reason: "material-unavailable" });
  });
  it("checks produced patches and all protocol fixtures for served-content isolation", () => {
    const produced = [
      patch(base), patch({ ...base, action: "access_read_aloud" }),
      patch({ ...base, action: "worked_example", disposition: "inserted", planVersion: 1, exposesAnswer: true, insertedSteps: [card] }),
    ];
    for (const value of [...produced, ...LEARNER_ADAPTATION_PATCHES, ...LEARNER_ADAPTATION_SNAPSHOTS]) {
      expect(JSON.stringify(value)).not.toMatch(/"correct"|"answerKey"|"expectedAnswer"|<[^>]+>/i);
    }
    for (const value of produced) {
      const copy = [...(value.prompt ?? []).map((cue) => cue.text), ...(value.walkthrough ?? []).map((step) => step.cue.text)];
      expect(teachingShowsAnswer({ ...lesson, steps: [] }, scoredAnswersOfSteps(lesson, lesson.steps), { additionalMaterial: copy })).toBe(false);
    }
  });
});

describe("support copy that uses the word naming a scene answer's kind", () => {
  // nova.coordinate-plane.v1 scores cp5 with a scene answer of kind
  // "values". The word "values" in support copy is not that answer.
  const source = getTemplateById("nova.coordinate-plane.v1")!.lesson;
  const adapted = (lesson: Lesson, stepId: string, action: "smaller_chunks" | "worked_example", representations?: AdaptiveContext["representations"]): LearnerStageScaffoldInput => {
    const stepIndex = lesson.steps.findIndex((step) => step.id === stepId);
    const step = lesson.steps[stepIndex]!;
    const state = { ...initShellState({ now: new Date("2026-12-01T10:00:00.000Z"), mode: "lesson", masteryStart: 50 }), stepIndex };
    const exposesAnswer = action === "worked_example" && step.isCheck === true;
    const composed = composeAdaptation({ lesson, state, step, representations, canReadAloud: true, permittedResponseMethods: ["tap", "type", "voice"] }, { action, exposesAnswer } as never, { nextPlanVersion: 1 });
    expect(composed?.insertedSteps).toHaveLength(1);
    return { ...base, lesson, step, stepIndex, action, disposition: "inserted", planVersion: 1, supportText: null, insertedSteps: composed!.insertedSteps, exposesAnswer };
  };
  // cp3's own chunks are replaced, not extended: the lesson's chunks print
  // coordinates such as 1, which another step scores, and the stage refuses
  // those whatever the wording. A walkthrough needs two chunks; the two
  // variants differ by one word.
  const withChunk = (chunk: string): Lesson => ({
    ...source,
    steps: source.steps.map((step) => (step.id === "cp3" ? { ...step, chunks: ["Each side of the rectangle runs along a grid line.", chunk] } : step)),
  });

  it("serves smaller pieces of the cp3 teaching when a chunk says to subtract the x values", () => {
    const served = patch(adapted(withChunk("To find a side's length, subtract the x values."), "cp3", "smaller_chunks"));
    expect(served).toMatchObject({ support: "walkthrough", exposesAnswer: false });
    expect(served.walkthrough!.map((beat) => beat.cue.text).join(" ")).toContain("subtract the x values");
    // Removing the word alone does not change the decision.
    const without = patch(adapted(withChunk("To find a side's length, subtract the x."), "cp3", "smaller_chunks"));
    expect({ support: without.support, exposesAnswer: without.exposesAnswer }).toEqual({ support: served.support, exposesAnswer: served.exposesAnswer });
  });

  it("serves a worked example for the cp6 check whose lines name the x values", () => {
    const workedExample = [
      "The x values show where one side starts and ends.",
      "The y values show where the other side starts and ends.",
      "Take the smaller from the larger for each side, then multiply.",
    ];
    expect(patch(adapted(source, "cp6", "worked_example", { workedExample }))).toMatchObject({ support: "worked-example", exposesAnswer: true });
    // Copy that prints the check's answer is still refused.
    const leaking = adapted(source, "cp6", "worked_example", { workedExample: [...workedExample, "So the area is 12 square units."] });
    expect(projectLearnerStageScaffold(leaking)).toMatchObject({ kind: "support-unavailable", reason: "material-unavailable" });
  });
});
