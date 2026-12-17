import {
  ACTIVITY_TEMPLATES_V2,
  GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
  isSessionExperienceV2,
  rootItemId,
  slotToV2Beat,
  type ClientLesson,
  type V2Beat,
} from "@aivo/lesson-shell/client";

// Only the shared planner knows which slots form a single beat.
const slots = Array.from({ length: 8 }, (_, index) => `s${index + 1}`);
export const lessonBeats: readonly V2Beat[] = [...new Set(slots.map(slotToV2Beat))];

/**
 * A declaration is an offer, never proof of which lesson the server served.
 * Current projections omit the stored pin but version their Studio tasks
 * from it. Inspect the entire projection, including on structural steps.
 */
export function isProjectedV2Lesson(lesson: ClientLesson): boolean {
  if ("experienceVersion" in lesson) return isSessionExperienceV2(lesson);
  if ("activityContractVersion" in lesson) return lesson.activityContractVersion === GENERATED_ACTIVITY_CONTRACT_VERSION_V2;
  const task = lesson.steps.find(step => step.studioTask)?.studioTask;
  if (task) return task.contract === "aivo.studio-task.v2";
  return lesson.steps.some(step => {
    const ref = step.activity?.template;
    return ref && ACTIVITY_TEMPLATES_V2.some(t => t.plannerEnabled && t.id === ref.id && t.version === ref.version);
  });
}

/** A reteach belongs to the slot that triggered it. Unrelated IDs must
 * never hit slotToV2Beat's default and prematurely announce the final beat. */
export function lessonBeatAt(lesson: ClientLesson, index: number) {
  if (!isProjectedV2Lesson(lesson)) return null;
  const ids = lesson.steps.map(step => rootItemId(step.id));
  const slot = ids[index];
  if (!slot || !slots.includes(slot)) return null;
  const current = slotToV2Beat(slot);
  const next = ids.slice(index + 1).filter(id => slots.includes(id)).map(slotToV2Beat).find(beat => beat !== current);
  return { current, next, index: lessonBeats.indexOf(current) };
}
