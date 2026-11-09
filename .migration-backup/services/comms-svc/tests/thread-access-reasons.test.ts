/**
 * D03 §1 / A03-A04 — a refused thread call names a reason the server can
 * PROVE, and a thread read names its members.
 *
 * The pre-fix send answered a bare `403 Forbidden` whether the caller had
 * never been a member, had their relationship with the learner revoked, or
 * had it expire — so the parent inbox described every one of them as "your
 * access has expired". The reason now comes from the caller's own membership
 * and relationship rows; nothing in the request can choose it. Names on the
 * wire are `users.name` resolved inside the thread's tenant, and no email or
 * phone ever leaves the service.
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

const PARENT_NAME = "Pat Parent";
const TEACHER_NAME = "Ms. Rivera";

async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { tenants, users, learners, learnerParents, learnerTeachers } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const strangerId = randomUUID();
  const learnerUserId = randomUUID();
  const learnerId = randomUUID();
  const parentEmail = `p-${parentId.slice(0, 8)}@t.test`;
  const teacherEmail = `tch-${teacherId.slice(0, 8)}@t.test`;
  await db.insert(tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: parentId, tenantId, email: parentEmail, name: PARENT_NAME, role: "PARENT" },
    { id: teacherId, tenantId, email: teacherEmail, name: TEACHER_NAME, role: "TEACHER" },
    // In the tenant, a real teacher — and never on this learner's care team.
    { id: strangerId, tenantId, email: `s-${strangerId.slice(0, 8)}@t.test`, name: "Mr. Lane", role: "TEACHER" },
    { id: learnerUserId, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
  await db.insert(learnerParents).values({
    tenantId,
    learnerId,
    userId: parentId,
    parentEmail,
    isPrimary: true,
    source: "primary_parent",
    status: "ACCEPTED",
  } as any);
  await db.insert(learnerTeachers).values({
    tenantId,
    learnerId,
    teacherEmail,
    teacherUserId: teacherId,
    invitedBy: parentId,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);

  const parentToken = await tokenFor({ sub: parentId, role: "PARENT", tenantId });
  const teacherToken = await tokenFor({ sub: teacherId, role: "TEACHER", tenantId });
  const strangerToken = await tokenFor({ sub: strangerId, role: "TEACHER", tenantId });

  // The thread is opened through the real route, so membership is exactly
  // what A03's care-team resolution granted at creation time.
  const created = await app.inject({
    method: "POST",
    url: "/api/comms/threads",
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { subject: "Reading plan", participantUserIds: [teacherId], learnerId, body: "Hello from home" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const threadId = created.json().thread.id as string;

  /**
   * Flip the teacher's relationship row — what a revoke/expiry job writes.
   * The real revoke paths stamp `revokedAt` (family-svc collaboration.ts,
   * access-grants.ts, learner-team.ts) and an expiry carries `expiresAt`;
   * those timestamps are what C02 derives the immutable visibility cutoff
   * from, so the fixture writes them the same way. `at` defaults to now.
   */
  const setTeacherStatus = async (status: string, at: Date = new Date()) => {
    const { eq } = await import("drizzle-orm");
    const ended = ["REVOKED", "REMOVED", "CANCELLED"].includes(status);
    await db
      .update(learnerTeachers)
      .set({ status, revokedAt: ended ? at : null, expiresAt: status === "EXPIRED" ? at : null })
      .where(eq(learnerTeachers.teacherUserId, teacherId));
  };

  return {
    app, db, teardown, tenantId, parentId, teacherId, strangerId, learnerId, threadId,
    parentEmail, teacherEmail, parentToken, teacherToken, strangerToken, setTeacherStatus,
  };
}

type Harness = Awaited<ReturnType<typeof seed>>;

