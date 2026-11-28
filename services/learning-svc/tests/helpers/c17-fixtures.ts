/**
 * C17 test fixtures: realized generated steps (STUB GENERATION, canned
 * content, no model) for the templates the evidence adapter reads, and
 * hand-built studio steps for the three studio actions no template emits
 * yet (`model`, `board`, `observe`).
 *
 * Every step here is what a generated lesson stores: the realizer's own
 * output for a plan, parsed by `lessonSchema`. A test places one at the
 * session's cursor (the technique `learner-work-routes.test.ts` uses) so each
 * case runs on a known step.
 */
import assert from "node:assert/strict";
import { ACTIVITY_TEMPLATES, lessonSchema, planLessonActivities, projectEvidenceForm, realizeGeneratedLesson, type ConstructedResponseDefinition, type LessonActivityPlan, type Step, type StudioTaskV1 } from "@aivo/lesson-shell";
import { GENERAL_PACK, stubLessonForPlan } from "../../evals/stub-activity-lesson.js";

export interface RealizedFixture {
  plan: LessonActivityPlan;
  steps: Step[];
}

/** STUB GENERATION: the realized lesson for a tutor, a grade and an objective. */
export function realizedLesson(input: { tutorSlug: string; gradeTarget: string; objective: string; seed?: number; slotTemplates?: Record<string, string> }): RealizedFixture {
  const planned = planLessonActivities({
    tutorSlug: input.tutorSlug,
    gradeTarget: input.gradeTarget,
    deliveryLevel: input.gradeTarget,
    accessClass: "standard",
    objectiveTexts: [input.objective],
    seed: input.seed ?? 0,
  });
  const plan = input.slotTemplates ? withSlotTemplates(planned, input.slotTemplates) : planned;
  const raw = stubLessonForPlan(plan, { skillCode: "C17.FIXTURE", gradeTarget: input.gradeTarget, pack: GENERAL_PACK });
  const realized = realizeGeneratedLesson(raw, plan, { tutorSlug: input.tutorSlug, skillCode: "C17.FIXTURE", subject: "Science" });
  assert.ok(realized.lesson, `c17-fixtures: the stub did not realize (${realized.problems.join("; ")})`);
  return { plan, steps: lessonSchema.parse(realized.lesson).steps };
}

/**
 * A plan with named slots carrying another template. The LS4 planner keeps
 * >= 40% production, so a selection primary's check is now its production
 * secondary; the mark and compose cases still need a keyed mark check and an
 * explanation practice step, so the fixture places them by hand.
 */
function withSlotTemplates(plan: LessonActivityPlan, slotTemplates: Record<string, string>): LessonActivityPlan {
  return {
    ...plan,
    slots: plan.slots.map((slot) => {
      const id = slotTemplates[slot.id];
      if (!id) return slot;
      const template = ACTIVITY_TEMPLATES.filter((t) => t.id === id).sort((a, b) => b.version - a.version)[0];
      assert.ok(template && slot.role && template.roles.includes(slot.role as never), `c17-fixtures: ${id} cannot fill ${slot.id}`);
      const { alternateOf: _alternate, ...rest } = slot;
      return { ...rest, kind: template.carrier, template: { id: template.id, version: template.version } };
    }),
  } as LessonActivityPlan;
}

/** The realized step of a template and role, under a fixed id so sample receipts are stable. Throws when the plan has none. */
export function stepOf(fixture: RealizedFixture, templateId: string, role: string, id: string): Step {
  const found = fixture.steps.find((step) => step.activity?.template.id === templateId && step.activity.role === role);
  assert.ok(found, `c17-fixtures: no ${templateId} step with role ${role} in this plan`);
  return { ...structuredClone(found), id };
}

/** Evidence and explanation: mark the sentence (practice and the fresh check), then explain. */
export const evidenceLesson = () =>
  realizedLesson({ tutorSlug: "sage", gradeTarget: "7", objective: "Cite evidence from the text to support a claim", slotTemplates: { s6: "explain-your-thinking", s7: "find-the-evidence" } });
/** A manipulable model: match each part to what it does (practice and the fresh check). */
export const modelLesson = () => realizedLesson({ tutorSlug: "spark", gradeTarget: "7", objective: "Use a model to represent the system" });
/** An ordering task. */
export const orderLesson = () => realizedLesson({ tutorSlug: "sage", gradeTarget: "7", objective: "Put the events of the story in sequence" });
/** A drawing task (early band). */
export const drawLesson = () => realizedLesson({ tutorSlug: "nova", gradeTarget: "3", objective: "Draw a picture to show the problem" });

const studioHeader = { contract: "aivo.studio-task.v1" as const, version: 1, subject: "Science", gradeLabel: "Grade 7", title: "Forces", goal: "Show how a push changes motion." };

/**
 * A step that carries a hand-built studio task for an action no generated
 * template emits yet. An ungraded carrier: the server has no rubric and no
 * scorer for it, so whatever is sent is practice or an observation record.
 */
export function studioOnlyStep(id: string, task: Omit<StudioTaskV1, keyof typeof studioHeader | "taskId" | "stimulus"> & { stimulus?: string[] }): Step {
  const studioTask: StudioTaskV1 = { ...studioHeader, stimulus: [], ...task, taskId: `fixture-${task.action}.${id}.00000001` };
  return { id, stage: "practice", kind: "checkin", prompt: task.prompt, hints: [], studioTask } as unknown as Step;
}

export const modelStudioStep = (id: string) =>
  studioOnlyStep(id, {
    action: "model",
    prompt: "Set the mass and the push, then run the cart.",
    options: [{ id: "mass", label: "Mass" }, { id: "push", label: "Push" }],
    model: { mass: { min: 1, max: 10, step: 1, unit: "kg" }, push: { min: 0, max: 50, step: 5, unit: "N" } },
    feedbackCue: "Change one thing at a time.",
    evidence: "practice",
  });

export const boardStudioStep = (id: string) =>
  studioOnlyStep(id, {
    action: "board",
    prompt: "Place the tiles to show two equal groups.",
    options: [{ id: "red", label: "Red tile" }, { id: "blue", label: "Blue tile" }],
    board: { cols: 4, rows: 3 },
    feedbackCue: "Count the tiles in each group.",
    evidence: "practice",
  });

export const observeStudioStep = (id: string) =>
  studioOnlyStep(id, {
    action: "observe",
    prompt: "Watch the learner explain the push to a partner.",
    options: [{ id: "spoken", label: "Said aloud" }, { id: "pointed", label: "Pointed or showed" }],
    feedbackCue: "Ask the learner to show it another way.",
    evidence: "observed",
  });

/**
 * A step that serves an evidence form. It keeps a keyed choice on purpose:
 * choosing it, with no form work, must not satisfy the form.
 */
export function evidenceFormStep(id: string, definition: Pick<ConstructedResponseDefinition, "formId" | "version" | "fields">, over: { version?: number } = {}): Step {
  const form = projectEvidenceForm(definition);
  return {
    id,
    stage: "show",
    kind: "mcq",
    prompt: "Which sentence supports the claim, and how?",
    choices: [{ t: "Sentence 2", correct: true }, { t: "Sentence 3" }],
    hints: [],
    masteryDelta: 12,
    isCheck: true,
    evidenceForm: { ...form, version: over.version ?? form.version },
  } as unknown as Step;
}
