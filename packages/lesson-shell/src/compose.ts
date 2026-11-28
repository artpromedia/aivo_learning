/**
 * Lesson composition (composer v1, deterministic).
 *
 * Takes a selected template + the tutor adaptation profile and produces the
 * shell-ready `Lesson` script:
 *   1. difficulty-band shaping (above-grade keeps challenge steps; below-grade
 *      swaps them for an extra guided rep),
 *   2. render-profile morphing metadata is PRESERVED, not baked: reduced
 *      choice subsets, simplePrompt variants and chunks stay on the step so
 *      the client can re-render if a guardian changes flags mid-week —
 *      matching the prototype's "same script, two renderings" behavior,
 *   3. per-step `brainWhy` fallback lines,
 *   4. mode framing (homework guardrail steps stay intake-first).
 *
 * The composer is versioned (`lesson-composer/1`); a model-backed composer
 * can replace it behind the same input/output contract + schema validation.
 */
import type { TutorAdaptationProfile, Lesson, LessonTemplate, Step } from "./types.js";
import { lessonSchema } from "./types.js";
import { attachTeachingSegmentsWithOutcome } from "./teaching-generators.js";
import type { TeachingAttachContext, TeachingAttachmentOutcome, TeachingBoundRole } from "./teaching/domains/types.js";
import { defaultRubricReviewForTutor, hasExplicitScoringContract } from "./renderable-lesson-contract.js";
import { inferDefaultWorkModeForStep } from "./work-mode.js";

export const COMPOSER_MODEL = { name: "lesson-composer", version: "1" } as const;

export interface ComposeInput {
  template: LessonTemplate;
  adaptation: TutorAdaptationProfile;
  mode: "lesson" | "homework";
  /** Learner-safe selection rationale, shown on the welcome card. */
  learnerRationale?: string;
  /**
   * Persisted scaffold rung for this skill (Phase 3, G3). 3 = full supports
   * … 0 = none extra; supports WITHDRAW as the ladder fades:
   *   0: challenge steps served as authored, even for below-band learners;
   *   1: challenge steps softened for below/approaching bands (legacy);
   *   2: + simple prompts served on scored core steps that carry one;
   *   3: + another-way representation guaranteed on every hinted step.
   * Omitted → legacy band-driven behaviour (level-1 semantics).
   */
  scaffold?: { level: number };
  /**
   * The canonical skill this serve is bound to (the instruction contract's
   * target, or the bridge it warms up) and its role. The teaching studio is
   * resolved for THIS skill, not for whichever of the template's declared
   * graph skills happens to match first. Absent: the template's first
   * declared graph skill, as a target.
   */
  objective?: { skillId: string; role: TeachingBoundRole } | null;
}

export interface ComposedLesson {
  lesson: Lesson;
  composer: typeof COMPOSER_MODEL;
  templateId: string;
  lessonVersion: number;
  /** teaching-attachment/v1: the studio that actually attached, and why. */
  teachingAttachment: TeachingAttachmentOutcome;
}

const DEFAULT_BRAIN_WHY = "Warm-ups start from something you've seen before.";

/** The attach context for a template and bound objective: one definition for compose and the final re-check. */
export function teachingAttachContextFor(
  template: LessonTemplate,
  objective?: { skillId: string; role: TeachingBoundRole } | null,
): TeachingAttachContext {
  return {
    tutorSlug: template.tutorSlug,
    templateId: template.id,
    skillCode: template.teachingSkillHint ?? template.skillCode,
    graphSkillIds: template.graphSkillIds,
    ...(objective ? { boundSkillId: objective.skillId, boundRole: objective.role } : {}),
  };
}

