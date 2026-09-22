/**
 * C02 verification probes — the sharpest refutation attempts against the
 * "stop private messaging access when authority ends" repair, on the mounted
 * routes against a real database.
 *
 * Each test asserts the behaviour the prompt and the CANONICAL policy
 * (family-svc `lib/policy.ts`) require; a failing test here is a defect in
 * the comms-svc projection, not in the test.
 *
 *   1. family-svc: "DECLINED / CANCELLED / DRAFT rows are invitations that
 *      never became relationships — they neither grant nor tombstone." A live
 *      ACCEPTED legacy link next to such a row is CURRENT authority. comms
 *      must not refuse it — and must never freeze the seat for it, because a
 *      frozen seat is immutable at the database.
 *   2. A PENDING re-invite beside a live legacy link is a transient state.
 *      Whatever the decision while it is pending, it is not an END: once the
 *      invite is accepted the member must be able to post again. Recording
 *      it as `access_absent` ("no relationship row at all") is untruthful and,
 *      being immutable, permanent.
 *   3. The same divergence in migration 0284's backfill would freeze those
 *      seats on real data at migration time.
 *   4. The thread list is ordered by the thread's REAL `last_message_at`, so a
 *      revoked member can infer post-cutoff activity from the position of a
 *      thread whose displayed `lastMessageAt` is bounded — activity metadata
 *      created after authority ended.
 *   5. A frozen reader sees co-members' seat changes recorded AFTER their own
 *      cutoff (`accessState`/`accessEndedAt`) — participant metadata created
 *      after authority ended.
 *
 * Skipped without DATABASE_URL, like the other DB-backed suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = !process.env.DATABASE_URL;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const here = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION = path.resolve(here, "..", "..", "..", "packages", "db", "drizzle", "0284_c02_message_participant_access_cutoff.sql");

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { and, eq } = await import("drizzle-orm");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const parent = randomUUID();
  const teacherA = randomUUID();
  const teacherB = randomUUID();
  const learner1 = randomUUID();
  const learner2 = randomUUID();
  const learnerUser1 = randomUUID();
  const learnerUser2 = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: teacherA, tenantId, email: `a-${teacherA.slice(0, 8)}@t.test`, name: "Ms. A", role: "TEACHER" },
    { id: teacherB, tenantId, email: `b-${teacherB.slice(0, 8)}@t.test`, name: "Mr. B", role: "TEACHER" },
    { id: learnerUser1, tenantId, email: null, name: "Kid One", role: "LEARNER" },
    { id: learnerUser2, tenantId, email: null, name: "Kid Two", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values([
    { id: learner1, tenantId, userId: learnerUser1, name: "Kid One", parentId: parent },
    { id: learner2, tenantId, userId: learnerUser2, name: "Kid Two", parentId: parent },
  ]);
  const link = (learnerId: string, teacherUserId: string) =>
    ({ tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId, invitedBy: parent, status: "ACCEPTED", acceptedAt: new Date() }) as any;
  await db.insert(db0.learnerTeachers).values([link(learner1, teacherA), link(learner1, teacherB), link(learner2, teacherA)]);

  const tokens = {
    parent: await tokenFor({ sub: parent, role: "PARENT", tenantId }),
    teacherA: await tokenFor({ sub: teacherA, role: "TEACHER", tenantId }),
    teacherB: await tokenFor({ sub: teacherB, role: "TEACHER", tenantId }),
  };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string) => app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const openThread = async (learnerId: string, recipients: string[], body = "Hello from home") => {
    const created = await create(tokens.parent, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
    assert.equal(created.statusCode, 201, created.body);
    return created.json().thread.id as string;
  };
  const seatOf = async (threadId: string, userId: string) => {
    const [s] = await db
      .select()
      .from(db0.messageThreadParticipants)
      .where(and(eq(db0.messageThreadParticipants.threadId, threadId), eq(db0.messageThreadParticipants.userId, userId)));
    return s;
  };
  const ledgerRow = async (userId: string, learnerId: string, status: string) => {
    const [g] = await db
      .insert(db0.learnerAccessGrants)
      .values({
        tenantId, learnerId, grantedBy: parent, userId,
        relationship: "parent_invited_teacher", invitationSource: "parent_invited", status,
      } as any)
      .returning();
    return g;
  };
  const setLedgerStatus = async (id: string, status: string) => {
    await db.update(db0.learnerAccessGrants).set({ status } as any).where(eq(db0.learnerAccessGrants.id, id));
  };
  const revokeTeacher = async (learnerId: string, teacherUserId: string, revokedAt: Date) => {
    await db
      .update(db0.learnerTeachers)
      .set({ status: "REVOKED", revokedAt } as any)
      .where(and(eq(db0.learnerTeachers.learnerId, learnerId), eq(db0.learnerTeachers.teacherUserId, teacherUserId)));
  };

  return {
    db, db0, tenantId, parent, teacherA, teacherB, learner1, learner2, tokens,
    create, send, read, list, openThread, seatOf, ledgerRow, setLedgerStatus, revokeTeacher,
    done: async () => {
      await teardown();
      await app.close();
    },
  };
}

// ─── 1. canonical policy: DECLINED / CANCELLED / DRAFT neither grant nor tombstone ───

test("c02 probe: a DECLINED, CANCELLED or DRAFT ledger invitation does not end a live legacy relationship — no refusal, no frozen seat", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread(h.learner1, [h.teacherA]);
  assert.equal((await h.send(threadId, h.tokens.teacherA, "before any ledger row")).statusCode, 201);

  // The parent invited the teacher again through the ledger and the teacher
  // declined (family-svc access-grants.ts:736). The ACCEPTED legacy link is
  // untouched: per family-svc lib/policy.ts step 2 the DECLINED row "neither
  // grants nor tombstones", so the teacher's authority is CURRENT.
  const grant = await h.ledgerRow(h.teacherA, h.learner1, "DECLINED");
  for (const status of ["DECLINED", "CANCELLED", "DRAFT"]) {
    await h.setLedgerStatus(grant.id, status);
    const res = await h.send(threadId, h.tokens.teacherA, `still current under ${status}`);
    assert.equal(res.statusCode, 201, `${status}: ${res.body}`);
    const seat = await h.seatOf(threadId, h.teacherA);
    assert.equal(seat.accessEndedAt, null, `${status}: the seat must not be frozen`);
    assert.equal(seat.accessEndedReason, null, status);
  }
  await h.done();
});

// ─── 2. a PENDING re-invite is transient, not an end ─────────────────────

test("c02 probe: a PENDING re-invite beside a live legacy link is not recorded as a permanent access_absent end — once accepted the member posts again", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread(h.learner1, [h.teacherB]);
  assert.equal((await h.send(threadId, h.tokens.teacherB, "before the re-invite")).statusCode, 201);

  const grant = await h.ledgerRow(h.teacherB, h.learner1, "PENDING");
  // Whatever the decision while the invite is pending, the seat holds a live
  // relationship row, so "no relationship row at all" is not a truthful
  // reason — and an immutable end for a transient state is a lockout.
  const pending = await h.read(threadId, h.tokens.teacherB);
  assert.equal(pending.statusCode, 200);
  assert.notEqual(pending.json().access.reason, "access_absent", "a pending invite is not an absent relationship");
  assert.equal(pending.json().access.state, "pending");
  assert.equal(pending.json().access.reason, "access_pending");
  assert.equal((await h.send(threadId, h.tokens.teacherB, "still pending")).statusCode, 403);
  assert.equal((await h.seatOf(threadId, h.teacherB)).accessEndedAt, null);

  await h.setLedgerStatus(grant.id, "ACCEPTED");
  const res = await h.send(threadId, h.tokens.teacherB, "accepted the re-invite");
  assert.equal(res.statusCode, 201, `after acceptance: ${res.body}`);
  await h.done();
});

// ─── 3. the same divergence in the backfill ──────────────────────────────

test("c02 probe: the 0284 backfill leaves a seat unended for invitation-only ledger rows beside an ACCEPTED legacy link", { skip: SKIP }, async () => {
  const h = await seed();
  const { sql } = await import("drizzle-orm");
  const threadId = await h.openThread(h.learner1, [h.teacherA]);
  const grant = await h.ledgerRow(h.teacherA, h.learner1, "DECLINED");

  const statements = fs
    .readFileSync(MIGRATION, "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const backfill = statements[statements.length - 1];
  assert.match(backfill.replace(/^(--.*\n)+/, ""), /^WITH seat AS/);
  for (const status of ["DECLINED", "CANCELLED", "DRAFT", "PENDING"]) {
    await h.setLedgerStatus(grant.id, status);
    await h.db.execute(sql.raw(backfill));
    const seat = await h.seatOf(threadId, h.teacherA);
    assert.equal(seat.accessEndedAt, null, `${status}: the backfill must not permanently freeze the member`);
    assert.equal(seat.visibilityCutoffAt, null);
  }
  await h.done();
});

// ─── 4. list ordering reveals post-cutoff activity ───────────────────────

test("c02 probe: the thread list for a former member is ordered by the lastMessageAt it returns, not by activity after their cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const threadX = await h.openThread(h.learner1, [h.teacherA], "X opening");
  await sleep(20);
  const threadY = await h.openThread(h.learner2, [h.teacherA], "Y opening");
  await sleep(20);
  const revokedAt = new Date();
  await h.revokeTeacher(h.learner1, h.teacherA, revokedAt);
  await sleep(20);
  // Activity on X after the teacher's authority over learner 1 ended.
  assert.equal((await h.send(threadX, h.tokens.parent, "private, after the change")).statusCode, 201);

  const listed = await h.list(h.tokens.teacherA);
  assert.equal(listed.statusCode, 200);
  const threads = listed.json().threads as Array<{ id: string; lastMessageAt: string; access: { state: string } }>;
  const x = threads.find((t) => t.id === threadX)!;
  const y = threads.find((t) => t.id === threadY)!;
  assert.equal(x.access.state, "ended");
  assert.ok(new Date(x.lastMessageAt).getTime() <= revokedAt.getTime(), "X's displayed activity is bounded");
  assert.ok(new Date(y.lastMessageAt).getTime() > new Date(x.lastMessageAt).getTime(), "Y is the newer thread as far as the teacher may know");
  // The order the server returns must agree with the timestamps it returns:
  // otherwise X sorting above Y tells the teacher X had activity after the cutoff.
  const order = threads.map((t) => t.id);
  assert.ok(order.indexOf(threadY) < order.indexOf(threadX), `X (ended) is listed above the newer Y: order reveals post-cutoff activity (${JSON.stringify(threads.map((t) => [t.id === threadX ? "X" : "Y", t.lastMessageAt]))})`);
  await h.done();
});

// ─── 5. co-member seat changes after the reader's cutoff ─────────────────

test("c02 probe: a frozen reader is not told about co-member seat changes recorded after their own cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread(h.learner1, [h.teacherA, h.teacherB]);
  const aRevokedAt = new Date();
  await h.revokeTeacher(h.learner1, h.teacherA, aRevokedAt);
  // A's seat freezes at aRevokedAt; B is still current at that instant.
  const first = await h.read(threadId, h.tokens.teacherA);
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().access.state, "ended");
  assert.equal(first.json().participants.find((p: any) => p.id === h.teacherB).accessState, "current");

  await sleep(30);
  const bRevokedAt = new Date();
  await h.revokeTeacher(h.learner1, h.teacherB, bRevokedAt);
  // The parent's read freezes B's seat (recorded now, i.e. after A's cutoff).
  assert.equal((await h.read(threadId, h.tokens.parent)).statusCode, 200);

  const later = await h.read(threadId, h.tokens.teacherA);
  const bSeenByA = later.json().participants.find((p: any) => p.id === h.teacherB);
  // A's frozen history may show B's seat only as it stood at A's own cutoff:
  // an end recorded after that instant is metadata created after A's
  // authority ended.
  const disclosedEnd = bSeenByA.accessEndedAt ? new Date(bSeenByA.accessEndedAt).getTime() : null;
  assert.ok(
    disclosedEnd === null || disclosedEnd <= aRevokedAt.getTime(),
    `B's removal from the care team happened after A's cutoff (${aRevokedAt.toISOString()}) but A is shown ${JSON.stringify(bSeenByA)}`,
  );
  assert.equal(bSeenByA.accessState, "current");
  assert.equal(bSeenByA.accessEndedReason, null);
  assert.equal(later.json().participants.find((participant: any) => participant.self).accessState, "ended");
  const listed = await h.list(h.tokens.teacherA);
  assert.equal(listed.statusCode, 200);
  const listedThread = listed.json().threads.find((thread: any) => thread.id === threadId);
  const listedMember = listedThread.participants.find((participant: any) => participant.id === h.teacherB);
  assert.equal(listedMember.accessState, "current");
  assert.equal(listedMember.accessEndedAt, null);
  assert.equal(listedMember.accessEndedReason, null);
  const currentReader = await h.read(threadId, h.tokens.parent);
  assert.equal(currentReader.json().participants.find((participant: any) => participant.id === h.teacherB).accessState, "ended");
  await h.done();
});
