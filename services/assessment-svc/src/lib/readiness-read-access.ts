/**
 * Who may read (and, at "full", manage) a learner's baseline readiness: the
 * requirement set, the readiness projection and the onboarding projection.
 *
 * ONE rule, shared by routes/baseline-requirements.ts and
 * routes/onboarding-projection.ts. They used to carry two copies of the same
 * ladder, and both decided school and district callers on TENANT MEMBERSHIP
 * ALONE:
 *
 *   if (role === "DISTRICT_ADMIN" || role === "SPED_LEAD" || role === "SCHOOL_ADMIN") return "full";
 *
 * so a school admin of one campus read — and could replace, waive and
 * reinstate — the requirements of every learner in the tenant, and a
 * contributor's access rested on an ACCEPTED legacy link even after the
 * parent had revoked the canonical grant.
 *
 * The decision now rests on the caller's CURRENT relationship to THIS learner:
 *
 *   SERVICE              full (the internal service token; unchanged)
 *   PLATFORM_ADMIN       full (platform support; unchanged)
 *   LEARNER              none — readiness is adult-facing
 *   primary parent       full (learners.parent_id, whatever the role claim)
 *   guardian seat        full — `resolveGuardianSeat`: an accepted grant or
 *                        seat, and an ended / suspended / expired one in
 *                        either store is a refusal (equal standing with the
 *                        primary parent, spec §19, for a seat that is live)
 *   SCHOOL_ADMIN /       full only with school scope to the learner's campus
 *   SPED_LEAD            (`hasReviewerSchoolScope`: an ACTIVE assignment)
 *   DISTRICT_ADMIN       full only when the learner's campus is one of their
 *                        district's (same resolver; a learner with no campus
 *                        resolves only through a single-campus tenant)
 *   TEACHER / THERAPIST  contributor — only with a LIVE relationship of that
 *   / CAREGIVER          kind (`loadLearnerGrantEntries`: canonical grants
 *                        first, a revoked or expired one tombstones the
 *                        legacy link; an active caseload counts for a
 *                        therapist). They read their own entry only.
 *
 * Fail-closed and honest about it: a lookup that could not decide throws
 * `AuthorizationUnavailableError` (503), never an allow and never the 403 a
 * client would read as "your access was removed".
 */
import { loadLearnerGrantEntries, resolveGuardianSeat } from "@aivo/db";
import { AuthorizationUnavailableError, hasReviewerSchoolScope } from "./profile-read-authorization.js";

export type ReadinessReadAccess = "full" | "contributor" | null;

export interface ReadinessClaims {
  sub: string;
  role: string;
  tenantId: string | null;
  schoolId?: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

const SCHOOL_SCOPED_ROLES: readonly string[] = ["DISTRICT_ADMIN", "SPED_LEAD", "SCHOOL_ADMIN"];

/** The relationship kinds that make a caller a contributor of each role. */
const CONTRIBUTOR_RELATIONSHIPS: Readonly<Record<string, readonly string[]>> = {
  TEACHER: ["parent_invited_teacher", "district_teacher"],
  THERAPIST: ["parent_invited_therapist", "district_therapist"],
  CAREGIVER: ["caregiver"],
};

async function decided<T>(lookup: () => Promise<T>): Promise<T> {
  try {
    return await lookup();
  } catch (err) {
    if (err instanceof AuthorizationUnavailableError) throw err;
    throw new AuthorizationUnavailableError();
  }
}

/** School-scoped staff hold a current scope to the learner's campus. */
export async function hasReadinessSchoolScope(db: any, user: ReadinessClaims, learner: any): Promise<boolean> {
  const role = String(user.role ?? "").toUpperCase();
  if (!SCHOOL_SCOPED_ROLES.includes(role)) return false;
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

export async function readinessReadAccessFor(
  db: any,
  user: ReadinessClaims,
  learner: any,
): Promise<ReadinessReadAccess> {
  const role = String(user.role ?? "").toUpperCase();
  if (role === "SERVICE" || role === "PLATFORM_ADMIN") return "full";
  if (role === "LEARNER") return null;
  if (learner.parentId && learner.parentId === user.sub) return "full";

  // A live guardian seat reads exactly what the primary parent reads. Keyed
  // on the seat, not the role claim: an invited guardian's role depends on
  // how they registered.
  if (isUuid(user.sub) && isUuid(user.tenantId)) {
    const seat = await decided(() => resolveGuardianSeat(db, { sub: user.sub, tenantId: user.tenantId! }, learner.id));
    if (seat.allow) return "full";
  }
  if (role === "PARENT") return null;

  // Staff and contributors never cross tenants.
  const sameTenant = learner.tenantId && user.tenantId && String(user.tenantId) === String(learner.tenantId);
  if (!sameTenant) return null;

  if (SCHOOL_SCOPED_ROLES.includes(role)) {
    return (await hasReadinessSchoolScope(db, user, learner)) ? "full" : null;
  }

  const relationships = CONTRIBUTOR_RELATIONSHIPS[role];
  if (relationships && isUuid(user.sub)) {
    const entries = await decided(() =>
      loadLearnerGrantEntries(db, { sub: user.sub, tenantId: user.tenantId! }, learner.id),
    );
    const live = entries.some(
      (e) =>
        e.status === "ACCEPTED" &&
        (relationships.includes(e.relationship) || (role === "THERAPIST" && e.via === "caseload")),
    );
    return live ? "contributor" : null;
  }
  return null;
}
