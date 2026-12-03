/**
 * `isLearnerStageStep` decides whether the learner stage or the lesson shell presents a step (the
 * web hook's `presentationOwned`). It has to agree with `projectLearnerStage`. When the predicate
 * claims a step the projection refuses, the lesson shell renders the step while the hook treats it
 * as stage-owned, and the reconnect resend of an attempt waiting for the network on that step is
 * skipped.
 */
import { describe, expect, it } from "vitest";
import { LEARNER_SPATIAL_PARITY_SCENES, type LearnerStageCapabilities } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_CAPABILITIES, isLearnerStageStep, projectLearnerStage } from "../src/learner-stage-projection.js";
import { compileHomeworkProgramTemplate, type HomeworkProgramInput } from "../src/homework-program.js";
import { projectStepsForClient } from "../src/answer-key.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { getAllStudioPracticeTemplates } from "../src/studio-practice.js";
import { getScoredLessonTemplates } from "../src/scored-lessons/registry.js";
import { buildDeterministicGameTemplate, buildDeterministicStoryTemplate } from "../src/templates/story-and-game.js";
import { NOVA_UNIT_FRACTIONS_PROGRAM, NOVA_UNIT_FRACTIONS_REALIZATIONS, compileTeachingLesson } from "../src/teaching/index.js";
import type { ClientStep, Lesson } from "../src/types.js";
import { HOMEWORK_PROGRAM_CASES, PE_HEALTH_CLASSIFICATIONS } from "./fixtures/homework-program-cases.js";

type TutorSlug = HomeworkProgramInput["tutorSlug"];
const TUTORS: readonly TutorSlug[] = ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony", "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse"];

const project = (step: ClientStep, capabilities: LearnerStageCapabilities = LEARNER_STAGE_CAPABILITIES) =>
  projectLearnerStage({ sessionId: "s1", step, planVersion: 1, locale: "en", capabilities });
const homeworkAttempt = (input: HomeworkProgramInput): ClientStep =>
  projectStepsForClient(compileHomeworkProgramTemplate(input).lesson.steps).find((step) => step.id === "hw-attempt")!;
const numbered = (count: number) => Array.from({ length: count }, (_, index) => String(index + 1));

/**
 * Homework text is the learner's or the OCR's, with only control characters removed. Each input
 * below compiles to an attempt step whose prompt or option label the protocol's plain-text rule
 * refuses, or (for the last) that has more options than the 32 a choices workspace holds. Its
 * control differs only in that text and compiles to the same kind of step, which the stage serves.
 */
const UNSTAGEABLE_HOMEWORK: ReadonlyArray<{ name: string; kind: string; input: HomeworkProgramInput; control: HomeworkProgramInput }> = [
  {
    name: "keyed mcq, \"data:\" in the prompt", kind: "mcq",
    input: { tutorSlug: "nova", taskText: "Use the data: 4, 7, 9, 12. What is the median?", choices: ["7", "8", "9"], verifiedCorrectChoiceIndex: 1 },
    control: { tutorSlug: "nova", taskText: "Use the numbers 4, 7, 9, 12. What is the median?", choices: ["7", "8", "9"], verifiedCorrectChoiceIndex: 1 },
  },
  {
    name: "keyed mcq, \"3<x\" in the prompt", kind: "mcq",
    input: { tutorSlug: "nova", taskText: "Which value of x makes 3<x true?", choices: ["2", "3", "4"], verifiedCorrectChoiceIndex: 2 },
    control: { tutorSlug: "nova", taskText: "Which value of x makes 3 less than x true?", choices: ["2", "3", "4"], verifiedCorrectChoiceIndex: 2 },
  },
  {
    name: "worksheet choice \"2<x\" as a label", kind: "reflect",
    input: { tutorSlug: "nova", taskText: "Which is true?", choices: ["2<x", "x>5"] },
    control: { tutorSlug: "nova", taskText: "Which is true?", choices: ["2 is less than x", "x>5"] },
  },
  {
    name: "explanation, \"data:\" in the prompt", kind: "reflect",
    input: { tutorSlug: "nova", taskText: "Explain how you found the mean of the data: 2, 4, 6." },
    control: { tutorSlug: "nova", taskText: "Explain how you found the mean of the data 2, 4, 6." },
  },
  {
    name: "speaking item, \"data:\" in the prompt", kind: "speak",
    input: { tutorSlug: "lingua", taskText: "Escreva a data: hoje é segunda-feira" },
    control: { tutorSlug: "lingua", taskText: "Escreva a data - hoje é segunda-feira" },
  },
  {
    name: "worksheet with 40 choices", kind: "reflect",
    input: { tutorSlug: "nova", taskText: "Which number is prime?", choices: numbered(40) },
    control: { tutorSlug: "nova", taskText: "Which number is prime?", choices: numbered(30) },
  },
];

describe("learner stage eligibility of untrusted homework text", () => {
  it.each(UNSTAGEABLE_HOMEWORK)("leaves the attempt step to the lesson shell: $name", ({ kind, input, control }) => {
    const step = homeworkAttempt(input);
    expect(step.kind).toBe(kind);
    expect(isLearnerStageStep(step, LEARNER_STAGE_CAPABILITIES)).toBe(false);
    expect(project(step)).toMatchObject({ kind: "unsupported", compatibleFallback: "lesson-shell" });

    const served = homeworkAttempt(control);
    expect(served.kind).toBe(kind);
    expect(isLearnerStageStep(served, LEARNER_STAGE_CAPABILITIES)).toBe(true);
    expect(project(served).kind).toBe("snapshot");
  });
});

