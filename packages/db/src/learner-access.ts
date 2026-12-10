/**
 * Canonical learner-access resolver (ADR 0011 §3, extends ADR 0007's
 * "one access resolver").
 *
 * Answers ONE question for every service: "what ACTIVE relationships does
 * actor X hold with learner Y, and at what scope?" — from the authoritative
 * relationship tables, never from tenant equality alone:
 *
 *   - self                 learners.userId; with the opt-in `learnerSession`
 *                          input, also a LEARNER-role caller whose actor id
 *                          or verified learnerId claim is learners.id
 *   - guardian             learners.parentId OR an ACCEPTED/ACTIVE
 *                          learner_parents seat (co-parents are guardians)
 *   - caregiver            ACCEPTED learner_access_grants(caregiver) or
 *                          legacy learner_caregivers link
 *   - teacher              ACCEPTED grants(district_teacher |
 *                          parent_invited_teacher) or legacy learner_teachers
 *   - therapist            ACCEPTED grants(district_therapist |
 *                          parent_invited_therapist), legacy
 *                          learner_therapists, or an active
 *                          caseload_assignments row
 *   - school_admin /       active school_admin_assignments row covering the
 *     sped_lead            learner's school (tenant-matched)
 *   - district_admin /     tenant authority — AGGREGATE scope only; child-
 *     sponsor admins       level reads additionally require an explicit
 *                          need-to-know reason and are audited by the caller
 *   - platform_admin       explicit audited support access (caller audits)
 *
 * Same-tenant membership alone is NEVER a relationship. Cross-tenant is
 * denied before any relationship query runs. family-svc's fine-grained
 * permission-key policy (`lib/policy.ts`) remains the field-level engine on
 * top of these same tables; this resolver is the shared relationship core
 * for services that need learner-scoped read/decide authority
 * (recommendation-svc, learning-svc, reports-svc, brain reads).
 */
import { and, eq, gt, inArray, isNull, lte, notExists, or, sql } from "drizzle-orm";
import type { Database } from "./index.js";
import {
  caseloadAssignments,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learnerTherapists,
  learners,
  schoolAdminAssignments,
} from "./schema/index.js";

export type LearnerRelationship =
  | "self"
  | "guardian"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "case_manager"
  | "school_admin"
  | "sped_lead"
  | "district_admin"
  | "sponsor_admin"
  | "platform_support"
  | "service";

export interface LearnerAccessInput {
  /** Verified actor id (JWT sub) — never client-body supplied. */
  actorId: string;
  /** Verified actor role from the request context. */
  actorRole: string | undefined;
  /** Verified actor tenant from the request context. */
  actorTenantId: string | undefined;
  learnerId: string;
  /**
   * For platform/district child-level access: the audited need-to-know
   * reason. Absence limits admins to aggregate scope.
   */
  supportReason?: string;
  /**
   * Opt-in learner-session identity bridge. A learner signed in on the web
   * (PIN login, apps/web `signInLearner`) is minted a bearer whose `sub` is
   * the learners-ROW id; identity-svc's own learner tokens carry `sub` = the
   * learner's users.id, which the learners.userId rule already recognises.
   * Without this field "self" is recognised only as learners.userId ===
   * actorId.
   *
   * When true, a caller whose verified role is LEARNER, in the learner's
   * tenant (checked above for every role), is also "self" when `actorId`
   * equals learners.id. It never grants anything to any other role, never
   * crosses a tenant and never names a different learner: the token's
   * subject is the learner's own row.
   *
   * A token's `learnerId` claim is deliberately NOT an input here. The only
   * tokens that carry it are identity-issued, and those already match
   * through learners.userId; accepting the claim on its own would let a
   * token whose subject is one account act as the learner its claim names
   * (security review, 2026-11-15).
   *
   * Opt-in, not unconditional, because some callers use the actor id
   * downstream as a users.id; each service turns it on once its routes are
   * known to accept a learners.id actor.
   */
  learnerSession?: boolean;
}

export interface LearnerAccessDecision {
  allow: boolean;
  /** Highest-authority active relationship when allowed. */
  relationship?: LearnerRelationship;
  /** Every active relationship (a teacher can also be a caregiver). */
  relationships: LearnerRelationship[];
  /** Stable denial code. */
  reason:
    | "granted"
    | "granted_support_access"
    | "learner_not_found"
    | "cross_tenant_denied"
    | "no_active_relationship"
    | "admin_requires_reason"
    /** The learner was released from the district (left / graduated): the
     *  school's and district's authority over them has ended. */
    | "learner_released"
    | "invalid_input";
  learner?: {
    id: string;
    tenantId: string;
    schoolId: string | null;
    districtId: string | null;
    parentId: string;
    userId: string;
    /** ISO time of the district release, or null while the district's. */
    districtReleasedAt?: string | null;
  };
}

/** Roles whose authority over a learner comes from the school or district
 *  (not from a family relationship). A district release ends all of it. */
