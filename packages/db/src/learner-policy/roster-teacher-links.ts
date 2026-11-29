/**
 * Prompt J2.1 — Class rosters as the canonical source of teacher access.
 *
 * Every roster write (school-admin classrooms, district classrooms, SIS /
 * OneRoster / SCIM class-group sync) calls `syncClassroomTeacherLinks` inside
 * the SAME database transaction so `learner_teachers` links stay strictly in
 * sync with classroom membership — and `resolveTeacherLink` /
 * `listTeacherLearnerIds` in `./action-policy.ts` grant each teacher access
 * to their exact rostered class and nothing more.
 *
 * Security invariants:
 * - Every teacherId is validated against `users` in the SAME tenant, must be
 *   active (`deactivated_at IS NULL`), and must hold an instructional / school
 *   support role (`TEACHER`, `SPED_LEAD`, `SCHOOL_ADMIN`, `DISTRICT_ADMIN`,
 *   `COUNSELOR`, `PARAPROFESSIONAL`, `CASE_MANAGER`). Cross-tenant or
 *   non-staff users are rejected fail-closed.
 * - Roster removals revoke ONLY roster-sourced links (`source IN ('district',
 *   'sis', 'classroom')`), never `parent_invited` links, and skip pairs still
 *   retained in another classroom (`retainedPairs`).
 */
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { classroomCoTeachers, classroomEnrollments, classrooms, learners, learnerTeachers, users } from "../schema/index.js";

const ROSTER_TEACHER_ROLES = new Set([
  "TEACHER",
  "SPED_LEAD",
  "SCHOOL_ADMIN",
  "DISTRICT_ADMIN",
  "COUNSELOR",
  "PARAPROFESSIONAL",
  "CASE_MANAGER",
]);

const ROSTER_SOURCES = ["district", "sis", "classroom"] as const;
/** Legacy team-link sources assigned by a school/district, not by a family. */
export const ORGANIZATION_TEAM_LINK_SOURCES: readonly string[] = [...ROSTER_SOURCES, "school"];
export type RosterLinkSource = (typeof ROSTER_SOURCES)[number];

export interface ValidatedTeacher {
  id: string;
  email: string;
  role: string;
}

export interface SyncClassroomTeacherLinksInput {
  tenantId: string;
  actorUserId: string;
  /** All teacher / co-teacher user IDs currently assigned to the classroom. */
  currentTeacherIds: readonly string[];
  /** All learner IDs currently enrolled in the classroom. */
  currentLearnerIds: readonly string[];
  /** Teacher IDs removed from the classroom in this mutation (optional). */
  removedTeacherIds?: readonly string[];
  /** Learner IDs removed from the classroom in this mutation (optional). */
  removedLearnerIds?: readonly string[];
  /**
   * Optional set of `"${teacherId}:${learnerId}"` keys that are STILL linked
   * via another active classroom in the same tenant, so removing them from
   * this classroom does not revoke their remaining link.
   */
  retainedPairs?: ReadonlySet<string>;
  /** Provenance recorded in `learner_teachers.source`. */
  source: RosterLinkSource;
}

