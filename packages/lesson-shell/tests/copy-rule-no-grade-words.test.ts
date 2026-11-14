/**
 * Copy rule: nothing this package serves to a child names a grade or a
 * level. The web client renders `brainWhy` in the "why this step" chip,
 * `already` on the welcome card and a scene's `skill` on the Stage
 * ("{pack} · {scene.skill}"), and the tutor preview speaks a shell's
 * `promise` and `purpose` aloud — so a "your Grade 3 path" or a
 * "Fractions · Grade 3" there tells a child the grade the lesson was pitched
 * at, a gap claim the server never made.
 *
 * Scope: EVERY string in `projectLessonForClient(template.lesson)` — the
 * exact lesson a learner client receives — for every registered template,
 * walked recursively, plus every learner-facing field of every tutor shell.
 * Only identifier keys (`id`, `skillCode`, `sceneId`, `constructId`: codes
 * the client keys on and never prints as copy) are skipped.
 */
import { describe, expect, it } from "vitest";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import { getAllTemplates, getTemplateById } from "../src/templates/index.js";
import { getAllStudioPracticeTemplates } from "../src/studio-practice.js";
import { NOVA_BAND_TEMPLATES } from "../src/templates/nova-band.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import { isChallengeStep } from "../src/compose.js";
import { learnerSceneSkill, projectLessonForClient, projectStepForClient } from "../src/answer-key.js";
import { sceneToStep } from "../src/scene-steps.js";
import { HOMEWORK_SHELL, TUTOR_SHELLS } from "../src/registry.js";

const ORDINALS = "first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth";
/** Grade or level words in any spelling the copy could carry them: "Grade 3", "grade-3", "3rd grade", "third-grade", "grade level", "Year 3", "G3", "level 2", "leveled", "· K", "kindergarten", "Pre-K". */
const GRADE_OR_LEVEL_WORDS = new RegExp(
  String.raw`\bgrade[\s-]*\d|\bgrade[\s-]*level|\d+(?:st|nd|rd|th)[\s-]*grade|\b(?:${ORDINALS})[\s-]*grade|\byear[\s-]*\d|\bG\d\b|\blevel[\s-]*\d|\bleveled\b|·\s*K\b|\bkindergarten\b|\bpre-?k\b`,
  "i",
);
/** Codes the client keys on and never prints as copy. */
const IDENTIFIER_KEYS = new Set(["id", "skillCode", "sceneId", "constructId"]);

