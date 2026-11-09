import type { ZodTypeAny } from "zod";
import type { Lesson } from "../../types.js";

export const TEACHING_TUTORS = [
  "sage", "spark", "chrono", "atlas", "echo", "harmony", "pixel", "forge",
  "muse", "cadence", "vigor", "lingua", "compass", "nova",
] as const;

export type TeachingTutor = (typeof TEACHING_TUTORS)[number];

export interface TeachingAttachContext {
  tutorSlug: string;
  templateId: string;
  skillCode?: string;
  graphSkillIds?: string[];
}

export interface TeachingDomainModule {
  tutor: TeachingTutor;
  modelSchemas: readonly ZodTypeAny[];
  attach?: (lesson: Lesson, ctx: TeachingAttachContext) => Lesson | null;
}
