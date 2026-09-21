/**
 * GL-F07 regression suite: a message must reach the recipient the sender
 * MEANT, not merely one they are allowed to post to.
 *
 * The caregiver home (web and mobile) fetched every thread the caregiver
 * belonged to, took `threads[0]` — the most recently active thread, whoever
 * it was about — sent the cheer there, and then reported success naming the
 * ACTIVE learner. A caregiver with several learners, or several threads about
 * one, could send to a different valid thread than the one named back to
 * them.
 *
 * Membership authorization was never the missing piece: a caregiver is a
 * legitimate member of all their learners' threads, so "you may post here"
 * did not establish "this is the thread you meant". Two things close it:
 *
 *   * `GET /api/comms/threads?learnerId=` narrows SERVER-side, so the answer
 *     cannot depend on client ordering;
 *   * `POST .../messages` accepts `forLearnerId` and refuses when the
 *     thread is about someone else.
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

interface Harness {
  app: any;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  caregiverId: string;
  learnerA: string;
  learnerB: string;
  /** Thread about learner A, LEAST recently active. */
  threadA: string;
  /** Thread about learner B, MOST recently active — the old `threads[0]`. */
  threadB: string;
  /** A second thread about learner A, so "the" thread is ambiguous. */
  threadA2: string;
  token: string;
}

async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { tenants, users, learners, learnerCaregivers, messageThreads, messageThreadParticipants } =
    await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const caregiverId = randomUUID();
  const parentId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Comms Tenant", slug: `ct-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: caregiverId, tenantId, email: `cg-${caregiverId.slice(0, 8)}@example.test`, name: "C. Giver", role: "CAREGIVER" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
  ]);

  // C02: a seat is only authority while the caregiver's relationship with
  // the learner is CURRENT, so the fixture gives the caregiver the ACCEPTED
  // caregiver link every real multi-learner caregiver holds. The GL-F07
  // property under test — destination, not membership — is unchanged.
  const mkLearner = async (name: string) => {
    const learnerId = randomUUID();
    const learnerUserId = randomUUID();
    await db.insert(users).values({ id: learnerUserId, tenantId, email: null, name, role: "LEARNER" });
    await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name, parentId });
    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId,
      caregiverEmail: `cg-${caregiverId.slice(0, 8)}@example.test`,
      caregiverUserId: caregiverId,
      invitedBy: parentId,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    return learnerId;
  };
  const learnerA = await mkLearner("A. Learner");
  const learnerB = await mkLearner("B. Learner");

  const mkThread = async (subject: string, learnerId: string | null, lastMessageAt: Date) => {
    const id = randomUUID();
    await db
      .insert(messageThreads)
      .values({ id, tenantId, subject, learnerId, lastMessageAt, createdByUserId: parentId });
    await db.insert(messageThreadParticipants).values({ threadId: id, userId: caregiverId });
    return id;
  };

  // The caregiver belongs to all three. Learner B's is the most recently
  // active, so it is what `threads[0]` resolved to regardless of selection.
  const threadA = await mkThread("A · Care team", learnerA, new Date("2026-09-01T10:00:00Z"));
  const threadA2 = await mkThread("A · Therapy", learnerA, new Date("2026-09-05T10:00:00Z"));
  const threadB = await mkThread("B · Care team", learnerB, new Date("2026-09-14T10:00:00Z"));

  return {
    app, db, teardown, tenantId, caregiverId, learnerA, learnerB,
    threadA, threadA2, threadB,
    token: await tokenFor({ sub: caregiverId, role: "CAREGIVER", tenantId, availableRoles: ["CAREGIVER"] }),
  };
}

const auth = (h: Harness) => ({ authorization: `Bearer ${h.token}` });

test("the unfiltered list still orders newest-first — which is WHY threads[0] was wrong", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await h.app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(h) });
  assert.equal(res.statusCode, 200);
  const threads = (res.json() as { threads: any[] }).threads;
  assert.equal(threads.length, 3);
  // The first thread is learner B's, whatever learner the user had selected.
  assert.equal(threads[0].id, h.threadB);
  assert.equal(threads[0].learnerId, h.learnerB);
  await h.teardown();
  await h.app.close();
});

