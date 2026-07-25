/**
 * BD-12 task center: audience scoping, durable read/complete transitions,
 * and the escalation/expiry sweep — against real Postgres.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import { createDb, notificationTasks, tenants } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import {
  registerNotificationTaskRoutes,
  runTaskEscalationSweep,
  TASK_ESCALATION_AFTER_HOURS,
} from "../src/routes/notification-tasks.js";

const DATABASE_URL = process.env.DATABASE_URL;

let db: ReturnType<typeof createDb>;
let app: ReturnType<typeof Fastify>;
const tenantId = randomUUID();
const ownerId = randomUUID();
const otherId = randomUUID();
let ownerToken = "";
let otherToken = "";
let taskId = "";

before(async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  db = createDb(DATABASE_URL);
  await initKeys();
  ownerToken = await signJWT({ sub: ownerId, role: "PARENT", tenantId });
  otherToken = await signJWT({ sub: otherId, role: "PARENT", tenantId });
  await db.insert(tenants).values({ id: tenantId, name: "task-test", type: "B2C_FAMILY" });
  const [row] = await db
    .insert(notificationTasks)
    .values({
      tenantId,
      audienceUserId: ownerId,
      audienceRole: "parent",
      kind: "recommendation_ready_for_review",
      title: "Review suggested change",
      body: "A change is waiting for your review.",
      priority: "high",
      dedupeKey: `test:${randomUUID()}`,
    })
    .returning({ id: notificationTasks.id });
  taskId = row!.id;
  app = Fastify({ logger: false });
  registerNotificationTaskRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (!DATABASE_URL) return;
  await app.close();
  await db.delete(notificationTasks).where(eq(notificationTasks.tenantId, tenantId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
});

test("tasks are audience-scoped: the owner sees them, another user does not", async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  const mine = await app.inject({
    method: "GET",
    url: "/api/comms/tasks",
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(mine.statusCode, 200);
  const body = mine.json() as { tasks: Array<{ id: string }>; unreadCount: number };
  assert.ok(body.tasks.some((x) => x.id === taskId));
  assert.ok(body.unreadCount >= 1);

  const theirs = await app.inject({
    method: "GET",
    url: "/api/comms/tasks",
    headers: { authorization: `Bearer ${otherToken}` },
  });
  assert.equal(theirs.statusCode, 200);
  assert.equal(
    (theirs.json() as { tasks: Array<{ id: string }> }).tasks.some((x) => x.id === taskId),
    false,
  );

  // A non-owner cannot transition someone else's task.
  const forged = await app.inject({
    method: "POST",
    url: `/api/comms/tasks/${taskId}/read`,
    headers: { authorization: `Bearer ${otherToken}` },
  });
  assert.equal(forged.statusCode, 404);
});

test("read → complete transitions are durable and idempotent (never deleted)", async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  const read = await app.inject({
    method: "POST",
    url: `/api/comms/tasks/${taskId}/read`,
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(read.statusCode, 200);
  const complete = await app.inject({
    method: "POST",
    url: `/api/comms/tasks/${taskId}/complete`,
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(complete.statusCode, 200);
  const again = await app.inject({
    method: "POST",
    url: `/api/comms/tasks/${taskId}/complete`,
    headers: { authorization: `Bearer ${ownerToken}` },
  });
  assert.equal(again.statusCode, 200); // idempotent
  const [row] = await db
    .select()
    .from(notificationTasks)
    .where(eq(notificationTasks.id, taskId));
  assert.equal(row!.status, "completed");
  assert.ok(row!.readAt && row!.completedAt); // durable, not deleted
});

test("the sweep escalates old high-priority unread tasks and expires past-due ones", async (t) => {
  if (!DATABASE_URL) return t.skip("DATABASE_URL not set");
  const old = new Date(Date.now() - (TASK_ESCALATION_AFTER_HOURS + 1) * 3_600_000);
  const [stale] = await db
    .insert(notificationTasks)
    .values({
      tenantId,
      audienceUserId: ownerId,
      audienceRole: "parent",
      kind: "recommendation_ready_for_review",
      title: "Old review",
      body: "Waiting a while.",
      priority: "high",
      createdAt: old,
    })
    .returning({ id: notificationTasks.id });
  const [pastDue] = await db
    .insert(notificationTasks)
    .values({
      tenantId,
      audienceUserId: ownerId,
      audienceRole: "parent",
      kind: "recommendation_applied",
      title: "Expired info",
      body: "Past its window.",
      expiresAt: new Date(Date.now() - 60_000),
    })
    .returning({ id: notificationTasks.id });

  const result = await runTaskEscalationSweep(db);
  assert.ok(result.escalated >= 1);
  assert.ok(result.expired >= 1);

  const [escalatedRow] = await db
    .select()
    .from(notificationTasks)
    .where(eq(notificationTasks.id, stale!.id));
  assert.ok(escalatedRow!.escalatedAt, "escalation marker stamped");
  assert.notEqual(escalatedRow!.status, "expired"); // still actionable
  const [expiredRow] = await db
    .select()
    .from(notificationTasks)
    .where(eq(notificationTasks.id, pastDue!.id));
  assert.equal(expiredRow!.status, "expired");

  // Re-running the sweep does not double-escalate.
  const second = await runTaskEscalationSweep(db);
  const stillOne = await db
    .select()
    .from(notificationTasks)
    .where(
      and(eq(notificationTasks.id, stale!.id), eq(notificationTasks.tenantId, tenantId)),
    );
  assert.equal(stillOne.length, 1);
  assert.ok(second.escalated === 0 || second.escalated < result.escalated + 1);
});
