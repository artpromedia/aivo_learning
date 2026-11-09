/**
 * B04 (2026-09-17 final pack): GET /api/classroom-sync/teacher/items/:itemId/learners
 * checked teacher role + item tenant but NOT the teacher's relationship to
 * the mapped class, then returned learner names, due dates and progress —
 * a same-district unrelated teacher could read a sibling class's roster.
 *
 * Real-database cases (skipped without DATABASE_URL):
 *   - the teacher of the mapped class still reads the roster;
 *   - a same-tenant teacher with no relationship to the class gets 404
 *     (no existence leak) and no learner data;
 *   - a teacher gets 404 when the course has no confirmed class mapping.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { dbSuiteSkip } from "./helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

interface Harness {
  app: FastifyInstance;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  itemId: string;
  unmappedItemId: string;
  ownerToken: string;
  strangerToken: string;
  learnerName: string;
}

let harness: Harness | null = null;

async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const {
    tenants,
    users,
    schools,
    classrooms,
    learners,
    integrationConnections,
    externalCourses,
    externalClassworkItems,
    externalCourseMappings,
    externalLearnerAssignments,
  } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerClassroomSyncRoutes } = await import("../routes/classroom-sync.js");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerClassroomSyncRoutes(app as any, db, null as any);
  await app.ready();

  const tenantId = randomUUID();
  await db.insert(tenants).values({
    id: tenantId,
    name: "B04 Tenant",
    slug: `b04-${tenantId.slice(0, 8)}`,
  });
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        name,
        role,
        email: `${name}-${randomUUID().slice(0, 8)}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const owner = await mkUser("TEACHER", "b04-owner");
  const stranger = await mkUser("TEACHER", "b04-stranger");
  const parent = await mkUser("PARENT", "b04-parent");

  const [school] = await db
    .insert(schools)
    .values({ tenantId, name: "B04 School" } as any)
    .returning();
  const [classroom] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "B04 Class", teacherId: owner.id })
    .returning();

  const learnerUser = await mkUser("LEARNER", "b04-learner-user");
  const learnerName = `B04 Learner ${randomUUID().slice(0, 8)}`;
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: learnerName } as any)
    .returning();

  const connectionId = randomUUID();
  await db.insert(integrationConnections).values({
    id: connectionId,
    tenantId,
    connectorId: "google_classroom",
    connectorName: "Google Classroom",
    connectorType: "lms",
    status: "active",
    connectedAt: new Date("2026-09-01T00:00:00.000Z"),
    credentials: {},
    config: { syncMode: "classwork" },
  });
  const mkCourse = async (name: string) => {
    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: `course-${randomUUID().slice(0, 8)}`,
        name,
      } as any)
      .returning();
    return course as { id: string };
  };
  const mappedCourse = await mkCourse("Mapped course");
  const unmappedCourse = await mkCourse("Unmapped course");
  await db.insert(externalCourseMappings).values({
    tenantId,
    externalCourseId: mappedCourse.id,
    aivoClassId: classroom.id,
    mappingStatus: "CONFIRMED",
  } as any);

  const mkItem = async (courseId: string, title: string) => {
    const [item] = await db
      .insert(externalClassworkItems)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalCourseId: courseId,
        externalId: `item-${randomUUID().slice(0, 8)}`,
        itemKind: "ASSIGNMENT",
        title,
      } as any)
      .returning();
    return item as { id: string };
  };
  const item = await mkItem(mappedCourse.id, "Mapped item");
  const unmappedItem = await mkItem(unmappedCourse.id, "Unmapped item");
  await db.insert(externalLearnerAssignments).values({
    tenantId,
    classworkItemId: item.id,
    learnerId: learner.id,
    providerUserId: "prov-user-1",
    sourceState: "ASSIGNED",
  } as any);
  // Round 2 / R: a learner released from the district (left / graduated)
  // keeps their old assignment row but is no longer on the teacher's roster.
  const releasedUser = await mkUser("LEARNER", "b04-released-user");
  const [releasedLearner] = await db
    .insert(learners)
    .values({
      tenantId,
      userId: releasedUser.id,
      parentId: parent.id,
      name: `B04 Released ${randomUUID().slice(0, 8)}`,
      districtReleasedAt: new Date(),
    } as any)
    .returning();
  await db.insert(externalLearnerAssignments).values({
    tenantId,
    classworkItemId: item.id,
    learnerId: releasedLearner.id,
    providerUserId: "prov-user-2",
    sourceState: "ASSIGNED",
  } as any);

  const ownerToken = await signJWT({ sub: owner.id, role: "TEACHER", tenantId }, "10m");
  const strangerToken = await signJWT({ sub: stranger.id, role: "TEACHER", tenantId }, "10m");

  return {
    app,
    db,
    teardown: async () => {
      await app.close();
      await teardown();
    },
    tenantId,
    itemId: item.id,
    unmappedItemId: unmappedItem.id,
    ownerToken,
    strangerToken,
    learnerName,
  };
}

beforeAll(async () => {
  if (SKIP) return;
  process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
  harness = await seed();
});

afterAll(async () => {
  delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
  await harness?.teardown();
  harness = null;
});

describe.skipIf(SKIP)("teacher/items/:itemId/learners class authority (B04)", () => {
  it("the teacher of the mapped class reads the learner roster", async () => {
    const { app, itemId, ownerToken, learnerName } = harness!;
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/items/${itemId}/learners`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.learners).toHaveLength(1);
    expect(body.learners[0].name).toBe(learnerName);
    expect(body.learners[0].received).toBe(true);
  });

  it("a same-tenant unrelated teacher is refused with 404 and no learner data", async () => {
    const { app, itemId, strangerToken, learnerName } = harness!;
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/items/${itemId}/learners`,
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    expect(res.statusCode).toBe(404);
    expect(res.body).not.toContain(learnerName);
  });

  it("404 when the item's course has no confirmed class mapping", async () => {
    const { app, unmappedItemId, ownerToken } = harness!;
    const res = await app.inject({
      method: "GET",
      url: `/api/classroom-sync/teacher/items/${unmappedItemId}/learners`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(res.statusCode).toBe(404);
  });
});