export interface SyncClassroomTeacherLinksResult {
  added: number;
  reactivated: number;
  revoked: number;
  /**
   * Ids the sync could not use, with the reason. Never dropped silently: the
   * caller logs them and reports them to whoever pushed the roster (D-12).
   *   invalid_id      — not a UUID
   *   not_found       — no user with this id in the tenant
   *   inactive        — the user is deactivated
   *   ineligible_role — the user does not hold a teaching or school-support role
   */
  rejected: Array<{ kind: "teacher" | "learner"; id: string; reason: "invalid_id" | "not_found" | "inactive" | "ineligible_role" }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serialize enrollment and staffing changes to the same canonical classroom. */
export async function lockClassroomRoster(tx: any, tenantId: string, classroomId: string) {
  const [classroom] = await tx
    .select({ id: classrooms.id, teacherId: classrooms.teacherId })
    .from(classrooms)
    .where(and(eq(classrooms.tenantId, tenantId), eq(classrooms.id, classroomId)))
    .for("update");
  return classroom as { id: string; teacherId: string | null } | undefined;
}

type StoredRosterSync = Pick<
  SyncClassroomTeacherLinksInput,
  "tenantId" | "source" | "removedTeacherIds" | "removedLearnerIds"
> & {
  classroomId: string;
  actorUserId?: string | null;
  /** Restrict an enrollment-only update to the affected learner. */
  learnerId?: string;
};

/** Reconcile a saved roster within its mutation transaction, after locking the classroom. */
export async function syncStoredClassroomTeacherLinks(tx: any, input: StoredRosterSync) {
  const { tenantId, classroomId } = input;
  const [classroom] = await tx
    .select({ teacherId: classrooms.teacherId })
    .from(classrooms)
    .where(and(eq(classrooms.tenantId, tenantId), eq(classrooms.id, classroomId)));
  if (!classroom) throw new Error("classroom missing during roster link sync");

  const coTeachers: Array<{ teacherId: string }> = await tx
    .select({ teacherId: classroomCoTeachers.userId })
    .from(classroomCoTeachers)
    .where(and(
      eq(classroomCoTeachers.tenantId, tenantId),
      eq(classroomCoTeachers.classroomId, classroomId),
      eq(classroomCoTeachers.status, "active"),
    ));
  const currentTeacherIds = coTeachers.map((row) => row.teacherId);
  if (classroom.teacherId) currentTeacherIds.push(classroom.teacherId);
  const removedTeacherIds = (input.removedTeacherIds ?? []).filter((id) => !currentTeacherIds.includes(id));
  const removedLearnerIds = input.removedLearnerIds ?? [];
  const actorUserId = input.actorUserId ?? currentTeacherIds[0] ?? removedTeacherIds[0];
  if (!actorUserId) return { added: 0, reactivated: 0, revoked: 0, rejected: [] };

  const enrollmentRows: Array<{ learnerId: string }> = await tx
    .select({ learnerId: classroomEnrollments.learnerId })
    .from(classroomEnrollments)
    .where(and(
      eq(classroomEnrollments.classroomId, classroomId),
      isNull(classroomEnrollments.removedAt),
      input.learnerId ? eq(classroomEnrollments.learnerId, input.learnerId) : undefined,
    ));
  const currentLearnerIds = enrollmentRows.map((row) => row.learnerId);

  const retainedPairs = new Set<string>();
  const affectedTeachers = [
    ...removedTeacherIds,
    ...(removedLearnerIds.length ? currentTeacherIds : []),
  ];
  const affectedLearners = [
    ...removedLearnerIds,
    ...(removedTeacherIds.length ? currentLearnerIds : []),
  ];
  if (affectedTeachers.length && affectedLearners.length) {
    const otherEnrollment = and(
      eq(classrooms.tenantId, tenantId),
      ne(classrooms.id, classroomId),
      inArray(classroomEnrollments.learnerId, affectedLearners),
      isNull(classroomEnrollments.removedAt),
    );
    const primary: Array<{ teacherId: string | null; learnerId: string }> = await tx
      .select({ teacherId: classrooms.teacherId, learnerId: classroomEnrollments.learnerId })
      .from(classrooms)
      .innerJoin(classroomEnrollments, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(otherEnrollment, inArray(classrooms.teacherId, affectedTeachers)));
    const co: Array<{ teacherId: string; learnerId: string }> = await tx
      .select({ teacherId: classroomCoTeachers.userId, learnerId: classroomEnrollments.learnerId })
      .from(classrooms)
      .innerJoin(classroomEnrollments, eq(classroomEnrollments.classroomId, classrooms.id))
      .innerJoin(classroomCoTeachers, eq(classroomCoTeachers.classroomId, classrooms.id))
      .where(and(
        otherEnrollment,
        eq(classroomCoTeachers.tenantId, tenantId),
        eq(classroomCoTeachers.status, "active"),
        inArray(classroomCoTeachers.userId, affectedTeachers),
      ));
    for (const row of [...primary, ...co]) {
      if (row.teacherId) retainedPairs.add(`${row.teacherId}:${row.learnerId}`);
    }
  }
  return syncClassroomTeacherLinks(tx, {
    tenantId, actorUserId, currentTeacherIds, currentLearnerIds, removedTeacherIds,
    removedLearnerIds, retainedPairs, source: input.source,
  });
}

/**
 * Validate that a candidate teacherId exists in `tenantId`, is active, and
 * holds an instructional/staff role eligible to lead or co-teach a classroom.
 */
export async function validateClassroomTeacher(
  db: any,
  tenantId: string,
  teacherId: string,
): Promise<{ ok: true; teacher: ValidatedTeacher } | { ok: false; reason: "invalid_id" | "not_found" | "inactive" | "ineligible_role" }> {
  if (!UUID_RE.test(teacherId) || !UUID_RE.test(tenantId)) {
    return { ok: false, reason: "invalid_id" };
  }
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      deactivatedAt: users.deactivatedAt,
    })
    .from(users)
    .where(and(eq(users.id, teacherId), eq(users.tenantId, tenantId)))
    .limit(1);
  if (!row) return { ok: false, reason: "not_found" };
  if (row.deactivatedAt) return { ok: false, reason: "inactive" };
  if (!ROSTER_TEACHER_ROLES.has(String(row.role).toUpperCase())) {
    return { ok: false, reason: "ineligible_role" };
  }
  return {
    ok: true,
    teacher: { id: row.id, email: row.email, role: String(row.role) },
  };
}

