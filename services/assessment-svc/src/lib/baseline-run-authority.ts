/**
 * Who may drive a learner's discovery run, and how what they send is recorded.
 *
 * AUTHORITY IS NOT PERFORMANCE. Before this module the run writes (start /
 * respond / pause / finalize) were decided by `canAccessLearner`, a READ-shaped
 * rule: a teacher with a live roster link, or a therapist / caregiver holding a
 * progress read, could open a run and submit scored answers for the learner,
 * and nothing recorded that an adult had sent them. Seeing a learner is not
 * permission to be measured in their place.
 *
 * A caller now holds exactly one assessment capability, or none:
 *
 *   learner_self          the learner's own session. The only VERIFIED learner
 *                         performance.
 *   guardian_facilitator  the primary parent or a current guardian seat
 *                         (`resolveGuardianSeat`: an ended, suspended or
 *                         expired grant or seat is a refusal). The adult opens,
 *                         pauses and hands the device over; answers sent under
 *                         it are recorded as adult-mediated.
 *   school_proctor        school staff with a CURRENT relationship to the
 *                         learner (a live teacher link, or a campus
 *                         assignment for a school admin / SPED lead), and only
 *                         where the learner's ACTIVE readiness policy sets
 *                         `school_proctoring = 'permitted'` (a district or
 *                         school decision). A roster link alone never does.
 *   platform_support      audited platform support. Recorded as such on every
 *                         answer, so it can never read as the learner's own.
 *
 * Everyone else holds NO run capability. A teacher, therapist or caregiver with
 * a live relationship is an INPUT-ONLY CONTRIBUTOR: they give adult evidence
 * through their own instrument (routes/teacher-assessment.ts etc.) and are
 * told so with a typed refusal. A caller with no relationship gets the plain
 * 403 an unauthorized caller always got (no relationship oracle).
 *
 * The decision is made on CURRENT rows on every request — the active policy,
 * the live seat or link — never on what was true when the run started.
 *
 * Fail-closed and honest about it: a lookup that could not decide throws
 * `AuthorizationUnavailableError` (503 `authorization_unavailable`), never an
 * allow and never the policy 403.
 */
import { and, eq } from "drizzle-orm";
import {
  PROGRESS_READ,
  authorizeLearnerRead,
  baselineRequirementSets,
  resolveGuardianSeat,
  resolveTeacherLink,
  type BaselineAssessmentCapability,
} from "@aivo/db";
import { AuthorizationUnavailableError, hasReviewerSchoolScope } from "./profile-read-authorization.js";

/** How an answer sent under a capability is recorded. */
export type BaselinePerformance = "learner_session" | "adult_mediated";

export interface BaselineRunActor {
  /** JWT subject of the session that sent the request. */
  actorId: string | null;
  actorRole: string;
  capability: BaselineAssessmentCapability;
  performance: BaselinePerformance;
}

export type BaselineRunDenialReason =
  /** No current relationship that confers anything — the plain 403. */
  | "no_authority"
  /** A live contributor relationship: adult evidence only, never run writes. */
  | "input_only_contributor"
  /** School staff with a current relationship, but the policy does not permit proctoring. */
  | "school_proctoring_not_permitted";

