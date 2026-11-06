/**
 * Composite learner READ authorization for family-svc dashboard/insight
 * routes (engagement, mastery, brain, lesson history, recommendations, …) —
 * family-svc shim.
 *
 * The read policy (the per-read policy constants, `authorizeLearnerRead`,
 * `authorizeLearnerReadTiers`, the bulk list decisions and
 * `decideFromGrants`) moved verbatim to @aivo/db
 * (packages/db/src/learner-policy/read-policy.ts, where the audit A01
 * rationale lives) so every service decides learner reads on the same code.
 * This module re-exports it under the same names — every policy constant is
 * the SAME object @aivo/db exports, so a route here and a consumer elsewhere
 * can never hold diverging copies — and keeps the two Fastify helpers
 * (`requireLearnerRead`, `sendLearnerReadDenied`) that touch the request and
 * reply.
 */
import { authorizeLearnerRead, type LearnerReadDecision, type LearnerReadPolicy } from "@aivo/db";
import { authenticateRequest, type AuthUser } from "../auth.js";

export {
  PROGRESS_READ,
  CLINICAL_PROFILE_READ,
  LEARNER_DETAIL_READ,
  REPORTS_READ,
  SESSIONS_READ,
  ACTIVITY_READ,
  IEP_GOALS_READ,
  IEP_PROFILE_READ,
  THERAPY_SUMMARY_READ,
  THERAPY_GOALS_READ,
  THERAPIST_CASELOAD_READ,
  THERAPY_SESSIONS_READ,
  CAREGIVER_ASSIGNMENTS_READ,
  HOLIDAY_PLAN_READ,
  RUBRIC_STATE_READ,
  RECOMMENDATIONS_READ,
  GRADEBOOK_READ,
  CURRICULUM_HUB_READ,
  ACCOMMODATION_REQUESTS_READ,
  INTAKE_ASSESSMENT_READ,
  OBSERVATIONS_READ,
  OBSERVATION_CONTRIBUTE,
  BRAIN_CORRECTION_SUBMIT,
  THERAPY_GOAL_CONTRIBUTE,
  THERAPY_SESSION_CONTRIBUTE,
  GOAL_MEASUREMENT_CONTRIBUTE,
  TEACHER_INSIGHT_CONTRIBUTE,
  RUBRIC_ASSESSMENT_CONTRIBUTE,
  IEP_GOAL_CONTRIBUTE,
  INSIGHT_CONTRIBUTE,
  TASK_REQUEST_CONTRIBUTE,
  OBSERVATION_REQUEST_RECEIVE,
  IEP_INPUT_REQUEST_RECEIVE,
  SUGGESTION_CONTRIBUTE,
  SESSION_NOTE_CONTRIBUTE,
  WHOLE_LEARNER_CONSENT_READ,
  WHOLE_LEARNER_CONSENT_WRITE,
  authorizeLearnerRead,
  authorizeLearnerReadTiers,
  canReadLearner,
  listReadableLearnerIds,
  decideFromGrants,
  listCareTeamLearnerIds,
} from "@aivo/db";
export type { LearnerReadPolicy, LearnerReadDecision } from "@aivo/db";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

/**
 * Fastify convenience: authenticate + authorize a learner read in one call.
 * On deny it sends the 403 and returns null; on allow it returns the claims.
 * The `:learnerId` param name is configurable.
 */
export async function requireLearnerRead(
  db: FamilyDb,
  request: Parameters<typeof authenticateRequest>[0],
  reply: Parameters<typeof authenticateRequest>[1],
  policy: LearnerReadPolicy,
  learnerParam = "learnerId",
): Promise<AuthUser | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  const learnerId = ((request.params ?? {}) as Record<string, string>)[learnerParam];
  if (typeof learnerId !== "string") {
    reply.code(400).send({ error: `Missing :${learnerParam}` });
    return null;
  }
  const decision = await authorizeLearnerRead(db, claims, learnerId, policy);
  if (!decision.allow) {
    reply.code(403).send({ error: "Access denied", code: decision.reason });
    return null;
  }
  return claims;
}

/**
 * The ONE denial body every learner read sends. Deliberately identical for
 * "learner does not exist", "no relationship", "expired", "revoked" and
 * "wrong sensitivity" apart from the stable policy reason code — never a
 * learner field, a name, or a 404 that would confirm the learner exists to a
 * principal who may not read it.
 */
export function sendLearnerReadDenied(
  reply: Parameters<typeof authenticateRequest>[1],
  decision: Extract<LearnerReadDecision, { allow: false }>,
) {
  return reply.code(403).send({ error: "Access denied", code: decision.reason });
}