describe("learner stage eligibility of a spatial step", () => {
  const step = {
    id: "spatial-1", kind: "mcq", prompt: "Show one half on the fourths bar.", choices: [{ t: "A" }, { t: "B" }],
    domainTask: { schema: "learner-spatial@v1", construct: "fraction-equivalence", scored: false, payload: { scene: LEARNER_SPATIAL_PARITY_SCENES["fraction-bar"] } },
  } as unknown as ClientStep;
  const spatial: LearnerStageCapabilities = { ...LEARNER_STAGE_CAPABILITIES, inputKinds: [...LEARNER_STAGE_CAPABILITIES.inputKinds, "manipulation"], spatialWorkspaceV1: true };

  it("is staged for a client that declares the spatial workspace and manipulation", () => {
    expect(isLearnerStageStep(step, spatial)).toBe(true);
    expect(project(step, spatial)).toMatchObject({ kind: "snapshot", snapshot: { workspace: { kind: "spatial", surfaceId: "spatial-1:spatial" } } });
  });
  it("stays with the lesson shell when the client lacks either", () => {
    const withoutWorkspace = { ...spatial, spatialWorkspaceV1: false };
    const withoutManipulation = { ...spatial, inputKinds: LEARNER_STAGE_CAPABILITIES.inputKinds };
    for (const capabilities of [LEARNER_STAGE_CAPABILITIES, withoutWorkspace, withoutManipulation]) {
      expect(isLearnerStageStep(step, capabilities)).toBe(false);
      expect(project(step, capabilities)).toMatchObject({ kind: "unsupported", compatibleFallback: "lesson-shell" });
    }
  });
});

describe("isLearnerStageStep agrees with projectLearnerStage on every lesson the server compiles", () => {
  const homework: HomeworkProgramInput[] = [
    ...HOMEWORK_PROGRAM_CASES.map((c) => ({ tutorSlug: c.tutorSlug as TutorSlug, domainKey: c.domainKey as HomeworkProgramInput["domainKey"], taskText: c.taskText })),
    ...PE_HEALTH_CLASSIFICATIONS.map((c) => ({ tutorSlug: "vigor" as const, domainKey: "PHYSICAL_EDUCATION" as const, taskText: c.taskText, choices: c.choices ?? null })),
    { tutorSlug: "nova", taskText: "Which fraction is larger, 2/3 or 3/5?", choices: ["2/3", "3/5", "They are equal"], verifiedCorrectChoiceIndex: 0 },
    { tutorSlug: "nova", taskText: "Which fraction is larger, 2/3 or 3/5?", choices: ["2/3", "3/5", "They are equal"] },
    { tutorSlug: "sage", taskText: "What is the main idea of the passage?", choices: ["Plants need light", "Rain is wet", "Dogs bark"] },
    { tutorSlug: "lingua", taskText: "Say good morning to your teacher.", targetLanguage: "fr-FR" },
    { tutorSlug: "lingua", taskText: "Translate: I like apples." },
    ...UNSTAGEABLE_HOMEWORK.flatMap(({ input, control }) => [input, control]),
  ];
  const lessons: Array<{ source: string; lesson: Lesson }> = [
    ...[...getAllTemplates(), HOMEWORK_TEMPLATE].map((t) => ({ source: `template ${t.id}`, lesson: t.lesson })),
    ...getAllStudioPracticeTemplates().map((t) => ({ source: `studio-practice ${t.id}`, lesson: t.lesson })),
    ...TUTORS.flatMap((tutor) => getScoredLessonTemplates(tutor)).map((t) => ({ source: `scored ${t.id}`, lesson: t.lesson })),
    { source: "story", lesson: buildDeterministicStoryTemplate().lesson },
    { source: "game", lesson: buildDeterministicGameTemplate().lesson },
    ...NOVA_UNIT_FRACTIONS_REALIZATIONS.flatMap((realization) => realization.registers.map((register) => ({
      source: `teaching ${realization.contextId} (${register})`,
      lesson: compileTeachingLesson(NOVA_UNIT_FRACTIONS_PROGRAM, realization, { register, evidencedPrerequisites: [], prerequisiteLabels: {} }).template.lesson,
    }))),
    ...homework.map((input) => ({ source: `homework "${input.taskText.slice(0, 40)}"`, lesson: compileHomeworkProgramTemplate(input).lesson })),
  ];

  it("claims a step for the stage exactly when the projection serves a snapshot", () => {
    const disagreements: string[] = [];
    const outcomes = { staged: 0, shell: 0 };
    for (const { source, lesson } of lessons) {
      for (const reducedChoices of [false, true]) {
        for (const step of projectStepsForClient(lesson.steps, { reducedChoices })) {
          const claimed = isLearnerStageStep(step, LEARNER_STAGE_CAPABILITIES);
          const envelope = project(step).kind;
          if (claimed !== (envelope === "snapshot")) disagreements.push(`${source} ${step.id} (${step.kind}, reducedChoices ${reducedChoices}): predicate ${claimed}, projection ${envelope}`);
          outcomes[envelope === "snapshot" ? "staged" : "shell"] += 1;
        }
      }
    }
    expect(disagreements).toEqual([]);
    // Both outcomes occur, so the agreement is not vacuous.
    expect(outcomes.staged).toBeGreaterThan(0);
    expect(outcomes.shell).toBeGreaterThan(0);
  });
});
