/**
 * D03 (2026-09-17 handoff) — teacher class-sync overview + internal
 * re-resolve hook, through the real Fastify app against real Postgres.
 *
 * The overview is the read that replaces the approval inbox: syllabus =
 * the class's active published assignment; focus = the PLANNED pacing
 * position (basis "planned", never evidence of teaching); upcoming rows
 * carry match = matched|auto|needs_look from the machine alignment state;
 * excluded items never appear; a class without an LMS mapping reads
 * provider "none" (the direct-upload journey is equivalent, not an error).
 *
 * Authorization is the class relationship (R04): another teacher of the
 * same tenant reads 404, a learner 403.
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  adaptiveEventOutbox,
  classrooms,
  closeDb,
  createDb,
  curriculumAssignments,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationSyncLogs,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../src/server.js";
import { InMemorySyncQueue } from "../src/queue/retry.js";
import { upsertAlignmentSuggestions } from "../src/instructional/alignment.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

const RUN = randomUUID().slice(0, 8);
const SERVICE_TOKEN = `svc-token-${RUN}`;

function day(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

describeIf("teacher class-sync overview (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;

  let tenantId: string;
  let teacherToken: string;
  let otherTeacherToken: string;
  let learnerToken: string;
  let schoolId: string;
  let classId: string; // mapped + syllabus
  let bareClassId: string; // no mapping, no syllabus
  let connectionId: string;
  let courseId: string;
  let versionId: string;
  let alignedItemId: string;
  let unresolvedItemId: string;
  let excludedItemId: string;

  const savedFlag = process.env.AIVO_FEATURE_CLASSROOM_SYNC;
  const savedToken = process.env.INTERNAL_SERVICE_TOKEN;

  beforeAll(async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
    db = createDb(URL);
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();

    const [tenant] = await db.insert(tenants).values({ name: `D03 Overview ${RUN}`, type: "B2B_DISTRICT" }).returning();
    tenantId = tenant.id;
    const [teacher] = await db
      .insert(users)
      .values({ tenantId, name: "D03 Teacher", role: "TEACHER", email: `d03-t-${RUN}@test.local` })
      .returning();
    const [otherTeacher] = await db
      .insert(users)
      .values({ tenantId, name: "D03 Other", role: "TEACHER", email: `d03-o-${RUN}@test.local` })
      .returning();
    teacherToken = await signJWT({ sub: teacher.id, role: "TEACHER", tenantId });
    otherTeacherToken = await signJWT({ sub: otherTeacher.id, role: "TEACHER", tenantId });
    learnerToken = await signJWT({ sub: randomUUID(), role: "LEARNER", tenantId });

    const [school] = await db.insert(schools).values({ tenantId, name: `D03 School ${RUN}` }).returning();
    schoolId = school.id;
    const [cls] = await db
      .insert(classrooms)
      .values({ schoolId, tenantId: school.tenantId, name: "Math 4A", subject: "math", teacherId: teacher.id })
      .returning();
    classId = cls.id;
    const [bare] = await db
      .insert(classrooms)
      .values({ schoolId, tenantId: school.tenantId, name: "Homeroom", teacherId: teacher.id })
      .returning();
    bareClassId = bare.id;

    const [conn] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: new Date(),
        config: {},
        credentials: {},
      })
      .returning();
    connectionId = conn.id;
    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: `d03-course-${RUN}`,
        name: "Math 4 (GC)",
        subject: "math",
      })
      .returning();
    courseId = course.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: courseId,
      aivoClassId: classId,
      schoolId,
      mappingStatus: "CONFIRMED",
      mappedBy: teacher.id,
      mappedAt: new Date(),
    });
    await db.insert(integrationSyncLogs).values({
      connectionId,
      syncType: "instructional_delta",
      status: "completed",
      startedAt: new Date(Date.now() - 3600_000),
      completedAt: new Date(Date.now() - 3600_000),
    });

    // Published syllabus assigned to the class, one unit paced over today.
    const [source] = await db
      .insert(curriculumSources)
      .values({ tenantId, authorityType: "school", authorityName: "D03", sourceType: "authored", createdBy: teacher.id })
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId,
        title: "Math 4 Syllabus",
        subject: "math",
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: teacher.id,
      })
      .returning();
    versionId = version.id;
    await db.insert(curriculumAssignments).values({
      curriculumVersionId: versionId,
      tenantId,
      scopeType: "CLASSROOM",
      scopeId: classId,
      subject: "math",
      effectiveFrom: day(-30),
      status: "active",
      assignedBy: teacher.id,
    });
    const [unit] = await db
      .insert(curriculumVersionUnits)
      .values({
        versionId,
        orderIndex: 0,
        title: "Equivalent fractions practice",
        topics: [],
        pacingStart: day(-3),
        pacingEnd: day(4),
      })
      .returning();
    await db
      .insert(curriculumUnitObjectives)
      .values({ unitId: unit.id, orderIndex: 0, objectiveText: "Practice equivalent fractions with number lines" });

    // Three items: one machine-ALIGNED, one UNRESOLVED, one EXCLUDED.
    async function item(externalId: string, title: string, fingerprint: string) {
      const [row] = await db
        .insert(externalClassworkItems)
        .values({
          tenantId,
          connectionId,
          provider: "google_classroom",
          externalCourseId: courseId,
          externalId,
          itemKind: "ASSIGNMENT",
          title,
          sourceState: "PUBLISHED",
          contentFingerprint: fingerprint,
          dueAt: new Date(Date.now() + 2 * 24 * 3600_000),
        })
        .returning();
      return row.id;
    }
    alignedItemId = await item(`d03-i-a-${RUN}`, "Equivalent fractions practice", `d03-fa-${RUN}`);
    unresolvedItemId = await item(`d03-i-u-${RUN}`, "Zorbulon mystery packet", `d03-fu-${RUN}`);
    excludedItemId = await item(`d03-i-x-${RUN}`, "Equivalent fractions practice extra", `d03-fx-${RUN}`);
    await upsertAlignmentSuggestions(db, { id: connectionId, tenantId, connectorId: "google_classroom", connectedAt: new Date() } as any, [
      alignedItemId,
      unresolvedItemId,
      excludedItemId,
    ]);
    await db
      .update(externalContentAlignments)
      .set({ machineState: "EXCLUDED", reviewStatus: "REJECTED" })
      .where(eq(externalContentAlignments.classworkItemId, excludedItemId));
  });

  afterAll(async () => {
    await app.close();
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, tenantId));
    await db.delete(externalContentAlignments).where(eq(externalContentAlignments.tenantId, tenantId));
    await db.delete(externalClassworkItems).where(eq(externalClassworkItems.tenantId, tenantId));
    await db.delete(externalCourseMappings).where(eq(externalCourseMappings.tenantId, tenantId));
    await db.delete(externalCourses).where(eq(externalCourses.tenantId, tenantId));
    await db.delete(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, connectionId));
    await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantId));
    await db.delete(curriculumAssignments).where(eq(curriculumAssignments.tenantId, tenantId));
    await db.delete(curriculumVersions).where(eq(curriculumVersions.tenantId, tenantId));
    await db.delete(curriculumSources).where(eq(curriculumSources.tenantId, tenantId));
    await db.delete(classrooms).where(eq(classrooms.schoolId, schoolId));
    await db.delete(schools).where(eq(schools.tenantId, tenantId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
    await closeDb(db);
    if (savedFlag === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
    else process.env.AIVO_FEATURE_CLASSROOM_SYNC = savedFlag;
    if (savedToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = savedToken;
  });

  it("returns syllabus, planned focus, provider freshness, match states and exceptions", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/class-sync/${classId}/overview`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.classroom).toMatchObject({ id: classId, name: "Math 4A" });
    expect(body.syllabus).toMatchObject({ versionId, title: "Math 4 Syllabus", subject: "math" });
    // Focus is the planned pacing position — labeled as such, never taught-evidence.
    expect(body.focus).toMatchObject({
      unitTitle: "Equivalent fractions practice",
      objectiveText: "Practice equivalent fractions with number lines",
      week: 1,
      basis: "planned",
    });
    expect(body.provider).toMatchObject({ provider: "google_classroom", freshness: "fresh" });

    const byItem = new Map(body.upcoming.map((u: any) => [u.itemId, u]));
    expect((byItem.get(alignedItemId) as any).match).toBe("auto");
    expect((byItem.get(unresolvedItemId) as any).match).toBe("needs_look");
    // EXCLUDED never surfaces — not in upcoming, not in exceptions.
    expect(byItem.has(excludedItemId)).toBe(false);
    expect(body.counts).toEqual({ aligned: 1, needsLook: 1 });
    expect(body.exceptions).toHaveLength(1);
    expect(body.exceptions[0]).toMatchObject({ itemId: unresolvedItemId });
  });

  it("a class without mapping or syllabus is provider 'none' — an equivalent journey, not an error", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/class-sync/${bareClassId}/overview`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.provider).toBe("none");
    expect(body.syllabus).toBeNull();
    expect(body.upcoming).toEqual([]);
  });

  it("R04: another teacher reads 404, a learner 403", async () => {
    const other = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/class-sync/${classId}/overview`,
      headers: { authorization: `Bearer ${otherTeacherToken}` },
    });
    expect(other.statusCode).toBe(404);
    const learner = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/class-sync/${classId}/overview`,
      headers: { authorization: `Bearer ${learnerToken}` },
    });
    expect(learner.statusCode).toBe(403);
  });

  it("internal re-resolve requires the service token and re-runs machine alignment", async () => {
    const unauthorized = await app.inject({
      method: "POST",
      url: `/api/internal/classroom-sync/classes/${classId}/re-resolve`,
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(unauthorized.statusCode).toBe(401);

    const res = await app.inject({
      method: "POST",
      url: `/api/internal/classroom-sync/classes/${classId}/re-resolve`,
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.courses).toBe(1);
    expect(body.suggested).toBe(3);
    expect(body.aligned).toBeGreaterThanOrEqual(1);
    // The exclusion survived the re-resolve.
    const [excluded] = await db
      .select()
      .from(externalContentAlignments)
      .where(eq(externalContentAlignments.classworkItemId, excludedItemId));
    expect(excluded.machineState).toBe("EXCLUDED");
  });
});
