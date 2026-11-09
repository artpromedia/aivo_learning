/**
 * Template store audit: every lesson script for every tutor must be a valid,
 * complete, learner-safe six-stage lesson — a structurally-guaranteed
 * "never a bare chat prompt" property.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { getAllTemplates, getTemplatesForTutor, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { getTutorShell } from "../src/registry.js";
import { lessonSchema, LESSON_STAGES, isScoredKind } from "../src/types.js";

// Clinical / internal vocabulary that must never appear in learner-facing copy.
const FORBIDDEN_LEARNER_COPY =
  /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low.verbal|non.verbal|pre.symbolic|remedial|below grade)\b/i;

describe("lesson template store", () => {
  it("provides at least one full lesson for every one of the 14 tutors", () => {
    for (const key of ALL_TUTOR_KEYS) {
      const templates = getTemplatesForTutor(key);
      expect(templates.length, `tutor ${key} has no lesson templates`).toBeGreaterThan(0);
    }
  });

  it("provides the homework-mode template", () => {
    expect(HOMEWORK_TEMPLATE.tutorSlug).toBe("homework");
    expect(HOMEWORK_TEMPLATE.lesson.steps[0].kind).toBe("intake");
  });

  it("every template parses against the lesson schema", () => {
    for (const template of getAllTemplates()) {
      const result = lessonSchema.safeParse(template.lesson);
      expect(result.success, `${template.id}: ${JSON.stringify(result.success ? "" : result.error.issues, null, 2)}`).toBe(true);
    }
  });

  it("every template covers all six stages in roadmap order", () => {
    for (const template of getAllTemplates()) {
      const stages = template.lesson.steps.map((s) => s.stage);
      const present = new Set(stages);
      for (const stage of LESSON_STAGES) {
        expect(present.has(stage), `${template.id} missing stage "${stage}"`).toBe(true);
      }
      //

      // Stage order must be monotonic (roadmap never moves backwards).
      const order = stages.map((s) => LESSON_STAGES.indexOf(s));
      for (let i = 1; i < order.length; i++) {
        expect(order[i], `${template.id}: stage order regresses at step ${i}`).toBeGreaterThanOrEqual(order[i - 1]);
      }
    }
  });

  it("every template has unique step ids and a scored check", () => {
    for (const template of getAllTemplates()) {
      const ids = template.lesson.steps.map((s) => s.id);
      expect(new Set(ids).size, `${template.id}: duplicate step ids`).toBe(ids.length);
      expect(
        template.lesson.steps.some((s) => isScoredKind(s.kind)),
        `${template.id}: no scored steps`,
      ).toBe(true);
    }
  });

  it("scored choice steps under reducedChoices still contain the correct answer", () => {
    for (const template of getAllTemplates()) {
      for (const step of template.lesson.steps) {
        if (!step.reduced || !step.choices) continue;
        const correctIdx = step.choices.flatMap((c, i) => (c.correct ? [i] : []));
        if (correctIdx.length === 0) continue; // unscored check-in chips
        expect(
          step.reduced.some((i) => correctIdx.includes(i)),
          `${template.id}/${step.id}: reduced subset drops the correct choice`,
        ).toBe(true);
        for (const idx of step.reduced) {
          expect(idx, `${template.id}/${step.id}: reduced index out of range`).toBeLessThan(step.choices.length);
        }
      }
    }
  });

  it("learner-facing copy never leaks clinical or internal labels", () => {
    for (const template of getAllTemplates()) {
      const lesson = template.lesson;
      const learnerStrings: string[] = [
        lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp,
        ...(lesson.homeworkTie ? [lesson.homeworkTie] : []),
        ...lesson.already,
        ...lesson.steps.flatMap((s) => [
          s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "",
          s.feedbackRight ?? "", s.anotherWay ?? "",
          ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []),
          ...(s.choices ?? []).map((c) => c.t),
          ...(s.items ?? []).map((i) => i.t),
        ]),
      ];
      for (const text of learnerStrings) {
        expect(FORBIDDEN_LEARNER_COPY.test(text), `${template.id}: learner copy leaks internal label: "${text}"`).toBe(false);
      }
    }
  });

  it("tutor shells exist for every template owner", () => {
    for (const template of getAllTemplates()) {
      expect(getTutorShell(template.tutorSlug), `${template.id}: unknown tutor ${template.tutorSlug}`).not.toBeNull();
    }
  });
});
