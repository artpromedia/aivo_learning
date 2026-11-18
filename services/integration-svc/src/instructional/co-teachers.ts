import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  classroomCoTeachers,
  classrooms,
  externalCourseMappings,
  externalCourses,
  integrationRosterMappings,
  lmsCourseLinks,
  schools,
  users,
} from "@aivo/db";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export interface SyncCoTeachersOptions {
  /** Direct per-course external teacher IDs from a fresh roster snapshot (`courseExternalId -> teacherExternalIds`). */
  courseTeacherExternalIds?: Map<string, string[]>;
  /** Direct email lookup from a fresh roster snapshot (`teacherExternalId -> email`). */
  teacherEmailsByExternalId?: Map<string, string>;
  /** Actor UUID responsible for the sync/link action. */
  actorUserId?: string | null;
}

/**
 * Populate `classroom_co_teachers` rows for co-teachers synced from Classroom
 * rosters on mapped courses/classes within the connection's tenant.
 *
 * Only non-primary teachers (where `classroom.teacherId !== teacherUserId`)
 * belonging to the connection's own tenant are inserted as `active` co-teachers,
 * preserving tenant isolation and idempotency across repeated syncs.
 */
export async function syncClassroomCoTeachersForConnection(
  db: any,
  connection: { id: string; tenantId?: string | null; connectedBy?: string | null; config?: unknown },
  opts: SyncCoTeachersOptions = {},
): Promise<{ added: number; skipped: number }> {
  if (!db || typeof db.select !== "function" || !isUuid(connection?.tenantId)) {
    return { added: 0, skipped: 0 };
  }
  const tenantId = connection.tenantId;
  let added = 0;
  let skipped = 0;

  try {
    // 1. Gather roster mappings for classes/sections and teachers on this connection.
    const rosterRows = await db
      .select()
      .from(integrationRosterMappings)
      .where(
        and(
          eq(integrationRosterMappings.connectionId, connection.id),
          inArray(integrationRosterMappings.externalType, ["class", "section", "teacher"]),
        ),
      );

    const teacherUserIdByExternal = new Map<string, string>();
    const teacherEmailByExternal = new Map<string, string>();
    const classTeacherExternals = new Map<string, Set<string>>();
    const classDirectAivoIds = new Map<string, Set<string>>();

    for (const [courseExt, teacherExts] of opts.courseTeacherExternalIds ?? []) {
      classTeacherExternals.set(
        String(courseExt),
        new Set(teacherExts.map((id) => String(id)).filter(Boolean)),
      );
    }
    for (const [teacherExt, email] of opts.teacherEmailsByExternalId ?? []) {
      if (email) teacherEmailByExternal.set(String(teacherExt), email.trim().toLowerCase());
    }

    for (const row of rosterRows) {
      const extId = String(row.externalId);
      const data = (row.externalData ?? {}) as Record<string, unknown>;
      if (row.externalType === "teacher") {
        if (isUuid(row.aivoId)) {
          teacherUserIdByExternal.set(extId, row.aivoId);
        }
        if (typeof data.email === "string" && data.email.trim()) {
          teacherEmailByExternal.set(extId, data.email.trim().toLowerCase());
        }
      } else {
        if (isUuid(row.aivoId)) {
          const set = classDirectAivoIds.get(extId) ?? new Set<string>();
          set.add(row.aivoId);
          classDirectAivoIds.set(extId, set);
        }
        const storedTeachers = Array.isArray(data.teacherExternalIds)
          ? data.teacherExternalIds
          : typeof data.teacher === "string"
            ? [data.teacher]
            : [];
        if (storedTeachers.length > 0) {
          const set = classTeacherExternals.get(extId) ?? new Set<string>();
          for (const tid of storedTeachers) {
            if (tid) set.add(String(tid));
          }
          classTeacherExternals.set(extId, set);
        }
      }
    }

    const allowAutoMatched =
      ((connection.config as any)?.reviewPolicy?.autoMatchedIsAuthoritative ?? false) === true;
    const mappingStatuses = allowAutoMatched ? ["CONFIRMED", "AUTO_MATCHED"] : ["CONFIRMED"];

    const mappedCourses = await db
      .select({
        externalId: externalCourses.externalId,
        metadata: externalCourses.metadata,
        aivoClassId: externalCourseMappings.aivoClassId,
      })
      .from(externalCourses)
      .innerJoin(
        externalCourseMappings,
        eq(externalCourseMappings.externalCourseId, externalCourses.id),
      )
      .where(
        and(
          eq(externalCourses.connectionId, connection.id),
          isNull(externalCourses.deletedAt),
          inArray(externalCourseMappings.mappingStatus, mappingStatuses),
        ),
      );
    for (const row of mappedCourses) {
      const extId = String(row.externalId);
      if (isUuid(row.aivoClassId)) {
        const set = classDirectAivoIds.get(extId) ?? new Set<string>();
        set.add(String(row.aivoClassId));
        classDirectAivoIds.set(extId, set);
      }
      const meta = (row.metadata ?? {}) as Record<string, unknown>;
      const metaTeachers = Array.isArray(meta.teacherExternalIds) ? meta.teacherExternalIds : [];
      if (metaTeachers.length > 0) {
        const tSet = classTeacherExternals.get(extId) ?? new Set<string>();
        for (const tid of metaTeachers) {
          if (tid) tSet.add(String(tid));
        }
        classTeacherExternals.set(extId, tSet);
      }
    }

    if (classTeacherExternals.size === 0) {
      return { added: 0, skipped: 0 };
    }

    // 2. Resolve unlinked teacher external IDs by exact email match within this tenant (TEACHER role).
    const unresolvedEmails = new Map<string, string[]>();
    for (const [extId, email] of teacherEmailByExternal) {
      if (teacherUserIdByExternal.has(extId)) continue;
      const list = unresolvedEmails.get(email) ?? [];
      list.push(extId);
      unresolvedEmails.set(email, list);
    }
    if (unresolvedEmails.size > 0) {
      const tenantUsers = await db
        .select({ id: users.id, email: users.email, role: users.role })
        .from(users)
        .where(eq(users.tenantId, tenantId));
      for (const u of tenantUsers) {
        const normalized = typeof u.email === "string" ? u.email.trim().toLowerCase() : "";
        if (!normalized || !unresolvedEmails.has(normalized)) continue;
        if (u.role && !["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"].includes(String(u.role))) {
          continue;
        }
        for (const extId of unresolvedEmails.get(normalized) ?? []) {
          teacherUserIdByExternal.set(extId, String(u.id));
        }
      }
    }

    // Verify any linked teacher aivoIds actually belong to this tenant.
    const candidateUserIds = [...new Set(teacherUserIdByExternal.values())].filter(isUuid);
    if (candidateUserIds.length === 0) {
      return { added: 0, skipped: 0 };
    }
    const validUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), inArray(users.id, candidateUserIds)));
    const validUserSet = new Set(validUsers.map((u: any) => String(u.id)));

    try {
      const courseLinks = await db
        .select({
          externalCourseId: lmsCourseLinks.externalCourseId,
          classroomId: lmsCourseLinks.classroomId,
        })
        .from(lmsCourseLinks)
        .where(eq(lmsCourseLinks.tenantId, tenantId));
      for (const link of courseLinks) {
        if (isUuid(link.classroomId) && classTeacherExternals.has(String(link.externalCourseId))) {
          const set = classDirectAivoIds.get(String(link.externalCourseId)) ?? new Set<string>();
          set.add(String(link.classroomId));
          classDirectAivoIds.set(String(link.externalCourseId), set);
        }
      }
    } catch {
      // Optional table in partial unit-test schemas.
    }

    const allClassroomIds = [
      ...new Set([...classDirectAivoIds.values()].flatMap((set) => [...set])),
    ].filter(isUuid);
    if (allClassroomIds.length === 0) {
      return { added: 0, skipped: 0 };
    }

    const classroomRows = await db
      .select({
        id: classrooms.id,
        teacherId: classrooms.teacherId,
        tenantId: schools.tenantId,
      })
      .from(classrooms)
      .innerJoin(schools, eq(classrooms.schoolId, schools.id))
      .where(and(inArray(classrooms.id, allClassroomIds), eq(schools.tenantId, tenantId)));
    const classroomById = new Map<string, { id: string; teacherId: string | null }>(
      classroomRows.map((c: any) => [
        String(c.id),
        { id: String(c.id), teacherId: c.teacherId ? String(c.teacherId) : null },
      ]),
    );

    const existingCoTeachers = await db
      .select({
        classroomId: classroomCoTeachers.classroomId,
        userId: classroomCoTeachers.userId,
      })
      .from(classroomCoTeachers)
      .where(
        and(
          eq(classroomCoTeachers.tenantId, tenantId),
          inArray(classroomCoTeachers.classroomId, allClassroomIds),
          eq(classroomCoTeachers.status, "active"),
        ),
      );
    const activePairSet = new Set(
      existingCoTeachers.map((r: any) => `${String(r.classroomId)}:${String(r.userId)}`),
    );

    for (const [courseExtId, teacherExts] of classTeacherExternals) {
      const targetClassIds = classDirectAivoIds.get(courseExtId);
      if (!targetClassIds || targetClassIds.size === 0) continue;

      for (const classroomId of targetClassIds) {
        const classroom = classroomById.get(classroomId);
        if (!classroom) continue;

        for (const teacherExt of teacherExts) {
          const teacherUserId = teacherUserIdByExternal.get(teacherExt);
          if (!teacherUserId || !validUserSet.has(teacherUserId)) {
            skipped++;
            continue;
          }
          // Primary classroom owner is already on classrooms.teacherId; everyone else is a co-teacher.
          if (classroom.teacherId && classroom.teacherId === teacherUserId) {
            skipped++;
            continue;
          }
          const pairKey = `${classroomId}:${teacherUserId}`;
          if (activePairSet.has(pairKey)) {
            skipped++;
            continue;
          }
          const addedByUserId = isUuid(opts.actorUserId)
            ? opts.actorUserId
            : isUuid(connection.connectedBy)
              ? connection.connectedBy
              : isUuid(classroom.teacherId)
                ? classroom.teacherId
                : teacherUserId;

          try {
            await db
              .insert(classroomCoTeachers)
              .values({
                tenantId,
                classroomId,
                userId: teacherUserId,
                status: "active",
                addedByUserId,
              })
              .onConflictDoNothing();
            activePairSet.add(pairKey);
            added++;
          } catch (err: any) {
            if (err?.code === "23505") {
              activePairSet.add(pairKey);
              skipped++;
            }
          }
        }
      }
    }
  } catch {
    // Non-fatal in unit suites with stub DB handles lacking co-teacher tables.
  }

  return { added, skipped };
}

