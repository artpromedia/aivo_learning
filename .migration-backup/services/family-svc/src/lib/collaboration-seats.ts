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
  learnerAccessGrants,
  accessInvitations,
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
 * Whether an enterprise contract row is CURRENTLY valid for collaboration
 * purposes (RT-07): active (or pilot, or in its configured grace window) and
 * inside its start/end dates. A suspended, expired, not-yet-started, or
 * past-grace contract must not keep admitting relationships while
 * reconciliation catches up — limits read through an invalid contract fail
 * closed exactly like unprovisioned ones.
 */
export function enterpriseContractCurrentlyValid(
  c:
    | {
        status: string | null;
        startsAt: Date | null;
        endsAt: Date | null;
        graceEndsAt: Date | null;
      }
    | null
    | undefined,
  now: Date = new Date(),
): boolean {
  if (!c) return false;
  const status = (c.status ?? "").toLowerCase();
  if (status === "suspended" || status === "expired") return false;
  if (c.startsAt && c.startsAt > now) return false;
  if (c.endsAt && c.endsAt <= now) {
    // Past the end date: only the explicit grace window keeps it valid.
    return !!c.graceEndsAt && c.graceEndsAt > now;
  }
  if (status === "grace") {
    return c.graceEndsAt ? c.graceEndsAt > now : true;
  }
  return true;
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
      // RT-07: limits are honored only while the contract itself is valid
      // (status + start/end/grace dates) — never through a suspended or
      // expired contract.
      enterpriseLimits = enterpriseContractCurrentlyValid(c)
        ? toEnterpriseCollaborationLimits(c)
        : null;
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
  /** The relationship holder, for cross-representation de-duplication. */
  userId?: string | null;
}

/**
 * Map an access-grant/invitation `relationship` discriminator to the seat
 * role it occupies. The canonical `/api/access` surface (RT-05) writes
 * `access_invitations` + `learner_access_grants` with these values; seat
 * counting folds them into the same per-role buckets as the legacy tables.
 */
export function collaborationRoleForRelationship(
  relationship: string | null | undefined,
): CollaborationRole | null {
  switch ((relationship ?? "").trim().toLowerCase()) {
    case "guardian":
    case "co_parent":
      return "parent";
    case "caregiver":
      return "caregiver";
    case "parent_invited_therapist":
    case "district_therapist":
      return "therapist";
    case "parent_invited_teacher":
    case "district_teacher":
      return "teacher";
    default:
      return null;
  }
}

/** The relationship discriminators that occupy a given role's seats. */
function relationshipsForRole(role: CollaborationRole): string[] {
  switch (role) {
    case "parent":
      return ["guardian", "co_parent"];
    case "caregiver":
      return ["caregiver"];
    case "therapist":
      return ["parent_invited_therapist", "district_therapist"];
    case "teacher":
      return ["parent_invited_teacher", "district_teacher"];
  }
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
          userId: learnerParents.userId,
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
          userId: learnerCaregivers.caregiverUserId,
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
          userId: learnerTeachers.teacherUserId,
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
          userId: learnerTherapists.therapistUserId,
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
 * Counts across BOTH relationship representations (RT-05):
 *   - the legacy role tables (learner_parents / learner_caregivers /
 *     learner_teachers / learner_therapists), written by the collaboration
 *     and learner-team routes;
 *   - the canonical access-grant surface (access_invitations PENDING rows
 *     reserve a seat; learner_access_grants rows occupy one), written by
 *     the /api/access routes.
 *
 * Rows are considered when they (a) count toward the plan, (b) have a
 * family-managed source (district/school/enterprise assignments never
 * consume a consumer seat), and (c) are in a seat-consuming canonical
 * status. Active/suspended occupancy is de-duplicated BY USER across the two
 * representations (a grant transition is mirrored onto matching legacy rows
 * in the same transaction, so one person never counts twice). Pending
 * reservations are counted per outstanding invitation.
 *
 * `excludeId` drops the row currently being acted upon — a legacy row id,
 * a grant id, or an access-invitation id (e.g. the invitation being
 * accepted, so acceptance converts its own reservation rather than needing
 * a second seat).
 */
export async function countRoleSeats(
  tx: TenantTransaction,
  learnerId: string,
  role: CollaborationRole,
  excludeId?: string | null,
): Promise<SeatCounts> {
  const legacyRows = await selectRoleRows(tx, learnerId, role);
  const relationships = relationshipsForRole(role);

  const grantRows: SeatRow[] = await tx
    .select({
      id: learnerAccessGrants.id,
      status: learnerAccessGrants.status,
      source: learnerAccessGrants.invitationSource,
      countsTowardPlan: sql<boolean>`true`,
      userId: learnerAccessGrants.userId,
    })
    .from(learnerAccessGrants)
    .where(
      and(
        eq(learnerAccessGrants.learnerId, learnerId),
        inArray(learnerAccessGrants.relationship, relationships),
      ),
    );

  const inviteRows: SeatRow[] = await tx
    .select({
      id: accessInvitations.id,
      status: accessInvitations.status,
      source: accessInvitations.invitationSource,
      countsTowardPlan: sql<boolean>`true`,
      userId: accessInvitations.recipientUserId,
    })
    .from(accessInvitations)
    .where(
      and(
        eq(accessInvitations.learnerId, learnerId),
        inArray(accessInvitations.relationship, relationships),
        eq(accessInvitations.status, "PENDING"),
      ),
    );

  let activeCount = 0;
  let pendingReservedCount = 0;
  let suspendedCount = 0;
  const seenActiveUsers = new Set<string>();
  const seenSuspendedUsers = new Set<string>();

  for (const r of [...legacyRows, ...grantRows, ...inviteRows]) {
    if (excludeId && r.id === excludeId) continue;
    if (r.countsTowardPlan === false) continue;
    if (!isFamilyManagedSource(normalizeRelationshipSource(r.source))) continue;
    switch (seatBucketFor(r.status)) {
      case "active":
        if (r.userId) {
          if (seenActiveUsers.has(r.userId)) break;
          seenActiveUsers.add(r.userId);
        }
        activeCount += 1;
        break;
      case "pending":
        pendingReservedCount += 1;
        break;
      case "suspended":
        if (r.userId) {
          if (seenSuspendedUsers.has(r.userId)) break;
          seenSuspendedUsers.add(r.userId);
        }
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
