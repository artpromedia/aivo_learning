/**
 * LJ WS6 Step 0 Contract: Unified Renderable Lesson Contract (`renderable-lesson/1`).
 *
 * Publishes ONE renderable contract shared across lesson-shell, Learning Studio,
 * web, and mobile:
 *  - Every canonical Studio tool kind, including the four non-core subject
 *    modalities required by SUB-06 (`speech`, `listening`, `movement`, `performance`).
 *  - Every subject-native checker kind across all 16 platform subjects, using
 *    explicit rubric + `model_review` (`rubric_model_review`) wherever
 *    deterministic checking is impossible (SUB-04).
 *  - A strict scoring-contract invariant: every scored step MUST declare either
 *    a deterministic `subjectCheck` / keyed closed-form response, a structured
 *    `rubricReview` with `requiresModelReview: true`, or an explicit
 *    `unscoredReason` — never silently falling through to ungraded `accepted`.
 */
import { z } from "zod";
import type { Lesson, Step } from "./types.js";
import { isScoredKind } from "./types.js";

export const RENDERABLE_LESSON_CONTRACT = "renderable-lesson/1" as const;

export const RENDERABLE_STEP_KINDS = [
  "welcome",
  "intake",
  "teach",
  "story",
  "guided",
  "mcq",
  "match",
  "fill",
  "scene",
  "speak",
  "listen",
  "write",
  "game",
  "exit",
  "reflect",
  "move",
  "perform",
] as const;
export type RenderableStepKind = (typeof RENDERABLE_STEP_KINDS)[number];

/**
 * Canonical Studio tool kinds across all 16 subjects (SUB-06).
 * Includes the 4 newly required non-core subject tools:
 * `speech`, `listening`, `movement`, and `performance`.
 */
export const STUDIO_TOOL_KINDS = [
  "welcome",
  "teach",
  "story",
  "game",
  "mark",
  "order",
  "model",
  "board",
  "sketch",
  "observe",
  "instruments",
  "compose",
  "speak",
  "speech",
  "listening",
  "movement",
  "performance",
] as const;
export type StudioToolKind = (typeof STUDIO_TOOL_KINDS)[number];

export const SUBJECT_CHECKER_KINDS = [
  "math_equivalence",
  "science_cer",
  "ela_evidence",
  "code_output",
  "rhythm_pattern",
  "language_acceptance",
  "choice_key",
  "rubric_model_review",
] as const;
export type SubjectCheckerKind = (typeof SUBJECT_CHECKER_KINDS)[number];

export const CANONICAL_16_SUBJECTS = [
  "math",
  "reading",
  "writing",
  "science",
  "social_studies",
  "geography",
  "coding",
  "world_languages",
  "stem_engineering",
  "executive_function",
  "music",
  "creative_arts",
  "pe_health",
  "life_skills",
  "speech_language",
  "sel",
] as const;
export type CanonicalSubject = (typeof CANONICAL_16_SUBJECTS)[number];

export interface SubjectRoutingEntry {
  subject: CanonicalSubject;
  tutorSlug: string;
  primaryChecker: SubjectCheckerKind;
  studioTools: readonly StudioToolKind[];
  deterministicPossible: boolean;
}

/**
 * Authoritative routing table covering all 16 platform subjects.
 * Subjects whose constructed responses cannot be deterministically checked
 * route explicitly to `rubric_model_review` (rubric + model review), never
 * silent acceptance.
 */
export const ALL_16_SUBJECT_CHECK_ROUTING: Record<CanonicalSubject, SubjectRoutingEntry> = {
  math: { subject: "math", tutorSlug: "nova", primaryChecker: "math_equivalence", studioTools: ["model", "board", "mark", "order", "compose"], deterministicPossible: true },
  reading: { subject: "reading", tutorSlug: "sage", primaryChecker: "ela_evidence", studioTools: ["story", "mark", "order", "compose"], deterministicPossible: true },
  writing: { subject: "writing", tutorSlug: "sage", primaryChecker: "rubric_model_review", studioTools: ["compose", "order", "mark"], deterministicPossible: false },
  science: { subject: "science", tutorSlug: "spark", primaryChecker: "science_cer", studioTools: ["instruments", "observe", "sketch", "model", "mark"], deterministicPossible: true },
  social_studies: { subject: "social_studies", tutorSlug: "chrono", primaryChecker: "rubric_model_review", studioTools: ["story", "order", "compose", "mark"], deterministicPossible: false },
  geography: { subject: "geography", tutorSlug: "atlas", primaryChecker: "choice_key", studioTools: ["board", "sketch", "mark", "order"], deterministicPossible: true },
  coding: { subject: "coding", tutorSlug: "pixel", primaryChecker: "code_output", studioTools: ["board", "order", "compose", "mark"], deterministicPossible: true },
  world_languages: { subject: "world_languages", tutorSlug: "lingua", primaryChecker: "language_acceptance", studioTools: ["speech", "listening", "compose", "mark"], deterministicPossible: true },
  stem_engineering: { subject: "stem_engineering", tutorSlug: "forge", primaryChecker: "rubric_model_review", studioTools: ["model", "sketch", "instruments", "observe"], deterministicPossible: false },
  executive_function: { subject: "executive_function", tutorSlug: "compass", primaryChecker: "rubric_model_review", studioTools: ["order", "compose", "observe", "mark"], deterministicPossible: false },
  music: { subject: "music", tutorSlug: "cadence", primaryChecker: "rhythm_pattern", studioTools: ["listening", "performance", "order", "mark"], deterministicPossible: true },
  creative_arts: { subject: "creative_arts", tutorSlug: "muse", primaryChecker: "rubric_model_review", studioTools: ["sketch", "performance", "compose", "observe"], deterministicPossible: false },
  pe_health: { subject: "pe_health", tutorSlug: "vigor", primaryChecker: "rubric_model_review", studioTools: ["movement", "observe", "mark"], deterministicPossible: false },
  life_skills: { subject: "life_skills", tutorSlug: "compass", primaryChecker: "rubric_model_review", studioTools: ["order", "observe", "compose", "mark"], deterministicPossible: false },
  speech_language: { subject: "speech_language", tutorSlug: "echo", primaryChecker: "rubric_model_review", studioTools: ["speech", "listening", "mark"], deterministicPossible: false },
  sel: { subject: "sel", tutorSlug: "harmony", primaryChecker: "rubric_model_review", studioTools: ["story", "observe", "compose", "mark"], deterministicPossible: false },
};

