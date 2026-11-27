/**
 * A03 — thread creation must ESTABLISH care-team authority for the supplied
 * learner and recipients. A client-chosen participant/learner list is never
 * trusted: the pre-fix route inserted a thread for any ids.
 *
 * Skipped without DATABASE_URL, like the other DB-backed suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { tenants, users, learners, learnerCaregivers } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const caregiverId = randomUUID();
  const strangerId = randomUUID();
  const learnerUserId = randomUUID();
  const learnerId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "Parent", role: "PARENT" },
    { id: caregiverId, tenantId, email: `cg-${caregiverId.slice(0, 8)}@t.test`, name: "Caregiver", role: "CAREGIVER" },
    { id: strangerId, tenantId, email: `s-${strangerId.slice(0, 8)}@t.test`, name: "Stranger", role: "CAREGIVER" },
    { id: learnerUserId, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
  // The caregiver is on the care team; the stranger is not.
  await db.insert(learnerCaregivers).values({
    tenantId,
    learnerId,
    caregiverEmail: `cg-${caregiverId.slice(0, 8)}@t.test`,
    caregiverUserId: caregiverId,
    invitedBy: parentId,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);

  return {
    app, db, teardown, tenantId, parentId, caregiverId, strangerId, learnerId,
    parentToken: await tokenFor({ sub: parentId, role: "PARENT", tenantId }),
    caregiverToken: await tokenFor({ sub: caregiverId, role: "CAREGIVER", tenantId }),
    strangerToken: await tokenFor({ sub: strangerId, role: "CAREGIVER", tenantId }),
  };
}

const create = (h: any, token: string, payload: any) =>
  h.app.inject({ method: "POST", url: "/api/comms/threads", headers: { authorization: `Bearer ${token}` }, payload });

test("a user with no relationship cannot open a learner-scoped thread", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await create(h, h.strangerToken, {
    subject: "hi",
    participantUserIds: [h.parentId],
    learnerId: h.learnerId,
  });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "not_authorized_for_learner");
  await h.teardown();
  await h.app.close();
});

test("a care-team recipient list is accepted", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await create(h, h.caregiverToken, {
    subject: "check-in",
    participantUserIds: [h.parentId],
    learnerId: h.learnerId,
    body: "hello",
  });
  assert.equal(res.statusCode, 201, res.body);
  const j = res.json();
  assert.equal(j.thread.learnerId, h.learnerId);
  assert.ok(j.thread.participantUserIds.includes(h.caregiverId));
  assert.ok(j.thread.participantUserIds.includes(h.parentId));
  await h.teardown();
  await h.app.close();
});

test("a recipient NOT on the care team is refused", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await create(h, h.caregiverToken, {
    subject: "sneaky",
    participantUserIds: [h.strangerId],
    learnerId: h.learnerId,
  });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "recipient_not_on_care_team");
  await h.teardown();
  await h.app.close();
});

test("a guardian can discover, start and retry a conversation only with a permitted adult for this learner", { skip: SKIP }, async (t) => {
  const h = await seed();
  t.after(async () => { await h.app.close(); await h.teardown(); });
  const { learnerCaregivers, messages } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const path = `/api/comms/learners/${h.learnerId}`;
  const recipients = (token: string) => h.app.inject({
    method: "GET", url: path + "/recipients", headers: { authorization: `Bearer ${token}` },
  });
  const start = (token: string, recipient = h.caregiverId, body = "Please bring the reading notes.") => h.app.inject({
    method: "POST", url: path + "/threads", headers: { authorization: `Bearer ${token}` },
    payload: { subject: "Reading notes", body, participantUserIds: [recipient], operationKey: "thread.s6-test-retry-1234" },
  });

  const listed = await recipients(h.parentToken);
  assert.equal(listed.statusCode, 200, listed.body);
  assert.deepEqual(listed.json().recipients, [{ userId: h.caregiverId, name: "Caregiver", role: "caregiver" }]);
  assert.equal((await recipients(h.caregiverToken)).statusCode, 403);
  assert.equal((await recipients(h.strangerToken)).statusCode, 403);
  assert.equal((await start(h.caregiverToken, h.parentId)).statusCode, 403);
  assert.equal((await start(h.parentToken, h.strangerId)).statusCode, 403);

  const [first, retry] = await Promise.all([start(h.parentToken), start(h.parentToken)]);
  assert.equal(first.statusCode, 201, first.body);
  assert.equal(retry.statusCode, 201, retry.body);
  assert.deepEqual(retry.json(), first.json());
  const { threadId } = first.json();
  const delivered = await h.db.select().from(messages).where(eq(messages.threadId, threadId));
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0]!.body, "Please bring the reading notes.");
  const inbox = await h.app.inject({ method: "GET", url: "/api/comms/threads", headers: { authorization: `Bearer ${h.caregiverToken}` } });
  assert.ok(inbox.json().threads.some((thread: { id: string }) => thread.id === threadId));
  assert.equal((await start(h.parentToken, h.caregiverId, "Different message")).statusCode, 409);

  await h.db.update(learnerCaregivers).set({ status: "REVOKED", revokedAt: new Date() }).where(eq(learnerCaregivers.learnerId, h.learnerId));
  assert.deepEqual((await recipients(h.parentToken)).json().recipients, []);
  assert.equal((await start(h.parentToken)).statusCode, 403, "a stale selection cannot send or replay after revocation");
});