/** Every string under `value` that names a grade or a level, with its path. */
function gradeWordHits(value: unknown, at: string): string[] {
  if (typeof value === "string") return GRADE_OR_LEVEL_WORDS.test(value) ? [`${at} = "${value}"`] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => gradeWordHits(v, `${at}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => (IDENTIFIER_KEYS.has(k) ? [] : gradeWordHits(v, `${at}.${k}`)));
}

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];

describe("copy rule: no grade or level words in anything a child receives", () => {
  it("the scanner sees every spelling, at any depth, in any learner-visible field", () => {
    const fracLine = getTemplateById("nova.fractions-number-line.v1")!;
    const wire = projectLessonForClient(fracLine.lesson);
    expect(gradeWordHits(wire, "wire")).toEqual([]);
    const mutate = (fn: (w: any) => void) => {
      const copy = structuredClone(wire) as any;
      fn(copy);
      return gradeWordHits(copy, "wire");
    };
    const sceneStep = wire.steps.findIndex((s) => s.scene);
    const visualStep = getTemplateById("nova.comparing-fractions.v1")!;
    const visualWire = projectLessonForClient(visualStep.lesson) as any;
    const bars = visualWire.steps.findIndex((s: any) => s.visual?.bars);
    expect(sceneStep).toBeGreaterThanOrEqual(0);
    expect(bars).toBeGreaterThanOrEqual(0);
    for (const [label, hits] of [
      ["scene.skill (the seed's own label)", mutate((w) => (w.steps[sceneStep].scene.skill = "Fractions · Grade 3"))],
      ["scene.skill kindergarten", mutate((w) => (w.steps[sceneStep].scene.skill = "Phonics · K"))],
      ["brainWhy hyphenated", mutate((w) => (w.steps[1].brainWhy = "your Grade-3 path"))],
      ["brainWhy ordinal word", mutate((w) => (w.steps[1].brainWhy = "your third-grade path"))],
      ["brainWhy ordinal number", mutate((w) => (w.steps[1].brainWhy = "a 4th grade skill"))],
      ["brainWhy lower case", mutate((w) => (w.steps[1].brainWhy = "this is on your grade 3 path"))],
      ["already", mutate((w) => (w.already[0] = "Reading Grade 3 sentences"))],
      ["scene caption", mutate((w) => (w.steps[sceneStep].scene.prompt = "A Year 4 number line"))],
      ["level", mutate((w) => (w.steps[1].prompt = "Level 2 practice"))],
      ["leveled", mutate((w) => (w.why = "Leveled passages"))],
    ] as const) {
      expect(hits.length, label).toBeGreaterThan(0);
    }
    const barLabel = structuredClone(visualWire);
    barLabel.steps[bars].visual.bars[0].label = "Grade 4 fraction";
    expect(gradeWordHits(barLabel, "wire").length, "visual bar label").toBeGreaterThan(0);
    // Identifier keys are codes, not copy: a curriculum code may name its grade.
    expect(gradeWordHits({ skillCode: "3.NF.A.2 — Grade 3", id: "g3-x", sceneId: "level-1" }, "x")).toEqual([]);
    // Plain copy with numbers is not a grade claim.
    expect(gradeWordHits({ a: "Rhythm & meter · 8 counts", b: "Upgrade 3 blocks", c: "Kind or try again?" }, "x")).toEqual([]);
  });

  it("every string a learner client receives for every registered template names no grade or level", () => {
    const hits: string[] = [];
    for (const template of getAllTemplates()) {
      hits.push(...gradeWordHits(projectLessonForClient(template.lesson), template.id));
      hits.push(...gradeWordHits(projectLessonForClient(template.lesson, { reducedChoices: true }), `${template.id} (reducedChoices)`));
    }
    expect(hits).toEqual([]);
  });

  it("every string a learner client receives for every studio practice lesson names no grade or level", () => {
    // Compiled lessons are not in getAllTemplates(), so they are walked here.
    const hits: string[] = [];
    for (const template of getAllStudioPracticeTemplates()) {
      hits.push(...gradeWordHits(projectLessonForClient(template.lesson), template.id));
    }
    expect(getAllStudioPracticeTemplates()).toHaveLength(128);
    expect(hits).toEqual([]);
  });

  it("every tutor shell's learner-facing copy (spoken on the preview's listen button) names no grade or level", () => {
    const hits: string[] = [];
    for (const shell of [...Object.values(TUTOR_SHELLS), HOMEWORK_SHELL]) {
      const { name, subject, promise, purpose, shell: shellLabel, shellName, meterLabel } = shell;
      hits.push(...gradeWordHits({ name, subject, promise, purpose, shell: shellLabel, shellName, meterLabel }, shell.slug));
    }
    expect(hits).toEqual([]);
  });

  it("a scene's skill reaches the learner as its topic only, for every seed scene, stored or not", () => {
    // The seed labels name grades (the reason this exists) …
    expect(ALL_SCENES.filter((s) => GRADE_OR_LEVEL_WORDS.test(s.skill)).length).toBeGreaterThan(0);
    for (const scene of ALL_SCENES) {
      // … the wire never does, even for a step built straight from the seed
      // (a row stored before the registry applied the label).
      const wire = projectStepForClient(sceneToStep(scene)).scene!;
      expect(wire.skill, scene.sceneId).toBe(learnerSceneSkill(scene));
      expect(wire.skill, scene.sceneId).not.toMatch(GRADE_OR_LEVEL_WORDS);
      expect(wire.skill.length, `${scene.sceneId}: the Stage still has a topic to print`).toBeGreaterThan(0);
      expect(learnerSceneSkill({ skill: wire.skill, title: scene.title }), `${scene.sceneId}: idempotent`).toBe(wire.skill);
    }
    expect(learnerSceneSkill({ skill: "Fractions · Grade 3" })).toBe("Fractions");
    expect(learnerSceneSkill({ skill: "Measurement — angles · Grade 4" })).toBe("Measurement — angles");
    expect(learnerSceneSkill({ skill: "Phonics · K" })).toBe("Phonics");
    expect(learnerSceneSkill({ skill: "K.OA.A.2", title: "Add within 5" })).toBe("Add within 5");
    expect(learnerSceneSkill({ skill: "8.F / A-CED linear functions" })).toBe("linear functions");
    expect(learnerSceneSkill({ skill: "RI.6.1 cite evidence" })).toBe("cite evidence");
    expect(learnerSceneSkill({ skill: "Grade 3 fractions" })).toBe("fractions");
    // Labels that name no grade travel unchanged.
    for (const plain of ["Rhythm & meter · 8 counts", "Articulation · /s/", "Self-awareness", "Vocabulary · Spanish"]) {
      expect(learnerSceneSkill({ skill: plain })).toBe(plain);
    }
  });

  it("the registry's stored copy carries the same scene label as the wire, and keeps the curriculum facts on the template", () => {
    const stored = getTemplateById("nova.fractions-number-line.v1")!;
    const raw = NOVA_BAND_TEMPLATES.find((t) => t.id === stored.id)!;
    const storedScene = stored.lesson.steps.find((s) => s.scene)!.scene!;
    const rawScene = raw.lesson.steps.find((s) => s.scene)!.scene!;
    expect(rawScene.skill).toBe("Fractions · Grade 3");
    expect(storedScene.skill).toBe("Fractions");
    // Only the label changed: the scoring rule and stimulus are the seed's.
    expect({ ...storedScene, skill: rawScene.skill }).toEqual(rawScene);
    expect(stored.gradeBand).toBe(raw.gradeBand);
    expect(stored.skillCode).toBe(raw.skillCode);
    expect(stored.graphSkillIds).toEqual(raw.graphSkillIds);
    for (const template of getAllTemplates()) {
      const wire = projectLessonForClient(template.lesson);
      template.lesson.steps.forEach((step, i) => {
        if (step.scene) expect(wire.steps[i]!.scene!.skill, `${template.id}/${step.id}`).toBe(step.scene.skill);
      });
    }
    // A template with no scene step is the authored object itself.
    expect(getTemplateById("nova.comparing-fractions.v1")).toBe(NOVA_TEMPLATES.find((t) => t.id === "nova.comparing-fractions.v1"));
  });

  it("the rewritten nova challenge step is still marked a challenge", () => {
    const nova = getTemplateById("nova.comparing-fractions.v1");
    expect(nova).not.toBeNull();
    const n7 = nova!.lesson.steps.find((s) => s.id === "n7")!;
    expect(n7.difficultyTier).toBe("challenge");
    expect(isChallengeStep(n7)).toBe(true);
    // Without the explicit tier the legacy brainWhy sniff still finds it.
    expect(isChallengeStep({ ...n7, difficultyTier: undefined })).toBe(true);
  });
});
