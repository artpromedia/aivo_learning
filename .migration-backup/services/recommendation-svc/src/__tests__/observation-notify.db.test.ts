/**
 * D13a — recommendations derived from care-team observations notify the
 * care team exactly like every other creation path (monitor, /candidates,
 * /propose, rebaseline): a durable `notification_tasks` row per recipient
 * plus the parent's comms-svc delivery (comms owns the 24h digest).
 *
 * Drives the REAL server wiring: buildApp() subscribes the observation
 * consumer to the in-process bus, so publishing corroborating
 * `caregiver.observation.created` events exercises server.ts's persistence
 * callback end to end against Postgres. comms-svc is a stubbed fetch.
 *
 * Redelivery is idempotent: replaying the same observations creates no
 * second recommendation, no second task and no second comms call.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { EVENTS } from "@aivo/events";
import {
  createDb,
  learners,
  notificationTasks,
  observationCorroborations,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { getRealtimeBus, _resetRealtimeBusForTest } from "../realtime/bus.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

async function waitFor<T>(probe: () => Promise<T | undefined>, timeoutMs = 3000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error("waitFor: timed out");
    await new Promise((r) => setTimeout(r, 50));
  }
}

describeDb("observation-derived recommendations notify the care team (Postgres)", () => {
  let db: Database;
  let app: FastifyInstance;
  let tenantId: string;
  let parentId: string;
  let learnerUserId: string;
  let learnerId: string;
  const commsCalls: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = [];

  beforeAll(async () => {
    await _resetRealtimeBusForTest();
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerUserId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "observation-notify", type: "B2C_FAMILY" });
    await db.insert(users).values([
      { id: parentId, tenantId, name: "Parent", role: "PARENT", email: `p-${tenantId}@t.local` },
      { id: learnerUserId, tenantId, name: "Learner", role: "LEARNER", email: `l-${tenantId}@t.local` },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: learnerUserId,
      parentId,
      name: "Observed Learner",
      gradeLevel: "3",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        commsCalls.push({
          url: String(url),
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          headers: new Headers(init?.headers),
        });
        return new Response(JSON.stringify({ status: "created", id: randomUUID() }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    app = await buildApp({ skipJobs: true });
    await app.ready();
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await app?.close();
    await _resetRealtimeBusForTest();
    if (!db) return;
    await db.delete(notificationTasks).where(eq(notificationTasks.learnerId, learnerId));
    await db
      .delete(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId));
    await db
      .delete(observationCorroborations)
      .where(eq(observationCorroborations.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  const observations = () => [
    {
      observationId: `obs-teacher-${learnerId}`,
      learnerId,
      tenantId,
      contributorUserId: randomUUID(),
      contributorRole: "teacher",
      category: "sensory",
      notes: "Covers ears during loud transitions.",
      mood: null,
      observedAt: new Date().toISOString(),
    },
    {
      observationId: `obs-caregiver-${learnerId}`,
      learnerId,
      tenantId,
      contributorUserId: randomUUID(),
      contributorRole: "caregiver",
      category: "sensory",
      notes: "Sensory overload at the store.",
      mood: null,
      observedAt: new Date().toISOString(),
    },
  ];

  async function publishAll(): Promise<void> {
    const bus = await getRealtimeBus();
    for (const ev of observations()) {
      await bus.publish(EVENTS.CAREGIVER_OBSERVATION_CREATED, ev);
      // The consumer handles each event asynchronously; let it settle so the
      // corroboration window sees the first observation before the second.
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  it("persists the recommendation AND records a parent task + comms delivery", async () => {
    await publishAll();

    const recs = await waitFor(async () => {
      const rows = await db
        .select()
        .from(profileRecommendationsV2)
        .where(eq(profileRecommendationsV2.learnerId, learnerId));
      return rows.length > 0 ? rows : undefined;
    });
    expect(recs.every((r) => r.status === "PENDING")).toBe(true);

    const tasks = await waitFor(async () => {
      const rows = await db
        .select()
        .from(notificationTasks)
        .where(eq(notificationTasks.learnerId, learnerId));
      return rows.length >= recs.length ? rows : undefined;
    });
    for (const rec of recs) {
      const parentTask = tasks.find(
        (t) => t.recommendationId === rec.id && t.audienceRole === "parent",
      );
      expect(parentTask).toBeDefined();
      expect(parentTask!.audienceUserId).toBe(parentId);
      expect(parentTask!.kind).toBe("recommendation_ready_for_review");
      expect(parentTask!.tenantId).toBe(tenantId);
      expect(parentTask!.dedupeKey).toBe(`recommendation_ready_for_review:${rec.id}:${parentId}`);
      // Delivered through comms-svc (stub answered 200).
      expect(parentTask!.status).toBe("delivered");
    }

    const pendingCalls = commsCalls.filter((c) =>
      c.url.endsWith("/api/comms/internal/recommendation-pending"),
    );
    expect(pendingCalls).toHaveLength(recs.length);
    expect(pendingCalls[0]!.body.parentId).toBe(parentId);
    expect(pendingCalls[0]!.body.learnerId).toBe(learnerId);
  }, 15_000);

  it("is idempotent on redelivery: no second recommendation, task or comms call", async () => {
    const recsBefore = await db
      .select({ id: profileRecommendationsV2.id })
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId));
    const tasksBefore = await db
      .select({ id: notificationTasks.id })
      .from(notificationTasks)
      .where(eq(notificationTasks.learnerId, learnerId));
    const callsBefore = commsCalls.length;
    expect(recsBefore.length).toBeGreaterThan(0);

    await publishAll();
    await new Promise((r) => setTimeout(r, 500));

    const recsAfter = await db
      .select({ id: profileRecommendationsV2.id })
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId));
    const tasksAfter = await db
      .select({ id: notificationTasks.id })
      .from(notificationTasks)
      .where(eq(notificationTasks.learnerId, learnerId));
    expect(recsAfter).toHaveLength(recsBefore.length);
    expect(tasksAfter).toHaveLength(tasksBefore.length);
    expect(commsCalls.length).toBe(callsBefore);
  }, 15_000);
});
