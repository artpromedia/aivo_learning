/**
 * Round 2 / R follow-up — a released family survives a district suspension.
 *
 * A learner released from the district (left / graduated) stays in the
 * district tenant (the tenant move is out of scope — see
 * docs/redesign/round2/r-learner-release.md), and so does the parent's
 * account. Suspending the district tenant must not cut that family off: the
 * district no longer holds the learner, the parent keeps the learner and its
 * history, and may be paying for it.
 *
 * `releasedFamilyExemption` answers ONE question for the doors that enforce a
 * tenant suspension: is this user a member of a family that the district has
 * fully released? Exactly two shapes qualify, both in the user's HOME tenant:
 *
 *   - a PARENT who is guardian (learners.parent_id, or an ACCEPTED/ACTIVE
 *     learner_parents seat) of at least one learner in the tenant, where
 *     EVERY learner they are guardian of in that tenant is released. A
 *     parent with even one enrolled child stays suspended with the district;
 *   - the LEARNER account of a released learner.
 *
 * Nobody else is exempt: staff, admins and caregivers keep the suspension.
 * The exemption grants nothing new — the user gets back exactly what their
 * account already authorizes, which for these users is family access to
 * released learners only (school and district authority over a released
 * learner is refused by the shared resolver).
 */
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { learnerParents, learners, tenants, users } from "@aivo/db";
import { isPlatformRole } from "@aivo/security";

const GUARDIAN_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];

/**
 * SQL condition on `users`: the user is NOT a parent whose children in the
 * district `tid` are all released. A parent with at least one enrolled child
 * (primary or ACCEPTED/ACTIVE co-parent seat) passes, and so does a parent
 * with no linked child yet (invited, not linked). Used by the district
 * families list, the district parent count and the parent-seat pre-check.
 */
export function notFullyReleasedParent(tid: string) {
  const guardianOf = sql`(gl.parent_id = ${users.id}
      OR gl.id IN (SELECT lp.learner_id FROM learner_parents lp
                    WHERE lp.user_id = ${users.id} AND lp.status IN ('ACCEPTED','ACTIVE')))`;
  return sql`NOT (
    EXISTS (SELECT 1 FROM learners gl WHERE gl.tenant_id = ${tid} AND ${guardianOf})
    AND NOT EXISTS (
      SELECT 1 FROM learners gl
       WHERE gl.tenant_id = ${tid} AND gl.district_released_at IS NULL AND ${guardianOf}
    )
  )`;
}

export interface ReleasedFamilyUser {
  id: string;
  role: string | null | undefined;
  tenantId: string | null | undefined;
}

export async function releasedFamilyExemption(db: any, user: ReleasedFamilyUser): Promise<boolean> {
  if (!user?.id || !user.tenantId) return false;
  const role = String(user.role ?? "").toUpperCase();

  if (role === "LEARNER") {
    const [row] = await db
      .select({ releasedAt: learners.districtReleasedAt })
      .from(learners)
      .where(and(eq(learners.userId, user.id), eq(learners.tenantId, user.tenantId)))
      .limit(1);
    return Boolean(row?.releasedAt);
  }

  if (role !== "PARENT") return false;

  const seatLearnerIds = db
    .select({ id: learnerParents.learnerId })
    .from(learnerParents)
    .where(and(eq(learnerParents.userId, user.id), inArray(learnerParents.status, GUARDIAN_SEAT_STATUSES)));
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      released: sql<number>`count(${learners.districtReleasedAt})::int`,
    })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, user.tenantId),
        or(eq(learners.parentId, user.id), inArray(learners.id, seatLearnerIds)),
      ),
    );
  const total = Number(row?.total ?? 0);
  return total > 0 && Number(row?.released ?? 0) === total;
}

// ---------------------------------------------------------------------------
// Round 2 / suspension enforcement: the ONE tenant-session decision.
//
// Every identity-svc door that mints or renews a session asks this function
// and answers the same way: password login (with and without MFA), the MFA
// final mint, refresh, learner PIN (public and internal), Google, SAML and
// OIDC SSO, the OIDC provider token grants, the Clerk exchange and Clerk
// invite acceptance, invite acceptance, join-organization, workspace switch,
// impersonation, the LMS launch JIT link and step-up context. See
// docs/redesign/round2/r2-suspension-enforcement.md.
// ---------------------------------------------------------------------------

/** The typed refusal code every door sends with 403. */
export const TENANT_SUSPENDED = "tenant_suspended" as const;

export interface TenantSessionSubject {
  /** The account. Null for an account that does not exist yet (JIT, invite). */
  id: string | null | undefined;
  role: string | null | undefined;
  /** The account's HOME tenant. */
  tenantId: string | null | undefined;
}

export type TenantSessionDecision =
  | { allowed: true; basis: "no_tenant" | "platform_staff" | "active" | "released_family" }
  | {
      allowed: false;
      status: 403;
      code: typeof TENANT_SUSPENDED;
      /** The stored status, or "missing" for a vanished row. For logs and audit only. */
      tenantStatus: string;
    };

/**
 * May a session for `subject` be minted or renewed in `actingTenantId`
 * (default: the subject's home tenant)?
 *
 *   - no acting tenant → allowed;
 *   - platform staff acting in their own home tenant → allowed. Platform
 *     staff are not tenant members. Acting in a CUSTOMER tenant (a
 *     workspace switch) is gated like anyone else;
 *   - acting tenant active (or a legacy NULL status) → allowed;
 *   - acting tenant `suspended`, acting in the subject's home tenant, and
 *     `releasedFamilyExemption` holds → allowed ("released_family");
 *   - anything else (suspended, any other non-active status, a vanished
 *     tenant row) → refused, 403 `tenant_suspended`.
 *
 * `lock: true` takes FOR UPDATE on the tenant row, for finalization
 * transactions that must serialize against a concurrent suspension.
 */
export async function decideTenantSessionAccess(
  db: any,
  subject: TenantSessionSubject,
  opts: { actingTenantId?: string | null; lock?: boolean } = {},
): Promise<TenantSessionDecision> {
  const homeTenantId = subject.tenantId || null;
  const actingTenantId =
    opts.actingTenantId === undefined ? homeTenantId : opts.actingTenantId || null;
  if (!actingTenantId) return { allowed: true, basis: "no_tenant" };
  const actingInHome = homeTenantId !== null && actingTenantId === homeTenantId;
  if (actingInHome && isPlatformRole(String(subject.role ?? ""))) {
    return { allowed: true, basis: "platform_staff" };
  }

  const tenantQuery = db
    .select({ status: tenants.status })
    .from(tenants)
    .where(eq(tenants.id, actingTenantId))
    .limit(1);
  const [t] = await (opts.lock ? tenantQuery.for("update") : tenantQuery);
  if (t && (!t.status || t.status === "active")) return { allowed: true, basis: "active" };

  if (
    t?.status === "suspended" &&
    actingInHome &&
    subject.id &&
    (await releasedFamilyExemption(db, { id: subject.id, role: subject.role, tenantId: homeTenantId }))
  ) {
    return { allowed: true, basis: "released_family" };
  }
  return {
    allowed: false,
    status: 403,
    code: TENANT_SUSPENDED,
    tenantStatus: t ? String(t.status) : "missing",
  };
}

/** The refusal body, identical on every door. The Clerk doors add their `ref`. */
export function tenantSessionRefusalBody(): { error: typeof TENANT_SUSPENDED } {
  return { error: TENANT_SUSPENDED };
}
