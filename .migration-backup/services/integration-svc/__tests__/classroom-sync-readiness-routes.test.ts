/**
 * Readiness rollup + convergence routes (syllabus-sync WS6, Slice 4) —
 * DB-backed HTTP tests through the real Fastify app.
 *
 * Covers:
 *   - GET  /api/classroom-sync/connections/:id/readiness — 12 server-computed
 *     rows, each derivable from seeded state (stale cursor → STALE, missing
 *     calendar → CALENDAR_MISSING, focus flag / kill switch honestly
 *     reported, unreachable checks → "unknown", never fabricated);
 *   - POST .../courses/:courseId/converge — admin-only producer of the
 *     NEEDS_REVIEW teacher-review draft (409 on a non-CONFIRMED mapping);
 *   - GET  .../convergence — per-mapped-course rollup (draft/published ids +
 *     alignment review counts);
 *   - POST .../retry-failed — retries ONLY ERROR-state cursors, one job per
 *     failed resource;
 *   - GET  /api/classroom-sync/teacher/module-changes — teacher authorization
 *     via course-mapped classroom ownership (404, no existence leak).
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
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
  curriculumVersions,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  externalTopics,
  integrationConnections,
  integrationSyncCursors,
  integrationSyncLogs,
  learners,
  schoolCalendars,
  schoolCalendarTerms,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../src/server.js";
import { InMemorySyncQueue } from "../src/queue/retry.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

const ENV_KEYS = [
  "AIVO_FEATURE_CLASSROOM_SYNC",
  "AIVO_FEATURE_CLASSROOM_SYNC_FOCUS",
  "AIVO_KILL_CLASSROOM_SYNC_FOCUS",
  "BRAIN_SVC_URL",
] as const;
const savedEnv: Record<string, string | undefined> = {};

describeIf("classroom-sync readiness + convergence routes (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;

  let tenantId: string;
  let otherTenantId: string;
  let adminToken: string;
  let otherAdminToken: string;
  let teacher1Token: string;
  let teacher2Token: string;
  let learnerToken: string;

  let adminId: string;
  let teacher1Id: string;
  let schoolId: string;
  let classroom1Id: string;
  let connectionAId: string; // readiness/convergence connection (scoped grant)
  let connectionBId: string; // retry-failed connection (no grant → jobs skip, no network)
  let courseA1Id: string; // CONFIRMED-mapped to classroom1
  let courseA2Id: string; // PENDING mapping only
  let courseB1ExternalId = "gc-b-1"; // ERROR cursor
  let courseB2ExternalId = "gc-b-2"; // healthy cursor — must NOT be retried
  let publishedVersionId: string;

  function rowByKey(body: any, key: string) {
    const row = body.rows.find((r: any) => r.key === key);
    expect(row, `readiness row ${key}`).toBeTruthy();
    return row;
  }

  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";

    db = createDb(URL);
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();

    const [tenant] = await db.insert(tenants).values({ name: "WS6 Routes Tenant", type: "B2B_DISTRICT" }).returning();
    tenantId = tenant.id;
    const [otherTenant] = await db.insert(tenants).values({ name: "WS6 Other Tenant", type: "B2B_DISTRICT" }).returning();
    otherTenantId = otherTenant.id;

    const [admin] = await db
      .insert(users)
      .values({ tenantId, name: "Routes Admin", role: "DISTRICT_ADMIN", email: `ws6r-admin-${tenantId}@test.local` })
      .returning();
    adminId = admin.id;
    const [teacher1] = await db
      .insert(users)
      .values({ tenantId, name: "Teacher One", role: "TEACHER", email: `ws6r-t1-${tenantId}@test.local` })
      .returning();
    teacher1Id = teacher1.id;
    const [teacher2] = await db
      .insert(users)
      .values({ tenantId, name: "Teacher Two", role: "TEACHER", email: `ws6r-t2-${tenantId}@test.local` })
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId, name: "Parent", role: "PARENT", email: `ws6r-p-${tenantId}@test.local` })
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId, name: "Learner User", role: "LEARNER", email: `ws6r-l-${tenantId}@test.local` })
      .returning();
    await db.insert(learners).values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: "Learner A" });

    adminToken = await signJWT({ sub: adminId, role: "DISTRICT_ADMIN", tenantId });
    otherAdminToken = await signJWT({ sub: adminId, role: "DISTRICT_ADMIN", tenantId: otherTenantId });
    teacher1Token = await signJWT({ sub: teacher1Id, role: "TEACHER", tenantId });
    teacher2Token = await signJWT({ sub: teacher2.id, role: "TEACHER", tenantId });
    learnerToken = await signJWT({ sub: learnerUser.id, role: "LEARNER", tenantId });

    const [school] = await db.insert(schools).values({ tenantId, name: "WS6 Routes School" }).returning();
    schoolId = school.id;
    const [classroom1] = await db
      .insert(classrooms)
      .values({ schoolId, tenantId: school.tenantId, name: "Room 1", teacherId: teacher1Id })
      .returning();
    classroom1Id = classroom1.id;
    await db.insert(classrooms).values({ schoolId, tenantId: school.tenantId, name: "Room 2", teacherId: teacher2.id });

    const [connectionA] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        config: { syncMode: "classwork" },
        // Legacy plaintext credential shape (decrypt passthrough): grants the
        // scopes the required capabilities need so the row reads READY.
        credentials: {
          scope:
            "https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.coursework.students.readonly",
        },
      })
      .returning();
    connectionAId = connectionA.id;
    const [connectionB] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        config: { syncMode: "classwork" },
        // Deliberately NO granted scopes: retried jobs resolve
        // CLASSWORK_READ as NOT_GRANTED and skip without touching the network.
        credentials: {},
      })
      .returning();
    connectionBId = connectionB.id;

    const [courseA1] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId: connectionAId,
        provider: "google_classroom",
        externalId: "gc-a-1",
        name: "Math 4",
        subject: "math",
        gradeLevels: ["4"],
      })
      .returning();
    courseA1Id = courseA1.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: courseA1Id,
      aivoClassId: classroom1Id,
      schoolId,
      mappingStatus: "CONFIRMED",
      mappedBy: adminId,
      mappedAt: new Date(),
    });
    const [courseA2] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId: connectionAId,
        provider: "google_classroom",
        externalId: "gc-a-2",
        name: "Art 4",
      })
      .returning();
    courseA2Id = courseA2.id;
    await db.insert(externalCourseMappings).values({ tenantId, externalCourseId: courseA2Id, mappingStatus: "PENDING" });

    const [topic] = await db
      .insert(externalTopics)
      .values({ tenantId, connectionId: connectionAId, externalCourseId: courseA1Id, externalId: "t-1", title: "Unit: Fractions", position: 0 })
      .returning();
    const [item] = await db
      .insert(externalClassworkItems)
      .values({
        tenantId,
        connectionId: connectionAId,
        provider: "google_classroom",
        externalCourseId: courseA1Id,
        externalId: "i-1",
        itemKind: "ASSIGNMENT",
        title: "Fractions worksheet",
        sourceState: "PUBLISHED",
        externalTopicId: topic.id,
        dueAt: new Date("2026-09-10T15:00:00Z"),
      })
      .returning();
    // One not-yet-resolved alignment (machine_state defaults RESOLVING) →
    // convergence counts.unreviewed=1; the readiness review_backlog counts
    // UNRESOLVED only, so this row leaves it READY at 0.
    await db.insert(externalContentAlignments).values({
      tenantId,
      classworkItemId: item.id,
      subject: "math",
      alignmentSource: "AUTO",
      reviewStatus: "PENDING",
    });

    // Sync cursor for connection A: stale success (100h ago).
    await db.insert(integrationSyncCursors).values({
      tenantId,
      connectionId: connectionAId,
      courseKey: "gc-a-1",
      resourceType: "COURSEWORK",
      status: "IDLE",
      lastIncrementalSyncAt: new Date(Date.now() - 100 * 3600_000),
    });

    // Connection B: one ERROR cursor (retryable) + one healthy cursor.
    const [courseB1] = await db
      .insert(externalCourses)
      .values({ tenantId, connectionId: connectionBId, provider: "google_classroom", externalId: courseB1ExternalId, name: "B One" })
      .returning();
    await db
      .insert(externalCourses)
      .values({ tenantId, connectionId: connectionBId, provider: "google_classroom", externalId: courseB2ExternalId, name: "B Two" });
    void courseB1;
    await db.insert(integrationSyncCursors).values([
      {
        tenantId,
        connectionId: connectionBId,
        courseKey: courseB1ExternalId,
        resourceType: "COURSEWORK",
        status: "ERROR",
        lastError: "boom",
      },
      {
        tenantId,
        connectionId: connectionBId,
        courseKey: courseB2ExternalId,
        resourceType: "COURSEWORK",
        status: "IDLE",
        lastIncrementalSyncAt: new Date(),
      },
    ]);
  });

  afterAll(async () => {
    await app.close();
    for (const t of [tenantId, otherTenantId]) {
      if (!t) continue;
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, t));
      for (const conn of [connectionAId, connectionBId]) {
        if (conn) await db.delete(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, conn));
      }
      await db.delete(integrationSyncCursors).where(eq(integrationSyncCursors.tenantId, t));
      await db.delete(externalCourses).where(eq(externalCourses.tenantId, t));
      await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, t));
      await db.delete(curriculumAssignments).where(eq(curriculumAssignments.tenantId, t));
      await db.delete(curriculumVersions).where(eq(curriculumVersions.tenantId, t));
      await db.delete(curriculumSources).where(eq(curriculumSources.tenantId, t));
      await db.delete(schoolCalendars).where(eq(schoolCalendars.tenantId, t));
      await db.delete(learners).where(eq(learners.tenantId, t));
      if (schoolId) await db.delete(classrooms).where(eq(classrooms.schoolId, schoolId));
      await db.delete(schools).where(eq(schools.tenantId, t));
      await db.delete(users).where(eq(users.tenantId, t));
      await db.delete(tenants).where(eq(tenants.id, t));
    }
    await closeDb(db);
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  // ── Readiness rollup ───────────────────────────────────────────────────────

  it("readiness: 403 for a TEACHER, 404 for an admin of another tenant", async () => {
    const forbidden = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
      headers: { authorization: `Bearer ${teacher1Token}` },
    });
    expect(forbidden.statusCode).toBe(403);
    const crossTenant = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
      headers: { authorization: `Bearer ${otherAdminToken}` },
    });
    expect(crossTenant.statusCode).toBe(404);
  });

  it("readiness: every row derives from seeded state (stale cursor → STALE, missing calendar, honest unknowns)", async () => {
    delete process.env.AIVO_FEATURE_CLASSROOM_SYNC_FOCUS;
    delete process.env.AIVO_KILL_CLASSROOM_SYNC_FOCUS;
    delete process.env.BRAIN_SVC_URL;

    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.rows).toHaveLength(12);
    expect(body.overall.total).toBe(12);

    expect(rowByKey(body, "provider_auth").state).toBe("READY");
    expect(rowByKey(body, "capabilities").state).toBe("READY");
    const mappings = rowByKey(body, "course_mappings");
    expect(mappings.state).toBe("READY");
    expect(mappings.detail).toContain("1 confirmed");
    // Google Classroom exposes no term dates, so the row says what to do.
    expect(rowByKey(body, "calendar")).toMatchObject({
      state: "CALENDAR_MISSING",
      detail:
        "1 of 1 mapped classroom(s) have no term dates — Google Classroom exposes no term or break dates; publish a school or district calendar",
    });
    expect(rowByKey(body, "curriculum_published").state).toBe("NO_AUTHORITATIVE_SOURCE");
    const freshness = rowByKey(body, "sync_freshness");
    expect(freshness.state).toBe("STALE");
    expect(freshness.detail).toContain("100h");
    expect(rowByKey(body, "review_backlog").state).toBe("READY");
    // BRAIN_SVC_URL is unset: the check cannot run and says so — no fabricated health.
    const resolver = rowByKey(body, "resolver_health");
    expect(resolver.state).toBe("unknown");
    expect(resolver.detail).toContain("BRAIN_SVC_URL");
    // Outbox truth depends on shared-DB traffic from other suites; the row
    // must exist with an honest state, not a specific verdict.
    expect(["READY", "BACKLOG", "unknown"]).toContain(rowByKey(body, "queue_outbox").state);
    const rollout = rowByKey(body, "rollout");
    expect(rollout.state).toBe("FEATURE_DISABLED");
    expect(rollout.detail).toContain("env default");
    expect(rowByKey(body, "kill_switch").state).toBe("READY");
    // 12 program_flags — staged activation is OBSERVABLE, not failed:
    // curriculumTargetV2 defaults on (READY) while the surface flags are
    // listed off, so an admin sees exactly which stage the tenant runs.
    const programFlags = rowByKey(body, "program_flags");
    expect(programFlags.state).toBe("READY");
    expect(programFlags.detail).toContain("curriculumTargetV2 on");
    expect(programFlags.detail).toContain("holidayPlans off");
    expect(body.overall.ready).toBeLessThan(12);
  });

  it("readiness: a killed curriculumTargetV2 degrades the program_flags row honestly", async () => {
    process.env.AIVO_KILL_CURRICULUM_TARGET_V2 = "true";
    try {
      const res = await app.inject({
        method: "GET",
        url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(200);
      const row = rowByKey(res.json(), "program_flags");
      expect(row.state).toBe("FEATURE_DISABLED");
      expect(row.detail).toContain("pre-program selection");
    } finally {
      delete process.env.AIVO_KILL_CURRICULUM_TARGET_V2;
    }
  });

  it("readiness: rows flip when the seeded state is fixed (fresh cursor, calendar, published curriculum, flags)", async () => {
    // Fix the world: fresh sync, a calendar, an active published assignment,
    // focus flag on, kill switch engaged.
    await db
      .update(integrationSyncCursors)
      .set({ lastIncrementalSyncAt: new Date() })
      .where(eq(integrationSyncCursors.connectionId, connectionAId));
    // IX03: row 4 is per mapped classroom now — a term-less LEARNER calendar
    // no longer reads READY; the mapped classroom needs a governing calendar
    // WITH terms (here a hand-entered CLASSROOM calendar).
    const [calendar] = await db
      .insert(schoolCalendars)
      .values({ tenantId, scopeType: "CLASSROOM", scopeId: classroom1Id, name: "2026–27" })
      .returning();
    await db
      .insert(schoolCalendarTerms)
      .values({ calendarId: calendar.id, termNumber: 1, title: "Fall", startDate: "2026-08-17", endDate: "2026-12-18" });
    const [source] = await db
      .insert(curriculumSources)
      .values({ tenantId, authorityType: "school", authorityName: "WS6 School", sourceType: "authored", createdBy: adminId })
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId,
        title: "Published Math 4",
        subject: "math",
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: adminId,
      })
      .returning();
    publishedVersionId = version.id;
    await db.insert(curriculumAssignments).values({
      curriculumVersionId: publishedVersionId,
      tenantId,
      scopeType: "CLASSROOM",
      scopeId: classroom1Id,
      subject: "math",
      effectiveFrom: "2026-08-01",
      status: "active",
      assignedBy: adminId,
    });
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_FOCUS = "true";

    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(rowByKey(body, "sync_freshness").state).toBe("READY");
    expect(rowByKey(body, "calendar")).toMatchObject({
      state: "READY",
      detail: "1/1 mapped classroom(s) have term dates (0 LMS-imported · 1 classroom · 0 school · 0 district)",
    });
    expect(rowByKey(body, "curriculum_published").state).toBe("READY_PUBLISHED_CURRICULUM");
    expect(rowByKey(body, "rollout").state).toBe("READY");
    expect(rowByKey(body, "kill_switch").state).toBe("READY");

    // Engage the kill: the base resolver applies AIVO_KILL_* itself, so the
    // rollout row reports the EFFECTIVE state (off) — not the raw env — and
    // the kill row names why. One env stops the feature everywhere at once.
    process.env.AIVO_KILL_CLASSROOM_SYNC_FOCUS = "true";
    try {
      const killed = await app.inject({
        method: "GET",
        url: `/api/classroom-sync/connections/${connectionAId}/readiness`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(killed.statusCode).toBe(200);
      const killedBody = killed.json();
      expect(rowByKey(killedBody, "rollout").state).toBe("FEATURE_DISABLED");
      const kill = rowByKey(killedBody, "kill_switch");
      expect(kill.state).toBe("FEATURE_DISABLED");
      expect(kill.detail).toContain("AIVO_KILL_CLASSROOM_SYNC_FOCUS");
    } finally {
      delete process.env.AIVO_KILL_CLASSROOM_SYNC_FOCUS;
    }
  });

  // ── Converge (send to teacher review) ─────────────────────────────────────

  it("converge: TEACHER is refused (admin-only mutation)", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionAId}/courses/${courseA1Id}/converge`,
      headers: { authorization: `Bearer ${teacher1Token}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("converge: 409 for a course whose mapping is not CONFIRMED", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionAId}/courses/${courseA2Id}/converge`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toContain("CONFIRMED");
  });

  let draftVersionId: string;

  it("converge: produces the NEEDS_REVIEW draft and returns the diff", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionAId}/courses/${courseA1Id}/converge`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.draftVersionId).toBeTruthy();
    expect(body.noop).toBe(false);
    expect(body.counts.units).toBe(1);
    expect(body.counts.objectives).toBe(1);
    draftVersionId = body.draftVersionId;

    const [draft] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, draftVersionId));
    expect(draft.status).toBe("NEEDS_REVIEW");

    const rerun = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionAId}/courses/${courseA1Id}/converge`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(rerun.statusCode).toBe(200);
    expect(rerun.json().noop).toBe(true);
    expect(rerun.json().draftVersionId).toBe(draftVersionId);
  });

  // ── Convergence overview ──────────────────────────────────────────────────

  it("convergence read: per mapped course — draft/published ids + review counts", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${connectionAId}/convergence`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // Only mapped (CONFIRMED/AUTO_MATCHED) courses appear — the PENDING one doesn't.
    expect(body.courses).toHaveLength(1);
    const row = body.courses[0];
    expect(row.externalCourseId).toBe(courseA1Id);
    expect(row.mappingStatus).toBe("CONFIRMED");
    expect(row.draftVersionId).toBe(draftVersionId);
    expect(row.publishedVersionId).toBe(publishedVersionId);
    expect(row.counts).toEqual({ approvedFocus: 0, supplemental: 0, unreviewed: 1 });
    expect(row.diffSummary).toBeTruthy();
  });

  // ── Retry failed ──────────────────────────────────────────────────────────

  it("retry-failed: re-runs ERROR cursors only — healthy resources are untouched", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionBId}/retry-failed`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.retried).toHaveLength(1);
    expect(body.retried[0].courseKey).toBe(courseB1ExternalId);
    expect(body.retried[0].resourceType).toBe("COURSEWORK");
    expect(body.skipped).toEqual([]);

    // Exactly one sync run was recorded (the ERROR course), scoped per-course.
    const logs = await db.select().from(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, connectionBId));
    expect(logs).toHaveLength(1);
    expect(logs[0].syncType).toBe("instructional.full");
  });

  it("retry-failed: no ERROR cursors → an honest empty result, no blanket sync", async () => {
    const res = await app.inject({
      method: "POST",
      url: `/api/classroom-sync/connections/${connectionAId}/retry-failed`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().retried).toEqual([]);
    const logs = await db.select().from(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, connectionAId));
    expect(logs).toHaveLength(0);
  });

  // ── Teacher module-changes ────────────────────────────────────────────────

  it("module-changes: requires externalCourseId", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/classroom-sync/teacher/module-changes",
      headers: { authorization: `Bearer ${teacher1Token}` },
    });
    expect(res.statusCode).toBe(400);
  });

  it("module-changes: LEARNER role is refused", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/module-changes?externalCourseId=${courseA1Id}`,
      headers: { authorization: `Bearer ${learnerToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("module-changes: a teacher whose classroom is NOT mapped to the course gets 404 (no existence leak)", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/module-changes?externalCourseId=${courseA1Id}`,
      headers: { authorization: `Bearer ${teacher2Token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it("module-changes: a cross-tenant caller gets 404", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/module-changes?externalCourseId=${courseA1Id}`,
      headers: { authorization: `Bearer ${otherAdminToken}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it("module-changes: the mapped teacher reads the latest convergence diff", async () => {
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/module-changes?externalCourseId=${courseA1Id}`,
      headers: { authorization: `Bearer ${teacher1Token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.externalCourseId).toBe(courseA1Id);
    expect(body.draftVersionId).toBe(draftVersionId);
    expect(body.status).toBe("NEEDS_REVIEW");
    expect(body.convergedAt).toBeTruthy();
    expect(Array.isArray(body.diff)).toBe(true);
    expect(body.summary).toBeTruthy();
  });

  it("module-changes: a never-converged course answers an honest empty diff", async () => {
    // Map the second connection's course to teacher1's classroom so the read
    // authorizes, without ever converging it.
    const [courseB1] = await db
      .select()
      .from(externalCourses)
      .where(eq(externalCourses.externalId, courseB1ExternalId))
      .limit(1);
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: courseB1.id,
      aivoClassId: classroom1Id,
      mappingStatus: "CONFIRMED",
      mappedBy: adminId,
      mappedAt: new Date(),
    });
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/module-changes?externalCourseId=${courseB1.id}`,
      headers: { authorization: `Bearer ${teacher1Token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.draftVersionId).toBeNull();
    expect(body.diff).toEqual([]);
    expect(body.summary).toBeNull();
  });
});