test("the list carries each thread's learner, so a client need not guess", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await h.app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(h) });
  const threads = (res.json() as { threads: any[] }).threads;
  // The service always recorded this; the web wire adapter used to drop it.
  for (const t of threads) assert.ok(t.learnerId, "every seeded thread is about a learner");
  await h.teardown();
  await h.app.close();
});

test("?learnerId= narrows to that learner's threads, server-side", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await h.app.inject({
    method: "GET",
    url: `/api/comms/threads?learnerId=${h.learnerA}`,
    headers: auth(h),
  });
  const threads = (res.json() as { threads: any[] }).threads;
  assert.equal(threads.length, 2, "both of learner A's threads");
  assert.deepEqual(
    threads.map((t) => t.id).sort(),
    [h.threadA, h.threadA2].sort(),
  );
  // Learner B's thread is absent even though it is the most recent.
  assert.equal(threads.some((t) => t.id === h.threadB), false);
  await h.teardown();
  await h.app.close();
});

test("a message meant for learner A is REFUSED on learner B's thread", { skip: SKIP }, async () => {
  const h = await seed();
  // This reproduces the pre-fix send exactly: the cheer was composed for
  // learner A and posted into threads[0], which is learner B's thread.
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${h.threadB}/messages`,
    headers: auth(h),
    payload: { body: "Great job today!", forLearnerId: h.learnerA },
  });
  assert.equal(res.statusCode, 409);
  const body = res.json() as { error: string; threadLearnerId: string };
  assert.equal(body.error, "learner_mismatch");
  assert.equal(body.threadLearnerId, h.learnerB);

  // Nothing was delivered.
  const msgs = await h.app.inject({
    method: "GET",
    url: `/api/comms/threads/${h.threadB}/messages`,
    headers: auth(h),
  });
  assert.equal((msgs.json() as { messages: any[] }).messages.length, 0);
  await h.teardown();
  await h.app.close();
});

test("a verified destination delivers exactly once", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${h.threadA}/messages`,
    headers: auth(h),
    payload: { body: "Great job today!", forLearnerId: h.learnerA },
  });
  assert.equal(res.statusCode, 201);
  const msgs = (
    await h.app.inject({
      method: "GET",
      url: `/api/comms/threads/${h.threadA}/messages`,
      headers: auth(h),
    })
  ).json() as { messages: any[] };
  assert.equal(msgs.messages.length, 1);
  assert.equal(msgs.messages[0].body, "Great job today!");
  // And it did NOT land in the other learner's thread.
  const other = (
    await h.app.inject({
      method: "GET",
      url: `/api/comms/threads/${h.threadB}/messages`,
      headers: auth(h),
    })
  ).json() as { messages: any[] };
  assert.equal(other.messages.length, 0);
  await h.teardown();
  await h.app.close();
});

test("omitting forLearnerId still works — the check is opt-in per intent", { skip: SKIP }, async () => {
  const h = await seed();
  // Surfaces that address a thread directly (an open conversation) have no
  // learner intent to verify, and must keep working.
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${h.threadB}/messages`,
    headers: auth(h),
    payload: { body: "replying in this thread" },
  });
  assert.equal(res.statusCode, 201);
  await h.teardown();
  await h.app.close();
});

test("membership is still required — verification does not replace it", { skip: SKIP }, async () => {
  const h = await seed();
  const { messageThreads } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  // A thread about learner A that the caregiver is NOT a participant in.
  const foreign = randomUUID();
  await h.db.insert(messageThreads).values({
    id: foreign, tenantId: h.tenantId, subject: "A · Private", learnerId: h.learnerA,
    lastMessageAt: new Date(), createdByUserId: h.caregiverId,
  });
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${foreign}/messages`,
    headers: auth(h),
    payload: { body: "should not land", forLearnerId: h.learnerA },
  });
  // 403 from the membership check, before the learner check is reached.
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});

test("an unknown thread with an intent is 404, not a silent success", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${randomUUID()}/messages`,
    headers: auth(h),
    payload: { body: "x", forLearnerId: h.learnerA },
  });
  // The membership check fires first for a non-existent thread.
  assert.ok(res.statusCode === 403 || res.statusCode === 404, `got ${res.statusCode}`);
  await h.teardown();
  await h.app.close();
});
