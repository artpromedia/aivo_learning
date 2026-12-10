import { test, type TestContext } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const skip = dbSuiteSkip();

async function fixture(t: TestContext) {
  const tables = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerLearnerNotifyRoutes } = await import("../src/routes/learner-notify.js");
  const Fastify = (await import("fastify")).default;
  await initKeys();
  const { db, teardown } = await tables.provisionTestDatabase();
  const app = Fastify({ logger: false });
  t.after(async () => { await app.close(); await teardown(); });
  Object.assign(app, { db });
  const staff: string[] = [];
  let failure = false;
  await registerLearnerNotifyRoutes(app, {
    deliverStaffAlert: async ({ requestKey }) => {
      staff.push(requestKey);
      return failure ? null : randomUUID();
    },
  });
  const [tenant] = await db.insert(tables.tenants).values({ name: randomUUID(), type: "B2B_DISTRICT" }).returning();
  const tenantId = tenant.id;
  const [school] = await db.insert(tables.schools).values({ tenantId, name: "School", state: "Iowa" }).returning();
  const schoolId = school.id;
  const user = async (role: "PARENT" | "LEARNER" | "TEACHER") =>
    (await db.insert(tables.users).values({
      tenantId, schoolId, name: role, role, email: randomUUID() + "@example.test",
    }).returning())[0].id;
  const parentId = await user("PARENT");
  const teacherId = await user("TEACHER");
  const [room] = await db.insert(tables.classrooms).values({ tenantId, schoolId, teacherId, name: "Room" }).returning();
  const child = async () => {
    const sub = await user("LEARNER");
    const [learner] = await db.insert(tables.learners).values({
      tenantId, schoolId, parentId, userId: sub, name: "Learner",
    }).returning();
    const learnerId = learner.id;
    const enroll = () => db.insert(tables.classroomEnrollments).values({
      classroomId: room.id, learnerId, enrolledAt: new Date(Date.now() - 60_000),
    });
    const send = async (key?: string, reason = "need_help", subject = sub) => {
      const jwt = await signJWT({ sub: subject, tenantId, learnerId, role: "LEARNER" }, "5m");
      return app.inject({
        method: "POST", url: "/api/family/notify", payload: { learnerId, reason },
        headers: { authorization: "Bearer " + jwt, ...(key === undefined ? {} : { "idempotency-key": key }) },
      });
    };
    const inbox = () => db.select().from(tables.parentNotifications).where(eq(tables.parentNotifications.learnerId, learnerId));
    const heads = () => db.select().from(tables.learnerAdultAlerts).where(eq(tables.learnerAdultAlerts.learnerId, learnerId));
    const receipts = () => db.select().from(tables.learnerAdultAlertRecipients)
      .where(eq(tables.learnerAdultAlertRecipients.learnerId, learnerId));
    return { learnerId, send, enroll, inbox, heads, receipts };
  };
  return { db, tables, tenantId, parentId, child, user, staff, fail: (value: boolean) => { failure = value; } };
}

test("a lost reply and concurrent retries send one parent and staff alert per learner tap", { skip }, async t => {
  const h = await fixture(t);
  const a = await h.child();
  await a.enroll();
  const key = "mobile:test." + randomUUID();
  const [first, second] = await Promise.all([a.send(key), a.send(key)]);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(second.statusCode, 201, second.body);
  assert.deepEqual(second.json(), first.json());
  assert.deepEqual((await a.send(key)).json(), first.json());
  assert.equal((await a.inbox()).length, 1);
  assert.equal((await a.heads()).length, 1);
  assert.equal(h.staff.length, 1);
  assert.equal((await a.receipts()).filter(r => r.status === "sent" && r.deliveryRef).length, 2);

  const next = await a.send(randomUUID());
  assert.equal(next.statusCode, 201);
  assert.notEqual(next.json().requestId, first.json().requestId);
  const b = await h.child();
  await b.enroll();
  assert.equal((await b.send(key)).statusCode, 201);
  assert.equal(new Set(h.staff).size, 3);
  assert.equal((await b.inbox()).length, 1);
  assert.equal((await a.inbox()).length, 2);
});

