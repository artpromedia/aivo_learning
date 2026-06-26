/**
 * Per-learner care-team seat enforcement.
 *
 * This is the server-side seam that turns the pure
 * `resolveLearnerCollaborationEntitlement` policy (in @aivo/billing-entitlements)
 * into a transactionally-safe gate. Every invitation, acceptance,
 * reassignment, and reactivation path routes through `withSeatReservation`,
 * which:
 *
 *   1. opens the caller's tenant transaction,
 *   2. takes a Postgres advisory lock keyed by (learner, role) so two
 *      simultaneous invites can never both observe an empty seat,
 *   3. recomputes the authoritative seat counts under the lock,
 *   4. resolves the entitlement, and
 *   5. runs the mutation in the SAME transaction — so the seat reservation
 *      and the relationship row commit together or not at all.
 *
 * Counting is authoritative across the canonical relationship tables
 * (learner_parents + the role-specific invite tables), partitioned by source
 * and canonical status, so the four apps can never disagree on "how many
 * seats are used".
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  learners,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  learnerPlanAssignments,
  enterpriseContracts,
  withTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import {
  resolveLearnerCollaborationEntitlement,
  normalizeRelationshipSource,
  isFamilyManagedSource,
  seatBucketFor,
  isPlanId,
  normalizeStoredPlan,
  PLAN_CATALOG_VERSION,
  type CollaborationRole,
  type RelationshipSource,
  type CollaborationAction,
  type CollaborationEntitlementResult,
  type EnterpriseCollaborationLimits,
  type PlanId,
  type SponsorshipType,
} from "@aivo/billing-entitlements";

type Db = ReturnType<typeof import("@aivo/db").createDb>;

/** Subscription assignment statuses that keep a learner entitled. */
const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"] as const;

export interface LearnerPlanContext {
  planId: PlanId;
  planVersion: string;
  sponsorshipType: SponsorshipType;
  subscriptionActive: boolean;
  enterpriseContractId: string | null;
  enterpriseLimits: EnterpriseCollaborationLimits | null;
}

/** Thrown when a seat reservation is denied; carries the entitlement result. */
export class SeatLimitError extends Error {
  constructor(public readonly entitlement: CollaborationEntitlementResult) {
    super(`relationship limit reached: ${entitlement.role} (${entitlement.denialReason})`);
    this.name = "SeatLimitError";
  }
}

/**
 * Map a provisioned enterprise contract row to the collaboration limits, or
 * `null` when limits have not been explicitly provisioned. Returning `null`
 * makes the resolver fail safe (deny) — Enterprise is never silently
 * unlimited.
 */
export function toEnterpriseCollaborationLimits(
  c:
    | {
        collaborationLimitsProvisioned: boolean | null;
        parentsPerLearner: number | null;
        caregiversPerLearner: number | null;
        parentInvitedTherapistsPerLearner: number | null;
        parentInvitedTeachersPerLearner: number | null;
        districtAssignedTeachers: number | null;
        districtAssignedTherapists: number | null;
        allowParentInvitations: boolean | null;
        allowCaregiverInvitations: boolean | null;
        allowTeacherInvitations: boolean | null;
        allowTherapistInvitations: boolean | null;
      }
    | null
    | undefined,
): EnterpriseCollaborationLimits | null {
  if (!c || c.collaborationLimitsProvisioned !== true) return null;
  return {
    parentsPerLearner: c.parentsPerLearner,
    caregiversPerLearner: c.caregiversPerLearner,
    parentInvitedTherapistsPerLearner: c.parentInvitedTherapistsPerLearner,
    parentInvitedTeachersPerLearner: c.parentInvitedTeachersPerLearner,
    districtAssignedTeachers: c.districtAssignedTeachers,
    districtAssignedTherapists: c.districtAssignedTherapists,
    allowParentInvitations: c.allowParentInvitations ?? false,
    allowCaregiverInvitations: c.allowCaregiverInvitations ?? false,
    allowTeacherInvitations: c.allowTeacherInvitations ?? false,
    allowTherapistInvitations: c.allowTherapistInvitations ?? false,
  };
}

/**
 * Resolve a learner's effective plan + (when Enterprise) provisioned
 * collaboration limits. A learner with no active assignment row is on Free.
 */