const SCHOOL_OR_DISTRICT_AUTHORITY_ROLES = new Set([
  "school_admin",
  "sped_lead",
  "district_admin",
  "nonprofit_admin",
  "foundation_admin",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DISTRICT_AUTHORITY_ROLES = new Set([
  "district_admin",
  "nonprofit_admin",
  "foundation_admin",
]);

/**
 * The opt-in learner-session "self" rule (see LearnerAccessInput.
 * learnerSession). Only called after the tenant check has passed. Only a
 * LEARNER role qualifies; the row id must be the resolved learner's own.
 */
function isLearnerSessionSelf(input: LearnerAccessInput, learnerRowId: string): boolean {
  if (!input.learnerSession) return false;
  if (typeof input.actorRole !== "string" || input.actorRole.toLowerCase() !== "learner") return false;
  return input.actorId === learnerRowId;
}

/**
 * Resolve the actor's active relationships with a learner. Deny-by-default:
 * an unknown role, a missing learner, or a tenant mismatch short-circuits
 * before any relationship is considered.
 */
export async function resolveLearnerAccess(
  db: Database,
  input: LearnerAccessInput,
): Promise<LearnerAccessDecision> {
  const { actorId, actorRole, actorTenantId, learnerId } = input;
  if (!UUID_RE.test(learnerId) || !actorId) {
    return { allow: false, relationships: [], reason: "invalid_input" };
  }

  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      schoolId: learners.schoolId,
      districtId: learners.districtId,
      parentId: learners.parentId,
      userId: learners.userId,
      districtReleasedAt: learners.districtReleasedAt,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) {
    return { allow: false, relationships: [], reason: "learner_not_found" };
  }
  const releasedAt = learner.districtReleasedAt
    ? new Date(learner.districtReleasedAt as unknown as string).toISOString()
    : null;
  const learnerOut = {
    id: learner.id,
    tenantId: learner.tenantId,
    schoolId: learner.schoolId ?? null,
    districtId: learner.districtId ?? null,
    parentId: learner.parentId,
    userId: learner.userId,
    districtReleasedAt: releasedAt,
  };
  // A released learner is no longer the district's: school-scoped and
  // district authority are never granted over them (decision 2,
  // 2026-11-02). Family relationships (guardian, co-parent seats,
  // parent-issued grants) are unaffected.
  const released = releasedAt !== null;

  // Platform support: allowed with an explicit audited reason ONLY.
  if (actorRole === "platform_admin") {
    if (!input.supportReason || input.supportReason.trim().length === 0) {
      return {
        allow: false,
        relationships: [],
        reason: "admin_requires_reason",
        learner: learnerOut,
      };
    }
    return {
      allow: true,
      relationship: "platform_support",
      relationships: ["platform_support"],
      reason: "granted_support_access",
      learner: learnerOut,
    };
  }

  // Every human tenant role must match the learner's tenant. Cross-tenant is
  // denied before relationships are even considered.
  if (!actorTenantId || actorTenantId !== learner.tenantId) {
    return {
      allow: false,
      relationships: [],
      reason: "cross_tenant_denied",
      learner: learnerOut,
    };
  }

  const relationships: LearnerRelationship[] = [];

  if (learner.userId === actorId) relationships.push("self");
  else if (isLearnerSessionSelf(input, learner.id)) relationships.push("self");
  if (learner.parentId === actorId) relationships.push("guardian");

  // Co-parent seats: an ACCEPTED/ACTIVE learner_parents row is guardianship.
  if (!relationships.includes("guardian")) {
    const seats = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, learnerId),
          eq(learnerParents.userId, actorId),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      )
      .limit(1);
    if (seats.length > 0) relationships.push("guardian");
  }

  // Modern grants ledger (ACCEPTED only — suspended/revoked lose access).
  const grants = await db
    .select({ relationship: learnerAccessGrants.relationship })
    .from(learnerAccessGrants)
    .where(
      and(
        eq(learnerAccessGrants.userId, actorId),
        eq(learnerAccessGrants.learnerId, learnerId),
        eq(learnerAccessGrants.status, "ACCEPTED"),
        lte(learnerAccessGrants.effectiveAt, sql`now()`),
        or(isNull(learnerAccessGrants.expiresAt), gt(learnerAccessGrants.expiresAt, sql`now()`)),
      ),
    );
  for (const g of grants) {
    const rel = g.relationship;
    if (rel === "caregiver" && !relationships.includes("caregiver")) {
      relationships.push("caregiver");
    } else if (
      (rel === "district_teacher" || rel === "parent_invited_teacher") &&
      !relationships.includes("teacher")
    ) {
      relationships.push("teacher");
    } else if (
      (rel === "district_therapist" || rel === "parent_invited_therapist") &&
      !relationships.includes("therapist")
    ) {
      relationships.push("therapist");
    } else if (rel === "guardian" && !relationships.includes("guardian")) {
      relationships.push("guardian");
    }
  }

  // Legacy collaboration links (the accept path still writes these).
  if (!relationships.includes("caregiver")) {
    const rows = await db
      .select({ id: learnerCaregivers.id })
      .from(learnerCaregivers)
      .where(
        and(
          eq(learnerCaregivers.learnerId, learnerId),
          eq(learnerCaregivers.caregiverUserId, actorId),
          eq(learnerCaregivers.status, "ACCEPTED"),
          // Only a legacy-only relationship may rely on the invitation.
          // Never let it bypass a canonical coverage window or termination.
          notExists(
            db.select({ id: learnerAccessGrants.id }).from(learnerAccessGrants).where(and(
              eq(learnerAccessGrants.userId, actorId),
              eq(learnerAccessGrants.learnerId, learnerId),
              eq(learnerAccessGrants.relationship, "caregiver"),
              inArray(learnerAccessGrants.status, ["ACCEPTED", "SUSPENDED", "REVOKED", "EXPIRED"]),
            )),
          ),
        ),
      )
      .limit(1);
    if (rows.length > 0) relationships.push("caregiver");
  }
  if (!relationships.includes("teacher")) {
    const rows = await db
      .select({ id: learnerTeachers.id })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learnerId),
          eq(learnerTeachers.teacherUserId, actorId),
          eq(learnerTeachers.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (rows.length > 0) relationships.push("teacher");
  }
  if (!relationships.includes("therapist")) {
    const rows = await db
      .select({ id: learnerTherapists.id })
      .from(learnerTherapists)
      .where(
        and(
          eq(learnerTherapists.learnerId, learnerId),
          eq(learnerTherapists.therapistUserId, actorId),
          eq(learnerTherapists.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (rows.length > 0) relationships.push("therapist");
  }

  // Active therapist caseload assignment (district service delivery).
  if (!relationships.includes("therapist")) {
    const rows = await db
      .select({ id: caseloadAssignments.id })
      .from(caseloadAssignments)
      .where(
        and(
          eq(caseloadAssignments.therapistUserId, actorId),
          eq(caseloadAssignments.learnerId, learnerId),
          eq(caseloadAssignments.status, "active"),
        ),
      )
      .limit(1);
    if (rows.length > 0) relationships.push("therapist");
  }

  // School-scoped administrative authority over the learner's school.
  if (!released && learner.schoolId && (actorRole === "school_admin" || actorRole === "sped_lead")) {
    const rows = await db
      .select({ role: schoolAdminAssignments.role })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, actorId),
          eq(schoolAdminAssignments.schoolId, learner.schoolId),
          eq(schoolAdminAssignments.tenantId, learner.tenantId),
          isNull(schoolAdminAssignments.removedAt),
        ),
      )
      .limit(1);
    if (rows.length > 0) {
      relationships.push(actorRole === "sped_lead" ? "sped_lead" : "school_admin");
    }
  }

  // District/sponsor authority: child-level access needs an explicit,
  // audited need-to-know reason — otherwise the admin stays aggregate-only.
  if (actorRole && DISTRICT_AUTHORITY_ROLES.has(actorRole) && !released) {
    if (input.supportReason && input.supportReason.trim().length > 0) {
      relationships.push(
        actorRole === "district_admin" ? "district_admin" : "sponsor_admin",
      );
    } else if (relationships.length === 0) {
      return {
        allow: false,
        relationships: [],
        reason: "admin_requires_reason",
        learner: learnerOut,
      };
    }
  }

  if (relationships.length === 0) {
    return {
      allow: false,
      relationships: [],
      reason:
        released && actorRole && SCHOOL_OR_DISTRICT_AUTHORITY_ROLES.has(actorRole)
          ? "learner_released"
          : "no_active_relationship",
      learner: learnerOut,
    };
  }

  const precedence: LearnerRelationship[] = [
    "guardian",
    "self",
    "therapist",
    "teacher",
    "caregiver",
    "case_manager",
    "sped_lead",
    "school_admin",
    "district_admin",
    "sponsor_admin",
  ];
  const relationship = precedence.find((r) => relationships.includes(r)) ?? relationships[0];

  return {
    allow: true,
    relationship,
    relationships,
    reason: "granted",
    learner: learnerOut,
  };
}

/**
 * Convenience wrapper for routes that only need a boolean + the learner's
 * authoritative scope. Keeps the audit fields on the decision.
 */
export async function requireLearnerRelationship(
  db: Database,
  input: LearnerAccessInput,
  allowed: readonly LearnerRelationship[],
): Promise<LearnerAccessDecision> {
  const decision = await resolveLearnerAccess(db, input);
  if (!decision.allow) return decision;
  const hasAllowed = decision.relationships.some((r) => allowed.includes(r));
  if (!hasAllowed) {
    return {
      ...decision,
      allow: false,
      reason: "no_active_relationship",
    };
  }
  return decision;
}