test("replays recheck the learner and current adult and cannot change the reason or context", { skip }, async t => {
  const h = await fixture(t);
  const a = await h.child();
  const key = randomUUID();
  const first = await a.send(key);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal((await a.send(key, "need_help", await h.user("LEARNER"))).statusCode, 404);
  assert.equal((await a.send(key, "feel_sick")).statusCode, 409);
  const { learners } = h.tables;
  await h.db.update(learners).set({ parentId: await h.user("PARENT") }).where(eq(learners.id, a.learnerId));
  const changed = await a.send(key);
  assert.equal(changed.statusCode, 409, changed.body);
  assert.ok(!changed.body.includes(first.json().requestId));
  await h.db.update(learners).set({ parentId: h.parentId }).where(eq(learners.id, a.learnerId));
  await a.enroll();
  assert.equal((await a.send(key)).statusCode, 409);
  assert.equal(h.staff.length, 0);
  assert.equal((await a.inbox()).length, 1);
  assert.equal((await a.heads()).length, 1);
});

test("failed staff delivery stays unsent until retry and a partial success lists only real deliveries", { skip }, async t => {
  const h = await fixture(t);
  const a = await h.child();
  await a.enroll();
  h.fail(true);
  const partialKey = randomUUID();
  const partial = await a.send(partialKey, "too_hard");
  assert.equal(partial.statusCode, 201, partial.body);
  assert.deepEqual(partial.json().deliveredTo.map((d: { role: string }) => d.role), ["parent"]);
  assert.deepEqual((await a.receipts()).map(row => row.status).sort(), ["failed", "sent"]);
  assert.deepEqual((await a.send(partialKey, "too_hard")).json(), partial.json());
  assert.equal((await a.inbox()).length, 1);
  const { users } = h.tables;
  await h.db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, h.parentId));
  const b = await h.child();
  await b.enroll();
  const key = randomUUID();
  assert.equal((await b.send(key, "unresponsive")).statusCode, 503);
  const [failed] = await b.receipts();
  assert.equal(failed.status, "failed");
  assert.equal(failed.deliveryRef, null);
  h.fail(false);
  const recovered = await b.send(key, "unresponsive");
  assert.equal(recovered.statusCode, 201, recovered.body);
  assert.deepEqual((await b.send(key, "unresponsive")).json(), recovered.json());
  assert.equal((await b.heads()).length, 1);
  const rows = await b.receipts();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, failed.id);
  assert.equal(rows[0].status, "sent");
  assert.equal(rows[0].deliveryRef, recovered.json().requestId);
  assert.equal((await b.inbox()).length, 0);
});

test("invalid keys fail before delivery and legacy keyless taps stay independent", { skip }, async t => {
  const h = await fixture(t);
  const a = await h.child();
  for (const key of ["", "two keys", "bad/key", "x".repeat(97)]) {
    assert.equal((await a.send(key)).statusCode, 400);
  }
  assert.equal((await a.heads()).length, 0);
  assert.equal((await a.inbox()).length, 0);
  const one = await a.send();
  const two = await a.send();
  assert.equal(one.statusCode, 201);
  assert.equal(two.statusCode, 201);
  assert.notEqual(one.json().requestId, two.json().requestId);
  assert.equal((await a.inbox()).length, 2);
});

test("an unconfirmed comms id is not proof that the adult inbox received the alert", async t => {
  const { deliverStaffAlertViaComms } = await import("../src/routes/learner-notify.js");
  const before = process.env.COMMS_SVC_URL;
  process.env.COMMS_SVC_URL = "https://comms.example.invalid";
  t.after(() => {
    if (before === undefined) delete process.env.COMMS_SVC_URL;
    else process.env.COMMS_SVC_URL = before;
  });
  const delivery = {
    recipient: { userId: randomUUID(), role: "supervising_teacher" as const, name: null },
    learnerId: randomUUID(), requestKey: randomUUID(), type: "learner_help_request",
    title: "Help", urgency: "normal" as const,
  };
  let receipt: object = { status: "queued", id: randomUUID() };
  t.mock.method(globalThis, "fetch", async () => Response.json(receipt));
  assert.equal(await deliverStaffAlertViaComms(delivery), null);
  receipt = { status: "failed", id: randomUUID() };
  assert.equal(await deliverStaffAlertViaComms(delivery), null);
  for (const status of ["created", "duplicate"]) {
    receipt = { status };
    assert.equal(await deliverStaffAlertViaComms(delivery), delivery.requestKey);
  }
});
