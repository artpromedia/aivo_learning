/**
 * C02 verification probes, round 5 — refutation attempts against the fix-3
 * tree (`C02-fix-2.md`, Sep 22 03:51), on the mounted routes against a real
 * database. Each test asserts what the prompt requires ("never expose
 * messages or metadata created after authority ended"; "handle races between
 * send, revocation and delivery with a defined boundary"); a failure here is
 * a defect in comms-svc, not in the test.
 *
 * The angle: `messages.created_at` defaults to Postgres `now()`, which is the
 * START of the send's transaction — an instant BEFORE every lock the send
 * then waits on. The send's own co-member freeze caps the cutoff below that
 * instant (`now() - 1ms`), but when ANOTHER request records the end first
 * (a poll, a heartbeat, an access event) the cutoff is the ledger's stamp,
 * and a send whose transaction began before the revocation was issued —
 * and then waited on a lock while the revocation committed and the seat
 * froze — lands its message with a `created_at` OLDER than that cutoff.
 * The message was committed after the revocation and after the seat froze,
 * and the frozen history shows it for good.
 *
 *  1. Revocation: the teacher's read freezes the seat at `revoked_at` while
 *     the parent's send is blocked before its co-member lock; the send then
 *     commits a message whose `created_at` predates `revoked_at`.
 *  2. Pause: the same shape with a SUSPEND — nothing is recorded for a pause,
 *     so no cap exists at all; the paused member sees a message committed
 *     after the pause, and a later removal freezes the seat at the pause
 *     start with that message inside the frozen history.
 *
 * The stall is produced with a row lock on the PARENT's own `learner_parents`
 * seat (the send SHARE-locks the sender's relationship rows first), which is
 * an ordinary lock any concurrent team-page write on that row would hold.
 *
 * Skipped without DATABASE_URL, like the other DB-backed suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { _resetRealtimeBusForTest } = await import("../src/realtime/bus.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { and, eq, sql } = await import("drizzle-orm");

  delete process.env.NATS_URL;
  await _resetRealtimeBusForTest();
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const parent = randomUUID();
  const teacher = randomUUID();
  const learnerId = randomUUID();
  const learnerUser = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: teacher, tenantId, email: `t-${teacher.slice(0, 8)}@t.test`, name: "Ms. Rivera", role: "TEACHER" },
    { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId: parent });
  // The parent's own guardian seat — the row the send SHARE-locks first.
  await db.insert(db0.learnerParents).values({
    tenantId, learnerId, userId: parent, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  await db.insert(db0.learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: teacher, invitedBy: parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const tokens = {
    parent: await tokenFor({ sub: parent, role: "PARENT", tenantId }),
    teacher: await tokenFor({ sub: teacher, role: "TEACHER", tenantId }),
  };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string) => app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const openThread = async (recipients: string[], token = tokens.parent, body = "Hello from home") => {
    const created = await create(token, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
    assert.equal(created.statusCode, 201, created.body);
    return created.json().thread.id as string;
  };
  const setTeacher = async (patch: Record<string, unknown>) => {
    await db.update(db0.learnerTeachers).set(patch as any).where(eq(db0.learnerTeachers.teacherUserId, teacher));
  };
  const seatOf = async (threadId: string, userId: string) => {
    const [s] = await db
      .select()
      .from(db0.messageThreadParticipants)
      .where(and(eq(db0.messageThreadParticipants.threadId, threadId), eq(db0.messageThreadParticipants.userId, userId)));
    return s;
  };

  /**
   * Hold an exclusive row lock on the parent's guardian seat until released.
   * The parent's send SHARE-locks that row right after its transaction
   * begins, so it waits here — with its `now()` already fixed.
   */
  const holdParentSeat = async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const heldP = new Promise<void>((r) => (held = r));
    const tx = db.transaction(async (t: any) => {
      await t.execute(
        sql`SELECT id FROM learner_parents WHERE learner_id = ${learnerId} AND user_id = ${parent} FOR UPDATE`,
      );
      held();
      await gate;
    });
    await heldP;
    return { release: async () => { release(); await tx; } };
  };

  /**
   * Wait until some backend is blocked on a lock while running the
   * `learner_parents … FOR SHARE` statement (the parent's send). A waiting
   * row lock shows in pg_stat_activity as wait_event_type = 'Lock' on that
   * statement (in pg_locks it is an ungranted transactionid lock).
   */
  const waitBlockedOnParentSeat = async () => {
    const start = Date.now();
    for (;;) {
      const rows: any = await db.execute(
        sql`SELECT count(*)::int AS n FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'
               AND query ILIKE '%learner_parents%' AND query ILIKE '%for share%'`,
      );
      const n = Number((rows.rows ?? rows)[0]?.n ?? 0);
      if (n > 0) return;
      if (Date.now() - start > 5000) throw new Error("fixture: the send never blocked on the parent's seat row");
      await sleep(10);
    }
  };

  return {
    app, db, db0, tenantId, parent, teacher, learnerId, tokens, and, eq, sql,
    create, send, read, list, openThread, setTeacher, seatOf, holdParentSeat, waitBlockedOnParentSeat,
    done: async () => {
      await app.close();
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodies = (res: any) => res.json().messages.map((m: any) => m.body);

test("c02 probe (verify-5): a send whose transaction began before the revocation, and waited on a lock while the revocation committed and a poll froze the seat at revoked_at, must not land a message the revoked member can read — created_at is the transaction start, older than the cutoff", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  let hold: { release: () => Promise<void> } | null = null;
  try {
    const threadId = await h.openThread([h.teacher]);

    // 1. A concurrent writer holds the parent's seat row.
    hold = await h.holdParentSeat();
    // 2. The parent's send begins: BEGIN (now() fixed), then blocks on FOR SHARE.
    const sending = h.send(threadId, h.tokens.parent, "PRIVATE — committed after the teacher's revocation");
    await h.waitBlockedOnParentSeat();
    await sleep(60);

    // 3. family-svc removes the teacher (autocommit, stamped now).
    const revokedAt = new Date();
    await h.setTeacher({ status: "REVOKED", revokedAt });
    // 4. The teacher polls first: the seat freezes at the ledger's revoked_at.
    const polled = await h.read(threadId, h.tokens.teacher);
    assert.equal(polled.statusCode, 200);
    assert.equal(polled.json().access.state, "ended");
    assert.equal(polled.json().access.visibleThrough, revokedAt.toISOString(), "the poll recorded the cutoff = revoked_at");
    assert.deepEqual(bodies(polled), ["Hello from home"]);

    // 5. The lock clears; the send proceeds, sees the frozen seat, inserts.
    await hold.release();
    hold = null;
    const sent = await sending;
    assert.equal(sent.statusCode, 201, sent.body);
    const createdAt = new Date(sent.json().message.createdAt);
    // Fix round 3: the message is stamped at INSERT time (`clock_timestamp()`),
    // after the lock the send waited on — so it lands strictly after the
    // revocation it waited through, never at the transaction's START.
    assert.ok(
      createdAt.getTime() > revokedAt.getTime(),
      `the message's created_at (${createdAt.toISOString()}) must be the INSERT instant, after revoked_at (${revokedAt.toISOString()}) — not the send transaction's START`,
    );
    const seat = await h.seatOf(threadId, h.teacher);
    assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime(), "the first writer's cutoff stands");

    // 6. The message was committed after the revocation and after the seat
    //    froze; the revoked member must never see it.
    const after = await h.read(threadId, h.tokens.teacher);
    assert.deepEqual(
      bodies(after),
      ["Hello from home"],
      `a message committed after the revocation (and after the seat froze at ${revokedAt.toISOString()}) is inside the frozen history because its created_at ${createdAt.toISOString()} is the transaction start`,
    );
    const listed = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
    assert.equal(listed.lastMessage?.body, "Hello from home", "the preview must not show it either");
  } finally {
    if (hold) await hold.release();
    await h.done();
  }
});