/**
 * Transactional sync of `learner_teachers` links for a classroom roster change.
 * Call inside the SAME transaction (`tx`) that persists the classroom mutation.
 */
export async function syncClassroomTeacherLinks(
  tx: any,
  input: SyncClassroomTeacherLinksInput,
): Promise<SyncClassroomTeacherLinksResult> {
  const rejected: SyncClassroomTeacherLinksResult["rejected"] = [];
  const keepUuids = (ids: readonly string[], kind: "teacher" | "learner"): string[] => {
    const out = new Set<string>();
    for (const id of ids) {
      if (UUID_RE.test(id)) out.add(id);
      else if (!rejected.some((r) => r.kind === kind && r.id === id)) rejected.push({ kind, id, reason: "invalid_id" });
    }
    return [...out];
  };
  const teacherIds = keepUuids(input.currentTeacherIds, "teacher");
  const learnerIds = keepUuids(input.currentLearnerIds, "learner");
  const removedTeacherIds = keepUuids(input.removedTeacherIds ?? [], "teacher");
  const removedLearnerIds = keepUuids(input.removedLearnerIds ?? [], "learner");
  const retained = input.retainedPairs ?? new Set<string>();

  let added = 0;
  let reactivated = 0;
  let revoked = 0;

  // 1. Validate active teachers in the tenant & upsert links for current roster
  if (teacherIds.length > 0 && learnerIds.length > 0) {
    const teacherRows = (await tx
      .select({ id: users.id, email: users.email, role: users.role, deactivatedAt: users.deactivatedAt })
      .from(users)
      .where(and(eq(users.tenantId, input.tenantId), inArray(users.id, teacherIds)))) as Array<{
      id: string;
      email: string | null;
      role: string;
      deactivatedAt: Date | null;
    }>;

    const found = new Map(teacherRows.map((u) => [u.id, u]));
    const validTeachers: Array<{ id: string; email: string | null; role: string }> = [];
    for (const id of teacherIds) {
      const u = found.get(id);
      if (!u) rejected.push({ kind: "teacher", id, reason: "not_found" });
      else if (u.deactivatedAt) rejected.push({ kind: "teacher", id, reason: "inactive" });
      else if (!ROSTER_TEACHER_ROLES.has(String(u.role).toUpperCase())) rejected.push({ kind: "teacher", id, reason: "ineligible_role" });
      else validTeachers.push(u);
    }
    const validTeacherIds = validTeachers.map((u) => u.id);

    // D-27: validate every learnerId belongs to input.tenantId so a missing or
    // cross-tenant UUID never gets an ACCEPTED learner_teachers link.
    const learnerRows = (await tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.tenantId, input.tenantId), inArray(learners.id, learnerIds)))) as Array<{
      id: string;
    }>;
    const foundLearners = new Set(learnerRows.map((l) => l.id));
    const validLearnerIds: string[] = [];
    for (const id of learnerIds) {
      if (foundLearners.has(id)) validLearnerIds.push(id);
      else rejected.push({ kind: "learner", id, reason: "not_found" });
    }

    if (validTeacherIds.length > 0 && validLearnerIds.length > 0) {
      const existingRows = (await tx
        .select({
          id: learnerTeachers.id,
          learnerId: learnerTeachers.learnerId,
          teacherUserId: learnerTeachers.teacherUserId,
          status: learnerTeachers.status,
          source: learnerTeachers.source,
        })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.tenantId, input.tenantId),
            inArray(learnerTeachers.teacherUserId, validTeacherIds),
            inArray(learnerTeachers.learnerId, validLearnerIds),
          ),
        )
        .orderBy(desc(learnerTeachers.updatedAt), learnerTeachers.id)) as Array<{
        id: string;
        learnerId: string;
        teacherUserId: string | null;
        status: string;
        source: string;
      }>;

      const liveStatuses = new Set(["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED"]);
      const byPair = new Map<string, (typeof existingRows)[number]>();
      for (const row of existingRows) {
        if (!row.teacherUserId) continue;
        const key = `${row.teacherUserId}:${row.learnerId}`;
        if (liveStatuses.has(row.status) || (!byPair.has(key) && row.status === "REVOKED" && ROSTER_SOURCES.includes(row.source as RosterLinkSource))) {
          byPair.set(key, row);
        }
      }

      const now = new Date();
      for (const teacher of validTeachers) {
        for (const learnerId of validLearnerIds) {
          const key = `${teacher.id}:${learnerId}`;
          const existing = byPair.get(key);
          if (!existing) {
            const inserted = await tx.insert(learnerTeachers).values({
              tenantId: input.tenantId,
              learnerId,
              // School staff can have an account without an email address.
              // This is an accepted account link, so no email invitation is sent.
              teacherEmail: teacher.email ?? "",
              teacherUserId: teacher.id,
              invitedBy: input.actorUserId,
              status: "ACCEPTED",
              role: "teacher",
              source: input.source,
              countsTowardPlan: false,
              acceptedAt: now,
              updatedAt: now,
            }).onConflictDoNothing().returning({ id: learnerTeachers.id });
            added += inserted.length;
          } else if (existing.status === "REVOKED" && ROSTER_SOURCES.includes(existing.source as RosterLinkSource)) {
            await tx
              .update(learnerTeachers)
              .set({ status: "ACCEPTED", source: input.source, countsTowardPlan: false, acceptedAt: now, revokedAt: null, suspendedAt: null, updatedAt: now })
              .where(eq(learnerTeachers.id, existing.id));
            reactivated += 1;
          }
        }
      }
    }
  }

  // 2. Revoke roster-sourced links for removed learners or removed teachers
  //    (never touching `parent_invited` links or pairs retained in another class).
  const pairsToRevoke: Array<{ teacherId: string; learnerId: string }> = [];
  for (const tid of teacherIds) {
    for (const lid of removedLearnerIds) {
      if (!retained.has(`${tid}:${lid}`)) pairsToRevoke.push({ teacherId: tid, learnerId: lid });
    }
  }
  for (const tid of removedTeacherIds) {
    for (const lid of [...learnerIds, ...removedLearnerIds]) {
      if (!retained.has(`${tid}:${lid}`)) pairsToRevoke.push({ teacherId: tid, learnerId: lid });
    }
  }

  if (pairsToRevoke.length > 0) {
    const revokeTeacherIds = [...new Set(pairsToRevoke.map((p) => p.teacherId))];
    const revokeLearnerIds = [...new Set(pairsToRevoke.map((p) => p.learnerId))];
    const revokeSet = new Set(pairsToRevoke.map((p) => `${p.teacherId}:${p.learnerId}`));

    const candidates = (await tx
      .select({
        id: learnerTeachers.id,
        teacherUserId: learnerTeachers.teacherUserId,
        learnerId: learnerTeachers.learnerId,
      })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.tenantId, input.tenantId),
          inArray(learnerTeachers.teacherUserId, revokeTeacherIds),
          inArray(learnerTeachers.learnerId, revokeLearnerIds),
          inArray(learnerTeachers.source, [...ROSTER_SOURCES]),
          inArray(learnerTeachers.status, ["ACCEPTED", "SUSPENDED"]),
        ),
      )) as Array<{ id: string; teacherUserId: string | null; learnerId: string }>;

    const idsToRevoke = candidates
      .filter((c) => c.teacherUserId && revokeSet.has(`${c.teacherUserId}:${c.learnerId}`))
      .map((c) => c.id);

    if (idsToRevoke.length > 0) {
      const now = new Date();
      await tx
        .update(learnerTeachers)
        .set({ status: "REVOKED", revokedAt: now, updatedAt: now })
        .where(inArray(learnerTeachers.id, idsToRevoke));
      revoked = idsToRevoke.length;
    }
  }

  return { added, reactivated, revoked, rejected };
}