export function composeLesson(input: ComposeInput): ComposedLesson {
  const { template, adaptation } = input;
  const band = adaptation.difficultyBand;
  // Scaffold rung: explicit persisted level wins; legacy callers get the
  // historical band-driven behaviour (level-1 semantics).
  const scaffoldLevel = input.scaffold?.level ?? 1;

  let steps: Step[] = template.lesson.steps.map((step) => ({ ...step }));

  // Difficulty shaping: challenge items are authored as above-band practice
  // steps ("usually a Grade N question"). Below/approaching learners get the
  // guided alternative instead of silently failing a stretch item — UNLESS
  // the scaffold has fully faded (level 0): sustained independent success
  // earns the authored challenge back.
  if (scaffoldLevel >= 1 && (band === "below_grade" || band === "approaching_grade")) {
    steps = steps.map((step) => {
      if (step.stage === "practice" && isChallengeStep(step)) {
        return {
          ...step,
          prompt: step.simplePrompt ?? step.prompt,
          brainWhy: "We're taking the steady path today — strong roots first.",
          masteryDelta: step.masteryDelta != null ? Math.max(6, Math.round(step.masteryDelta * 0.8)) : step.masteryDelta,
        };
      }
      return step;
    });
  }

  // Scaffold level 2+: serve the simple prompt on every scored core step
  // that carries one — the learner reads the guided wording by default.
  if (scaffoldLevel >= 2) {
    steps = steps.map((step) =>
      (step.stage === "practice" || step.stage === "guided" || step.stage === "show") &&
      step.simplePrompt &&
      !isChallengeStep(step)
        ? { ...step, prompt: step.simplePrompt }
        : step,
    );
  }

  // Slow pacing, or full scaffolding (level 3): guarantee an anotherWay on
  // every scored step that has hints, so solve-together always has a second
  // representation.
  if (adaptation.pacing === "slow" || scaffoldLevel >= 3) {
    steps = steps.map((step) =>
      step.hints.length > 0 && !step.anotherWay
        ? { ...step, anotherWay: step.hints[step.hints.length - 1] }
        : step,
    );
  }

  // generated-activity/v1: a generated step's work contract and its studio
  // task state the task in the step's own words. When the composer served
  // the simple prompt above, they say the same thing the learner now reads
  // (the working level sets the first prompt). Identity (`taskId`), scoring
  // and the rest of the contract are untouched; authored steps carry neither.
  steps = syncGeneratedTaskPrompts(steps);

  // brainWhy floor: personalization transparency on every prompting step.
  steps = steps.map((step) =>
    step.kind === "welcome" || step.brainWhy
      ? step
      : { ...step, brainWhy: DEFAULT_BRAIN_WHY },
  );

  const enrichedSteps = steps.map((step) => {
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
    const withWork: Step = {
      ...step,
      workMode: step.workMode ?? defaults.workMode,
      ...(step.expectedAnswerForm || defaults.expectedAnswerForm
        ? { expectedAnswerForm: step.expectedAnswerForm ?? defaults.expectedAnswerForm }
        : {}),
    };
    if (hasExplicitScoringContract(withWork)) return withWork;
    return {
      ...withWork,
      rubricReview: defaultRubricReviewForTutor(template.tutorSlug, withWork),
    };
  });

  const lesson: Lesson = {
    ...template.lesson,
    steps: enrichedSteps,
  };
  const { lesson: withTeaching, outcome: teachingAttachment } = attachTeachingSegmentsWithOutcome(
    lesson,
    teachingAttachContextFor(template, input.objective),
  );

  // Never emit an invalid script — composition failures must fail loudly at
  // the server, not render as a broken shell.
  const parsed = lessonSchema.parse(withTeaching);

  return {
    lesson: parsed,
    composer: COMPOSER_MODEL,
    templateId: template.id,
    lessonVersion: template.version,
    teachingAttachment,
  };
}

/**
 * Keep a generated step's `activity.task.goal`, `studioTask.prompt` and any
 * `studioTask.transfer.prompt` that points at it equal to the prompt the
 * step is composed with. No-op for a step that carries neither block.
 */
export function syncGeneratedTaskPrompts(steps: Step[]): Step[] {
  const promptByTask = new Map<string, string>();
  for (const step of steps) if (step.studioTask && step.prompt.trim()) promptByTask.set(step.studioTask.taskId, step.prompt);
  return steps.map((step) => {
    if (!step.activity && !step.studioTask) return step;
    const prompt = step.prompt.trim() ? step.prompt : null;
    const transferPrompt = step.studioTask?.transfer ? promptByTask.get(step.studioTask.transfer.taskId) : undefined;
    const activity = step.activity && prompt && step.activity.task.goal !== prompt ? { ...step.activity, task: { ...step.activity.task, goal: prompt } } : step.activity;
    let studioTask = step.studioTask;
    if (studioTask && prompt && studioTask.prompt !== prompt) studioTask = { ...studioTask, prompt };
    if (studioTask?.transfer && transferPrompt && studioTask.transfer.prompt !== transferPrompt) studioTask = { ...studioTask, transfer: { ...studioTask.transfer, prompt: transferPrompt } };
    return activity === step.activity && studioTask === step.studioTask ? step : { ...step, ...(activity ? { activity } : {}), ...(studioTask ? { studioTask } : {}) };
  });
}

/**
 * Whether a step is an above-band stretch item. The explicit
 * `difficultyTier` wins whenever present; the brainWhy substring sniff
 * survives ONLY for authored templates that predate the field. Shared by
 * the composer (softens challenges for below-band learners) and both
 * lesson-shell runtimes (trim challenges after repeated struggle) — one
 * definition, not three copies of a copy-text heuristic.
 */
export function isChallengeStep(step: Step): boolean {
  if (step.difficultyTier) return step.difficultyTier === "challenge";
  const why = (step.brainWhy ?? "").toLowerCase();
  return why.includes("challenge") || why.includes("grade 4") || why.includes("usually appears");
}
