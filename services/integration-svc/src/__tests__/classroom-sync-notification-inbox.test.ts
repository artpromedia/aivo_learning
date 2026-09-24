/**
 * R06 (2026-09-17 recheck): the Google push route recorded an event as
 * PROCESSED before enqueueing — a Redis failure (or a crash in the window)
 * made the redelivery read the dedup row and acknowledge WITHOUT restoring
 * the job. It also resolved "the first course row sharing an externalId"
 * instead of the exact notification registrations, so two legitimate
 * connections to one upstream course collapsed onto an arbitrary one.
 *
 * Real-database cases (skipped without DATABASE_URL):
 *   - enqueue failure keeps the event recoverable; the redelivery converges;
 *   - two registered connections each get their own bound delta job;
 *   - terminal events deduplicate; unregistered courses are skipped.
 *
 * The Google-signed OIDC leg is covered by classroom-sync-routes.test.ts;
 * here jose is mocked so the inbox behavior itself is under test.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

vi.mock("jose", () => ({
  createRemoteJWKSet: () => ({}),
  jwtVerify: async () => ({ payload: { email: "push-sa@google.test" } }),
}));

import { dbSuiteSkip } from "./helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
// The provisioned database is SHARED across suites and runs: message ids and
// course keys must be unique per seed or the durable dedup ledger (correctly)
// deduplicates old ids and stale registrations match the course key.
const RUN = Math.random().toString(36).slice(2, 10);
const mid = (name: string) => `${name}-${RUN}`;

interface Harness {
  app: FastifyInstance;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  connectionA: string;
  connectionB: string;
  courseA: string;
  courseB: string;
  courseKey: string;
  queue: { jobs: any[]; failNext: boolean };
}

async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const {
    tenants,
    integrationConnections,
    externalCourses,
    integrationNotificationRegistrations,
  } = await import("@aivo/db");
  const { registerClassroomSyncRoutes } = await import("../routes/classroom-sync.js");
  const { randomUUID } = await import("node:crypto");

  const { db, teardown } = await provisionTestDatabase();
  const queue = {
    jobs: [] as any[],
    failNext: false,
    async enqueue(job: any) {
      if (queue.failNext) throw new Error("redis unavailable");
      queue.jobs.push(job);
    },
  };
  const app = Fastify({ logger: false });
  app.setErrorHandler((err, _req, reply) => {
    // Surface handler failures in test output instead of a silent 500.
    console.error("route error:", err?.message);
    reply.code(500).send({ error: String(err?.message ?? err) });
  });
  registerClassroomSyncRoutes(app as any, db, queue as any);
  await app.ready();

  const courseKey = `gc-course-${randomUUID().slice(0, 8)}`;
  const tenantId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "R06 Tenant", slug: `r06-${tenantId.slice(0, 8)}` });
  const mkConnection = async () => {
    const id = randomUUID();
    await db.insert(integrationConnections).values({
      id,
      tenantId,
      connectorId: "google_classroom",
      connectorName: "Google Classroom",
      connectorType: "lms",
      status: "active",
      connectedAt: new Date("2026-09-01T00:00:00.000Z"),
      credentials: {},
      config: { syncMode: "classwork" },
    });
    return id;
  };
  const connectionA = await mkConnection();
  const connectionB = await mkConnection();
  const mkCourse = async (connectionId: string, name: string) => {
    const id = randomUUID();
    await db.insert(externalCourses).values({
      id,
      tenantId,
      connectionId,
      provider: "google_classroom",
      externalId: courseKey,
      name,
    });
    return id;
  };
  const courseA = await mkCourse(connectionA, "Course via A");
  const courseB = await mkCourse(connectionB, "Course via B");
  for (const connectionId of [connectionA, connectionB]) {
    await db.insert(integrationNotificationRegistrations).values({
      tenantId,
      connectionId,
      courseKey,
      providerRegistrationId: `reg-${connectionId.slice(0, 8)}`,
      feedType: "COURSE_WORK_CHANGES",
      status: "ACTIVE",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
  }
  return { app, db, teardown, tenantId, connectionA, connectionB, courseA, courseB, courseKey, queue };
}

function push(h: Harness, messageId: string, courseId?: string) {
  const data = Buffer.from(
    JSON.stringify({ resourceId: { courseId: courseId ?? h.courseKey } }),
  ).toString("base64");
  return h.app.inject({
    method: "POST",
    url: "/api/classroom-sync/notifications/google",
    headers: { authorization: "Bearer mocked-oidc-token" },
    payload: { message: { messageId, data } },
  });
}

async function dedupOutcome(h: Harness, messageId: string): Promise<string | null> {
  const { integrationEventDedup } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [row] = await h.db
    .select({ outcome: integrationEventDedup.outcome })
    .from(integrationEventDedup)
    .where(and(eq(integrationEventDedup.provider, "google_classroom"), eq(integrationEventDedup.eventId, messageId)));
  return row ? String(row.outcome) : null;
}

beforeAll(() => {
  process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
  process.env.AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS = "true";
  process.env.GC_PUBSUB_PUSH_AUDIENCE = "https://svc.test/api/classroom-sync/notifications/google";
  delete process.env.GC_PUBSUB_PUSH_SERVICE_ACCOUNT;
});

afterAll(() => {
  delete process.env.AIVO_FEATURE_CLASSROOM_SYNC;
  delete process.env.AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS;
  delete process.env.GC_PUBSUB_PUSH_AUDIENCE;
});

describe.skipIf(SKIP)("google push durable inbox (R06)", () => {
  let h: Harness;
  beforeEach(async () => {
    h = await seed();
  });

  it("two registered connections each get their own bound delta job", async () => {
    const res = await push(h, mid("msg-two-conns"));
    expect(res.statusCode).toBe(200);
    expect(res.json().enqueued).toBe(2);
    expect(h.queue.jobs).toHaveLength(2);
    const byConnection = new Map(h.queue.jobs.map((j) => [j.connectionId, j]));
    expect(byConnection.get(h.connectionA)?.externalCourseRowId).toBe(h.courseA);
    expect(byConnection.get(h.connectionB)?.externalCourseRowId).toBe(h.courseB);
    for (const job of h.queue.jobs) {
      expect(job.grantGeneration).toBe("2026-09-01T00:00:00.000Z");
    }
    expect(await dedupOutcome(h, mid("msg-two-conns"))).toBe("PROCESSED");
    await h.teardown();
    await h.app.close();
  });

  it("enqueue failure keeps the event recoverable and the redelivery converges", async () => {
    h.queue.failNext = true;
    const first = await push(h, mid("msg-redis-down"));
    // Not acknowledged: Pub/Sub must redeliver.
    expect(first.statusCode).toBe(503);
    expect(h.queue.jobs).toHaveLength(0);
    expect(await dedupOutcome(h, mid("msg-redis-down"))).toBe("ENQUEUE_FAILED");

    // Redis recovers; the SAME message redelivers and the work is restored.
    h.queue.failNext = false;
    const retry = await push(h, mid("msg-redis-down"));
    expect(retry.statusCode).toBe(200);
    expect(h.queue.jobs).toHaveLength(2);
    expect(await dedupOutcome(h, mid("msg-redis-down"))).toBe("PROCESSED");
    await h.teardown();
    await h.app.close();
  });

  it("a terminal event deduplicates without enqueueing again", async () => {
    await push(h, mid("msg-once"));
    expect(h.queue.jobs).toHaveLength(2);
    const dup = await push(h, mid("msg-once"));
    expect(dup.statusCode).toBe(200);
    expect(dup.json().deduplicated).toBe(true);
    expect(h.queue.jobs).toHaveLength(2);
    await h.teardown();
    await h.app.close();
  });

  it("a course with no active registration is recorded skipped, not guessed", async () => {
    const res = await push(h, mid("msg-unknown"), "some-other-course");
    expect(res.statusCode).toBe(200);
    expect(res.json().skipped).toContain("no active registration");
    expect(h.queue.jobs).toHaveLength(0);
    expect(await dedupOutcome(h, mid("msg-unknown"))).toBe("SKIPPED_UNKNOWN");
    await h.teardown();
    await h.app.close();
  });

  it("a revoked registration no longer receives work", async () => {
    const { integrationNotificationRegistrations } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await h.db
      .update(integrationNotificationRegistrations)
      .set({ status: "DELETED", deletedAt: new Date() })
      .where(eq(integrationNotificationRegistrations.connectionId, h.connectionB));
    const res = await push(h, mid("msg-one-left"));
    expect(res.statusCode).toBe(200);
    expect(res.json().enqueued).toBe(1);
    expect(h.queue.jobs[0].connectionId).toBe(h.connectionA);
    await h.teardown();
    await h.app.close();
  });
});
