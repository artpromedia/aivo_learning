/**
 * A06 / C04: the lesson a learner client receives carries NO answer key,
 * and the only way a client learns a right answer is the server-authorized
 * `reveal` built from the STORED step.
 *
 * These assertions run over every authored template and every content-pack
 * scene, not a hand-picked fixture: the failure mode being guarded is a
 * new step kind or authored field that quietly reintroduces a key.
 */
import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import {
  correctAnswerFor,
  projectLessonForClient,
  projectStepForClient,
  projectStepsForClient,
  revealFor,
} from "../src/answer-key.js";
import { scoreAnswer } from "../src/score.js";
import { getTutorShell, HOMEWORK_SHELL, TUTOR_SHELLS } from "../src/registry.js";
import { sceneToStep } from "../src/scene-steps.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { isScoredKind, type Lesson, type Step } from "../src/types.js";

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];
const TEMPLATES = [...getAllTemplates(), HOMEWORK_TEMPLATE];

/** Deep scan for a key-shaped field anywhere OUTSIDE a scene block. */
function keyFieldsOutsideScenes(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => keyFieldsOutsideScenes(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  const found: string[] = [];
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === "scene") continue; // scene.answer is the documented exception (stage-engine grades client-side first)
    if (k === "correct" || k === "answer" || k === "masteryDelta") found.push(`${path}.${k}`);
    found.push(...keyFieldsOutsideScenes(v, `${path}.${k}`));
  }
  return found;
}