const send = (h: Harness, token: string, payload: Record<string, unknown>) =>
  h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${h.threadId}/messages`,
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
const read = (h: Harness, token: string) =>
  h.app.inject({
    method: "GET",
    url: `/api/comms/threads/${h.threadId}/messages`,
    headers: { authorization: `Bearer ${token}` },
  });
const list = (h: Harness, token: string) =>
  h.app.inject({ method: "GET", url: "/api/comms/threads", headers: { authorization: `Bearer ${token}` } });

async function done(h: Harness) {
  await h.teardown();
  await h.app.close();
}

test("the thread read and list name the members — display names, no email or phone", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await read(h, h.teacherToken);
  assert.equal(res.statusCode, 200, res.body);
  const participants = res.json().participants as any[];
  assert.equal(participants.length, 2);
  // C02: each member also carries their FROZEN seat state — current here.
  const current = { accessState: "current", accessEndedAt: null, accessEndedReason: null };
  assert.deepEqual(
    participants.sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [
      { id: h.teacherId, displayName: TEACHER_NAME, role: "TEACHER", self: true, ...current },
      { id: h.parentId, displayName: PARENT_NAME, role: "PARENT", self: false, ...current },
    ],
  );
  // What the wire carries is the whole of what a co-member may learn.
  for (const p of participants) {
    assert.deepEqual(Object.keys(p).sort(), [
      "accessEndedAt", "accessEndedReason", "accessState", "displayName", "id", "role", "self",
    ]);
  }
  assert.equal(res.body.includes(h.parentEmail), false);
  assert.equal(res.body.includes(h.teacherEmail), false);
  assert.equal(res.body.includes("@"), false, "nothing that looks like an email address");

  // The list carries the same shape, with `self` following the caller.
  const listed = await list(h, h.parentToken);
  assert.equal(listed.statusCode, 200);
  const row = (listed.json().threads as any[]).find((t) => t.id === h.threadId);
  assert.ok(row, "the parent's list includes the thread");
  const me = row.participants.find((p: any) => p.id === h.parentId);
  const other = row.participants.find((p: any) => p.id === h.teacherId);
  assert.deepEqual(me, { id: h.parentId, displayName: PARENT_NAME, role: "PARENT", self: true, ...current });
  assert.deepEqual(other, { id: h.teacherId, displayName: TEACHER_NAME, role: "TEACHER", self: false, ...current });
  assert.deepEqual(row.access, { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false });
  assert.equal(listed.body.includes("@"), false);
  await done(h);
});

test("a member whose relationship was REVOKED is refused with access_revoked — and keeps the history", { skip: SKIP }, async () => {
  const h = await seed();
  // Still a member: the thread row is untouched. Only the relationship ended.
  await h.setTeacherStatus("REVOKED");

  const res = await send(h, h.teacherToken, { body: "one more thing", forLearnerId: h.learnerId });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "access_revoked");
  // C02: the refusal carries the caller's frozen access — the cutoff is the
  // ledger's own `revokedAt`, so the history the teacher was part of is kept.
  assert.equal(res.json().access.state, "ended");
  assert.equal(res.json().access.reason, "access_revoked");
  assert.equal(res.json().access.historyWithheld, false);
  assert.ok(res.json().access.visibleThrough, "a trustworthy cutoff was derived");

  // D03: history stays readable after the relationship ends…
  const after = await read(h, h.teacherToken);
  assert.equal(after.statusCode, 200);
  assert.equal(after.json().messages.length, 1, "the opening message, and nothing appended");
  assert.equal(after.json().messages[0].body, "Hello from home");
  assert.equal(after.json().access.state, "ended");
  // …and the refusal is not something the request can talk its way around.
  const noIntent = await send(h, h.teacherToken, { body: "no intent this time" });
  assert.equal(noIntent.json().error, "access_revoked");
  await done(h);
});

test("REMOVED and CANCELLED are revocations too", { skip: SKIP }, async () => {
  const h = await seed();
  for (const status of ["REMOVED", "CANCELLED"]) {
    await h.setTeacherStatus(status);
    const res = await send(h, h.teacherToken, { body: "hello?", forLearnerId: h.learnerId });
    assert.equal(res.statusCode, 403, status);
    assert.equal(res.json().error, "access_revoked", status);
  }
  await done(h);
});

test("a member whose relationship EXPIRED is refused with access_expired", { skip: SKIP }, async () => {
  const h = await seed();
  await h.setTeacherStatus("EXPIRED");
  const res = await send(h, h.teacherToken, { body: "hello?", forLearnerId: h.learnerId });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error, "access_expired");
  assert.equal(res.json().access.reason, "access_expired");
  const after = await read(h, h.teacherToken);
  assert.equal(after.statusCode, 200, "history stays readable");
  assert.equal(after.json().messages.length, 1);
  await done(h);
});

test("a user who was never a member is not_participant — on send and on read", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await send(h, h.strangerToken, { body: "let me in", forLearnerId: h.learnerId });
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.json(), { error: "not_participant" });
  // Not a member: the thread, its history and its members are all invisible.
  const peek = await read(h, h.strangerToken);
  assert.equal(peek.statusCode, 403);
  assert.deepEqual(peek.json(), { error: "not_participant" });
  assert.equal(peek.body.includes(TEACHER_NAME), false);
  await done(h);
});

test("the parent still sends after the teacher's access ended", { skip: SKIP }, async () => {
  const h = await seed();
  await h.setTeacherStatus("REVOKED");
  const res = await send(h, h.parentToken, { body: "Thank you!", forLearnerId: h.learnerId });
  assert.equal(res.statusCode, 201, res.body);
  assert.equal(res.json().message.body, "Thank you!");
  assert.equal(res.json().message.mine, true);
  const after = await read(h, h.parentToken);
  assert.equal(after.json().messages.length, 2);
  await done(h);
});

test("a live relationship next to an ended one is not reported as ended", { skip: SKIP }, async () => {
  const h = await seed();
  const { learnerAccessGrants } = await import("@aivo/db");
  // The parent-invited teacher seat was revoked, but the district issued a
  // grant for the same learner since: the member posts, and no reason is
  // invented from the older row.
  await h.setTeacherStatus("REVOKED");
  await h.db.insert(learnerAccessGrants).values({
    tenantId: h.tenantId,
    learnerId: h.learnerId,
    grantedBy: h.parentId,
    userId: h.teacherId,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
  } as any);
  const res = await send(h, h.teacherToken, { body: "back on the roster", forLearnerId: h.learnerId });
  assert.equal(res.statusCode, 201, res.body);
  await done(h);
});

test("the response schemas keep timestamps, nulls and a learner-less thread's send intact", { skip: SKIP }, async () => {
  const h = await seed();
  // A household thread: no learner, so no relationship to end and no reason
  // to derive — membership alone decides, exactly as before.
  const created = await h.app.inject({
    method: "POST",
    url: "/api/comms/threads",
    headers: { authorization: `Bearer ${h.parentToken}` },
    payload: { subject: "Front office", participantUserIds: [h.strangerId], body: "Is the office open Friday?" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const officeId = created.json().thread.id as string;
  assert.equal(created.json().thread.learnerId, null);

  const listed = (await list(h, h.parentToken)).json().threads as any[];
  const office = listed.find((t) => t.id === officeId);
  const reading = listed.find((t) => t.id === h.threadId);
  assert.equal(office.learnerId, null, "a null learner is carried as null, not coerced");
  assert.equal(reading.learnerId, h.learnerId);
  assert.match(office.lastMessageAt, /^\d{4}-\d{2}-\d{2}T/, "timestamps serialize as ISO strings");
  assert.match(office.lastMessage.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(office.lastMessage.body, "Is the office open Friday?");
  assert.equal(office.unread, 0);

  // Even the never-on-the-care-team teacher posts here: they are a member and
  // there is no learner whose relationship could have ended.
  const res = await h.app.inject({
    method: "POST",
    url: `/api/comms/threads/${officeId}/messages`,
    headers: { authorization: `Bearer ${h.strangerToken}` },
    payload: { body: "Yes, until 3pm." },
  });
  assert.equal(res.statusCode, 201, res.body);
  assert.match(res.json().message.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  await done(h);
});

test("an ended relationship is refused before the destination is checked, and the 409 contract is unchanged", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  // Authorization first: a revoked member sending with the wrong intent is
  // told about the revocation, not handed the thread's learner id.
  await h.setTeacherStatus("REVOKED");
  const refused = await send(h, h.teacherToken, { body: "x", forLearnerId: randomUUID() });
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(refused.json().access.state, "ended");

  // A current member with the wrong intent still gets GL-F07's 409, verbatim.
  const mismatch = await send(h, h.parentToken, { body: "x", forLearnerId: randomUUID() });
  assert.equal(mismatch.statusCode, 409);
  assert.deepEqual(mismatch.json(), {
    error: "learner_mismatch",
    detail: "this thread is not about the learner the message was composed for",
    threadLearnerId: h.learnerId,
  });
  await done(h);
});
