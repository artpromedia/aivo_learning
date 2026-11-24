/**
 * scored-lesson/v1 registry.
 *
 * Like the studio practice lessons, scored lessons are NOT part of
 * `getAllTemplates()` or any tutor's authored rotation. They are reached
 * only by objective, behind `AIVO_FEATURE_SCORED_LESSONS`, and a stored
 * session resolves its template by id through `getTemplateById`.
 *
 * A definition that fails the completeness gate is left out and reported:
 * no lesson is offered for it, and selection serves exactly what it would
 * with the gate off.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import { rootItemId } from "../adaptive-insertion.js";
import type { LessonTemplate, PracticeGuidedReason, Step } from "../types.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";
import { COMPASS_REPLAN_CONSTRAINT, COMPASS_REPLAN_CONSTRAINT_V2 } from "./compass-replan-constraint.js";
import { NOVA_DERIVATIVE_LIMIT } from "./nova-derivative-limit.js";
import { NOVA_EQUIVALENT_FRACTIONS } from "./nova-equivalent-fractions.js";
import { NOVA_TWO_SAMPLE_INFERENCE } from "./nova-two-sample-inference.js";
import { PIXEL_DEBUG_BOUNDARY, PIXEL_DEBUG_BOUNDARY_V2 } from "./pixel-debug-boundary.js";
import { SAGE_SELF_CORRECT } from "./sage-self-correct.js";
import { validateScoredLesson, type ScoredLessonIssue } from "./validate.js";

/**
 * Every authored definition, in registration order. A new version of a
 * lesson is listed after the one it supersedes, and the earlier one stays
 * listed: a stored session resolves its template by id, and a client that
 * cannot render what the new version needs is selected the earlier one
 * (`servableScoredLessonTemplates`).
 */
export const SCORED_LESSON_DEFINITIONS: readonly ScoredLessonDefinition[] = [
  SAGE_SELF_CORRECT,
  NOVA_EQUIVALENT_FRACTIONS,
  PIXEL_DEBUG_BOUNDARY,
  // C22: the checks are the learner's own test table and repair (constructed-response/v1).
  PIXEL_DEBUG_BOUNDARY_V2,
  COMPASS_REPLAN_CONSTRAINT,
  // C23: the checks are the learner's own revised plan (constructed-response/v1).
  COMPASS_REPLAN_CONSTRAINT_V2,
  NOVA_DERIVATIVE_LIMIT,
  NOVA_TWO_SAMPLE_INFERENCE,
];

export interface ScoredLessonSet {
  lessons: ScoredLessonDefinition[];
  refused: { key: string; issues: ScoredLessonIssue[] }[];
}

/** Gate a set of definitions. Pure. */
export function gateScoredLessons(definitions: readonly ScoredLessonDefinition[]): ScoredLessonSet {
  const lessons: ScoredLessonDefinition[] = [];
  const refused: ScoredLessonSet["refused"] = [];
  for (const def of definitions) {
    const result = validateScoredLesson(def);
    if (result.ok) lessons.push(def);
    else refused.push({ key: def.key, issues: result.issues });
  }
  return { lessons, refused };
}

let gated: ScoredLessonSet | undefined;
function registry(): ScoredLessonSet {
  if (!gated) {
    gated = gateScoredLessons(SCORED_LESSON_DEFINITIONS);
    for (const { key, issues } of gated.refused) {
      console.warn(`[lesson-shell] scored lesson ${key} failed the completeness gate (${issues.length} issue(s), first: ${issues[0]?.code}); no lesson is offered for it`);
    }
  }
  return gated;
}

/** Every scored lesson that passed the gate. */
export function getScoredLessons(): ScoredLessonDefinition[] {
  return registry().lessons;
}

/** Definitions the gate refused (empty when the content is sound). */
export function getRefusedScoredLessons(): ScoredLessonSet["refused"] {
  return registry().refused;
}

/** A tutor's scored lessons, every registered version (never part of the authored rotation). */
export function getScoredLessonTemplates(tutorSlug: TutorKey): LessonTemplate[] {
  return registry().lessons.filter((def) => def.tutorSlug === tutorSlug).map((def) => def.template);
}

