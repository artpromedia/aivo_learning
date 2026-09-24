/**
 * LMS connector disconnect and imported-data delete, through the real
 * integration-svc app on real Postgres.
 *
 * Two district tenants each hold Google Classroom connections with an
 * encrypted grant and imported classwork: a course, topic, item, learner
 * assignment, submission mirror, and change-feed registration. The requests
 * go through the production routes (buildApp, real JWTs):
 *
 *   DELETE /api/integrations/disconnect/:connectionId
 *   DELETE /api/classroom-sync/connections/:connectionId/data
 *
 * Only Google is simulated (helpers/fake-google-provider.ts), at the fetch
 * boundary.
 *
 *   1. Another tenant's district admin, a same-tenant teacher and an
 *      anonymous caller are refused on both routes, and nothing changes.
 *   2. Imported-data delete tombstones everything imported through that
 *      connection. It deletes the connection's change-feed registration at
 *      the provider, with that connection's own grant. Other connections and
 *      the other tenant are untouched.
 *   3. Disconnect wipes the stored grant. No credential remains, the
 *      connection reads disconnected, and it can no longer sync.
 *   4. A retry queued before the disconnect is refused when it executes:
 *      no refresh, no provider call, no re-enqueue.
 *   5. After a disconnect, imported-data delete still unwinds every import.
 *      The registration it can no longer reach at the provider is reported
 *      (partial), not hidden.
 *   6. The other tenant's connection comes through all of it untouched.
 *
 * Certified by the P07 leg db-certification-integration. Ordinary runs
 * without a database skip; under AIVO_REQUIRE_DB_CERTIFICATION=1 a missing
 * DATABASE_URL fails the suite (helpers/db-gate.ts).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  externalClassworkItems,
  externalCourses,
  externalLearnerAssignments,
  externalSubmissions,
  externalTopics,
  integrationConnections,
  integrationNotificationRegistrations,
  integrationSyncLogs,
  learners,
  provisionTestDatabase,
  tenants,
  users,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { InMemorySyncQueue, type SyncJob } from "../queue/retry.js";
import { createSyncJobHandler } from "../queue/sync-job-handler.js";
import { decryptConnectionCredentials, encryptConnectionCredentials } from "../lib/credentials.js";
import { createFakeGoogleProvider, type FakeGoogleProvider } from "./helpers/fake-google-provider.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const CLIENT_ID = "aivo-test-google-client";
const CONNECTED_AT = new Date("2026-09-01T00:00:00.000Z");
const RUN = Math.random().toString(36).slice(2, 10);

interface Imports {
  courseId: string;
  topicId: string;
  itemId: string;
  assignmentId: string;
  submissionId: string;
  registrationId: string;
  providerRegistrationId: string;
}

interface Seeded {
  id: string;
  tenantId: string;
  grant: { accessToken: string; refreshToken: string };
  imports: Imports;
}

describe.skipIf(SKIP)("LMS connector disconnect + imported-data delete (real Postgres, real routes)", () => {
  let db: any;
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let provider: FakeGoogleProvider;

  let tenantA: string;
  let tenantB: string;
  let adminA: string;
  let adminB: string;
  let teacherA: string;
  let a1: Seeded;
  let a2: Seeded;
  let b1: Seeded;

  async function seedUser(tenantId: string, role: string, tag: string) {
    const [user] = await db
      .insert(users)
      .values({ tenantId, role, name: `${role} ${tag}`, email: `disc-${tag}-${RUN}@test.local` })
      .returning();
    return user.id as string;
  }

  async function seedConnection(tenantId: string, learnerId: string, tag: string): Promise<Seeded> {
    const grant = { accessToken: `at-${tag}-${RUN}`, refreshToken: `rt-${tag}-${RUN}` };
    const [connection] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: CONNECTED_AT,
        config: { syncMode: "classwork" },
        credentials: encryptConnectionCredentials({
          ...grant,
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
          scope: "https://www.googleapis.com/auth/classroom.courses.readonly",
        }),
      })
      .returning();
    const courseKey = `gc-${tag}-${RUN}`;
    const [course] = await db
      .insert(externalCourses)
      .values({ tenantId, connectionId: connection.id, provider: "google_classroom", externalId: courseKey, name: `Course ${tag}` })
      .returning();
    const [topic] = await db
      .insert(externalTopics)
      .values({ tenantId, connectionId: connection.id, externalCourseId: course.id, externalId: `topic-${tag}`, title: `Unit ${tag}` })
      .returning();
    const [item] = await db
      .insert(externalClassworkItems)
      .values({
        tenantId,
        connectionId: connection.id,
        provider: "google_classroom",
        externalCourseId: course.id,
        externalId: `cw-${tag}`,
        itemKind: "ASSIGNMENT",
        title: `Assignment ${tag}`,
        externalTopicId: topic.id,
      })
      .returning();
    const [assignment] = await db
      .insert(externalLearnerAssignments)
      .values({ tenantId, classworkItemId: item.id, learnerId, providerUserId: `pu-${tag}` })
      .returning();
    const [submission] = await db
      .insert(externalSubmissions)
      .values({ tenantId, classworkItemId: item.id, learnerId, externalId: `sub-${tag}`, sourceState: "TURNED_IN" })
      .returning();
    const providerRegistrationId = `reg-${tag}-${RUN}`;
    const [registration] = await db
      .insert(integrationNotificationRegistrations)
      .values({
        tenantId,
        connectionId: connection.id,
        courseKey,
        providerRegistrationId,
        feedType: "COURSE_WORK_CHANGES",
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 86_400_000),
      })
      .returning();
    return {
      id: connection.id,
      tenantId,
      grant,
      imports: {
        courseId: course.id,
        topicId: topic.id,
        itemId: item.id,
        assignmentId: assignment.id,
        submissionId: submission.id,
        registrationId: registration.id,
        providerRegistrationId,
      },
    };
  }

  /** Everything the two routes could change for one connection. */
  async function snapshot(c: Seeded) {
    const one = async (table: any, id: string) => {
      const [row] = await db.select().from(table).where(eq(table.id, id));
      return row;
    };
    const connection = await one(integrationConnections, c.id);
    const { imports } = c;
    const registration = await one(integrationNotificationRegistrations, imports.registrationId);
    return {
      status: connection.status as string,
      disconnectedAt: connection.disconnectedAt as Date | null,
      credentials: connection.credentials as any,
      deletedAt: {
        course: (await one(externalCourses, imports.courseId)).deletedAt,
        topic: (await one(externalTopics, imports.topicId)).deletedAt,
        item: (await one(externalClassworkItems, imports.itemId)).deletedAt,
        assignment: (await one(externalLearnerAssignments, imports.assignmentId)).deletedAt,
        submission: (await one(externalSubmissions, imports.submissionId)).deletedAt,
        registration: registration.deletedAt,
      },
      registrationStatus: registration.status as string,
    };
  }

  async function syncLogCount(connectionId: string): Promise<number> {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(integrationSyncLogs)
      .where(eq(integrationSyncLogs.connectionId, connectionId));
    return row.n;
  }

  function expectLive(s: Awaited<ReturnType<typeof snapshot>>) {
    for (const [name, deletedAt] of Object.entries(s.deletedAt)) expect(deletedAt, name).toBeNull();
    expect(s.registrationStatus).toBe("ACTIVE");
  }

  function expectTombstoned(s: Awaited<ReturnType<typeof snapshot>>) {
    for (const [name, deletedAt] of Object.entries(s.deletedAt)) expect(deletedAt, name).toBeInstanceOf(Date);
    expect(s.registrationStatus).toBe("DELETED");
  }

  const bearer = async (sub: string, role: string, tenantId: string) => ({
    authorization: `Bearer ${await signJWT({ sub, role, tenantId })}`,
  });

  beforeAll(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();

    const [ta] = await db.insert(tenants).values({ name: `Disconnect district A ${RUN}`, type: "B2B_DISTRICT" }).returning();
    const [tb] = await db.insert(tenants).values({ name: `Disconnect district B ${RUN}`, type: "B2B_DISTRICT" }).returning();
    tenantA = ta.id;
    tenantB = tb.id;
    adminA = await seedUser(tenantA, "DISTRICT_ADMIN", "admin-a");
    adminB = await seedUser(tenantB, "DISTRICT_ADMIN", "admin-b");
    teacherA = await seedUser(tenantA, "TEACHER", "teacher-a");
    const learnerFor = async (tenantId: string, tag: string) => {
      const parent = await seedUser(tenantId, "PARENT", `parent-${tag}`);
      const learnerUser = await seedUser(tenantId, "LEARNER", `learner-${tag}`);
      const [learner] = await db.insert(learners).values({ tenantId, userId: learnerUser, parentId: parent, name: `Learner ${tag}` }).returning();
      return learner.id as string;
    };
    const learnerA = await learnerFor(tenantA, "a");
    const learnerB = await learnerFor(tenantB, "b");
    a1 = await seedConnection(tenantA, learnerA, "a1");
    a2 = await seedConnection(tenantA, learnerA, "a2");
    b1 = await seedConnection(tenantB, learnerB, "b1");
  });

  afterAll(async () => {
    await app?.close();
    await teardown?.();
  });

  beforeEach(() => {
    // Imported-data delete is deliberately not behind the classroomSync flag:
    // operators can always unwind. Prove it with the flag OFF.
    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "false");
    vi.stubEnv("AIVO_FEATURE_SIS_SYNC", "true");
    vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT_ID);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "aivo-test-google-secret");
    provider = createFakeGoogleProvider({ clientId: CLIENT_ID });
    for (const c of [a1, a2, b1]) provider.validAccessTokens.add(c.grant.accessToken);
    vi.stubGlobal("fetch", provider.fetch);
  });

  afterEach(() => {
    expect(provider.unexpected).toEqual([]);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("another tenant's district admin, a teacher and an anonymous caller are refused on both routes, and nothing changes", async () => {
    const before = await snapshot(a1);
    const otherAdmin = await bearer(adminB, "DISTRICT_ADMIN", tenantB);
    const teacher = await bearer(teacherA, "TEACHER", tenantA);
    const routes = [
      `/api/integrations/disconnect/${a1.id}`,
      `/api/classroom-sync/connections/${a1.id}/data`,
    ];
    for (const url of routes) {
      const cross = await app.inject({ method: "DELETE", url, headers: otherAdmin });
      expect(cross.statusCode, `${url} cross-tenant`).toBe(404);
      const byTeacher = await app.inject({ method: "DELETE", url, headers: teacher });
      expect(byTeacher.statusCode, `${url} teacher`).toBe(403);
      const anonymous = await app.inject({ method: "DELETE", url });
      expect(anonymous.statusCode, `${url} anonymous`).toBe(401);
    }
    expect(await snapshot(a1)).toEqual(before);
    expect(decryptConnectionCredentials(before.credentials)).toMatchObject(a1.grant);
    expect(provider.providerRequests).toEqual([]);
    expect(await syncLogCount(a1.id)).toBe(0);
  });

  it("imported-data delete tombstones every record imported through that connection and deletes its provider registration, touching nothing else", async () => {
    const a1Before = await snapshot(a1);
    const res = await app.inject({
      method: "DELETE",
      url: `/api/classroom-sync/connections/${a1.id}/data`,
      headers: await bearer(adminA, "DISTRICT_ADMIN", tenantA),
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ status: "completed", counts: { registrationsDeleted: 1, coursesTombstoned: 1 }, errors: [] });

    // The registration is deleted at the provider with THIS connection's grant.
    expect(provider.providerRequests).toEqual([
      {
        method: "DELETE",
        path: `/registrations/${a1.imports.providerRegistrationId}`,
        authorization: `Bearer ${a1.grant.accessToken}`,
        status: 200,
      },
    ]);
    const after = await snapshot(a1);
    expectTombstoned(after);
    // Deleting imports is not a disconnect: the grant and status stay.
    expect(after.status).toBe("active");
    expect(after.credentials).toEqual(a1Before.credentials);
    const [log] = await db.select().from(integrationSyncLogs).where(eq(integrationSyncLogs.id, body.syncId));
    expect(log).toMatchObject({ connectionId: a1.id, syncType: "instructional.delete", status: "completed" });

    expectLive(await snapshot(a2));
    expectLive(await snapshot(b1));
  });

  it("disconnect wipes the stored grant: no credential remains, the connection reads disconnected, and it can no longer sync", async () => {
    const admin = await bearer(adminA, "DISTRICT_ADMIN", tenantA);
    const a2Before = await snapshot(a2);
    const res = await app.inject({ method: "DELETE", url: `/api/integrations/disconnect/${a1.id}`, headers: admin });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ status: "disconnected", connectionId: a1.id });

    const after = await snapshot(a1);
    expect(after.status).toBe("disconnected");
    expect(after.disconnectedAt).toBeInstanceOf(Date);
    expect(after.credentials).toEqual({});
    const raw = JSON.stringify(after.credentials);
    expect(raw).not.toContain(a1.grant.accessToken);
    expect(raw).not.toContain(a1.grant.refreshToken);
    expect(raw).not.toContain("envelope");

    const read = await app.inject({ method: "GET", url: `/api/integrations/connection/${a1.id}`, headers: admin });
    expect(read.statusCode).toBe(200);
    expect(read.json()).toMatchObject({ id: a1.id, status: "disconnected", hasCredentials: false });
    expect(read.json().credentials).toBeUndefined();

    const sync = await app.inject({ method: "POST", url: `/api/integrations/sync/${a1.id}`, headers: admin, payload: {} });
    expect(sync.statusCode).toBe(400);
    expect(sync.json().error).toMatch(/status: disconnected/);

    // Only that connection: the tenant's other connection keeps its grant.
    expect(await snapshot(a2)).toEqual(a2Before);
    expect(decryptConnectionCredentials(a2Before.credentials)).toMatchObject(a2.grant);
    expect(provider.providerRequests).toEqual([]);
    expect(provider.tokenRequests).toEqual([]);
  });

  it("a retry queued before the disconnect is refused when it executes: no refresh, no provider call, no re-enqueue", async () => {
    // Queued while a2 was live, bound to its current grant generation.
    const [log] = await db
      .insert(integrationSyncLogs)
      .values({ connectionId: a2.id, syncType: "instructional.discovery", status: "pending" })
      .returning();
    const job: SyncJob = {
      type: "instructional.discovery",
      tenantId: tenantA,
      connectorId: "google_classroom",
      connectionId: a2.id,
      grantGeneration: CONNECTED_AT.toISOString(),
      syncLogId: log.id,
      attempt: 2,
    };
    const res = await app.inject({
      method: "DELETE",
      url: `/api/integrations/disconnect/${a2.id}`,
      headers: await bearer(adminA, "DISTRICT_ADMIN", tenantA),
    });
    expect(res.statusCode, res.body).toBe(200);

    vi.stubEnv("AIVO_FEATURE_CLASSROOM_SYNC", "true");
    const queue = new InMemorySyncQueue();
    const events: any[] = [];
    const logger = { info: (m: any) => events.push(m), warn: (m: any) => events.push(m), error: (m: any) => events.push(m) };
    await createSyncJobHandler({ db, queue, logger })(job);

    expect(queue.jobs).toEqual([]);
    expect(provider.tokenRequests).toEqual([]);
    expect(provider.providerRequests).toEqual([]);
    const [refused] = await db.select().from(integrationSyncLogs).where(eq(integrationSyncLogs.id, log.id));
    expect(refused.status).toBe("failed");
    expect(refused.details).toMatchObject({ bindingViolation: true });
    expect(JSON.stringify(refused.errors)).toMatch(/disconnected/);
    expect((await snapshot(a2)).credentials).toEqual({});
  });

  it("after a disconnect, imported-data delete still unwinds every import and reports the registration it can no longer reach", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: `/api/classroom-sync/connections/${a2.id}/data`,
      headers: await bearer(adminA, "DISTRICT_ADMIN", tenantA),
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body.status).toBe("partial");
    expect(body.counts).toMatchObject({ registrationsDeleted: 1, coursesTombstoned: 1 });
    expect(body.errors).toHaveLength(1);
    expect(body.errors[0].message).toContain(`registration delete gc-a2-${RUN}`);
    expect(body.errors[0].message).toMatch(/no access token/);
    // Nothing reached the provider: the wiped grant is not resurrected or refreshed.
    expect(provider.providerRequests).toEqual([]);
    expect(provider.tokenRequests).toEqual([]);

    const after = await snapshot(a2);
    expectTombstoned(after);
    expect(after.status).toBe("disconnected");
    expect(after.credentials).toEqual({});
  });

  it("the other tenant's connection came through all of it untouched", async () => {
    const b = await snapshot(b1);
    expectLive(b);
    expect(b.status).toBe("active");
    expect(b.disconnectedAt).toBeNull();
    expect(decryptConnectionCredentials(b.credentials)).toMatchObject(b1.grant);
    expect(await syncLogCount(b1.id)).toBe(0);
  });
});
