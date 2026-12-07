/**
 * D13b — bounded retry of failed parent notification deliveries.
 *
 * The notifier marks a parent task `failed` when comms-svc's
 * recommendation-pending call fails; this sweep (fleet-safe cron in
 * server.ts) retries it:
 *   - only after the task's backoff (deliverAfter) has elapsed;
 *   - at most NOTIFY_RETRY_MAX_ATTEMPTS attempts in total;
 *   - only while the recommendation still awaits review (a decided /
 *     expired / withdrawn recommendation is never re-announced);
 *   - only within NOTIFY_RETRY_WINDOW_MS of the task's creation, which is
 *     strictly shorter than comms-svc's 24h digest — so a retry whose
 *     earlier attempt actually landed in comms is answered "suppressed",
 *     never a second in-app row or email;
 *   - with the same idempotency key as the original attempt.
 *
 * Real Postgres; comms-svc is a stubbed fetch. Every sweep here is scoped
 * to this file's tenant so concurrently running suites' rows are untouched.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createDb,
  learnerAccessGrants,
  learners,
  notificationTasks,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { notifyCareTeamOfPending, notifyDecisionOutcome } from "../services/recommendation-notifier.js";
import {
  NOTIFY_RETRY_MAX_ATTEMPTS,
  NOTIFY_RETRY_WINDOW_MS,
  notifyRetryBackoffMs,
  retryFailedNotificationDeliveriesOnce,
} from "../services/notification-retry.js";
import type { ProfileRecommendation } from "../services/types.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const HOUR_MS = 60 * 60 * 1000;
const COMMS_DIGEST_MS = 24 * HOUR_MS;

describe("retry policy bounds", () => {
  it("caps attempts and keeps every retry inside comms-svc's 24h digest", () => {
    expect(NOTIFY_RETRY_MAX_ATTEMPTS).toBeGreaterThan(1);
    expect(NOTIFY_RETRY_MAX_ATTEMPTS).toBeLessThanOrEqual(10);
    expect(NOTIFY_RETRY_WINDOW_MS).toBeLessThan(COMMS_DIGEST_MS);
    // The full backoff schedule fits inside the window, so the cap — not
    // the window — is what normally ends retrying.
    let total = 0;
    for (let n = 1; n < NOTIFY_RETRY_MAX_ATTEMPTS; n += 1) {
      const delay = notifyRetryBackoffMs(n);
      expect(delay).toBeGreaterThan(0);
      if (n > 1) expect(delay).toBeGreaterThanOrEqual(notifyRetryBackoffMs(n - 1));
      total += delay;
    }
    expect(total).toBeLessThan(NOTIFY_RETRY_WINDOW_MS);
  });
});

describeDb("failed parent notification retry sweep (Postgres)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let tenantId: string;
  let parentId: string;
  let learnerUserId: string;
  let learnerId: string;
  const log = { info: vi.fn(), warn: vi.fn() };
  let commsStatus = 500;
  const commsCalls: Array<{ body: Record<string, unknown>; headers: Headers }> = [];

  function baseRec(): ProfileRecommendation {
    const now = new Date().toISOString();
    return {
      id: randomUUID(),
      learnerId,
      tenantId,
      type: "accommodation_add",
      title: `Retry test ${Math.random().toString(36).slice(2, 8)}`,
      parentSummary: "Parent summary",
      currentValue: null,
      proposedValue: "read_aloud",
      confidence: 0.8,
      evidenceSufficiency: "adequate",
      severity: "notice",
      evidence: [{ source: "lesson", summary: "observed" }],
      safety: {
        requiresParentApproval: true,
        affectsIEP: false,
        affectsInstructionalAccess: true,
        reversible: true,
      },
      status: "PENDING",
      requiredRecipients: [{ role: "parent" }],
      dedupKey: `retry-test:${randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    };
  }

  /** Persist a PENDING rec and fail its first parent delivery. */
  async function failedTask() {
    const rec = await store.create(baseRec());
    commsStatus = 500;
    await notifyCareTeamOfPending(db, log, { learnerId, recommendations: [rec] });
    const [task] = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, rec.id));
    return { rec, task: task! };
  }

  async function reload(taskId: string) {
    const [row] = await db.select().from(notificationTasks).where(eq(notificationTasks.id, taskId));
    return row!;
  }

  /** Mark every OTHER failed task in this tenant done so batches only see ours. */
  async function isolate(taskId: string) {
    const rows = await db
      .select({ id: notificationTasks.id, status: notificationTasks.status })
      .from(notificationTasks)
      .where(eq(notificationTasks.tenantId, tenantId));
    for (const r of rows) {
      if (r.id !== taskId && r.status === "failed") {
        await db
          .update(notificationTasks)
          .set({ status: "completed" })
          .where(eq(notificationTasks.id, r.id));
      }
    }
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerUserId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "notify-retry", type: "B2C_FAMILY" });
    await db.insert(users).values([
      { id: parentId, tenantId, name: "Parent", role: "PARENT", email: `p-${tenantId}@t.local` },
      { id: learnerUserId, tenantId, name: "Learner", role: "LEARNER", email: `l-${tenantId}@t.local` },
    ]);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: learnerUserId,
      parentId,
      name: "Retry Learner",
      gradeLevel: "4",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string | URL, init?: RequestInit) => {
        commsCalls.push({
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          headers: new Headers(init?.headers),
        });
        return new Response(
          JSON.stringify(commsStatus === 200 ? { status: "created", id: randomUUID() } : { error: "boom" }),
          { status: commsStatus, headers: { "content-type": "application/json" } },
        );
      }),
    );
  });

  beforeEach(() => {
    commsCalls.length = 0;
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (!db) return;
    await db.delete(notificationTasks).where(eq(notificationTasks.learnerId, learnerId));
    await db.delete(learnerAccessGrants).where(eq(learnerAccessGrants.learnerId, learnerId));
    await db
      .delete(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("a failed first delivery is scheduled for retry with backoff", async () => {
    const before = Date.now();
    const { task } = await failedTask();
    expect(task.status).toBe("failed");
    expect(task.attempts).toBe(1);
    expect(task.lastError).toBe("http_500");
    expect(task.deliverAfter).not.toBeNull();
    expect(task.deliverAfter!.getTime()).toBeGreaterThanOrEqual(before + notifyRetryBackoffMs(1) - 1000);
  });

  it.each([
    ["teacher", "parent_invited_teacher", "TEACHER"],
    ["caregiver", "caregiver", "CAREGIVER"],
  ] as const)("suppresses a failed %s notice after the learner grant is revoked", async (role, relationship, userRole) => {
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, tenantId, role: userRole, name: role, email: `${userId}@t.local` });
    const [grant] = await db.insert(learnerAccessGrants).values({
      tenantId, learnerId, userId, relationship, status: "ACCEPTED",
      grantedBy: parentId, invitationSource: "parent_invited",
    }).returning();
    const rec = await store.create({
      ...baseRec(), type: "delivery_level_change", status: "FAILED",
      proposedValue: { subjectKey: "math", to: "5" },
      requiredRecipients: [{ role: "parent" }, { role }],
    });
    commsStatus = 500;
    await notifyDecisionOutcome(db, log, rec, "approved");
    const tasks = await db.select().from(notificationTasks).where(eq(notificationTasks.recommendationId, rec.id));
    const task = tasks.find((row) => row.audienceUserId === userId)!;
    expect(task.status).toBe("failed");
    await isolate(task.id);
    await db.update(learnerAccessGrants).set({ status: "REVOKED" }).where(eq(learnerAccessGrants.id, grant.id));
    commsStatus = 200;
    commsCalls.length = 0;
    await retryFailedNotificationDeliveriesOnce(db, log, { tenantId, now: task.deliverAfter! });
    expect(commsCalls).toHaveLength(0);
    expect(await reload(task.id)).toMatchObject({ status: "suppressed" });
  });

  it("retries a failed delivery after its backoff and marks it delivered", async () => {
    const { rec, task } = await failedTask();
    await isolate(task.id);
    commsCalls.length = 0;

    // Before the backoff elapses: not retried.
    commsStatus = 200;
    const early = await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId,
      now: new Date(task.deliverAfter!.getTime() - 1000),
    });
    expect(early.attempted).toBe(0);
    expect(commsCalls).toHaveLength(0);
    expect((await reload(task.id)).status).toBe("failed");

    const result = await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId,
      now: new Date(task.deliverAfter!.getTime() + 1000),
    });
    expect(result.attempted).toBe(1);
    expect(result.delivered).toBe(1);
    const after = await reload(task.id);
    expect(after.status).toBe("delivered");
    expect(after.attempts).toBe(2);
    expect(after.deliveredAt).not.toBeNull();
    expect(after.lastError).toBeNull();

    // Same payload + the original idempotency key.
    expect(commsCalls).toHaveLength(1);
    expect(commsCalls[0]!.body).toMatchObject({
      parentId,
      parentEmail: `p-${tenantId}@t.local`,
      learnerId,
      learnerName: "Retry Learner",
      count: 1,
      topTitle: rec.title,
    });
    expect(commsCalls[0]!.headers.get("x-idempotency-key")).toBe(
      `recommendation_ready_for_review:${rec.id}:${parentId}`,
    );

    // Delivered tasks are never retried again.
    const again = await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId,
      now: new Date(Date.now() + 10 * HOUR_MS),
    });
    expect(again.attempted).toBe(0);
  });

  it("caps attempts at NOTIFY_RETRY_MAX_ATTEMPTS", async () => {
    const { task } = await failedTask();
    await isolate(task.id);
    commsStatus = 500;
    commsCalls.length = 0;

    let now = task.deliverAfter!.getTime() + 1000;
    for (let i = 0; i < NOTIFY_RETRY_MAX_ATTEMPTS + 3; i += 1) {
      await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId, now: new Date(now) });
      const row = await reload(task.id);
      now = (row.deliverAfter?.getTime() ?? now) + 1000;
    }
    const final = await reload(task.id);
    expect(final.status).toBe("failed");
    expect(final.attempts).toBe(NOTIFY_RETRY_MAX_ATTEMPTS);
    // The first attempt was the in-line delivery; the sweep made the rest.
    expect(commsCalls).toHaveLength(NOTIFY_RETRY_MAX_ATTEMPTS - 1);
    expect(final.deliverAfter).toBeNull();
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "recommendation.notify_retry_exhausted", taskId: task.id }),
      expect.any(String),
    );
  });

  it("does not retry once the recommendation is no longer pending", async () => {
    for (const status of ["DECLINED", "APPLIED", "EXPIRED", "WITHDRAWN"] as const) {
      const { rec, task } = await failedTask();
      await isolate(task.id);
      await db
        .update(profileRecommendationsV2)
        .set({ status })
        .where(eq(profileRecommendationsV2.id, rec.id));
      commsStatus = 200;
      commsCalls.length = 0;
      const result = await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId,
        now: new Date(task.deliverAfter!.getTime() + 1000),
      });
      expect(result.attempted).toBe(0);
      expect(commsCalls).toHaveLength(0);
      const row = await reload(task.id);
      expect(row.status).toBe("failed");
      expect(row.attempts).toBe(1);
    }
  });

  it("never retries outside the window (comms 24h digest stays authoritative)", async () => {
    const { task } = await failedTask();
    await isolate(task.id);
    commsStatus = 200;
    commsCalls.length = 0;
    const result = await retryFailedNotificationDeliveriesOnce(db, log, {
      tenantId,
      now: new Date(task.createdAt.getTime() + NOTIFY_RETRY_WINDOW_MS + 1000),
    });
    expect(result.attempted).toBe(0);
    expect(commsCalls).toHaveLength(0);
  });
});
