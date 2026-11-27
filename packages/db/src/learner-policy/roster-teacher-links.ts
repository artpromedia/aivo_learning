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
import { and, eq, inArray, isNull } from "drizzle-orm";
import { learnerTeachers, users } from "../schema/index.js";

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
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const teacherIds = [...new Set(input.currentTeacherIds.filter((id) => UUID_RE.test(id)))];
  const learnerIds = [...new Set(input.currentLearnerIds.filter((id) => UUID_RE.test(id)))];
  const removedTeacherIds = [...new Set((input.removedTeacherIds ?? []).filter((id) => UUID_RE.test(id)))];
  const removedLearnerIds = [...new Set((input.removedLearnerIds ?? []).filter((id) => UUID_RE.test(id)))];
  const retained = input.retainedPairs ?? new Set<string>();

  let added = 0;
  let reactivated = 0;
  let revoked = 0;

  // 1. Validate active teachers in the tenant & upsert links for current roster
  if (teacherIds.length > 0 && learnerIds.length > 0) {
    const teacherRows = (await tx
      .select({ id: users.id, email: users.email, role: users.role })
      .from(users)
      .where(
        and(
          eq(users.tenantId, input.tenantId),
          inArray(users.id, teacherIds),
          isNull(users.deactivatedAt),
        ),
      )) as Array<{ id: string; email: string; role: string }>;

    const validTeachers = teacherRows.filter((u) => ROSTER_TEACHER_ROLES.has(String(u.role).toUpperCase()));
    const validTeacherIds = validTeachers.map((u) => u.id);

    if (validTeacherIds.length > 0) {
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
            inArray(learnerTeachers.learnerId, learnerIds),
          ),
        )) as Array<{
        id: string;
        learnerId: string;
        teacherUserId: string | null;
        status: string;
        source: string;
      }>;

      const byPair = new Map<string, (typeof existingRows)[number]>();
      for (const row of existingRows) {
        if (row.teacherUserId) {
          byPair.set(`${row.teacherUserId}:${row.learnerId}`, row);
        }
      }

      const now = new Date();
      for (const teacher of validTeachers) {
        for (const learnerId of learnerIds) {
          const key = `${teacher.id}:${learnerId}`;
          const existing = byPair.get(key);
          if (!existing) {
            await tx.insert(learnerTeachers).values({
              tenantId: input.tenantId,
              learnerId,
              teacherEmail: teacher.email,
              teacherUserId: teacher.id,
              invitedBy: input.actorUserId,
              status: "ACCEPTED",
              role: "teacher",
              source: input.source,
              acceptedAt: now,
              updatedAt: now,
            });
            added += 1;
          } else if (existing.status !== "ACCEPTED" && ROSTER_SOURCES.includes(existing.source as RosterLinkSource)) {
            await tx
              .update(learnerTeachers)
              .set({ status: "ACCEPTED", source: input.source, acceptedAt: now, updatedAt: now })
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
          eq(learnerTeachers.status, "ACCEPTED"),
        ),
      )) as Array<{ id: string; teacherUserId: string | null; learnerId: string }>;

    const idsToRevoke = candidates
      .filter((c) => c.teacherUserId && revokeSet.has(`${c.teacherUserId}:${c.learnerId}`))
      .map((c) => c.id);

    if (idsToRevoke.length > 0) {
      await tx
        .update(learnerTeachers)
        .set({ status: "REVOKED", updatedAt: new Date() })
        .where(inArray(learnerTeachers.id, idsToRevoke));
      revoked = idsToRevoke.length;
    }
  }

  return { added, reactivated, revoked };
}
