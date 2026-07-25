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
import { HANDOFF_TEMPLATES } from "./handoff.js";

/** The Learner Stage handoff lesson for one tutor (design-approved copy). */
function handoffFor(slug: TutorKey): LessonTemplate[] {
  return HANDOFF_TEMPLATES.filter((t) => t.tutorSlug === slug);
}

const BY_TUTOR: Record<TutorKey, LessonTemplate[]> = {
  nova: [...NOVA_TEMPLATES, ...handoffFor("nova")],
  sage: [...SAGE_TEMPLATES, ...handoffFor("sage")],
  spark: [...SPARK_TEMPLATES, ...handoffFor("spark")],
  chrono: [...CHRONO_TEMPLATES, ...handoffFor("chrono")],
  pixel: [...PIXEL_TEMPLATES, ...handoffFor("pixel")],
  echo: [...ECHO_TEMPLATES, ...handoffFor("echo")],
  harmony: [...HARMONY_TEMPLATES, ...handoffFor("harmony")],
  atlas: [...ATLAS_TEMPLATES, ...handoffFor("atlas")],
  cadence: [...CADENCE_TEMPLATES, ...handoffFor("cadence")],
  vigor: [...VIGOR_TEMPLATES, ...handoffFor("vigor")],
  lingua: [...LINGUA_TEMPLATES, ...handoffFor("lingua")],
  forge: [...FORGE_TEMPLATES, ...handoffFor("forge")],
  compass: [...COMPASS_TEMPLATES, ...handoffFor("compass")],
  muse: [...MUSE_TEMPLATES, ...handoffFor("muse")],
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
