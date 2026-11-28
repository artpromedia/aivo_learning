/**
 * Lesson template store (versioned, backend-controlled seed content).
 *
 * Deep scripts for nova, sage, echo, harmony, pixel, compass and homework are
 * the production copy from the design handoff (`lesson-data.js`) — keep them.
 * The remaining tutors (spark, chrono, atlas, cadence, vigor, lingua, forge,
 * muse) carry full six-stage lessons authored to their shell archetypes in
 * `specs/02-TUTOR-SHELLS.md`.
 *
 * Every template is validated against `lessonSchema` in tests; the runtime
 * additionally re-validates at composition time.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import type { LessonTemplate } from "../types.js";
import { NOVA_TEMPLATES } from "./nova.js";
import { NOVA_BAND_TEMPLATES } from "./nova-band.js";
import { NOVA_TEACHING_TEMPLATES } from "./nova-teaching.js";
import { SAGE_TEMPLATES } from "./sage.js";
import { SPARK_TEMPLATES } from "./spark.js";
import { CHRONO_TEMPLATES } from "./chrono.js";
import { PIXEL_TEMPLATES } from "./pixel.js";
import { ECHO_TEMPLATES } from "./echo.js";
import { HARMONY_BODY_CLUES_TEMPLATES, HARMONY_TEMPLATES } from "./harmony.js";
import { ATLAS_TEMPLATES } from "./atlas.js";
import { CADENCE_TEMPLATES } from "./cadence.js";
import { VIGOR_TEMPLATES } from "./vigor.js";
import { LINGUA_TEMPLATES } from "./lingua.js";
import { FORGE_TEMPLATES } from "./forge.js";
import { COMPASS_TEMPLATES } from "./compass.js";
import { MUSE_TEMPLATES } from "./muse.js";
import { HOMEWORK_TEMPLATES } from "./homework.js";
import { HANDOFF_TEMPLATES } from "./handoff.js";
import { ALL_TUTORS_TEMPLATES } from "./all-tutors.js";
import { learnerSceneSkill } from "../answer-key.js";
import { inferDefaultWorkModeForStep } from "../work-mode.js";
import { getStudioPracticeTemplateById } from "../studio-practice.js";
import { getScoredLessonTemplateById } from "../scored-lessons/registry.js";
import { buildDeterministicGameTemplate, buildDeterministicStoryTemplate } from "./story-and-game.js";
import { defaultRubricReviewForTutor, hasExplicitScoringContract } from "../renderable-lesson-contract.js";

/** The Learner Stage handoff lesson for one tutor (design-approved copy). */
function handoffFor(slug: TutorKey): LessonTemplate[] {
  return HANDOFF_TEMPLATES.filter((t) => t.tutorSlug === slug);
}

/** The all-tutors six-stage entry lesson for one tutor (design-approved copy). */
function allTutorsFor(slug: TutorKey): LessonTemplate[] {
  return ALL_TUTORS_TEMPLATES.filter((t) => t.tutorSlug === slug);
}

/**
 * COPY RULE: a scene step's `skill` is printed to the child by the Stage, and
 * the content-pack seeds name the grade the scene is pitched at there
 * ("Fractions · Grade 3", "Phonics · K"). The served copy of every template
 * carries the learner-safe topic label instead (`learnerSceneSkill`), so the
 * stored lesson and its wire projection agree; the template's adult-facing
 * `skillCode`, `gradeBand` and `graphSkillIds` keep the curriculum facts.
 * Also attaches LJ WS7 default `workMode` / `expectedAnswerForm` so every
 * served step declares its working-surface contract explicitly.
 */
function withLearnerSceneSkills(templates: LessonTemplate[]): LessonTemplate[] {
  return templates.map((template) => {
    const steps = template.lesson.steps;
    const nextSteps = steps.map((step) => {
      const defaults = inferDefaultWorkModeForStep(
        template.tutorSlug === "nova" && template.id.startsWith("homework")
          ? "homework"
          : template.tutorSlug,
        {
          stage: step.stage,
          kind: step.kind,
          prompt: step.prompt,
          gradeBand: template.gradeBand,
          workMode: step.workMode,
          expectedAnswerForm: step.expectedAnswerForm,
          evidenceForm: step.evidenceForm,
        },
      );
      const nextScene =
        step.scene && learnerSceneSkill(step.scene) !== step.scene.skill
          ? { ...step.scene, skill: learnerSceneSkill(step.scene) }
          : step.scene;
      const withSceneAndWork = {
        ...step,
        ...(nextScene ? { scene: nextScene } : {}),
        workMode: step.workMode ?? defaults.workMode,
        ...(step.expectedAnswerForm || defaults.expectedAnswerForm
          ? { expectedAnswerForm: step.expectedAnswerForm ?? defaults.expectedAnswerForm }
          : {}),
      };
      if (hasExplicitScoringContract(withSceneAndWork)) return withSceneAndWork;
      return {
        ...withSceneAndWork,
        rubricReview: defaultRubricReviewForTutor(template.tutorSlug, withSceneAndWork),
      };
    });
    return {
      ...template,
      lesson: {
        ...template.lesson,
        steps: nextSteps,
      },
    };
  });
}

