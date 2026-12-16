/**
 * Learner read-scope guard, shared by every learner-record service (IEP, progress, …).
 * Admins are tenant-scoped; parents use guardianIds, caregivers also use
 * accepted family-svc grants; teachers/therapists are scoped to their assigned caseload; a
 * learner is scoped to their own record — no cross-relationship leakage (F-15).
 * Centralized so the rule is enforced identically everywhere and audited at the call site.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { learners, learnerTeachers, iepServices, iepProfiles, spedTeamMemberships } from "../db/schema";
import { type Actor, isReadScopedRole, isAdmin } from "./rbac";
import type { TeacherScopeSyncOutcome } from "../services/family/teacher-scope-sync";

const FAMILY_TEAM_ROLES = new Set(["parent", "guardian", "student", "learner"]);

function isActiveUnexpiredStaffMembership(
  row: { role?: string | null; expiresAt?: Date | string | null },
  nowMs: number,
): boolean {
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= nowMs) return false;
  if (row.role && FAMILY_TEAM_ROLES.has(row.role.toLowerCase())) return false;
  return true;
}

function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string }; message?: string };
  const code = e.code ?? e.cause?.code;
  if (code === "42P01") return true;
  return typeof e.message === "string" && e.message.includes("does not exist");
}

async function queryActiveStaffTeamMemberships(
  db: Db,
  tenantId: string,
  personId: string,
  learnerId?: string,
): Promise<Array<{ learnerId: string; role: string; expiresAt: Date | string | null }>> {
  try {
    const conds = [
      eq(spedTeamMemberships.tenantId, tenantId),
      eq(spedTeamMemberships.personId, personId),
      eq(spedTeamMemberships.state, "active"),
    ];
    if (learnerId) conds.push(eq(spedTeamMemberships.learnerId, learnerId));
    return await db
      .select({
        learnerId: spedTeamMemberships.learnerId,
        role: spedTeamMemberships.role,
        expiresAt: spedTeamMemberships.expiresAt,
      })
      .from(spedTeamMemberships)
      .where(and(...conds));
  } catch (err) {
    // Self-contained web PGlite schema may not include @aivo/db's sped_team_memberships.
    if (isMissingRelationError(err)) return [];
    throw err;
  }
}

/**
 * Revalidate this teacher's mirrored links against the canonical family-svc
 * roster BEFORE a local link is trusted (`skipped` when family-svc is
 * unconfigured or within the sync TTL; `failed` when the authority could not
 * be consulted — the caller then denies, C01 fail-closed rule). Dynamic import
 * keeps the network/session machinery out of the module graph for the
 * self-contained topology and unit tests.
 */
async function syncTeacherLinks(db: Db, actor: Actor): Promise<TeacherScopeSyncOutcome> {
  if (actor.role !== "teacher" && actor.role !== "paraprofessional") return "skipped";
  const { revalidateTeacherLinks } = await import("../services/family/teacher-scope-sync");
  return revalidateTeacherLinks(db, actor);
}

async function syncGuardianLearners(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  if (!isReadScopedRole(actor.role)) return false;
  const { syncGuardianLearnersFromFamilySvc } = await import("../services/family/guardian-scope-sync");
  return syncGuardianLearnersFromFamilySvc(db, actor, learnerId);
}

/**
 * Learner read-scope guard.
 *
 * Tenancy is necessary but NOT sufficient: a same-tenant actor may only read a
 * learner they have a relationship with. The rules, by role:
 *  - parent (read-scoped): only learners whose `guardianIds` include them.
 *  - caregiver: learners in `guardianIds` plus accepted family-svc grants.
 *  - learner: only their own record (`actor.id === learnerId`).
 *  - teacher: only learners on their ACCEPTED `learner_teachers` caseload —
 *    revalidated against family-svc's canonical roster before every read in
 *    the microservices topology (revocations propagate; lookup failure denies).
 *  - therapist: only learners on their IEP-service caseload (a service line whose
 *    `providerId` is this therapist), i.e. their assigned learners.
 *  - admin roles (platform/district/school/sped_lead): tenant-scoped by design —
 *    their surfaces are administrative and cover the whole tenant.
 */
