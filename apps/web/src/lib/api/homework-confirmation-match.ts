/**
 * Older deployments return only a decision. Every identity supplied by
 * a newer service must agree with the work the learner actually reviewed.
 */
export function matchesHomeworkConfirmation(
  value: unknown,
  expected: { intakeId: string | null; tutorSlug: string; assignmentId?: string; version?: number },
): boolean {
  if (!value || typeof value !== "object" || !expected.intakeId || !expected.tutorSlug) return false;
  const result = value as Record<string, unknown>;
  if (result.status !== "confirmed") return false;
  if ("intakeId" in result && result.intakeId !== expected.intakeId) return false;
  if (result.tutorSlug != null && result.tutorSlug !== expected.tutorSlug) return false;
  if ("assignmentId" in result && result.assignmentId !== (expected.assignmentId ?? null)) return false;
  if ("assignmentVersion" in result && result.assignmentVersion !== (expected.version ?? null)) return false;
  return true;
}
