/**
 * B04 (frontend audit F06) — scoped "tell me when it's ready" subscriptions
 * against the real routes + Postgres:
 *
 *   - idempotent create (the same cell returns the SAME active row);
 *   - cross-device list (keyed by recipient, not device);
 *   - cancel;
 *   - wrong tenant / unrelated user → typed 403 recipient_not_permitted;
 *   - a self-learner may subscribe, but only with in-app/push channels;
 *   - the internal consumer notifies each recipient ONCE per idempotency
 *     key (a twice-delivered event collapses) and marks the subscription
 *     fulfilled;
 *   - NEGATIVE: this path never writes push.sessionReminders (or any
 *     preference row) — the old frontend hack is structurally gone.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";

const SKIP = !process.env.DATABASE_URL;
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";

let app: any;
let db: any;
let closeDb: any;
let signJWT: any;

interface Seed {
  tenantId: string;
  learnerId: string;
  learnerUserId: string;
  parentId: string;
  parentToken: string;
  learnerToken: string;
  strangerToken: string;
  otherTenantToken: string;
}

async function seed(): Promise<Seed> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `b04-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `b04x-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "B04 Parent", email: `b04-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "B04 Learner", email: `b04-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [stranger] = await db.insert(users).values({ tenantId: t.id, name: "B04 Stranger", email: `b04-s-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [outsider] = await db.insert(users).values({ tenantId: t2.id, name: "B04 Outsider", email: `b04-o-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "B04 Learner" } as any).returning();
  return {
    tenantId: t.id,
    learnerId: learner.id,
    learnerUserId: child.id,
    parentId: parent.id,
    parentToken: await signJWT({ sub: parent.id, role: "PARENT", tenantId: t.id }, "10m"),
    learnerToken: await signJWT({ sub: child.id, role: "LEARNER", tenantId: t.id }, "10m"),
    strangerToken: await signJWT({ sub: stranger.id, role: "PARENT", tenantId: t.id }, "10m"),
    otherTenantToken: await signJWT({ sub: outsider.id, role: "PARENT", tenantId: t2.id }, "10m"),
  };
}

async function subscribe(token: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/lesson-readiness-subscriptions",
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

async function deliverEvent(s: Seed, idempotencyKey: string, payload: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/lesson-readiness-event",
    headers: { "x-internal-key": INTERNAL_KEY },
    payload: {
      eventType: "lesson.readiness_available",
      tenantId: s.tenantId,
      learnerId: s.learnerId,
      idempotencyKey,
      payload: { learnerId: s.learnerId, tutorSlug: "sage", objectiveId: null, grade: "4", locale: "en", readinessEtag: "abc123", ...payload },
    },
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  const dbmod = await import("@aivo/db");
  db = dbmod.createDb(process.env.DATABASE_URL!);
  closeDb = dbmod.closeDb;
  const { registerLessonReadinessSubscriptionRoutes } = await import("../src/routes/lesson-readiness-subscriptions.js");
  app = Fastify({ logger: false });
  registerLessonReadinessSubscriptionRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("create is idempotent per (recipient, learner, tutor, objective, grade, locale)", { skip: SKIP }, async () => {
  const s = await seed();
  const first = await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "sage", grade: "4", locale: "en" });
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const again = await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "sage", grade: "4", locale: "en" });
  assert.equal(again.status, 200);
  assert.equal(again.body.subscription.id, first.body.subscription.id, "the existing active row is returned");
  // A different cell is a different subscription.
  const other = await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "nova", grade: "4", locale: "en" });
  assert.equal(other.status, 201);
  assert.notEqual(other.body.subscription.id, first.body.subscription.id);
});

test("list is recipient-scoped (cross-device) and cancel works", { skip: SKIP }, async () => {
  const s = await seed();
  const created = await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "sage" });
  const list = await app.inject({
    method: "GET",
    url: `/api/comms/lesson-readiness-subscriptions?learnerId=${s.learnerId}`,
    headers: { authorization: `Bearer ${s.parentToken}` },
  });
  assert.equal(list.statusCode, 200);
  assert.ok(list.json().subscriptions.some((x: any) => x.id === created.body.subscription.id), "visible from any device of the same recipient");

  const del = await app.inject({
    method: "DELETE",
    url: `/api/comms/lesson-readiness-subscriptions/${created.body.subscription.id}`,
    headers: { authorization: `Bearer ${s.parentToken}` },
  });
  assert.equal(del.statusCode, 200);
  assert.equal(del.json().subscription.status, "cancelled");

  const foreignDelete = await app.inject({
    method: "DELETE",
    url: `/api/comms/lesson-readiness-subscriptions/${created.body.subscription.id}`,
    headers: { authorization: `Bearer ${s.strangerToken}` },
  });
  assert.equal(foreignDelete.statusCode, 403);
});

test("wrong tenant and unrelated users get the typed 403 recipient_not_permitted", { skip: SKIP }, async () => {
  const s = await seed();
  const crossTenant = await subscribe(s.otherTenantToken, { learnerId: s.learnerId, tutorSlug: "sage" });
  assert.equal(crossTenant.status, 403);
  assert.equal(crossTenant.body.code, "recipient_not_permitted");
  const unrelated = await subscribe(s.strangerToken, { learnerId: s.learnerId, tutorSlug: "sage" });
  assert.equal(unrelated.status, 403);
  assert.equal(unrelated.body.code, "recipient_not_permitted");
});

test("a self-learner may subscribe — with in-app/push only, never email", { skip: SKIP }, async () => {
  const s = await seed();
  const res = await subscribe(s.learnerToken, { learnerId: s.learnerId, tutorSlug: "sage" });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.deepEqual(res.body.subscription.channelSet, ["in_app", "push"]);
});

test("a duplicate event notifies once, marks the subscription fulfilled, and a ready transition reaches the recipient", { skip: SKIP }, async () => {
  const s = await seed();
  const created = await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "sage" });
  assert.equal(created.status, 201);

  const noAuth = await app.inject({
    method: "POST",
    url: "/api/comms/internal/lesson-readiness-event",
    payload: { eventType: "lesson.readiness_available" },
  });
  assert.equal(noAuth.statusCode, 401, "internal consumer requires the service key");

  const first = await deliverEvent(s, "lesson-readiness:prep-1:ready");
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.notified, 1);
  const second = await deliverEvent(s, "lesson-readiness:prep-1:ready");
  assert.equal(second.status, 200);
  assert.equal(second.body.matched ?? 0, 0, "the fulfilled subscription no longer matches");

  const { parentInAppNotifications, lessonReadinessSubscriptions } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(parentInAppNotifications)
    .where(and(eq(parentInAppNotifications.parentId, s.parentId), eq(parentInAppNotifications.template, "lesson_ready")));
  assert.equal(rows.length, 1, "exactly one in-app notification for the duplicate event");
  assert.ok(String(rows[0].link).startsWith("/learner/stages/sage"), "deep-links to the tutor stage");
  const [sub] = await db
    .select()
    .from(lessonReadinessSubscriptions)
    .where(eq(lessonReadinessSubscriptions.id, created.body.subscription.id));
  assert.equal(sub.status, "fulfilled");
  assert.ok(sub.fulfilledAt, "fulfilment is timestamped");
});

test("NEGATIVE: this path never writes push.sessionReminders (or any preference row)", { skip: SKIP }, async () => {
  const s = await seed();
  await subscribe(s.parentToken, { learnerId: s.learnerId, tutorSlug: "nova" });
  await deliverEvent(s, "lesson-readiness:prep-2:ready", { tutorSlug: "nova" });
  const { parentNotificationPreferences } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const prefs = await db
    .select()
    .from(parentNotificationPreferences)
    .where(eq(parentNotificationPreferences.parentId, s.parentId));
  assert.equal(prefs.length, 0, "no preference row was created or touched by subscribe + deliver");
});