export async function assertCanReadLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const findLearner = () =>
    db
      .select()
      .from(learners)
      .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  let [learner] = await findLearner();
  if (actor.role === "teacher" || actor.role === "paraprofessional") {
    // Microservices topology: family-svc is the authority on the teacher
    // relationship. Revalidate the mirror BEFORE trusting any local link — a
    // revoke in family-svc must reach this read even when an earlier visit
    // left an ACCEPTED local row (C01) — and fail closed when the authority
    // could not be consulted. The learner (and this teacher's link) may also
    // live only in family-svc so far: after a real sync, retry the lookup.
    const outcome = await syncTeacherLinks(db, actor);
    if (outcome === "failed") return false;
    if (!learner && outcome === "synced") [learner] = await findLearner();
  }
  if (isReadScopedRole(actor.role)) {
    const guarded = (learner?.guardianIds ?? []).includes(actor.id);
    if (actor.role === "caregiver") {
      if (guarded) return true;
      const { caregiverHasAcceptedGrant } = await import("../services/family/caregiver-scope-sync");
      return caregiverHasAcceptedGrant(db, actor, learnerId);
    }

    // Same topology gap for guardians: a legacy-era learner (or a parent whose
    // sessions never ran the invite-handoff mirror — the Clerk exchange path
    // runs none) may exist only in family-svc; a guardian miss consults the
    // canonical family roster once, mirrors, and retries. The sync is told
    // which learner missed, so an earlier miss on another learner cannot
    // suppress the refresh a just-accepted guardian needs.
    if (!guarded && (await syncGuardianLearners(db, actor, learnerId))) {
      [learner] = await findLearner();
      return (learner?.guardianIds ?? []).includes(actor.id);
    }
    return guarded;
  }
  if (!learner) return false;

  switch (actor.role) {
    case "learner":
      // A learner sees only their own record (session userId === learnerId).
      return actor.id === learnerId;
    case "teacher":
    case "paraprofessional": {
      // The mirror was revalidated above; the local ACCEPTED link is now the
      // canonical answer (or the authoritative local one, self-contained).
      const [link] = await db
        .select({ id: learnerTeachers.id })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.teacherId, actor.id),
            eq(learnerTeachers.learnerId, learnerId),
            eq(learnerTeachers.status, "ACCEPTED"),
          ),
        );
      return Boolean(link);
    }
    case "therapist":
    case "case_manager":
    case "counselor": {
      // Match iep-svc's `resolveIepLearnerAccess`: active, unexpired
      // `sped_team_memberships` row (case_manager / team_member) PLUS
      // `iep_services.providerId` for providers delivering a service line.
      const nowMs = Date.now();
      const teamRows = await queryActiveStaffTeamMemberships(db, actor.tenantId, actor.id, learnerId);
      if (teamRows.some((r) => isActiveUnexpiredStaffMembership(r, nowMs))) {
        return true;
      }
      const [link] = await db
        .select({ id: iepServices.id })
        .from(iepServices)
        .innerJoin(iepProfiles, eq(iepServices.profileId, iepProfiles.id))
        .where(
          and(
            eq(iepServices.tenantId, actor.tenantId),
            eq(iepServices.providerId, actor.id),
            eq(iepProfiles.learnerId, learnerId),
          ),
        );
      return Boolean(link);
    }
    default:
      // Admin roles are tenant-scoped; fail closed for any other role.
      return isAdmin(actor.role);
  }
}

/**
 * Teacher → learner access for teacher-INITIATED flows (roster, invite-parent, enroll).
 * True only when the signed-in teacher has an ACCEPTED `learner_teachers` link to the
 * learner — either district enrollment or a parent invite (Track 1 / 2, see
 * `learner_teachers.source`). Links are stored under the learner's tenant, so
 * this relationship check is tenant-independent; learner reads still require
 * an actor scoped to the learner's tenant.
 *
 * As of F-15 this shares the same relationship rule that `assertCanReadLearner`
 * now applies to teachers (ACCEPTED `learner_teachers` link). It remains a
 * distinct, teacher-only entry point for teacher-INITIATED flows (roster,
 * invite-parent, enroll) that never want to fall through to the admin/guardian
 * branches of `assertCanReadLearner`.
 */
/**
 * The set of learner IDs this actor may READ, applying the same per-role rules
 * as `assertCanReadLearner` but as a bulk query for list surfaces. Returns
 * `null` for admin roles (tenant-scoped — "all learners in tenant", no need to
 * enumerate). Non-admins get exactly their relationship-scoped learner IDs, so
 * a teacher/therapist can never enumerate the whole tenant roster (would
 * otherwise leak every learner id + IEP-status flag off-caseload).
 *
 * `includeUnmirroredGrants` (caregiver only): also return an accepted grant's
 * learner that has no local `learners` row yet. Without it a grant counts only
 * for a learner known locally in the actor's tenant, because the grant list is
 * not tenant-scoped. Pass it ONLY when every row the set filters is already
 * scoped to `actor.tenantId` (the recommendation inbox, O37): there it is
 * the per-row rule `assertCanReadLearner` applies (`caregiverHasAcceptedGrant`
 * needs no local row), so the bulk read shows what the per-row read did.
 */