export const rubricReviewSchema = z.object({
  subject: z.string().min(1),
  rubricCriteria: z.array(z.string().min(1)).min(1).max(6),
  requiresModelReview: z.literal(true),
  modelReviewMode: z.enum(["model_review", "adult_or_model_review"]).default("model_review"),
});
export type RubricReviewSpec = z.infer<typeof rubricReviewSchema>;

export const renderableLessonContractSchema = z.object({
  contract: z.literal(RENDERABLE_LESSON_CONTRACT),
  subject: z.enum(CANONICAL_16_SUBJECTS),
  tutorSlug: z.string().min(1),
  title: z.string().min(1),
  objective: z.string().min(1),
  steps: z.array(z.custom<Step>((v) => typeof v === "object" && v !== null)).min(2),
});
export type RenderableLessonEnvelope = z.infer<typeof renderableLessonContractSchema>;

/** True when a closed-form step has a genuine server-held key. */
function hasClosedFormKey(step: Step): boolean {
  if (step.choices && step.choices.some((c) => c.correct === true)) return true;
  if (step.subjects && step.subjects.some((s) => s.correct === true)) return true;
  if (step.answer !== undefined) return true;
  if (step.scene) return true;
  if (step.activity) return true;
  return false;
}

function requiresScoringContract(step: Step): boolean {
  if (isScoredKind(step.kind)) return true;
  if (
    (step.kind === "write" || step.kind === "ink" || step.kind === "move" || step.kind === "pads") &&
    (step.stage === "guided" || step.stage === "practice" || step.stage === "show")
  ) {
    return true;
  }
  return false;
}

/**
 * True when a step satisfies the WS6 scoring contract:
 *  - non-scored steps are always compliant, OR
 *  - scored / practice-stage constructed steps carry `subjectCheck`,
 *    `rubricReview` (`requiresModelReview: true`), a closed-form server key,
 *    or an explicit `unscoredReason`.
 */
export function hasExplicitScoringContract(step: Step): boolean {
  if (!requiresScoringContract(step)) return true;
  if (step.subjectCheck) return true;
  if (step.rubricReview && step.rubricReview.requiresModelReview === true) return true;
  if (hasClosedFormKey(step)) return true;
  if (typeof step.unscoredReason === "string" && step.unscoredReason.trim().length > 0) return true;
  return false;
}

export interface RenderableLessonValidation {
  ok: boolean;
  contract: typeof RENDERABLE_LESSON_CONTRACT;
  errors: Array<{ stepId: string; code: string; message: string }>;
}

/**
 * Validate any Lesson (authored template or generated Studio lesson) against
 * `renderable-lesson/1`:
 *  1. Every step has an allowed renderable kind (and valid `studioToolKind` if set).
 *  2. Every scored step satisfies `hasExplicitScoringContract` (SUB-04).
 */
export function validateRenderableLesson(lesson: Lesson): RenderableLessonValidation {
  const errors: RenderableLessonValidation["errors"] = [];
  const allowedTools = new Set<string>(STUDIO_TOOL_KINDS);

  for (const step of lesson.steps) {
    if (step.studioToolKind && !allowedTools.has(step.studioToolKind)) {
      errors.push({
        stepId: step.id,
        code: "unsupported_studio_tool",
        message: `step ${step.id} uses unsupported studioToolKind "${step.studioToolKind}"`,
      });
    }
    if (!hasExplicitScoringContract(step)) {
      errors.push({
        stepId: step.id,
        code: "missing_subject_check_or_unscored_reason",
        message: `scored step ${step.id} (${step.kind}) must declare subjectCheck, rubricReview (model_review), a closed-form key, or explicit unscoredReason`,
      });
    }
  }

  return { ok: errors.length === 0, contract: RENDERABLE_LESSON_CONTRACT, errors };
}

const TUTOR_DEFAULT_SUBJECT: Record<string, CanonicalSubject> = {
  nova: "math",
  sage: "reading",
  spark: "science",
  chrono: "social_studies",
  atlas: "geography",
  pixel: "coding",
  lingua: "world_languages",
  forge: "stem_engineering",
  compass: "life_skills",
  cadence: "music",
  muse: "creative_arts",
  vigor: "pe_health",
  echo: "speech_language",
  harmony: "sel",
};

/**
 * Default rubric + model_review contract for a tutor's open-ended scored step
 * when no deterministic `subjectCheck` or closed-form key is present.
 */
export function defaultRubricReviewForTutor(tutorSlug: string, step: Step): RubricReviewSpec {
  const subject = TUTOR_DEFAULT_SUBJECT[tutorSlug] ?? "life_skills";
  return {
    subject,
    rubricCriteria: [
      `Directly addresses the step prompt: "${step.prompt.slice(0, 80)}"`,
      "Uses own reasoning, demonstration, or subject-accurate terms",
    ],
    requiresModelReview: true,
    modelReviewMode: "model_review",
  };
}
