/**
 * Composite learner READ authorization for family-svc dashboard/insight
 * routes (engagement, mastery, brain, lesson history, recommendations, …).
 *
 * WHY THIS EXISTS (audit A01)
 * ---------------------------
 * The Boolean `verifyLearnerAccess` helper in ../auth.ts authorizes on
 * relationship EXISTENCE alone: an ACCEPTED `learner_access_grants` row is
 * accepted even when it carries ZERO permission keys or has already EXPIRED,
 * and it never distinguishes sensitive (clinical/health) fields from ordinary
 * academic progress. A parent who granted a caregiver "view-only academic"
 * scope, or whose grant lapsed, still leaked the full brain/sensory profile.
 *
 * This helper keeps the fast-paths that are pure relationship facts and NOT
 * the grant hole — the learner themself, the parent-owner, PLATFORM_ADMIN, an
 * ACCEPTED teacher link, and an active district-therapist caseload — but
 * routes every caregiver / parent-invited-therapist decision through the
 * canonical fine-grained resolver (`resolveLearnerAccess`, ../lib/policy.ts).
 * That resolver:
 *   - requires the grant to actually CARRY one of the endpoint's action keys
 *     (a zero-permission grant resolves to no candidate → denied),
 *   - drops time-expired and revoked grants and honours canonical tombstones
 *     (a lapsed caregiver cannot read),
 *   - enforces the sensitive-category gate for clinical fields.
 *
 * Endpoints declare the action keys that legitimately authorize the read
 * (per relationship) plus any sensitive categories the payload carries. The
 * helper allows the read when ANY declared action resolves — so a caregiver
 * authorized via `caregiver.progress.view` and a therapist authorized via
 * `therapist.progress.view` both keep access, while a scope-less or expired
 * grant does not.
 */
import { and, eq } from "drizzle-orm";
import { caseloadAssignments } from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership, verifyTeacherAccess, type AuthUser } from "../auth.js";
import { resolveLearnerAccess, type PolicyDenyReason } from "./policy.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

export interface LearnerReadPolicy {
  /**
   * Fine-grained action keys (from the learner-permission catalogue) that
   * authorize this read for a caregiver / therapist grant. The read is
   * allowed when ANY of them resolves for the caller.
   */
  actions: readonly string[];
  /**
   * Sensitive categories the payload carries. When set, a caregiver/therapist
   * grant must explicitly carry every category (clinical/health/…) — ordinary
   * academic scope cannot read a clinical profile.
   */
  sensitiveCategories?: readonly string[];
  /**
   * Whether an ACCEPTED teacher link alone authorizes this read. Teachers are
   * a vetted education-team relationship with no field-level catalogue, so
   * their access is relationship-based. Defaults to true for academic reads;
   * set false for clinical-only surfaces that a teacher should not see.
   */
  allowTeacher?: boolean;
}

export type LearnerReadDecision =
  | { allow: true; via: "self" | "owner" | "platform_admin" | "teacher" | "caseload" | "grant"; reason?: string }
  | { allow: false; reason: PolicyDenyReason | "no_relationship" | "authorization_unavailable" };

/** Academic / progress dashboards: engagement, mastery, lesson history. */
export const PROGRESS_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * Clinical brain / sensory / accommodation profile. Requires a clinical-scoped
 * grant; a view-only academic caregiver is intentionally denied. Teachers are
 * not auto-granted the clinical profile.
 */
export const CLINICAL_PROFILE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: false,
};

// ---------------------------------------------------------------------------
// Audit A01 (C01) — per-action policies for every remaining family read.
//
// Each mounted learner read declares the catalogue action(s) that legitimately
// authorize it and the MINIMUM payload that action covers. Anything beyond
// that minimum (functioning level, IEP/therapy existence, clinical support
// metadata) is projected only when the corresponding policy ALSO resolves —
// see `authorizeLearnerReadTiers`. The keys are the canonical
// `@aivo/security` learner-permission catalogue; nothing here invents a
// parallel policy.
// ---------------------------------------------------------------------------

/**
 * Basic learner record: id, display name, age, grade band, streak and the
 * guardian ids. `functioningLevel` and `hasIep` are NOT part of this
 * minimum — they ride on CLINICAL_PROFILE_READ / IEP_GOALS_READ.
 */
export const LEARNER_DETAIL_READ: LearnerReadPolicy = {
  actions: ["caregiver.profile.view", "caregiver.dashboard.view", "therapist.profile.view"],
  allowTeacher: true,
};

/** Derived report list. The IEP and therapy entries are tiered separately. */
export const REPORTS_READ: LearnerReadPolicy = {
  actions: ["caregiver.reports.view", "therapist.reports.view"],
  allowTeacher: true,
};