export async function resolveLearnerPlanContext(
  tx: TenantTransaction,
  learnerId: string,
): Promise<LearnerPlanContext> {
  const [a] = await tx
    .select()
    .from(learnerPlanAssignments)
    .where(
      and(
        eq(learnerPlanAssignments.learnerId, learnerId),
        inArray(learnerPlanAssignments.status, [...ACTIVE_ASSIGNMENT_STATUSES]),
      ),
    )
    .limit(1);

  if (!a) {
    return {
      planId: "free",
      planVersion: PLAN_CATALOG_VERSION,
      sponsorshipType: "free",
      subscriptionActive: true, // Free needs no subscription.
      enterpriseContractId: null,
      enterpriseLimits: null,
    };
  }

  const planId: PlanId = isPlanId(a.planId) ? a.planId : normalizeStoredPlan(a.planId).planId;
  const sponsorshipType = (a.sponsorshipType as SponsorshipType) ?? "consumer";
  const subscriptionActive = (ACTIVE_ASSIGNMENT_STATUSES as readonly string[]).includes(a.status);

  let enterpriseLimits: EnterpriseCollaborationLimits | null = null;
  if (planId === "enterprise" || sponsorshipType === "enterprise") {
    if (a.enterpriseContractId) {
      const [c] = await tx
        .select()
        .from(enterpriseContracts)
        .where(eq(enterpriseContracts.id, a.enterpriseContractId))
        .limit(1);
      enterpriseLimits = toEnterpriseCollaborationLimits(c);
    }
  }

  return {
    planId,
    planVersion: a.planVersion ?? PLAN_CATALOG_VERSION,
    sponsorshipType,
    subscriptionActive,
    enterpriseContractId: a.enterpriseContractId ?? null,
    enterpriseLimits,
  };
}

/**
 * Materialize the explicit primary-parent seat from `learners.parent_id` if it
 * does not already exist. Idempotent (guarded by the partial unique index +
 * onConflictDoNothing). This is how the primary parent ALWAYS counts toward
 * the parent limit without relying solely on the `learners.parent_id` column —
 * for both backfilled and newly-created learners.
 */
export async function ensurePrimaryParentSeat(
  tx: TenantTransaction,
  learnerId: string,
): Promise<void> {
  const [existing] = await tx
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.isPrimary, true)))
    .limit(1);
  if (existing) return;
  const [l] = await tx
    .select({ tenantId: learners.tenantId, parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!l || !l.parentId) return;
  await tx
    .insert(learnerParents)
    .values({
      tenantId: l.tenantId,
      learnerId,
      userId: l.parentId,
      isPrimary: true,
      source: "primary_parent",
      status: "ACTIVE",
      countsTowardPlan: true,
    } as any)
    .onConflictDoNothing();
}

interface SeatRow {
  id: string;
  status: string;
  source: string | null;
  countsTowardPlan: boolean | null;
}

/** Select the seat-relevant columns for a (learner, role). */
async function selectRoleRows(
  tx: TenantTransaction,
  learnerId: string,
  role: CollaborationRole,
): Promise<SeatRow[]> {
  switch (role) {
    case "parent":
      return tx
        .select({
          id: learnerParents.id,
          status: learnerParents.status,
          source: learnerParents.source,
          countsTowardPlan: learnerParents.countsTowardPlan,
        })
        .from(learnerParents)
        .where(eq(learnerParents.learnerId, learnerId));
    case "caregiver":
      return tx
        .select({
          id: learnerCaregivers.id,
          status: learnerCaregivers.status,
          source: learnerCaregivers.source,
          countsTowardPlan: learnerCaregivers.countsTowardPlan,
        })
        .from(learnerCaregivers)
        .where(eq(learnerCaregivers.learnerId, learnerId));
    case "teacher":
      return tx
        .select({
          id: learnerTeachers.id,
          status: learnerTeachers.status,
          source: learnerTeachers.source,
          countsTowardPlan: learnerTeachers.countsTowardPlan,
        })
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learnerId));
    case "therapist":
      return tx
        .select({
          id: learnerTherapists.id,
          status: learnerTherapists.status,
          source: learnerTherapists.source,
          countsTowardPlan: learnerTherapists.countsTowardPlan,
        })
        .from(learnerTherapists)
        .where(eq(learnerTherapists.learnerId, learnerId));
  }
}

export interface SeatCounts {
  activeCount: number;
  pendingReservedCount: number;
  suspendedCount: number;
}

