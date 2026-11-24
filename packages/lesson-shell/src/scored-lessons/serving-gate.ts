/**
 * scored-lesson/v1: who a scored lesson may be offered to. The one serving
 * gate every scored lesson version passes through at selection
 * (`servableScoredLessonTemplates`).
 *
 * Two conditions a lesson can carry:
 *   - COURSE: a lesson whose `courseScope` says its target belongs to named
 *     courses (any status other than `band_sequence_validated`, e.g.
 *     `assigned_course_required` or `elective_when_assigned`) is offered
 *     only to a learner enrolled in one of them. A lesson scoped by a
 *     validated band sequence, or with no course scope, has no course
 *     condition;
 *   - RENDERER: a lesson with a step that serves an evidence form
 *     (constructed-response/v1) is offered only to a client that declared
 *     it renders evidence forms (`clientCapabilities.evidence_form: true` at
 *     prepare, `clientRendersEvidenceForm`). Without the declaration the
 *     client might show the step's prompt with nothing to answer in.
 * A withheld version is simply not selected: selection offers the highest
 * version of the lesson the gate lets through, if any, and otherwise goes
 * on exactly as it would without the lesson. Nothing here reads a key. Pure.
 */
import type { Step } from "../types.js";
import type { ScoredLessonDefinition } from "./forms.js";

export type ScoredLessonWithheldReason = "course_not_enrolled" | "evidence_form_unsupported";

export interface ScoredLessonEligibility {
  /** The client declared it renders `step.evidenceForm` (`clientCapabilities.evidence_form`). */
  evidenceForms: boolean;
  /** The courses the learner is enrolled in, as the roster and the curriculum resolver name them. Absent: none is established. */
  enrolledCourses?: readonly string[] | null;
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

const courseKey = (name: string): string => name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Does the lesson require enrollment in one of its named courses? */
export function scoredLessonRequiresCourse(def: Pick<ScoredLessonDefinition, "template">): boolean {
  const scope = def.template.courseScope;
  return !!scope && scope.courseNames.length > 0 && scope.courseAssignmentStatus !== "band_sequence_validated";
}

/** Why this version may not be offered to this learner on this client, or null when it may. No eligibility facts: nothing that needs one is offered. */
export function scoredLessonServingGate(def: ScoredLessonDefinition, eligibility: ScoredLessonEligibility | null | undefined): ScoredLessonWithheldReason | null {
  if (scoredLessonRequiresCourse(def)) {
    const enrolled = new Set((eligibility?.enrolledCourses ?? []).map(courseKey));
    if (!def.template.courseScope!.courseNames.some((name) => enrolled.has(courseKey(name)))) return "course_not_enrolled";
  }
  if (scoredLessonRendererNeeds(def).includes("evidence_form") && eligibility?.evidenceForms !== true) return "evidence_form_unsupported";
  return null;
}
