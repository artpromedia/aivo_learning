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
  | { allow: false; reason: PolicyDenyReason | "no_relationship" };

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
  let lastReason: PolicyDenyReason = "policy.denied_no_grant";
  for (const action of policy.actions) {
    const decision = await resolveLearnerAccess(db, {
      user: claims as AuthUser,
      action,
      learnerId,
      resourceCategories: policy.sensitiveCategories,
    });
    if (decision.allow) return { allow: true, via: "grant", reason: decision.reason };
    lastReason = decision.reason;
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