test("c02 probe (verify-5): the same shape with a PAUSE — a message committed after the suspension was recorded must not be shown to the paused member, nor be frozen into their history when the pause becomes the end", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  let hold: { release: () => Promise<void> } | null = null;
  try {
    const threadId = await h.openThread([h.teacher]);

    hold = await h.holdParentSeat();
    const sending = h.send(threadId, h.tokens.parent, "PRIVATE — committed after the pause");
    await h.waitBlockedOnParentSeat();
    await sleep(60);

    // The parent pauses the teacher (learner-team.ts suspend shape).
    const pausedAt = new Date();
    await h.setTeacher({ status: "SUSPENDED", suspendedAt: pausedAt });
    await sleep(20);

    await hold.release();
    hold = null;
    const sent = await sending;
    assert.equal(sent.statusCode, 201, sent.body);
    const createdAt = new Date(sent.json().message.createdAt);
    // Fix round 3: stamped at INSERT time, after the pause it waited through.
    assert.ok(createdAt.getTime() > pausedAt.getTime(), "created_at must be the INSERT instant, after suspended_at — not the transaction start");

    // While paused: nothing created after the pause began may be shown.
    const paused = await h.read(threadId, h.tokens.teacher);
    assert.equal(paused.json().access.state, "suspended");
    assert.equal(paused.json().access.visibleThrough, pausedAt.toISOString());
    assert.deepEqual(
      bodies(paused),
      ["Hello from home"],
      `a message committed after the pause (created_at ${createdAt.toISOString()}, suspended_at ${pausedAt.toISOString()}) is shown to the paused member`,
    );

    // The team page then removes the teacher: the pause start is the end.
    await sleep(20);
    await h.setTeacher({ status: "REVOKED", revokedAt: new Date() });
    const ended = await h.read(threadId, h.tokens.teacher);
    assert.equal(ended.json().access.state, "ended");
    assert.equal(ended.json().access.visibleThrough, pausedAt.toISOString(), "cutoff = the pause start");
    assert.deepEqual(bodies(ended), ["Hello from home"], "the post-pause message must not be frozen into the history");
  } finally {
    if (hold) await hold.release();
    await h.done();
  }
});
