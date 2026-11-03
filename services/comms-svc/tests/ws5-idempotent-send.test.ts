/**
 * Redesign addendum C8 (WS5 mobile Messages offline outbox) — real Postgres.
 *
 * POST /api/comms/threads/:threadId/messages with `Idempotency-Key`:
 *   - the 201 carries `delivery: { status: "sent", sentAt }` (additive);
 *   - a replay with the same key and body returns the ORIGINAL 201 body with
 *     `idempotent-replay: true` and writes no second message;
 *   - the same key with a different body is 409 `idempotency_key_reused`;
 *   - a body operationId that differs from the header is 400;
 *   - keys are scoped to the sender (another member's same key is independent);
 *   - without the header the route behaves exactly as before.
 *
 * WS5_FIXTURES=1 prints the captured payloads for docs/redesign/addendum/ws5-mobile.md.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

test("idempotency-keyed send: delivery status, exact replay, key reuse 409, sender scope", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, tenants, users, learners, learnerCaregivers, messageThreads, messageThreadParticipants, messages } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { randomUUID } = await import("node:crypto");
  const { eq } = await import("drizzle-orm");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();
  try {
    const tenantId = randomUUID();
    const caregiverId = randomUUID();
    const parentId = randomUUID();
    const learnerUserId = randomUUID();
    const learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "WS5 Comms", slug: `ws5-${tenantId.slice(0, 8)}` });
    await db.insert(users).values([
      { id: caregiverId, tenantId, email: `cg-${caregiverId.slice(0, 8)}@example.test`, name: "C. Giver", role: "CAREGIVER" },
      { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
      { id: learnerUserId, tenantId, email: null, name: "A. Learner", role: "LEARNER" },
    ] as any);
    await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "A. Learner", parentId } as any);
    await db.insert(learnerCaregivers).values({
      tenantId, learnerId, caregiverEmail: `cg-${caregiverId.slice(0, 8)}@example.test`, caregiverUserId: caregiverId,
      invitedBy: parentId, status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    const threadId = randomUUID();
    await db.insert(messageThreads).values({ id: threadId, tenantId, subject: "Care team", learnerId, lastMessageAt: new Date(), createdByUserId: parentId } as any);
    await db.insert(messageThreadParticipants).values([{ threadId, userId: caregiverId }, { threadId, userId: parentId }] as any);
    const cgToken = await signJWT({ sub: caregiverId, role: "CAREGIVER", tenantId, availableRoles: ["CAREGIVER"] }, "10m");
    const parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId }, "10m");

    const send = (token: string, payload: Record<string, unknown>, key?: string) =>
      app.inject({
        method: "POST",
        url: `/api/comms/threads/${threadId}/messages`,
        headers: { authorization: `Bearer ${token}`, ...(key ? { "idempotency-key": key } : {}) },
        payload,
      });
    const count = async () => (await db.select().from(messages).where(eq(messages.threadId, threadId))).length;

    const key = `outbox-${randomUUID()}`;
    const first = await send(cgToken, { body: "Great session today!", forLearnerId: learnerId }, key);
    assert.equal(first.statusCode, 201, first.body);
    const firstBody = first.json();
    assert.equal(firstBody.delivery.status, "sent");
    assert.equal(firstBody.delivery.sentAt, new Date(firstBody.message.createdAt).toISOString());
    assert.equal(firstBody.message.mine, true);
    fx("comms-send.201", firstBody);

    const replay = await send(cgToken, { body: "Great session today!", forLearnerId: learnerId }, key);
    assert.equal(replay.statusCode, 201);
    assert.equal(replay.headers["idempotent-replay"], "true");
    assert.deepEqual(replay.json(), firstBody);
    assert.equal(await count(), 1, "a replay sends nothing new");

    const reused = await send(cgToken, { body: "Something else", forLearnerId: learnerId }, key);
    assert.equal(reused.statusCode, 409);
    assert.equal(reused.json().code, "idempotency_key_reused");
    assert.equal(await count(), 1);
    fx("comms-send.key-reused.409", reused.json());

    const mismatch = await send(cgToken, { body: "x", operationId: "other" }, `k-${randomUUID()}`);
    assert.equal(mismatch.statusCode, 400);
    assert.equal(mismatch.json().code, "idempotency_key_mismatch");

    // The key is scoped to its sender: the parent's same key is a new send.
    const parentSend = await send(parentToken, { body: "Great session today!", forLearnerId: learnerId }, key);
    assert.equal(parentSend.statusCode, 201, parentSend.body);
    assert.equal(parentSend.headers["idempotent-replay"], undefined);
    assert.equal(await count(), 2);

    // No header: unchanged behaviour (two sends, two messages).
    assert.equal((await send(cgToken, { body: "no key" })).statusCode, 201);
    assert.equal((await send(cgToken, { body: "no key" })).statusCode, 201);
    assert.equal(await count(), 4);

    // A wrong-learner send under a key is refused and consumes nothing.
    const wrongKey = `k-${randomUUID()}`;
    const wrong = await send(cgToken, { body: "hi", forLearnerId: randomUUID() }, wrongKey);
    assert.equal(wrong.statusCode, 409);
    assert.equal(wrong.json().error, "learner_mismatch");
    const retried = await send(cgToken, { body: "hi", forLearnerId: learnerId }, wrongKey);
    assert.equal(retried.statusCode, 201, "a refused send did not burn the key");
  } finally {
    await app.close();
    await teardown();
  }
});
