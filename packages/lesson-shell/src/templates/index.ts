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
import { SAGE_TEMPLATES } from "./sage.js";
import { SPARK_TEMPLATES } from "./spark.js";
import { CHRONO_TEMPLATES } from "./chrono.js";
import { PIXEL_TEMPLATES } from "./pixel.js";
import { ECHO_TEMPLATES } from "./echo.js";
import { HARMONY_TEMPLATES } from "./harmony.js";
import { ATLAS_TEMPLATES } from "./atlas.js";
import { CADENCE_TEMPLATES } from "./cadence.js";
import { VIGOR_TEMPLATES } from "./vigor.js";
import { LINGUA_TEMPLATES } from "./lingua.js";
import { FORGE_TEMPLATES } from "./forge.js";
import { COMPASS_TEMPLATES } from "./compass.js";
import { MUSE_TEMPLATES } from "./muse.js";
import { HOMEWORK_TEMPLATES } from "./homework.js";

const BY_TUTOR: Record<TutorKey, LessonTemplate[]> = {
  nova: NOVA_TEMPLATES,
  sage: SAGE_TEMPLATES,
  spark: SPARK_TEMPLATES,
  chrono: CHRONO_TEMPLATES,
  pixel: PIXEL_TEMPLATES,
  echo: ECHO_TEMPLATES,
  harmony: HARMONY_TEMPLATES,
  atlas: ATLAS_TEMPLATES,
  cadence: CADENCE_TEMPLATES,
  vigor: VIGOR_TEMPLATES,
  lingua: LINGUA_TEMPLATES,
  forge: FORGE_TEMPLATES,
  compass: COMPASS_TEMPLATES,
  muse: MUSE_TEMPLATES,
};

export function getTemplatesForTutor(tutorSlug: TutorKey): LessonTemplate[] {
  return BY_TUTOR[tutorSlug] ?? [];
}

export function getAllTemplates(): LessonTemplate[] {
  return [...Object.values(BY_TUTOR).flat(), ...HOMEWORK_TEMPLATES];
}

export function getTemplateById(id: string): LessonTemplate | null {
  return getAllTemplates().find((t) => t.id === id) ?? null;
}

export const HOMEWORK_TEMPLATE: LessonTemplate = HOMEWORK_TEMPLATES[0];