describe("projectLessonForClient strips every server-held key", () => {
  it("from every step of every authored template", () => {
    let checked = 0;
    for (const template of TEMPLATES) {
      const wire = projectLessonForClient(template.lesson);
      expect(keyFieldsOutsideScenes(wire), template.id).toEqual([]);
      expect(wire.steps.length).toBe(template.lesson.steps.length);
      for (const step of wire.steps) {
        expect(step.choices?.some((c) => "correct" in c) ?? false).toBe(false);
        expect(step.subjects?.some((c) => "correct" in c) ?? false).toBe(false);
        expect("answer" in step).toBe(false);
        expect("masteryDelta" in step).toBe(false);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("keeps everything a renderer needs (ids, prompts, choices text, hints, scaffolds, scene, a11y)", () => {
    for (const template of TEMPLATES) {
      const wire = projectLessonForClient(template.lesson);
      expect(wire.title).toBe(template.lesson.title);
      expect(wire.skillCode).toBe(template.lesson.skillCode);
      template.lesson.steps.forEach((stored, i) => {
        const step = wire.steps[i];
        expect(step.id).toBe(stored.id);
        expect(step.kind).toBe(stored.kind);
        expect(step.stage).toBe(stored.stage);
        expect(step.prompt).toBe(stored.prompt);
        expect(step.hints).toEqual(stored.hints);
        expect(step.anotherWay).toBe(stored.anotherWay);
        expect(step.feedbackRight).toBe(stored.feedbackRight);
        expect(step.micSeed).toBe(stored.micSeed);
        expect(step.isCheck).toBe(stored.isCheck);
        expect(step.noHintPenalty).toBe(stored.noHintPenalty);
        expect(step.items).toEqual(stored.items);
        expect(step.reduced).toEqual(stored.reduced);
        expect(step.visual).toEqual(stored.visual);
        expect(step.scene).toEqual(stored.scene);
        expect((step.choices ?? []).map((c) => c.t)).toEqual((stored.choices ?? []).map((c) => c.t));
        expect((step.choices ?? []).map((c) => c.e)).toEqual((stored.choices ?? []).map((c) => c.e));
      });
    }
  });

  it("does not mutate the stored lesson (the server still grades from it)", () => {
    const template = TEMPLATES.find((t) => t.lesson.steps.some((s) => s.kind === "mcq"))!;
    const before = JSON.stringify(template.lesson);
    projectLessonForClient(template.lesson);
    projectStepsForClient(template.lesson.steps);
    expect(JSON.stringify(template.lesson)).toBe(before);
    // ...and the stored copy still scores the honest answer as correct.
    const mcq = template.lesson.steps.find((s) => s.kind === "mcq")!;
    const shell = getTutorShell(template.tutorSlug) ?? HOMEWORK_SHELL;
    expect(
      scoreAnswer({ step: mcq, shell, answer: correctAnswerFor(mcq), priorAttempts: 0, hintsUsed: 0 }).result,
    ).toBe("correct");
  });

  it("a projected scored step can no longer be self-graded from its own fields", () => {
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        if (!isScoredKind(stored.kind) || stored.scene) continue;
        const wire = projectStepForClient(stored);
        // The canonical inverse of the scorer finds nothing to key on: it
        // falls back to index 0 / an empty order, exactly what an attacker
        // reading the wire payload would be reduced to.
        const guess = correctAnswerFor(wire);
        if (stored.kind === "mcq" || stored.kind === "guided" || stored.kind === "exit") {
          expect(guess).toEqual({ choiceIndex: 0 });
        } else if (stored.kind === "order" || stored.kind === "pads") {
          expect(guess).toEqual({ order: [] });
        }
      }
    }
  });
});

describe("revealFor is the only route to the right answer, and it is honest", () => {
  it("names exactly the correct choices / ordering of the STORED step", () => {
    let checked = 0;
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        const reveal = revealFor(stored);
        if (stored.scene) continue; // covered below
        if (stored.kind === "mcq" || stored.kind === "guided") {
          expect(reveal?.choiceIndexes, `${template.id}/${stored.id}`).toBeDefined();
          for (const i of reveal!.choiceIndexes!) expect(stored.choices![i].correct).toBe(true);
          expect(reveal!.choiceIndexes!.length).toBe(stored.choices!.filter((c) => c.correct).length);
          checked += 1;
        } else if (stored.kind === "order" || stored.kind === "pads") {
          expect(reveal?.order, `${template.id}/${stored.id}`).toEqual(stored.answer);
          checked += 1;
        } else if (stored.kind === "exit") {
          if (stored.choices?.some((c) => c.correct)) expect(reveal?.choiceIndexes).toBeDefined();
          else expect(reveal).toBeNull(); // feelings exit ticket: nothing to reveal
        } else {
          expect(reveal, `${template.id}/${stored.id} (${stored.kind}) must not reveal`).toBeNull();
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("scene-backed steps reveal a response the scene rule accepts, and `none` scenes reveal nothing", () => {
    for (const scene of ALL_SCENES) {
      const step = sceneToStep(scene);
      const reveal = revealFor(step);
      if (scene.answer.kind === "none") {
        expect(reveal, scene.sceneId).toBeNull();
        continue;
      }
      expect(reveal?.sceneResponse, scene.sceneId).toBeDefined();
      expect(evaluateSceneAnswer(scene, reveal!.sceneResponse!), scene.sceneId).not.toBe("incorrect");
      const shell = TUTOR_SHELLS[scene.tutor] ?? HOMEWORK_SHELL;
      expect(
        scoreAnswer({ step, shell, answer: { sceneResponse: reveal!.sceneResponse }, priorAttempts: 0, hintsUsed: 0 }).result,
      ).not.toBe("incorrect");
    }
  });

  it("the reveal is built from the stored step, never recoverable from the projected one", () => {
    const keyed: Step = {
      id: "p1",
      stage: "practice",
      kind: "mcq",
      prompt: "Which is bigger: 1/3 or 1/2?",
      choices: [{ t: "1/3" }, { t: "1/2", correct: true }],
      hints: ["Halves are bigger pieces."],
      masteryDelta: 10,
    };
    expect(revealFor(keyed)).toEqual({ choiceIndexes: [1] });
    expect(revealFor(projectStepForClient(keyed))).toBeNull();

    const order: Step = {
      id: "o1",
      stage: "practice",
      kind: "order",
      prompt: "Order the steps",
      items: [{ t: "stretch" }, { t: "wake up" }, { t: "meow" }],
      answer: [1, 0, 2],
      hints: [],
    };
    expect(revealFor(order)).toEqual({ order: [1, 0, 2] });
    expect(revealFor(projectStepForClient(order))).toBeNull();
  });

  it("projection composes with the lesson type (a projected lesson is still a Lesson)", () => {
    const lesson: Lesson = TEMPLATES[0].lesson;
    const wire: Lesson = projectLessonForClient(lesson);
    expect(wire.steps[0].id).toBe(lesson.steps[0].id);
  });
});