/** Lesson sessions shaped as the session list / calendar. */
export const SESSIONS_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.schedule.view",
    "caregiver.progress.view",
    "therapist.schedule.view",
    "therapist.progress.view",
  ],
  allowTeacher: true,
};

/** Milestone activity feed (IEP-kind rows are tiered on IEP_GOALS_READ). */
export const ACTIVITY_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * IEP goal existence / progress (the `hasIep` flag, the "IEP goals summary"
 * report entry, iep-kind activity rows, GET /iep/:id/progress). A grant must
 * carry the goals action — a schedule-only or zero-permission grant does not.
 */
export const IEP_GOALS_READ: LearnerReadPolicy = {
  actions: ["caregiver.goals.view", "therapist.goals.view"],
  allowTeacher: true,
};

/**
 * IEP profile (disability categories, accommodations, assistive technology,
 * recommended functioning level): a clinical record. Teachers keep the
 * accommodation view they implement in class (an ACCEPTED education-team
 * link is a vetted relationship); caregiver/therapist grants must carry a
 * clinical-category permission.
 */
export const IEP_PROFILE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: true,
};

/** Therapy-collaboration existence (the "Therapy collaboration summary" entry). */
export const THERAPY_SUMMARY_READ: LearnerReadPolicy = CLINICAL_PROFILE_READ;

/** brain_recommendations list / history / conflicts (responding stays parent-only). */
export const RECOMMENDATIONS_READ: LearnerReadPolicy = {
  actions: ["caregiver.recommendations.view", "therapist.recommendations.view"],
  allowTeacher: true,
};

/** Teacher-graded assignment rows (guardian gradebook). */
export const GRADEBOOK_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.assignments.view",
    "caregiver.progress.view",
    "therapist.assignments.view",
    "therapist.progress.view",
  ],
  allowTeacher: true,
};

/** Curriculum hub (education context + school identity) — caregiver read-only view. */
export const CURRICULUM_HUB_READ: LearnerReadPolicy = {
  actions: ["caregiver.assignments.view", "caregiver.resources.view"],
  allowTeacher: false,
};

/**
 * Accommodation change requests: support metadata about the learner's
 * accessibility floor. Clinical category for grants; teachers implement the
 * accommodations and keep the read.
 */
export const ACCOMMODATION_REQUESTS_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: true,
};

/** Care-team observation notes (mood / free-text notes by the team). */
export const OBSERVATIONS_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — observations are the one write surface whose
 * contributor set is, by product decision, the care-team read set (any
 * accepted team member may submit an observation tagged with their role).
 * It is declared as its own constant so the write never silently inherits a
 * read policy: change contributor authority HERE, not by editing a read.
 */
export const OBSERVATION_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — proposing a field-level correction to the
 * brain profile requires being allowed to READ that (clinical) profile; the
 * correction itself changes nothing until the parent reviews it.
 */
export const BRAIN_CORRECTION_SUBMIT: LearnerReadPolicy = CLINICAL_PROFILE_READ;

/** Least → most specific denial reason (see `authorizeLearnerRead`). */
const DENY_SPECIFICITY: readonly PolicyDenyReason[] = [
  "policy.denied_no_grant",
  "policy.denied_invalid_token",
  "policy.denied_consent",
  "policy.denied_not_in_scope",
  "policy.denied_sensitivity",
  "policy.denied_status_suspended",
  "policy.denied_status_expired",
  "policy.denied_status_revoked",
];

/**
 * Decide a learner-scoped READ. Returns a structured decision so callers can
 * emit consistent audit/telemetry. Never authorizes a mutation.
 */
