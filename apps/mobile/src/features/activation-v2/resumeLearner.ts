/**
 * The learner activation resumes for. The flow provisions ONE learner, so it
 * resumes the pointed-at learner, or a sole learner when nothing was pointed
 * at. A stale pointer (learner no longer on this parent's roster) or a
 * multi-child roster with no pointer is unresolved — never the first child.
 */
export function activationResumeLearner<L extends { id: string }>(learners: readonly L[], pointer: string | null): L | null {
  if (pointer) return learners.find((l) => l.id === pointer) ?? null;
  return learners.length === 1 ? learners[0] : null;
}
