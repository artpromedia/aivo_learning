/**
 * Learner access check for the baseline-run WRITES (start / respond /
 * finalize), the legacy 410-gated adaptive-baseline routes and the evidence
 * synthesis trigger — and for EVERY route of routes/learner-baseline.ts: the
 * Discovery status / chapter / complete routes, the legacy batch baseline GET
 * and the `learner_id` hint of the generate-baseline proxy (there the internal
 * SERVICE principal is the only caller admitted without this decision).
 *
 * Profile READS do not come here: every adult/raw profile read goes through
 * lib/profile-read-authorization.ts (`authorizeProfileRead`), which refuses
 * learner sessions and care-team professionals on raw surfaces.
 *
 * Decided on the canonical @aivo/db learner-policy engine (four-area
 * Discovery contract §7, P05 step 6) instead of "an ACCEPTED legacy row
 * exists" — so a teacher, therapist or caregiver whose canonical grant the
 * parent revoked, suspended or let expire can no longer drive a baseline
 * through a stale ACCEPTED legacy link:
 *
 *   • PLATFORM_ADMIN            → allowed (platform support surface)
 *   • LEARNER                   → self only — the learner runs their own
 *                                 baseline (critic §B20: start/respond/
 *                                 finalize keep learner self)
 *   • owner (learners.parent_id) → allowed, whatever the role claim
 *   • PARENT                    → a guardian seat (`resolveGuardianSeat`:
 *                                 primary or valid secondary guardian)
 *   • any other role            → must share the learner's tenant (staff
 *     roles never cross tenants — unchanged), AND:
 *       TEACHER                 → a live teacher relationship (`resolveTeacherLink`)
 *       THERAPIST / CAREGIVER   → the progress read (`authorizeLearnerRead`
 *                                 PROGRESS_READ: a grant carrying a progress
 *                                 key, or an active caseload)
 *       DISTRICT_ADMIN / SCHOOL_ADMIN / SPED_LEAD
 *                               → school-scoped (assignment to the learner's
 *                                 campus), never bare tenant membership
 *
 * Fail-closed, and honest about it: a policy lookup that could not DECIDE —
 * a resolver that throws, or `authorizeLearnerRead` reporting
 * `authorization_unavailable` — throws `AuthorizationUnavailableError`, which
 * the service error handler answers as a 503 `authorization_unavailable`
 * (contract §7). It is never an allow, and never the policy 403 a client
 * would read as "your access was removed".
 */
import {
  PROGRESS_READ,
  authorizeLearnerRead,
  resolveGuardianSeat,
  resolveTeacherLink,
} from "@aivo/db";
import {
  AuthorizationUnavailableError,
  hasReviewerSchoolScope,
  SCHOOL_REVIEWER_ROLES,
} from "./profile-read-authorization.js";

/** Run one policy lookup; a failure to decide becomes AuthorizationUnavailableError. */
async function decided<T>(lookup: () => Promise<T>): Promise<T> {
  try {
    return await lookup();
  } catch {
    throw new AuthorizationUnavailableError();
  }
}

export async function canAccessLearner(db: any, user: any, learner: any): Promise<boolean> {
  if (!user || !learner) return false;
  const role = String(user.role ?? "").toUpperCase();
  if (role === "PLATFORM_ADMIN") return true;
  if (role === "LEARNER") return user.sub === learner.userId || user.sub === learner.id;
  if (typeof user.sub === "string" && learner.parentId && learner.parentId === user.sub) return true;
  if (role === "PARENT") {
    const seat = await decided(() => resolveGuardianSeat(db, { sub: user.sub, tenantId: user.tenantId }, learner.id));
    return seat.allow;
  }

  // Staff roles never cross tenants.
  if (!learner.tenantId || !user.tenantId || String(user.tenantId) !== String(learner.tenantId)) {
    return false;
  }
  if (role === "TEACHER") {
    const link = await decided(() => resolveTeacherLink(db, { sub: user.sub, tenantId: user.tenantId }, learner.id));
    return link.allow;
  }
  if (role === "THERAPIST" || role === "CAREGIVER") {
    const decision = await decided(() =>
      authorizeLearnerRead(db, { sub: user.sub, tenantId: user.tenantId, role }, learner.id, PROGRESS_READ),
    );
    // The engine reports its own lookup failures as a denial reason: that is
    // "could not decide", not "denied".
    if (!decision.allow && decision.reason === "authorization_unavailable") throw new AuthorizationUnavailableError();
    return decision.allow;
  }
  if (SCHOOL_REVIEWER_ROLES.includes(role)) {
    return decided(() =>
      hasReviewerSchoolScope(db, user, {
        id: learner.id,
        tenantId: learner.tenantId,
        parentId: learner.parentId ?? null,
        userId: learner.userId ?? null,
        schoolId: learner.schoolId ?? null,
      }),
    );
  }
  return false;
}
