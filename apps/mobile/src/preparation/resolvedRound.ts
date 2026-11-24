import type { Scope, Source } from "@aivo/prelearner";

/** The resolver may map a signed-in child's own account ID to their learner record. */
export function matchesRequestedRound(
  scope: Scope & { requestedLearnerId?: string },
  tenantId: string,
  requestedId: string,
  source: Source,
  subjectId: string,
  viewer: "coordinator" | "learner",
): boolean {
  if (scope.tenantId !== tenantId || scope.source !== source) return false;
  if (scope.learnerId === requestedId) return true;
  return (
    viewer === "learner" &&
    requestedId === subjectId &&
    scope.requestedLearnerId === subjectId
  );
}
