/**
 * Pro additional-subject selection rules.
 *
 * The database enforces "at most two active Pro selections" transactionally
 * (constraint + row lock); this pure validator is the shared pre-check used
 * by checkout, the parent plan-management API, web, and mobile so all four
 * agree on what a valid desired selection set is before the write.
 */

import { PLAN_CATALOG } from "./plans.js";
import { isProSelectableSubject, type SubjectId } from "./subjects.js";

export const PRO_SELECTABLE_LIMIT = PLAN_CATALOG.pro.selectableSubjectLimit;

export type ProSelectionError = "ok" | "too_many" | "not_selectable" | "duplicate";

export interface ProSelectionValidation {
  valid: boolean;
  error: ProSelectionError;
  max: number;
  /** Subjects that aren't in the Pro selectable pool (Speech/SEL/core). */
  invalidSubjects: SubjectId[];
}

/**
 * Validate a desired set of Pro additional subjects. The set must:
 *   - contain no duplicates,
 *   - contain only Pro-selectable subjects (Speech/SEL and the ELA/Math
 *     core are never selectable),
 *   - not exceed the plan's selectable limit (2).
 */
export function validateProSubjectSelections(
  subjectIds: readonly SubjectId[],
): ProSelectionValidation {
  const max = PRO_SELECTABLE_LIMIT;
  const seen = new Set<SubjectId>();
  const invalidSubjects: SubjectId[] = [];
  let duplicate = false;
  for (const id of subjectIds) {
    if (seen.has(id)) duplicate = true;
    seen.add(id);
    if (!isProSelectableSubject(id)) invalidSubjects.push(id);
  }
  if (duplicate) {
    return { valid: false, error: "duplicate", max, invalidSubjects };
  }
  if (invalidSubjects.length > 0) {
    return { valid: false, error: "not_selectable", max, invalidSubjects };
  }
  if (seen.size > max) {
    return { valid: false, error: "too_many", max, invalidSubjects };
  }
  return { valid: true, error: "ok", max, invalidSubjects };
}

/** Remaining selectable slots given the currently-active selections. */
export function remainingProSelections(activeCount: number): number {
  return Math.max(0, PRO_SELECTABLE_LIMIT - activeCount);
}