const RAW_BY_TUTOR: Record<TutorKey, LessonTemplate[]> = {
  // NOVA_BAND_TEMPLATES sits directly after the curated deep script: these
  // are the lessons that make the flagship band interfaces (FractionLine,
  // AngleTool, BalanceAlgebra, CoordinatePlane, FunctionGrapher) reachable
  // at all. Order matters — the selector breaks ties on registration order.
  // NOVA_TEACHING_TEMPLATES (teaching-program/v1) are registered LAST so
  // every existing template keeps its registration order (the band
  // heuristic's tie order); they are eligible only behind the
  // AIVO_FEATURE_TEACHING_PROGRAMS gate, where objective-first selection
  // prefers them for their exact target (see `select.ts`).
  nova: [...NOVA_TEMPLATES, ...NOVA_BAND_TEMPLATES, ...handoffFor("nova"), ...allTutorsFor("nova"), ...NOVA_TEACHING_TEMPLATES],
  sage: [...SAGE_TEMPLATES, ...handoffFor("sage"), ...allTutorsFor("sage")],
  spark: [...SPARK_TEMPLATES, ...handoffFor("spark"), ...allTutorsFor("spark")],
  chrono: [...CHRONO_TEMPLATES, ...handoffFor("chrono"), ...allTutorsFor("chrono")],
  pixel: [...PIXEL_TEMPLATES, ...handoffFor("pixel"), ...allTutorsFor("pixel")],
  echo: [...ECHO_TEMPLATES, ...handoffFor("echo"), ...allTutorsFor("echo")],
  // HARMONY_BODY_CLUES_TEMPLATES is registered LAST so every existing Harmony
  // template keeps its registration order (the band heuristic's tie order).
  // Objective-first selection reaches it by its declared graph skill, which
  // comes before a display-code match (see `select.ts`).
  harmony: [...HARMONY_TEMPLATES, ...handoffFor("harmony"), ...allTutorsFor("harmony"), ...HARMONY_BODY_CLUES_TEMPLATES],
  atlas: [...ATLAS_TEMPLATES, ...handoffFor("atlas"), ...allTutorsFor("atlas")],
  cadence: [...CADENCE_TEMPLATES, ...handoffFor("cadence"), ...allTutorsFor("cadence")],
  vigor: [...VIGOR_TEMPLATES, ...handoffFor("vigor"), ...allTutorsFor("vigor")],
  lingua: [...LINGUA_TEMPLATES, ...handoffFor("lingua"), ...allTutorsFor("lingua")],
  forge: [...FORGE_TEMPLATES, ...handoffFor("forge"), ...allTutorsFor("forge")],
  compass: [...COMPASS_TEMPLATES, ...handoffFor("compass"), ...allTutorsFor("compass")],
  muse: [...MUSE_TEMPLATES, ...handoffFor("muse"), ...allTutorsFor("muse")],
};

const BY_TUTOR = Object.fromEntries(
  Object.entries(RAW_BY_TUTOR).map(([slug, templates]) => [slug, withLearnerSceneSkills(templates)]),
) as Record<TutorKey, LessonTemplate[]>;
const SERVED_HOMEWORK_TEMPLATES = withLearnerSceneSkills(HOMEWORK_TEMPLATES);

export function getTemplatesForTutor(tutorSlug: TutorKey): LessonTemplate[] {
  return BY_TUTOR[tutorSlug] ?? [];
}

export function getAllTemplates(): LessonTemplate[] {
  return [...Object.values(BY_TUTOR).flat(), ...SERVED_HOMEWORK_TEMPLATES];
}

/**
 * A template by id. Compiled studio practice lessons and scored lessons
 * resolve here too (a stored session names its template), but they are NOT
 * part of `getAllTemplates()` or any tutor's rotation: they are reached only
 * by objective, each behind its own rollout gate.
 */
const STORY_AND_GAME_TEMPLATES: readonly LessonTemplate[] = withLearnerSceneSkills([
  buildDeterministicStoryTemplate(),
  buildDeterministicGameTemplate(),
]);

export function getTemplateById(id: string): LessonTemplate | null {
  return (
    getAllTemplates().find((t) => t.id === id) ??
    STORY_AND_GAME_TEMPLATES.find((t) => t.id === id) ??
    getStudioPracticeTemplateById(id) ??
    getScoredLessonTemplateById(id)
  );
}

export const HOMEWORK_TEMPLATE: LessonTemplate = SERVED_HOMEWORK_TEMPLATES[0];
