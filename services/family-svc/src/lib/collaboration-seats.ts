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
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  learnerAccessGrants,
  accessInvitations,
  adultJourneyInvitations,
  adultJourneyMemberships,
  verifiedParentMemberships,
  enterpriseContracts,
  withTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import { isMembershipEffective } from "./adult-journey-term.js";
import {
  resolveLearnerCollaborationEntitlement,
  normalizeRelationshipSource,
  isFamilyManagedSource,
  seatBucketFor,
  isPlanId,
  normalizeStoredPlan,
  PLAN_CATALOG_VERSION,
  resolveAcquisitionOfferVersion,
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
  /**
   * The version stamped on the learner's purchase. For a paid plan this is
   * the offer whose seat caps apply: a family keeps the caps it bought.
   */
  planVersion: string;
  /**
   * The consumer offer on sale (`AIVO_CONSUMER_OFFER_VERSION`). It governs a
   * Free learner, who made no purchase, and upgrade recommendations.
   */
  acquisitionVersion: string;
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
 * Resolve a learner's effective plan + (when Enterprise/Sponsored) provisioned
 * collaboration limits. Resolves from `learner_plan_assignments` first, then
 * falls back to an active `enterprise_seat_assignments` + valid
 * `enterprise_contracts` row (J1.2), and floors expired sponsorships to Free
 * (J1.5).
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

  const acquisitionVersion = resolveAcquisitionOfferVersion(process.env);
  const now = new Date();

  if (a) {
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
        if (c && !enterpriseContractCurrentlyValid(c, now)) {
          // J1.5: Expired sponsorship floors to Free (2 parents, data stays with family).
          const cStatus = String(c.status ?? "").toLowerCase();
          if (cStatus !== "suspended") {
            return {
              planId: "free",
              planVersion: PLAN_CATALOG_VERSION,
              acquisitionVersion,
              sponsorshipType: "free",
              subscriptionActive: true,
              enterpriseContractId: null,
              enterpriseLimits: null,
            };
          }
        }
        enterpriseLimits = enterpriseContractCurrentlyValid(c, now)
          ? toEnterpriseCollaborationLimits(c)
          : null;
      }
    }

    return {
      planId,
      planVersion: a.planVersion ?? PLAN_CATALOG_VERSION,
      acquisitionVersion,
      sponsorshipType,
      subscriptionActive,
      enterpriseContractId: a.enterpriseContractId ?? null,
      enterpriseLimits,
    };
  }

  // J1.2: Check active per-learner enterprise seat assignment so learners 1..N
  // covered by a district or sponsor contract get their contract collaboration caps.
  try {
    const { enterpriseSeatAssignments, seatPools } = await import("@aivo/db");
    const [seat] = await tx
      .select()
      .from(enterpriseSeatAssignments)
      .where(
        and(
          eq(enterpriseSeatAssignments.learnerId, learnerId),
          eq(enterpriseSeatAssignments.status, "active"),
        ),
      )
      .limit(1);
    if (seat) {
      const [c] = await tx
        .select()
        .from(enterpriseContracts)
        .where(eq(enterpriseContracts.id, seat.contractId))
        .limit(1);
      if (c && enterpriseContractCurrentlyValid(c, now)) {
        let tierPlanId: PlanId = "enterprise";
        try {
          const [pool] = await tx
            .select({ planId: seatPools.planId })
            .from(seatPools)
            .where(eq(seatPools.tenantId, c.tenantId))
            .limit(1);
          if (pool?.planId) {
            tierPlanId = isPlanId(pool.planId)
              ? pool.planId
              : normalizeStoredPlan(pool.planId).planId;
          }
        } catch {
          tierPlanId = "enterprise";
        }
        return {
          planId: tierPlanId,
          planVersion: PLAN_CATALOG_VERSION,
          acquisitionVersion,
          sponsorshipType: "enterprise",
          subscriptionActive: true,
          enterpriseContractId: c.id,
          enterpriseLimits: toEnterpriseCollaborationLimits(c),
        };
      }
    }
  } catch {
    // Minimal mock tx without enterpriseSeatAssignments falls through to Free.
  }

  return {
    planId: "free",
    planVersion: PLAN_CATALOG_VERSION,
    acquisitionVersion,
    sponsorshipType: "free",
    subscriptionActive: true, // Free needs no subscription.
    enterpriseContractId: null,
    enterpriseLimits: null,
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
  /** The invitee's email: identifies a person before they have a user id. */
  email?: string | null;
  /** When a pending invitation lapses and stops reserving a seat. */
  expiresAt?: Date | null;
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

/**
 * BE-07: adult-journey roles (`adult_journey_memberships.role`) and the
 * invitation flows that create them, folded onto the same seat roles.
 */
const ADULT_JOURNEY_ROLE: Record<string, CollaborationRole> = {
  second: "parent",
  caregiver: "caregiver",
  therapist: "therapist",
  teacher: "teacher",
};
const ADULT_JOURNEY_FLOW_ROLE: Record<string, CollaborationRole> = {
  "parent-second": "parent",
  "parent-caregiver": "caregiver",
  "parent-therapist": "therapist",
  "parent-teacher": "teacher",
};

/** Map an adult-journey flow (`parent-caregiver`, ...) to its seat role. */
export function collaborationRoleForAdultJourneyFlow(flow: string | null | undefined): CollaborationRole | null {
  return ADULT_JOURNEY_FLOW_ROLE[(flow ?? "").trim()] ?? null;
}

/**
 * The adult-journey representation (verified parents, adult-journey team
 * memberships and their pending invitations) as seat rows, so the family
 * workspace and the plan seat calculator count ONE set of records.
 *
 *   - a membership occupies a seat only while its finite term is effective
 *     (BE-04): an ended 30-day grant releases its seat;
 *   - a pending invitation reserves a seat until it lapses (`expires_at`);
 *   - the `source` column ('family' | 'district') is the seat source, so a
 *     district-provided relationship never consumes a family seat.
 *
 * Tolerates a minimal mock transaction without these tables (unit tests):
 * a missing representation contributes no rows.
 */
async function selectAdultJourneyRows(
  tx: TenantTransaction,
  learnerId: string,
  role: CollaborationRole,
  now: Date,
): Promise<SeatRow[]> {
  const rows: SeatRow[] = [];
  try {
    if (role === "parent") {
      const parents = await tx
        .select({
          id: verifiedParentMemberships.id,
          status: verifiedParentMemberships.status,
          source: verifiedParentMemberships.source,
          userId: verifiedParentMemberships.userId,
        })
        .from(verifiedParentMemberships)
        .where(and(eq(verifiedParentMemberships.learnerId, learnerId), eq(verifiedParentMemberships.status, "active")));
      for (const p of parents) {
        rows.push({ id: p.id, status: "ACTIVE", source: p.source, countsTowardPlan: true, userId: p.userId });
      }
    }
    const memberships = await tx
      .select({
        id: adultJourneyMemberships.id,
        status: adultJourneyMemberships.status,
        source: adultJourneyMemberships.source,
        role: adultJourneyMemberships.role,
        userId: adultJourneyMemberships.userId,
        durationId: adultJourneyMemberships.durationId,
        createdAt: adultJourneyMemberships.createdAt,
      })
      .from(adultJourneyMemberships)
      .where(and(eq(adultJourneyMemberships.learnerId, learnerId), eq(adultJourneyMemberships.status, "active")));
    for (const m of memberships) {
      if (ADULT_JOURNEY_ROLE[m.role] !== role) continue;
      if (!isMembershipEffective(m, now)) continue;
      rows.push({ id: m.id, status: "ACTIVE", source: m.source, countsTowardPlan: true, userId: m.userId });
    }
    const invitations = await tx
      .select({
        id: adultJourneyInvitations.id,
        flow: adultJourneyInvitations.flow,
        source: adultJourneyInvitations.source,
        email: adultJourneyInvitations.recipientEmail,
        expiresAt: adultJourneyInvitations.expiresAt,
      })
      .from(adultJourneyInvitations)
      .where(and(eq(adultJourneyInvitations.learnerId, learnerId), eq(adultJourneyInvitations.status, "pending")));
    for (const inv of invitations) {
      if (ADULT_JOURNEY_FLOW_ROLE[inv.flow] !== role) continue;
      rows.push({
        id: inv.id,
        status: "PENDING",
        source: inv.source,
        countsTowardPlan: true,
        email: inv.email,
        expiresAt: inv.expiresAt,
      });
    }
  } catch {
    // Minimal mock tx without the adult-journey tables contributes no rows.
  }
  return rows;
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
          email: learnerParents.parentEmail,
          expiresAt: learnerParents.expiresAt,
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
          email: learnerCaregivers.caregiverEmail,
          expiresAt: learnerCaregivers.expiresAt,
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
          email: learnerTeachers.teacherEmail,
          expiresAt: learnerTeachers.expiresAt,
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
          email: learnerTherapists.therapistEmail,
          expiresAt: learnerTherapists.expiresAt,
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

/** The person a seat row belongs to, for "one person, one seat" counting. */
export interface SeatIdentity {
  userId?: string | null;
  email?: string | null;
}

function normEmail(email: string | null | undefined): string | null {
  const v = (email ?? "").trim().toLowerCase();
  return v === "" ? null : v;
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
 *     the /api/access routes;
 *   - BE-07: the adult-journey workspace (verified_parent_memberships,
 *     effective adult_journey_memberships, pending adult_journey_invitations),
 *     written by /api/family/adult-journeys.
 *
 * Rows are considered when they (a) count toward the plan, (b) have a
 * family-managed source (district/school/enterprise assignments never
 * consume a consumer seat), and (c) are in a seat-consuming canonical
 * status.
 *
 * ONE PERSON, ONE SEAT. A person is identified by user id and by invitee
 * email, across both representations:
 *   - active and suspended occupancy is de-duplicated by person;
 *   - a pending invitation reserves a seat once per invitee. One co-parent
 *     invitation writes a `learner_parents` PENDING row AND an
 *     `access_invitations` PENDING row; counting both made a single invite
 *     hold two seats, so under a two-parent cap the invitee could never be
 *     accepted;
 *   - a pending row for someone who already holds a seat reserves nothing
 *     more (the lingering twin of an invitation accepted through the other
 *     representation).
 *
 * A pending invitation past its `expires_at` no longer reserves a seat: an
 * invitation carries an expiry so that a lapsed one cannot hold a seat open.
 *
 * `excludeId` drops the row currently being acted upon — a legacy row id,
 * a grant id, or an access-invitation id (e.g. the invitation being
 * accepted, so acceptance converts its own reservation rather than needing
 * a second seat). `excludeIdentity` drops EVERY row of the person being
 * acted upon, so accepting converts all of that person's reservations.
 */
export async function countRoleSeats(
  tx: TenantTransaction,
  learnerId: string,
  role: CollaborationRole,
  excludeId?: string | null,
  excludeIdentity?: SeatIdentity | null,
  now: Date = new Date(),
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
      email: accessInvitations.recipientEmail,
      expiresAt: accessInvitations.expiresAt,
    })
    .from(accessInvitations)
    .where(
      and(
        eq(accessInvitations.learnerId, learnerId),
        inArray(accessInvitations.relationship, relationships),
        eq(accessInvitations.status, "PENDING"),
      ),
    );

  const adultJourneyRows = await selectAdultJourneyRows(tx, learnerId, role, now);

  const excludedUser = excludeIdentity?.userId ?? null;
  const excludedEmail = normEmail(excludeIdentity?.email);
  const considered = [...legacyRows, ...grantRows, ...inviteRows, ...adultJourneyRows].filter((r) => {
    if (excludeId && r.id === excludeId) return false;
    if (r.countsTowardPlan === false) return false;
    if (!isFamilyManagedSource(normalizeRelationshipSource(r.source))) return false;
    if (excludedUser && r.userId === excludedUser) return false;
    if (excludedEmail && normEmail(r.email) === excludedEmail) return false;
    return true;
  });

  let activeCount = 0;
  let pendingReservedCount = 0;
  let suspendedCount = 0;
  // A person is "seen" under their user id and under their email.
  const seenActive = new Set<string>();
  const seenSuspended = new Set<string>();
  const seatHolders = new Set<string>();
  const keysOf = (r: SeatRow): string[] => {
    const keys: string[] = [];
    if (r.userId) keys.push(`u:${r.userId}`);
    const email = normEmail(r.email);
    if (email) keys.push(`e:${email}`);
    return keys;
  };

  // Pass 1: people who hold a seat (active or suspended).
  for (const r of considered) {
    const bucket = seatBucketFor(r.status);
    if (bucket !== "active" && bucket !== "suspended") continue;
    const keys = keysOf(r);
    const seen = bucket === "active" ? seenActive : seenSuspended;
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) {
      seen.add(k);
      seatHolders.add(k);
    }
    if (bucket === "active") activeCount += 1;
    else suspendedCount += 1;
  }

  // Pass 2: outstanding invitations, once per invitee.
  const seenPending = new Set<string>();
  for (const r of considered) {
    if (seatBucketFor(r.status) !== "pending") continue;
    if (r.expiresAt && new Date(r.expiresAt).getTime() < now.getTime()) continue; // lapsed
    const keys = keysOf(r);
    if (keys.some((k) => seatHolders.has(k) || seenPending.has(k))) continue;
    for (const k of keys) seenPending.add(k);
    pendingReservedCount += 1;
  }
  return { activeCount, pendingReservedCount, suspendedCount };
}

export interface ResolveEntitlementArgs {
  role: CollaborationRole;
  source?: RelationshipSource;
  action?: CollaborationAction;
  excludeId?: string | null;
  /** See `countRoleSeats`: drop every row of the person being acted upon. */
  excludeIdentity?: SeatIdentity | null;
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
  const counts = await countRoleSeats(
    tx,
    learnerId,
    args.role,
    args.excludeId,
    args.excludeIdentity,
  );
  const entitlement = resolveLearnerCollaborationEntitlement({
    learnerId,
    planId: planCtx.planId,
    // Caps come from the offer the family BOUGHT (the stamp), or from the
    // offer on sale for a Free learner.
    planVersion: planCtx.planVersion,
    acquisitionVersion: planCtx.acquisitionVersion,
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
  /** Exclude every row of this person (the invitee being accepted). */
  excludeIdentity?: SeatIdentity | null;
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
        excludeIdentity: opts.excludeIdentity,
      });
      if (!entitlement.allowed) {
        throw new SeatLimitError(entitlement);
      }
      return fn({ tx, entitlement, planCtx });
    },
    { userId: opts.userId },
  );
}
