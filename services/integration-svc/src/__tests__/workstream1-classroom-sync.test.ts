/**
 * Workstream 1 — Classroom Sync, Instructional Focus, Disconnect Cleanup,
 * Co-Teacher Sync, and District Readiness Tenant Gating tests.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  classroomCoTeachers,
  classroomEnrollments,
  classrooms,
  districtSettings,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  integrationNotificationRegistrations,
  integrationRosterMappings,
  learnerInstructionalQueue,
  learners,
  provisionTestDatabase,
  resolveTeacherLink,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { buildGoogleClassroomOAuthScopes } from "../routes/connectors.js";
import { syncClassroomCoTeachersForConnection } from "../instructional/co-teachers.js";
import { encryptConnectionCredentials } from "../lib/credentials.js";
import { InMemorySyncQueue } from "../queue/retry.js";
import { createFakeGoogleProvider, type FakeGoogleProvider } from "./helpers/fake-google-provider.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = Math.random().toString(36).slice(2, 10);

describe("buildGoogleClassroomOAuthScopes (Deliverable 1)", () => {
  const baseFlags = {
    classroomSync: true,
    classroomSyncSubmissions: false,
    classroomSyncCalendars: false,
    classroomSyncFocus: false,
    classroomSyncNotifications: false,
  };

  it("requests only read-only pilot scopes when classroomSync is ON and sub-flags are OFF", () => {
    const scopes = buildGoogleClassroomOAuthScopes({
      syncFlags: baseFlags,
      syncMode: "classwork",
    });

    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.courses.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.rosters.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.student-submissions.students.readonly");
    expect(scopes).not.toContain("https://www.googleapis.com/auth/classroom.announcements.readonly");
    expect(scopes).toContain("https://www.googleapis.com/auth/classroom.topics.readonly");
    expect(scopes).not.toContain("https://www.googleapis.com/auth/classroom.coursework.students");
    expect(scopes).not.toContain("https://www.googleapis.com/auth/classroom.push-notifications");
  });

  it("withholds classroom.coursework.students unless classroomSyncSubmissions + classwork_submissions + SUBMISSION_WRITE policy all hold", () => {
    const writePolicy: any = {
      allowed: true,
      capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ", "SUBMISSION_WRITE"],
    };
    const readOnlyPolicy: any = {
      allowed: true,
      capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ"],
    };

    // Flag ON, policy allows write, but mode is "classwork" -> withheld
    expect(
      buildGoogleClassroomOAuthScopes({
        syncFlags: { ...baseFlags, classroomSyncSubmissions: true },
        syncMode: "classwork",
        providerPolicy: writePolicy,
      }),
    ).not.toContain("https://www.googleapis.com/auth/classroom.coursework.students");

    // Flag ON, mode is "classwork_submissions", but policy lacks SUBMISSION_WRITE -> withheld
    expect(
      buildGoogleClassroomOAuthScopes({
        syncFlags: { ...baseFlags, classroomSyncSubmissions: true },
        syncMode: "classwork_submissions",
        providerPolicy: readOnlyPolicy,
      }),
    ).not.toContain("https://www.googleapis.com/auth/classroom.coursework.students");

    // All three satisfied -> granted
    expect(
      buildGoogleClassroomOAuthScopes({
        syncFlags: { ...baseFlags, classroomSyncSubmissions: true },
        syncMode: "classwork_submissions",
        providerPolicy: writePolicy,
      }),
    ).toContain("https://www.googleapis.com/auth/classroom.coursework.students");
  });

  it("requests classroom.push-notifications only when classroomSyncNotifications is ON", () => {
    expect(
      buildGoogleClassroomOAuthScopes({
        syncFlags: { ...baseFlags, classroomSyncNotifications: true },
        syncMode: "classwork",
      }),
    ).toContain("https://www.googleapis.com/auth/classroom.push-notifications");
  });
});

describe.skipIf(SKIP)("Workstream 1 Classroom Sync DB integration", () => {
  let db: any;
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let provider: FakeGoogleProvider;

  beforeAll(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  beforeEach(() => {
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", "ws1-internal-secret");
    vi.stubEnv("GOOGLE_CLIENT_ID", "ws1-google-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "ws1-google-secret");
    provider = createFakeGoogleProvider({ clientId: "ws1-google-client" });
    vi.stubGlobal("fetch", provider.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("revokes upstream push feed BEFORE wiping credentials on disconnect when push-notifications scope is granted", async () => {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `WS1 Push Disconnect ${RUN}`, type: "B2B_DISTRICT" })
      .returning();
    const [admin] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        role: "DISTRICT_ADMIN",
        name: "Admin",
        email: `ws1-admin-${RUN}@test.local`,
      })
      .returning();

    const accessToken = `at-push-${RUN}`;
    provider.validAccessTokens.add(accessToken);

    const [conn] = await db
      .insert(integrationConnections)
      .values({
        tenantId: tenant.id,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: new Date(),
        config: { syncMode: "classwork" },
        credentials: encryptConnectionCredentials({
          accessToken,
          refreshToken: `rt-push-${RUN}`,
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
          scope:
            "https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.push-notifications",
        }),
      })
      .returning();

    const [reg] = await db
      .insert(integrationNotificationRegistrations)
      .values({
        tenantId: tenant.id,
        connectionId: conn.id,
        courseKey: `gc-push-${RUN}`,
        providerRegistrationId: `reg-push-${RUN}`,
        feedType: "COURSE_WORK_CHANGES",
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning();

    const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", tenantId: tenant.id });
    const res = await app.inject({
      method: "DELETE",
      url: `/api/integrations/disconnect/${conn.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);

    expect(provider.providerRequests).toEqual([
      {
        method: "DELETE",
        path: `/registrations/reg-push-${RUN}`,
        authorization: `Bearer ${accessToken}`,
        status: 200,
      },
    ]);

    const [updatedReg] = await db
      .select()
      .from(integrationNotificationRegistrations)
      .where(eq(integrationNotificationRegistrations.id, reg.id));
    expect(updatedReg.status).toBe("EXPIRED");
    expect(updatedReg.deletedAt).toBeInstanceOf(Date);

    const [updatedConn] = await db
      .select()
      .from(integrationConnections)
      .where(eq(integrationConnections.id, conn.id));
    expect(updatedConn.status).toBe("disconnected");
    expect(updatedConn.credentials).toEqual({});
  });

  it("links and unlinks roster access for synced co-teachers on mapped courses", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `WS1 CoTeachers ${RUN}`, type: "B2B_DISTRICT" })
      .returning();
    const [school] = await db
      .insert(schools)
      .values({ tenantId: tenant.id, name: "Oak Elementary" })
      .returning();
    const [admin] = await db.insert(users).values({ tenantId: tenant.id, role: "SCHOOL_ADMIN", name: "School Admin" }).returning();
    const [primaryTeacher] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        role: "TEACHER",
        name: "Primary Teacher",
        email: `ws1-t1-${RUN}@test.local`,
      })
      .returning();
    const [coTeacher] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        role: "TEACHER",
        name: "Co Teacher",
        email: `ws1-t2-${RUN}@test.local`,
      })
      .returning();
    const [classroom] = await db
      .insert(classrooms)
      .values({
        tenantId: tenant.id,
        schoolId: school.id,
        name: "Grade 5 Math",
        teacherId: primaryTeacher.id,
      })
      .returning();
    const [learnerUser] = await db.insert(users).values({ tenantId: tenant.id, role: "LEARNER", name: "Synthetic Student" }).returning();
    const [parent] = await db.insert(users).values({ tenantId: tenant.id, role: "PARENT", name: "Synthetic Parent" }).returning();
    const [learner] = await db.insert(learners).values({
      tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Synthetic Student",
    }).returning();
    await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id });
    const [conn] = await db
      .insert(integrationConnections)
      .values({
        tenantId: tenant.id,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        config: { syncMode: "classwork" },
        credentials: {},
      })
      .returning();
    const [extCourse] = await db
      .insert(externalCourses)
      .values({
        tenantId: tenant.id,
        connectionId: conn.id,
        provider: "google_classroom",
        externalId: `ext-course-${RUN}`,
        name: "Grade 5 Math",
        ownerExternalId: `ext-t1-${RUN}`,
        metadata: { teacherExternalIds: [`ext-t1-${RUN}`, `ext-t2-${RUN}`] },
      })
      .returning();
    await db.insert(externalCourseMappings).values({
      tenantId: tenant.id,
      externalCourseId: extCourse.id,
      aivoClassId: classroom.id,
      schoolId: school.id,
      mappingStatus: "CONFIRMED",
    });
    const [, coMapping] = await db.insert(integrationRosterMappings).values([
      {
        connectionId: conn.id,
        externalId: `ext-t1-${RUN}`,
        externalType: "teacher",
        aivoId: primaryTeacher.id,
        aivoType: "user",
      },
      {
        connectionId: conn.id,
        externalId: `ext-t2-${RUN}`,
        externalType: "teacher",
        aivoType: "user",
      },
    ]).returning();

    const token = await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", tenantId: tenant.id });
    const url = `/api/classroom-sync/school/people/${coMapping.id}/link`;
    const headers = { authorization: `Bearer ${token}` };
    const linked = await app.inject({ method: "POST", url, headers, payload: { aivoId: coTeacher.id } });
    expect(linked.statusCode, linked.body).toBe(200);
    expect(linked.json()).toMatchObject({ mapping: { aivoId: coTeacher.id, linked: true } });

    const rows = await db
      .select()
      .from(classroomCoTeachers)
      .where(eq(classroomCoTeachers.classroomId, classroom.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(coTeacher.id);
    expect(rows[0].status).toBe("active");
    const principal = { sub: coTeacher.id, tenantId: tenant.id };
    expect(await resolveTeacherLink(db, principal, learner.id)).toMatchObject({ allow: true, relationship: "district_teacher" });
    expect(await syncClassroomCoTeachersForConnection(db, conn, { actorUserId: primaryTeacher.id })).toMatchObject({ added: 0 });
    const unlinked = await app.inject({ method: "DELETE", url, headers });
    expect(unlinked.statusCode, unlinked.body).toBe(200);
    expect(unlinked.json()).toMatchObject({ mapping: { aivoId: null, linked: false } });
    expect(await resolveTeacherLink(db, principal, learner.id)).toMatchObject({ allow: false });
  });

  it("gates instructional focus per-tenant and honors AIVO_KILL_CLASSROOM_SYNC_FOCUS immediately", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "false");
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC_FOCUS", "false");

    const [tenantOn] = await db
      .insert(tenants)
      .values({ name: `WS1 Focus ON ${RUN}`, type: "B2B_DISTRICT" })
      .returning();
    const [tenantOff] = await db
      .insert(tenants)
      .values({ name: `WS1 Focus OFF ${RUN}`, type: "B2B_DISTRICT" })
      .returning();

    await db.insert(districtSettings).values([
      {
        tenantId: tenantOn.id,
        featureOverrides: { classroomSync: true, classroomSyncFocus: true },
      },
      {
        tenantId: tenantOff.id,
        featureOverrides: { classroomSync: true, classroomSyncFocus: false },
      },
    ]);

    const seedLearnerQueue = async (tenantId: string, tag: string) => {
      const [parent] = await db
        .insert(users)
        .values({ tenantId, role: "PARENT", name: "Parent", email: `ws1-p-${tag}-${RUN}@test.local` })
        .returning();
      const [lu] = await db
        .insert(users)
        .values({ tenantId, role: "LEARNER", name: "Learner", email: `ws1-l-${tag}-${RUN}@test.local` })
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId, userId: lu.id, parentId: parent.id, name: `Learner ${tag}` })
        .returning();
      const [conn] = await db
        .insert(integrationConnections)
        .values({
          tenantId,
          connectorId: "google_classroom",
          connectorName: "Google Classroom",
          connectorType: "lms",
          status: "active",
          credentials: {},
        })
        .returning();
      const [course] = await db
        .insert(externalCourses)
        .values({
          tenantId,
          connectionId: conn.id,
          provider: "google_classroom",
          externalId: `c-${tag}-${RUN}`,
          name: `Course ${tag}`,
        })
        .returning();
      const [item] = await db
        .insert(externalClassworkItems)
        .values({
          tenantId,
          connectionId: conn.id,
          provider: "google_classroom",
          externalCourseId: course.id,
          externalId: `cw-${tag}-${RUN}`,
          itemKind: "ASSIGNMENT",
          title: `Focus Item ${tag}`,
        })
        .returning();
      await db.insert(learnerInstructionalQueue).values({
        tenantId,
        learnerId: learner.id,
        itemKey: `cw-${tag}-${RUN}`,
        classworkItemId: item.id,
        sourceType: "EXTERNAL_ASSIGNMENT",
        priority: 100,
        priorityReason: "DUE_SOON",
        state: "ACTIVE",
        provenance: { provider: "google_classroom" },
      });
      return learner.id as string;
    };

    const learnerOn = await seedLearnerQueue(tenantOn.id, "on");
    const learnerOff = await seedLearnerQueue(tenantOff.id, "off");

    const [onQueue] = await db
      .select()
      .from(learnerInstructionalQueue)
      .where(eq(learnerInstructionalQueue.learnerId, learnerOn));
    const [onItem] = await db
      .select()
      .from(externalClassworkItems)
      .where(eq(externalClassworkItems.id, onQueue.classworkItemId));
    const description = `<script>steal()</script><p>Method: ${"Use the number line carefully. ".repeat(80)}</p><a href="https://example.test/lesson">Open lesson</a>\u0001`;
    await db
      .update(externalClassworkItems)
      .set({ description })
      .where(eq(externalClassworkItems.id, onItem.id));
    const [aligned] = await db
      .insert(externalContentAlignments)
      .values({
        tenantId: tenantOn.id,
        classworkItemId: onItem.id,
        alignmentSource: "TEACHER",
        machineState: "ALIGNED",
        reviewStatus: "APPROVED",
      })
      .returning();
    await db
      .update(learnerInstructionalQueue)
      .set({ alignmentId: aligned.id })
      .where(eq(learnerInstructionalQueue.id, onQueue.id));

    const [onCourse] = await db
      .select()
      .from(externalCourses)
      .where(eq(externalCourses.tenantId, tenantOn.id))
      .limit(1);
    const [onConnection] = await db
      .select()
      .from(integrationConnections)
      .where(eq(integrationConnections.tenantId, tenantOn.id))
      .limit(1);
    const [unalignedItem] = await db
      .insert(externalClassworkItems)
      .values({
        tenantId: tenantOn.id,
        connectionId: onConnection.id,
        provider: "google_classroom",
        externalCourseId: onCourse.id,
        externalId: `cw-un-aligned-${RUN}`,
        itemKind: "ASSIGNMENT",
        title: "Unaligned Item",
        description: "Unaligned instructions must not be returned.",
      })
      .returning();
    await db.insert(learnerInstructionalQueue).values({
      tenantId: tenantOn.id,
      learnerId: learnerOn,
      itemKey: `cw-un-aligned-${RUN}`,
      classworkItemId: unalignedItem.id,
      sourceType: "EXTERNAL_ASSIGNMENT",
      priority: 101,
      priorityReason: "DUE_SOON",
      state: "ACTIVE",
      provenance: { provider: "google_classroom" },
    });

    const headers = { authorization: "Bearer ws1-internal-secret" };

    const resOn = await app.inject({
      method: "GET",
      url: `/api/internal/classroom-sync/learners/${learnerOn}/instructional-focus`,
      headers,
    });
    expect(resOn.statusCode).toBe(200);
    expect(resOn.json().focusEnabled).toBe(true);
    expect(resOn.json().entries).toHaveLength(2);
    const entries = resOn.json().entries;
    const alignedEntry = entries.find((entry: any) => entry.item?.id === onItem.id);
    const method = alignedEntry?.item?.teacherMaterial;
    expect(method).toHaveLength(1);
    expect(method[0]).toMatchObject({
      kind: "method",
      anchor: { documentId: onItem.id, page: null, section: onItem.title },
      unitId: onItem.id,
      objectiveId: null,
    });
    expect(method[0].text.length).toBeLessThanOrEqual(1200);
    expect(method[0].text).not.toMatch(/<|steal\(\)|https:\/\/|example\.test/);
    expect(method[0].contentHash).toMatch(/^[a-f0-9]{64}$/);
    const unalignedEntry = entries.find((entry: any) => entry.item?.id === unalignedItem.id);
    expect(unalignedEntry.item).not.toHaveProperty("teacherMaterial");

    const resOff = await app.inject({
      method: "GET",
      url: `/api/internal/classroom-sync/learners/${learnerOff}/instructional-focus`,
      headers,
    });
    expect(resOff.statusCode).toBe(200);
    expect(resOff.json()).toEqual({ learnerId: learnerOff, focusEnabled: false, entries: [] });

    // Engage platform kill switch -> Tenant ON immediately stops serving focus
    vi.stubEnv("AIVO_KILL_CLASSROOM_SYNC_FOCUS", "true");
    const resKilled = await app.inject({
      method: "GET",
      url: `/api/internal/classroom-sync/learners/${learnerOn}/instructional-focus`,
      headers,
    });
    expect(resKilled.statusCode).toBe(200);
    expect(resKilled.json()).toEqual({ learnerId: learnerOn, focusEnabled: false, entries: [] });
  });

  it("allows district readiness endpoint when tenant districtReadinessCenter is ON even if classroomSync is OFF, unless killed", async () => {
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "false");
    vi.stubEnv("AIVO_FEATURE_DISTRICT_READINESS_CENTER", "false");

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `WS1 Readiness ${RUN}`, type: "B2B_DISTRICT" })
      .returning();
    const [admin] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        role: "DISTRICT_ADMIN",
        name: "Readiness Admin",
        email: `ws1-radmin-${RUN}@test.local`,
      })
      .returning();
    await db.insert(districtSettings).values({
      tenantId: tenant.id,
      featureOverrides: { districtReadinessCenter: true, classroomSync: false },
    });
    const [conn] = await db
      .insert(integrationConnections)
      .values({
        tenantId: tenant.id,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        credentials: {},
      })
      .returning();

    const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", tenantId: tenant.id });
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${conn.id}/readiness`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().rows).toHaveLength(12);

    vi.stubEnv("AIVO_KILL_DISTRICT_READINESS_CENTER", "true");
    const killed = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/connections/${conn.id}/readiness`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(killed.statusCode).toBe(409);
  });
});