export async function authorizeLearnerRead(
  db: FamilyDb,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  policy: LearnerReadPolicy,
): Promise<LearnerReadDecision> {
  if (claims.role === "PLATFORM_ADMIN") return { allow: true, via: "platform_admin" };

  // The learner themself (token sub === learners-row id, or the signed
  // learnerId claim for PIN sessions).
  if (typeof learnerId === "string" && learnerId.length > 0 && claims.sub === learnerId) {
    return { allow: true, via: "self" };
  }
  if (isUuid(claims.learnerId ?? "") && claims.learnerId === learnerId) {
    return { allow: true, via: "self" };
  }

  if (!isUuid(learnerId)) return { allow: false, reason: "no_relationship" };

  // Parent-owner (learners.parent_id) — the ownership FK is the authority;
  // handles the non-uuid web-BFF tenant claim too.
  if (isUuid(claims.sub) && (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))) {
    return { allow: true, via: "owner" };
  }

  // ACCEPTED teacher link (education team) — academic surfaces only.
  if (policy.allowTeacher !== false && isUuid(claims.sub)) {
    if (await verifyTeacherAccess(db, claims.tenantId, claims.sub, learnerId)) {
      return { allow: true, via: "teacher" };
    }
  }

  // Active district-therapist caseload (district clinical service delivery).
  // Membership IS the authorization for the district-default clinical set, so
  // this covers both academic and clinical reads.
  if (isUuid(claims.sub)) {
    try {
      const [caseload] = await db
        .select({ id: caseloadAssignments.id })
        .from(caseloadAssignments)
        .where(
          and(
            eq(caseloadAssignments.learnerId, learnerId),
            eq(caseloadAssignments.therapistUserId, claims.sub),
            eq(caseloadAssignments.status, "active"),
          ),
        )
        .limit(1);
      if (caseload) return { allow: true, via: "caseload" };
    } catch {
      // fail-closed on a lookup error; fall through to the grant resolver.
    }
  }

  // Caregiver / parent-invited-therapist grants + legacy links go through the
  // fine-grained resolver: permission-carrying, expiry-aware, sensitivity-gated.
  // Keep the MOST SPECIFIC denial across the declared actions: a policy lists
  // keys for several relationships (caregiver.* AND therapist.*), and the
  // resolver only reports "expired"/"revoked" for the relationship the key is
  // valid for — so the last action evaluated must not overwrite the reason
  // that actually describes the caller's grant.
  let lastReason: PolicyDenyReason = "policy.denied_no_grant";
  try {
    for (const action of policy.actions) {
      const decision = await resolveLearnerAccess(db, {
        user: claims as AuthUser,
        action,
        learnerId,
        resourceCategories: policy.sensitiveCategories,
      });
      if (decision.allow) return { allow: true, via: "grant", reason: decision.reason };
      if (DENY_SPECIFICITY.indexOf(decision.reason) > DENY_SPECIFICITY.indexOf(lastReason)) {
        lastReason = decision.reason;
      }
    }
  } catch {
    // Authorization lookup failure (connection, schema drift, RLS refusing
    // the relationship read) is a DENY, never an allow and never a 500 the
    // caller could mistake for "retry without the gate".
    return { allow: false, reason: "authorization_unavailable" };
  }
  return { allow: false, reason: lastReason };
}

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

/**
 * Tiered decision for reads whose payload is a base projection plus
 * policy-gated extras (e.g. /detail = basic record + `functioningLevel`
 * [clinical] + `hasIep` [IEP goals]). The base policy decides the read; each
 * extra is resolved on its own policy and reported as a boolean so the route
 * projects exactly what the caller may see.
 *
 * Principals whose authority is not grant-based (self, parent-owner,
 * PLATFORM_ADMIN, active district caseload) hold every tier. Teacher links and
 * caregiver/therapist grants are resolved per extra policy, so an
 * academic-only grant reads the base and is denied the clinical extra.
 */
export async function authorizeLearnerReadTiers<K extends string>(
  db: FamilyDb,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  base: LearnerReadPolicy,
  extras: Record<K, LearnerReadPolicy>,
): Promise<
  | { allow: true; decision: Extract<LearnerReadDecision, { allow: true }>; extras: Record<K, boolean> }
  | { allow: false; decision: Extract<LearnerReadDecision, { allow: false }> }
> {
  const decision = await authorizeLearnerRead(db, claims, learnerId, base);
  if (!decision.allow) return { allow: false, decision };
  const fullAuthority = decision.via !== "grant" && decision.via !== "teacher";
  const out = {} as Record<K, boolean>;
  for (const key of Object.keys(extras) as K[]) {
    if (fullAuthority) {
      out[key] = true;
      continue;
    }
    const extra = await authorizeLearnerRead(db, claims, learnerId, extras[key]);
    out[key] = extra.allow;
  }
  return { allow: true, decision, extras: out };
}

/**
 * Boolean seam for routes that only need allow/deny. This is what the
 * retired relationship-existence `verifyLearnerAccess` in ../auth.ts now
 * delegates to: a policy is REQUIRED, so no endpoint can authorize a read on
 * "some ACCEPTED row exists" again. Prefer `authorizeLearnerRead` when the
 * route should surface the denial reason.
 */
export async function canReadLearner(
  db: FamilyDb,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  policy: LearnerReadPolicy,
): Promise<boolean> {
  try {
    const decision = await authorizeLearnerRead(db, claims, learnerId, policy);
    return decision.allow;
  } catch {
    // Authorization lookup failure denies — never escapes as a 500 that a
    // caller might treat as "try again without the check".
    return false;
  }
}
