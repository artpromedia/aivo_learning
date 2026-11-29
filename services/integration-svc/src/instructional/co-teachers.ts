import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { createLogger } from "@aivo/observability";
import {
  classroomCoTeachers,
  externalCourseMappings,
  externalCourses,
  integrationRosterMappings,
  lmsCourseLinks,
  lockClassroomRoster,
  syncStoredClassroomTeacherLinks,
  users,
  validateClassroomTeacher,
} from "@aivo/db";

const logger = createLogger("integration-svc.classroom-roster");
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

    const candidatesByClassroom = new Map<string, Set<string>>();
    for (const [courseExtId, teacherExts] of classTeacherExternals) {
      for (const classroomId of classDirectAivoIds.get(courseExtId) ?? []) {
        if (!isUuid(classroomId)) continue;
        const candidates = candidatesByClassroom.get(classroomId) ?? new Set<string>();
        for (const teacherExt of teacherExts) {
          const teacherUserId = teacherUserIdByExternal.get(teacherExt);
          if (!teacherUserId || !validUserSet.has(teacherUserId)) {
            skipped++;
            continue;
          }
          candidates.add(teacherUserId);
        }
        if (candidates.size) candidatesByClassroom.set(classroomId, candidates);
      }
    }

    const actorUserId = isUuid(opts.actorUserId) ? opts.actorUserId
      : isUuid(connection.connectedBy) ? connection.connectedBy : undefined;
    for (const [classroomId, candidates] of candidatesByClassroom) {
      try {
        const insertedCount = await db.transaction(async (tx: any) => {
          const classroom = await lockClassroomRoster(tx, tenantId, classroomId);
          if (!classroom) return 0;
          const values = [];
          for (const userId of candidates) {
            if (userId === classroom.teacherId) continue;
            const eligibility = await validateClassroomTeacher(tx, tenantId, userId);
            if (!eligibility.ok) {
              logger.warn("Classroom co-teacher could not be linked", { classroomId, userId, reason: eligibility.reason });
              continue;
            }
            values.push({ tenantId, classroomId, userId, status: "active", addedByUserId: actorUserId ?? classroom.teacherId ?? userId });
          }
          const inserted = values.length
            ? await tx.insert(classroomCoTeachers).values(values).onConflictDoNothing().returning({ id: classroomCoTeachers.id })
            : [];
          const { rejected } = await syncStoredClassroomTeacherLinks(tx, { tenantId, classroomId, actorUserId, source: "classroom" });
          if (rejected.length) logger.warn("Classroom roster members could not be linked", { classroomId, rejected });
          return inserted.length;
        });
        added += insertedCount;
        skipped += candidates.size - insertedCount;
      } catch (error) {
        logger.warn("Classroom co-teacher sync failed", { classroomId, error });
        skipped += candidates.size;
      }
    }
  } catch (error) {
    logger.warn("Co-teacher mappings could not be loaded", { tenantId, error });
  }

  return { added, skipped };
}

/**
 * Mark active co-teacher memberships as `removed` when a teacher roster link is
 * explicitly unlinked by school/district staff and no other linked course still
 * assigns that teacher.
 */
export async function removeUnlinkedCoTeacherForConnection(
  tx: any,
  connection: { id: string; tenantId?: string | null },
  unlinkedUserId: string,
  actorUserId?: string | null,
): Promise<void> {
  if (!isUuid(connection?.tenantId) || !isUuid(unlinkedUserId)) {
    return;
  }
  const tenantId = connection.tenantId;
  const changer = isUuid(actorUserId) ? actorUserId : unlinkedUserId;
  const mapped: Array<{ aivoClassId: string | null }> = await tx
    .select({ aivoClassId: externalCourseMappings.aivoClassId })
    .from(externalCourses)
    .innerJoin(
      externalCourseMappings,
      eq(externalCourseMappings.externalCourseId, externalCourses.id),
    )
    .where(and(eq(externalCourses.connectionId, connection.id), isNull(externalCourses.deletedAt)));
  const classIds = [...new Set(mapped.map((m) => m.aivoClassId).filter(isUuid))].sort();
  for (const classroomId of classIds) {
    if (!await lockClassroomRoster(tx, tenantId, classroomId)) continue;
    const removed = await tx
      .update(classroomCoTeachers)
      .set({ status: "removed", removedAt: new Date(), removedByUserId: changer })
      .where(and(
        eq(classroomCoTeachers.tenantId, tenantId), eq(classroomCoTeachers.classroomId, classroomId),
        eq(classroomCoTeachers.userId, unlinkedUserId), eq(classroomCoTeachers.status, "active"),
      )).returning({ id: classroomCoTeachers.id });
    if (!removed.length) continue;
    const { rejected } = await syncStoredClassroomTeacherLinks(tx, {
      tenantId, classroomId, source: "classroom", actorUserId: changer, removedTeacherIds: [unlinkedUserId],
    });
    if (rejected.length) logger.warn("Classroom roster members could not be linked", { classroomId, rejected });
  }
}
