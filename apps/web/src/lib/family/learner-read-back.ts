/**
 * The one-shot canonical read-back on GET /api/parent/learners/:learnerId
 * (O30). Child settings sends it once, right after a save that landed; a
 * plain render never does, so a render makes no identity-svc call. Shared by
 * the route and the client so the two never drift.
 */
export const LEARNER_READ_BACK_PARAM = "readBack";
export const LEARNER_READ_BACK_CANONICAL = "canonical";

/** The detail route's path with the read-back asked for. */
export function learnerReadBackPath(learnerId: string): string {
  return `/api/parent/learners/${encodeURIComponent(learnerId)}?${LEARNER_READ_BACK_PARAM}=${LEARNER_READ_BACK_CANONICAL}`;
}