export async function readableLearnerIds(
  db: Db,
  actor: Actor,
  opts: { includeUnmirroredGrants?: boolean } = {},
): Promise<Set<string> | null> {
  if (isAdmin(actor.role)) return null; // tenant-wide by design
  if (actor.role === "caregiver") {
    let acceptedIds: string[] = [];
    try {
      const { acceptedCaregiverLearnerIds } = await import("../services/family/caregiver-scope-sync");
      acceptedIds = await acceptedCaregiverLearnerIds(db, actor);
    } catch {
      // Retain only local guardianIds when family-svc cannot be consulted.
    }

    const rows = await db
      .select({ id: learners.id, guardianIds: learners.guardianIds })
      .from(learners)
      .where(eq(learners.tenantId, actor.tenantId));
    const tenantLearnerIds = new Set(rows.map((row) => row.id));
    const readableIds = new Set(
      rows.filter((row) => (row.guardianIds ?? []).includes(actor.id)).map((row) => row.id),
    );
    for (const learnerId of acceptedIds) {
      if (opts.includeUnmirroredGrants || tenantLearnerIds.has(learnerId)) readableIds.add(learnerId);
    }
    return readableIds;
  }
  if (isReadScopedRole(actor.role)) {
    // parent: learners whose guardianIds include the actor.
    const rows = await db
      .select({ id: learners.id, guardianIds: learners.guardianIds })
      .from(learners)
      .where(eq(learners.tenantId, actor.tenantId));
    return new Set(rows.filter((r) => (r.guardianIds ?? []).includes(actor.id)).map((r) => r.id));
  }
  switch (actor.role) {
    case "learner":
      return new Set([actor.id]);
    case "teacher":
    case "paraprofessional": {
      // Keep the local mirror fresh for list surfaces too (TTL-limited no-op
      // when family-svc is unconfigured or recently synced); an unreachable
      // authority closes the list (C01 fail-closed rule).
      if ((await syncTeacherLinks(db, actor)) === "failed") return new Set();
      const rows = await db
        .select({ learnerId: learnerTeachers.learnerId })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.teacherId, actor.id),
            eq(learnerTeachers.status, "ACCEPTED"),
          ),
        );
      return new Set(rows.map((r) => r.learnerId));
    }
    case "therapist":
    case "case_manager":
    case "counselor": {
      const nowMs = Date.now();
      const teamRows = await queryActiveStaffTeamMemberships(db, actor.tenantId, actor.id);
      const serviceRows = await db
        .select({ learnerId: iepProfiles.learnerId })
        .from(iepServices)
        .innerJoin(iepProfiles, eq(iepServices.profileId, iepProfiles.id))
        .where(and(eq(iepServices.tenantId, actor.tenantId), eq(iepServices.providerId, actor.id)));
      const ids = new Set<string>();
      for (const r of teamRows) {
        if (isActiveUnexpiredStaffMembership(r, nowMs)) ids.add(r.learnerId);
      }
      for (const r of serviceRows) ids.add(r.learnerId);
      return ids;
    }
    default:
      return new Set();
  }
}

/** Filter a learner-row list to those the actor may read (admins pass through). */
export async function filterReadableLearners<T extends { id: string }>(
  db: Db,
  actor: Actor,
  rows: readonly T[],
): Promise<T[]> {
  const ids = await readableLearnerIds(db, actor);
  if (ids === null) return [...rows];
  return rows.filter((r) => ids.has(r.id));
}

export async function teacherCanAccessLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  if (actor.role !== "teacher") return false;
  // Revalidate against family-svc BEFORE trusting the local link (revocations
  // propagate on every scoped read; lookup failure denies) — same rule as
  // `assertCanReadLearner`.
  if ((await syncTeacherLinks(db, actor)) === "failed") return false;
  const [link] = await db
    .select({ id: learnerTeachers.id })
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.teacherId, actor.id),
        eq(learnerTeachers.learnerId, learnerId),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  return Boolean(link);
}

/** For a teacher with an ACCEPTED link to a learner in another tenant, the actor re-scoped to the learner's tenant; otherwise the actor unchanged (normal scoping then decides). */
export async function scopeActorToLearner(db: Db, actor: Actor, learnerId: string): Promise<Actor> {
  if (actor.role !== "teacher") return actor;
  const [learner] = await db
    .select({ tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner || learner.tenantId === actor.tenantId) return actor;
  if (!(await teacherCanAccessLearner(db, actor, learnerId))) return actor;
  return { ...actor, tenantId: learner.tenantId };
}

/**
 * True iff a learner row with this id exists in this tenant. Used by the BFF
 * child-data consent gate to distinguish "my learner, not yet consented"
 * (apply the gate → 409) from "a learner in another tenant" (skip the gate so
 * downstream authorization fails closed with 403/404, never a consent prompt
 * for someone else's child). Deliberately tenant-scoped and relationship-blind:
 * it only decides whether the consent gate is meaningful, never grants access.
 */
export async function learnerExistsInTenant(db: Db, tenantId: string, learnerId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: learners.id })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, learnerId)))
    .limit(1);
  return Boolean(row);
}
