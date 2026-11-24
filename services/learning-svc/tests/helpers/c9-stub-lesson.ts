/**
 * STUB GENERATIONS for tests — canned content, no model.
 *
 * `stubLessonFor(cell)` is the JSON a model is asked for under the cell's
 * generated-activity plan (the same plan `resolveLeveledTemplate` sends and
 * validates against), filled from the canned packs in
 * `evals/stub-activity-lesson.ts`. Tests that need a broken lesson start
 * from it and break one thing.
 */
import { stubLessonForPlan, stubPackForTopic, type StubContentPack } from "../../evals/stub-activity-lesson.js";
import { activityPlanForCell } from "../../src/services/generated-activity.js";
import type { LeveledCell } from "../../src/services/lesson-script-generator.js";

export { GENERAL_PACK, STUB_GENERATION_LABEL } from "../../evals/stub-activity-lesson.js";

export type RawStubStep = Record<string, any>;
export type RawStubLesson = Record<string, any> & { steps: RawStubStep[] };

/** STUB GENERATION: the raw lesson for a cell (the shape a model returns, before realization). */
export function stubLessonFor(cell: LeveledCell, opts: { pack?: StubContentPack; seed?: number } = {}): RawStubLesson {
  const plan = activityPlanForCell(cell, opts.seed === undefined ? {} : { seed: opts.seed });
  return stubLessonForPlan(plan, {
    skillCode: cell.skillCode,
    gradeTarget: cell.gradeTarget,
    pack: opts.pack ?? stubPackForTopic(cell.topic, cell.tutorSlug),
  }) as RawStubLesson;
}

/** A deep copy with one edit applied, so a test never mutates a shared stub. */
export function withStub(lesson: RawStubLesson, edit: (copy: RawStubLesson) => void): RawStubLesson {
  const copy = JSON.parse(JSON.stringify(lesson)) as RawStubLesson;
  edit(copy);
  return copy;
}

/** The first step of a kind (throws when the stub has none, so a test never silently edits nothing). */
export function stubStep(lesson: RawStubLesson, match: (step: RawStubStep) => boolean): RawStubStep {
  const step = lesson.steps.find(match);
  if (!step) throw new Error("c9-stub-lesson: the stub has no such step");
  return step;
}

/** A generate function that returns the stub for whatever plan the request carries. STUB, not a model. */
export function stubGenerateFor(opts: { edit?: (lesson: RawStubLesson) => void; passed?: boolean; serving?: unknown } = {}) {
  const calls: Array<Record<string, any>> = [];
  const generate = (async (params: Record<string, any>) => {
    calls.push(params);
    const skillCode = /\(skill ([^)]+)\)\s*$/.exec(String(params.topic))?.[1] ?? "UNKNOWN";
    const lesson = stubLessonForPlan(params.activityPlan, {
      skillCode,
      gradeTarget: String(params.gradeTarget),
      pack: stubPackForTopic(String(params.topic), undefined),
    }) as RawStubLesson;
    opts.edit?.(lesson);
    return {
      content: JSON.stringify(lesson),
      model: "stub-generation",
      promptTokens: 10,
      completionTokens: 100,
      qualityScore: 0.9,
      qualityGatePassed: opts.passed ?? true,
      qualityGateLog: { safety: { pass: true } },
      serving: (opts.serving as never) ?? null,
    };
  }) as never;
  return { generate, calls };
}

/**
 * STUB GENERATION for an HTTP double of ai-svc `/api/ai/generate`: the lesson
 * for the `activity_plan` the request body carries (snake_case wire).
 */
export function stubLessonForWireBody(body: Record<string, any>, opts: { pack?: StubContentPack; tutorSlug?: string } = {}): RawStubLesson {
  if (!body.activity_plan) throw new Error("c9-stub-lesson: the generate request carried no activity_plan");
  const skillCode = /\(skill ([^)]+)\)\s*$/.exec(String(body.topic))?.[1] ?? "UNKNOWN";
  return stubLessonForPlan(body.activity_plan, {
    skillCode,
    gradeTarget: String(body.grade_target),
    pack: opts.pack ?? stubPackForTopic(String(body.topic), opts.tutorSlug),
  }) as RawStubLesson;
}