/** Every step a definition can serve: the script, the reteach branches and the reserve forms. */
function everyStep(def: ScoredLessonDefinition): Step[] {
  const script = def.template.lesson.steps;
  return [...script, ...script.flatMap((s) => (s.misconceptionReteach?.steps ?? []) as Step[]), ...def.reserve.recheck, ...def.reserve.delayed];
}

/**
 * Renderer contracts a definition needs from the client, beyond what every
 * lesson-shell client mounts. `evidence_form`: a step serves an evidence
 * form (constructed-response/v1).
 */
export function scoredLessonRendererNeeds(def: ScoredLessonDefinition): Array<"evidence_form"> {
  return everyStep(def).some((step) => step.evidenceForm) ? ["evidence_form"] : [];
}

/**
 * What selection may offer a client: per lesson key, the highest version
 * whose renderer needs the client meets. A client that has not declared it
 * renders evidence forms (`clientCapabilities.evidence_form`) is offered the
 * earlier version of a lesson whose new version is assessed with them, so
 * it never receives a step it cannot show. A key with no version the client
 * can show is not offered.
 */
export function servableScoredLessonTemplates(tutorSlug: TutorKey, client: { evidenceForms: boolean }): LessonTemplate[] {
  const best = new Map<string, ScoredLessonDefinition>();
  for (const def of registry().lessons) {
    if (def.tutorSlug !== tutorSlug) continue;
    if (scoredLessonRendererNeeds(def).includes("evidence_form") && !client.evidenceForms) continue;
    const held = best.get(def.key);
    if (!held || def.version > held.version) best.set(def.key, def);
  }
  return [...best.values()].map((def) => def.template);
}

export function getScoredLessonByTemplateId(templateId: string): ScoredLessonDefinition | null {
  return registry().lessons.find((def) => def.template.id === templateId) ?? null;
}

/** A lesson by its review key: the given version, or the first registered one when none is given. */
export function getScoredLessonByKey(key: string, version?: number): ScoredLessonDefinition | null {
  return registry().lessons.find((def) => def.key === key && (version === undefined || def.version === version)) ?? null;
}

export function getScoredLessonTemplateById(templateId: string): LessonTemplate | null {
  return getScoredLessonByTemplateId(templateId)?.template ?? null;
}

/** The form record of a step of a scored lesson (by the step's root item id), or null. */
export function scoredFormFor(templateId: string, stepId: string): ScoredForm | null {
  const def = getScoredLessonByTemplateId(templateId);
  if (!def) return null;
  const direct = def.forms.find((form) => form.formId === stepId);
  if (direct) return direct;
  // A derived step (`sc-recheck-bike~recheck`) belongs to the form with its
  // root item id. A reteach MODEL shares its guided item's root and is a
  // teach step, not a form; the reteach follow-up has its own root and its
  // own form, matched exactly above.
  if (stepId.includes("~reteach")) return null;
  const root = rootItemId(stepId);
  return def.forms.find((form) => rootItemId(form.formId) === root) ?? null;
}

/**
 * The guided-practice classification a scored lesson's step forces, or
 * null. A guided item and a reteach follow-up are worked with the tutor:
 * correct is good practice, never fresh independent evidence. A `practice`
 * form keeps the credit it earned but is never an independent observation
 * either; only the independent, transfer and reserve forms can be.
 */
export function scoredLessonPracticeFor(templateId: string | null | undefined, stepId: string): { mode: "guided"; reason: PracticeGuidedReason } | null {
  if (!templateId) return null;
  const role = scoredFormFor(templateId, stepId)?.role;
  if (role === "guided" || role === "guided_reteach") return { mode: "guided", reason: "teaching_guided_phase" };
  if (role === "practice") return { mode: "guided", reason: "scored_lesson_practice" };
  return null;
}

/**
 * Fresh equivalent checks for the return after a reteach: the lesson's
 * reserve recheck forms, in authored order. The caller drops any that is
 * already in the lesson or exposed.
 */
export function scoredLessonFreshChecks(templateId: string | null | undefined): Step[] {
  return templateId ? (getScoredLessonByTemplateId(templateId)?.reserve.recheck ?? []) : [];
}

/** The delayed forms of a scored lesson: for a later check of the same skill, never part of the lesson. */
export function scoredLessonDelayedForms(templateId: string | null | undefined): Step[] {
  return templateId ? (getScoredLessonByTemplateId(templateId)?.reserve.delayed ?? []) : [];
}
