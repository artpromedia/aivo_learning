/**
 * F2 — row loading shared by the preview, the party resolver and the
 * executors. Everything a decision needs is read from the REAL rows here;
 * nothing is taken from the request body as authority.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  accessInvitations,
  learnerAccessGrants,
  learnerParents,
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  learnerRecordLinks,
  learners,
  schools,
  tenants,
  users,
  type LearnerContinuityTransition,
  type LearnerRecordLink,
} from "@aivo/db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = any;

export interface LearnerSummary {
  id: string;
  tenantId: string;
  parentId: string;
  userId: string;
  schoolId: string | null;
  curriculumFramework: string | null;
  name: string;
  /** `YYYY-MM-DD` (learners.date_of_birth is a calendar date since migration 0382). */
  dateOfBirth: string | null;
  externalSchool: unknown;
}

export interface TenantSummary {
  id: string;
  type: string;
  /** tenants.status (`active` | `suspended` | …); null when unset. */
  status: string | null;
  /** From tenants.settings.curriculumFramework when the tenant records one; null = unknown. */
  curriculumFramework: string | null;
}

export interface CoParentSeat {
  id: string;
  userId: string | null;
  status: string;
  isPrimary: boolean;
}

export interface TransitionContext {
  learner: LearnerSummary;
  sourceTenant: TenantSummary | null;
  destinationTenant: TenantSummary | null;
  destinationSchool: { id: string; tenantId: string; name: string } | null;
  /** All links of this learner (active + ended), newest first. */
  links: LearnerRecordLink[];
  /** ACCEPTED/ACTIVE learner_parents seats. */
  seats: CoParentSeat[];
  /** PENDING access invitations for this learner (already e-mailed ⇒ irreversible). */
  pendingInvitations: Array<{ id: string; tenantId: string; invitationSource: string }>;
  /** Live grants (PENDING/ACCEPTED/SUSPENDED) for this learner. */
  liveGrants: Array<{
    id: string;
    tenantId: string;
    userId: string;
    relationship: string;
    invitationSource: string;
    status: string;
  }>;
  planAssignment: { id: string; planId: string; sponsorshipType: string; status: string } | null;
}

export async function loadLearnerSummary(db: Db, learnerId: string): Promise<LearnerSummary | null> {
  const [row] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      userId: learners.userId,
      schoolId: learners.schoolId,
      curriculumFramework: learners.curriculumFramework,
      name: learners.name,
      dateOfBirth: learners.dateOfBirth,
      externalSchool: learners.externalSchool,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  return row ?? null;
}

export async function loadTenantSummary(db: Db, tenantId: string | null): Promise<TenantSummary | null> {
  if (!tenantId) return null;
  const [row] = await db
    .select({ id: tenants.id, type: tenants.type, status: tenants.status, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!row) return null;
  const settings = (row.settings && typeof row.settings === "object" ? row.settings : {}) as Record<
    string,
    unknown
  >;
  const fw = settings.curriculumFramework;
  return {
    id: row.id,
    type: String(row.type),
    status: row.status == null ? null : String(row.status),
    curriculumFramework: typeof fw === "string" && fw.trim() ? fw.trim() : null,
  };
}

export async function loadActiveSeats(db: Db, learnerId: string): Promise<CoParentSeat[]> {
  return db
    .select({
      id: learnerParents.id,
      userId: learnerParents.userId,
      status: learnerParents.status,
      isPrimary: learnerParents.isPrimary,
    })
    .from(learnerParents)
    .where(
      and(eq(learnerParents.learnerId, learnerId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"])),
    );
}

export async function loadLinks(db: Db, learnerId: string): Promise<LearnerRecordLink[]> {
  const rows: LearnerRecordLink[] = await db
    .select()
    .from(learnerRecordLinks)
    .where(eq(learnerRecordLinks.learnerId, learnerId));
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function loadTransitionContext(
  db: Db,
  learner: LearnerSummary,
  transition: Pick<LearnerContinuityTransition, "destinationTenantId" | "destinationSchoolId">,
): Promise<TransitionContext> {
  const [sourceTenant, destinationTenant, links, seats, pendingInvitations, liveGrants, plan] =
    await Promise.all([
      loadTenantSummary(db, learner.tenantId),
      loadTenantSummary(db, transition.destinationTenantId ?? null),
      loadLinks(db, learner.id),
      loadActiveSeats(db, learner.id),
      db
        .select({
          id: accessInvitations.id,
          tenantId: accessInvitations.tenantId,
          invitationSource: accessInvitations.invitationSource,
        })
        .from(accessInvitations)
        .where(and(eq(accessInvitations.learnerId, learner.id), eq(accessInvitations.status, "PENDING"))),
      db
        .select({
          id: learnerAccessGrants.id,
          tenantId: learnerAccessGrants.tenantId,
          userId: learnerAccessGrants.userId,
          relationship: learnerAccessGrants.relationship,
          invitationSource: learnerAccessGrants.invitationSource,
          status: learnerAccessGrants.status,
        })
        .from(learnerAccessGrants)
        .where(
          and(
            eq(learnerAccessGrants.learnerId, learner.id),
            inArray(learnerAccessGrants.status, ["PENDING", "ACCEPTED", "SUSPENDED"]),
          ),
        ),
      db
        .select({
          id: learnerPlanAssignments.id,
          planId: learnerPlanAssignments.planId,
          sponsorshipType: learnerPlanAssignments.sponsorshipType,
          status: learnerPlanAssignments.status,
        })
        .from(learnerPlanAssignments)
        .where(
          and(
            eq(learnerPlanAssignments.learnerId, learner.id),
            inArray(learnerPlanAssignments.status, ["active", "trialing", "grace", "past_due"]),
          ),
        )
        .limit(1),
    ]);
  let destinationSchool: TransitionContext["destinationSchool"] = null;
  if (transition.destinationSchoolId) {
    const [s] = await db
      .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name })
      .from(schools)
      .where(eq(schools.id, transition.destinationSchoolId))
      .limit(1);
    destinationSchool = s ?? null;
  }
  return {
    learner,
    sourceTenant,
    destinationTenant,
    destinationSchool,
    links,
    seats,
    pendingInvitations,
    liveGrants,
    planAssignment: plan[0] ?? null,
  };
}

/** Users named as staff for a link, verified against the destination tenant. */
export async function loadStaffUsers(
  db: Db,
  userIds: string[],
): Promise<Array<{ id: string; tenantId: string | null; role: string; deactivatedAt: Date | null }>> {
  if (userIds.length === 0) return [];
  return db
    .select({ id: users.id, tenantId: users.tenantId, role: users.role, deactivatedAt: users.deactivatedAt })
    .from(users)
    .where(inArray(users.id, userIds));
}

/** The live users row for an actor — the server's view of their assignment, not the JWT's. */
export async function loadActorUser(
  db: Db,
  userId: string,
): Promise<{ id: string; tenantId: string | null; role: string; deactivatedAt: Date | null } | null> {
  const [row] = await db
    .select({ id: users.id, tenantId: users.tenantId, role: users.role, deactivatedAt: users.deactivatedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}