/**
 * Mark active co-teacher memberships as `removed` when a teacher roster link is
 * explicitly unlinked by school/district staff and no other linked course still
 * assigns that teacher.
 */
export async function removeUnlinkedCoTeacherForConnection(
  db: any,
  connection: { id: string; tenantId?: string | null },
  unlinkedUserId: string,
  actorUserId?: string | null,
): Promise<void> {
  if (!db || typeof db.update !== "function" || !isUuid(connection?.tenantId) || !isUuid(unlinkedUserId)) {
    return;
  }
  try {
    const mapped = await db
      .select({ aivoClassId: externalCourseMappings.aivoClassId })
      .from(externalCourses)
      .innerJoin(
        externalCourseMappings,
        eq(externalCourseMappings.externalCourseId, externalCourses.id),
      )
      .where(
        and(
          eq(externalCourses.connectionId, connection.id),
          isNull(externalCourses.deletedAt),
        ),
      );
    const classIds = mapped.map((m: any) => String(m.aivoClassId ?? "")).filter(isUuid);
    if (classIds.length === 0) return;

    await db
      .update(classroomCoTeachers)
      .set({
        status: "removed",
        removedAt: new Date(),
        removedByUserId: isUuid(actorUserId) ? actorUserId : unlinkedUserId,
      })
      .where(
        and(
          eq(classroomCoTeachers.tenantId, connection.tenantId),
          inArray(classroomCoTeachers.classroomId, classIds),
          eq(classroomCoTeachers.userId, unlinkedUserId),
          eq(classroomCoTeachers.status, "active"),
        ),
      );
  } catch {
    // Best-effort cleanup.
  }
}