export type BaselineRunAuthority =
  | ({ allow: true } & BaselineRunActor)
  | { allow: false; reason: BaselineRunDenialReason; actorRole: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

/** School staff who may proctor where policy permits. DISTRICT_ADMIN is not
 *  one: a district sets the policy, and tenant membership is not a
 *  relationship to this learner. */
const CAMPUS_PROCTOR_ROLES: readonly string[] = ["SCHOOL_ADMIN", "SPED_LEAD"];
const CONTRIBUTOR_ROLES: readonly string[] = ["THERAPIST", "CAREGIVER"];

/** Run one policy lookup; a failure to decide becomes AuthorizationUnavailableError. */
async function decided<T>(lookup: () => Promise<T>): Promise<T> {
  try {
    return await lookup();
  } catch (err) {
    if (err instanceof AuthorizationUnavailableError) throw err;
    throw new AuthorizationUnavailableError();
  }
}

/** The learner's ACTIVE readiness policy permits a school proctor. */
export async function schoolProctoringPermitted(db: any, learnerId: string): Promise<boolean> {
  const [active] = await db
    .select({ schoolProctoring: baselineRequirementSets.schoolProctoring })
    .from(baselineRequirementSets)
    .where(and(eq(baselineRequirementSets.learnerId, learnerId), eq(baselineRequirementSets.status, "active")))
    .limit(1);
  return active?.schoolProctoring === "permitted";
}

const allow = (
  user: any,
  role: string,
  capability: BaselineAssessmentCapability,
): BaselineRunAuthority => ({
  allow: true,
  actorId: isUuid(user?.sub) ? user.sub : null,
  actorRole: role,
  capability,
  performance: capability === "learner_self" ? "learner_session" : "adult_mediated",
});

/**
 * Decide the caller's assessment capability for this learner, now.
 * `learner` is the learners row (id, userId, parentId, tenantId, schoolId).
 */
export async function resolveBaselineRunAuthority(db: any, user: any, learner: any): Promise<BaselineRunAuthority> {
  const role = String(user?.role ?? "").toUpperCase();
  const deny = (reason: BaselineRunDenialReason): BaselineRunAuthority => ({ allow: false, reason, actorRole: role });
  if (!user || !learner) return deny("no_authority");

  if (role === "PLATFORM_ADMIN") return allow(user, role, "platform_support");
  if (role === "LEARNER") {
    return user.sub === learner.userId || user.sub === learner.id
      ? allow(user, role, "learner_self")
      : deny("no_authority");
  }
  // The primary parent, whatever the role claim on the token.
  if (typeof user.sub === "string" && learner.parentId && learner.parentId === user.sub) {
    return allow(user, role, "guardian_facilitator");
  }
  if (role === "PARENT") {
    const seat = await decided(() => resolveGuardianSeat(db, { sub: user.sub, tenantId: user.tenantId }, learner.id));
    return seat.allow ? allow(user, role, "guardian_facilitator") : deny("no_authority");
  }

  // Staff and contributors never cross tenants.
  if (!learner.tenantId || !user.tenantId || String(user.tenantId) !== String(learner.tenantId)) {
    return deny("no_authority");
  }

  if (role === "TEACHER") {
    const link = await decided(() => resolveTeacherLink(db, { sub: user.sub, tenantId: user.tenantId }, learner.id));
    if (!link.allow) return deny("no_authority");
    const permitted = await decided(() => schoolProctoringPermitted(db, learner.id));
    return permitted ? allow(user, role, "school_proctor") : deny("input_only_contributor");
  }
  if (CAMPUS_PROCTOR_ROLES.includes(role)) {
    const scoped = await decided(() =>
      hasReviewerSchoolScope(db, user, {
        id: learner.id,
        tenantId: learner.tenantId,
        parentId: learner.parentId ?? null,
        userId: learner.userId ?? null,
        schoolId: learner.schoolId ?? null,
      }),
    );
    if (!scoped) return deny("no_authority");
    const permitted = await decided(() => schoolProctoringPermitted(db, learner.id));
    return permitted ? allow(user, role, "school_proctor") : deny("school_proctoring_not_permitted");
  }
  if (CONTRIBUTOR_ROLES.includes(role)) {
    const decision = await decided(() =>
      authorizeLearnerRead(db, { sub: user.sub, tenantId: user.tenantId, role }, learner.id, PROGRESS_READ),
    );
    // The engine reports its own lookup failure as a denial reason: that is
    // "could not decide", not "denied".
    if (!decision.allow && decision.reason === "authorization_unavailable") throw new AuthorizationUnavailableError();
    return decision.allow ? deny("input_only_contributor") : deny("no_authority");
  }
  return deny("no_authority");
}

/** Typed code for a caller who holds a relationship but no run capability. */
export const ASSESSMENT_CAPABILITY_DENIED = "assessment_capability_denied";

/**
 * The HTTP refusal for a denied run write. `no_authority` keeps the plain 403
 * an unauthorized caller always got. A contributor or an unpermitted proctor
 * is told what they may do instead: their own instrument, never the run.
 */
export function sendRunAuthorityDenied(reply: any, denial: { reason: BaselineRunDenialReason }) {
  if (denial.reason === "no_authority") return reply.status(403).send({ error: "Access denied" });
  return reply.status(403).send({
    error: ASSESSMENT_CAPABILITY_DENIED,
    code: ASSESSMENT_CAPABILITY_DENIED,
    reason: denial.reason,
    // What this caller can do for the learner's baseline instead.
    permitted: ["adult_instrument"],
    retryable: false,
  });
}