/**
 * Authoritative family-managed seat occupancy for a (learner, role).
 *
 * Only counts rows that (a) count toward the plan, (b) have a family-managed
 * source (district/school/enterprise assignments never consume a consumer
 * seat), and (c) are in a seat-consuming canonical status. `excludeId` drops
 * the row currently being acted upon (e.g. the one being reactivated).
 */
export async function countRoleSeats(
  tx: TenantTransaction,
  learnerId: string,
  role: CollaborationRole,
  excludeId?: string | null,
): Promise<SeatCounts> {
  const rows = await selectRoleRows(tx, learnerId, role);
  let activeCount = 0;
  let pendingReservedCount = 0;
  let suspendedCount = 0;
  for (const r of rows) {
    if (excludeId && r.id === excludeId) continue;
    if (r.countsTowardPlan === false) continue;
    if (!isFamilyManagedSource(normalizeRelationshipSource(r.source))) continue;
    switch (seatBucketFor(r.status)) {
      case "active":
        activeCount += 1;
        break;
      case "pending":
        pendingReservedCount += 1;
        break;
      case "suspended":
        suspendedCount += 1;
        break;
      default:
        break; // released — no seat
    }
  }
  return { activeCount, pendingReservedCount, suspendedCount };
}

export interface ResolveEntitlementArgs {
  role: CollaborationRole;
  source?: RelationshipSource;
  action?: CollaborationAction;
  excludeId?: string | null;
}

/**
 * Resolve the entitlement for a (learner, role) using the live plan context
 * and live seat counts. Pure read — used by the GET entitlements endpoint and
 * inside `withSeatReservation`.
 */
export async function resolveEntitlementForLearner(
  tx: TenantTransaction,
  learnerId: string,
  args: ResolveEntitlementArgs,
): Promise<{ entitlement: CollaborationEntitlementResult; planCtx: LearnerPlanContext }> {
  // The primary parent always occupies the first parent seat — materialize it
  // before counting so it is never silently uncounted.
  await ensurePrimaryParentSeat(tx, learnerId);
  const planCtx = await resolveLearnerPlanContext(tx, learnerId);
  const counts = await countRoleSeats(tx, learnerId, args.role, args.excludeId);
  const entitlement = resolveLearnerCollaborationEntitlement({
    learnerId,
    planId: planCtx.planId,
    planVersion: planCtx.planVersion,
    sponsorshipType: planCtx.sponsorshipType,
    role: args.role,
    source: args.source ?? "family_invitation",
    requestedAction: args.action ?? "invite",
    activeCount: counts.activeCount,
    pendingReservedCount: counts.pendingReservedCount,
    suspendedCount: counts.suspendedCount,
    subscriptionActive: planCtx.subscriptionActive,
    enterpriseLimits: planCtx.enterpriseLimits,
  });
  return { entitlement, planCtx };
}

export interface SeatReservationContext {
  tx: TenantTransaction;
  entitlement: CollaborationEntitlementResult;
  planCtx: LearnerPlanContext;
}

export interface SeatReservationOptions {
  source?: RelationshipSource;
  action?: CollaborationAction;
  /** Sets app.user_id for the RLS collaboration-read policy. */
  userId?: string;
  /** Exclude this relationship id from the occupancy count (reactivation). */
  excludeId?: string | null;
}

/**
 * Run `fn` under an advisory lock + entitlement check, all in ONE tenant
 * transaction. Throws {@link SeatLimitError} (rolling back) when the seat is
 * unavailable, so the mutation never commits past the limit. Concurrent calls
 * for the same (learner, role) serialize on the advisory lock and each sees
 * the other's committed reservation.
 */
export async function withSeatReservation<T>(
  db: Db,
  tenantId: string,
  learnerId: string,
  role: CollaborationRole,
  fn: (ctx: SeatReservationContext) => Promise<T>,
  opts: SeatReservationOptions = {},
): Promise<T> {
  return withTenantContext(
    db,
    tenantId,
    async (tx) => {
      // Serialize concurrent seat operations for this (learner, role). The
      // lock is transaction-scoped: released automatically on commit/rollback.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${learnerId}), hashtext(${role}))`,
      );
      const { entitlement, planCtx } = await resolveEntitlementForLearner(tx, learnerId, {
        role,
        source: opts.source,
        action: opts.action,
        excludeId: opts.excludeId,
      });
      if (!entitlement.allowed) {
        throw new SeatLimitError(entitlement);
      }
      return fn({ tx, entitlement, planCtx });
    },
    { userId: opts.userId },
  );
}
