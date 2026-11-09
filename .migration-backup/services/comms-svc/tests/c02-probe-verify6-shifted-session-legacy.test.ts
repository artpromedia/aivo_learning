/**
 * C02 verification probes, round 6 — refutation attempts against the fix
 * round 3 tree (session-clock guard, `clock_timestamp()` stamps), on the
 * mounted routes and the shipping 0284 backfill against a real database.
 *
 * Round 3 proves the guard for LEDGER grants under a non-UTC session clock
 * (`thread-access-session-clock.test.ts`). The sources it does not exercise
 * on a shifted session are the legacy link tables, the guardian seat and the
 * district caseload — every one of them a `timestamp` WITHOUT time zone
 * column that the APPLICATION stamps (`suspended_at`, `revoked_at`,
 * `expires_at`, `ended_at`), so they must remain instants on any session,
 * bound (never withhold) and — in the backfill — be cast as UTC, never
 * through the session's TimeZone.
 *
 *  1. Route, shifted session: a legacy teacher paused then removed ends at
 *     the pause (bounded, not withheld) and the cutoff stored is exactly the
 *     app-written pause stamp; an ended caseload ends at its `ended_at`.
 *  2. Backfill, shifted session: legacy paused→revoked, legacy accepted and
 *     EXPIRED, ended caseload, guardian seat vetoing a live ledger grant, a
 *     legacy row past its INVITE TTL (still live), and a live paused link —
 *     each cutoff is the app-written stamp read as UTC, or the seat is left
 *     alone.
 *  3. The message stamp: with `clock_timestamp()` the thread's
 *     `last_message_at` equals the message's `created_at` and the list order
 *     of a current member follows it (no regression of the send path).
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
/** A fixed UTC+2 zone (POSIX sign), no DST: the drift is two hours on every date. */
const OFFSET_ZONE = "Etc/GMT-2";

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function seed(mountOn: "utc" | "shifted") {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, createDb, closeDb } = await import("@aivo/db");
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
  const shifted = createDb(process.env.DATABASE_URL as string, { max: 4, connection: { TimeZone: OFFSET_ZONE } });
  const tzOf = async (conn: any) => {
    const res: any = await conn.execute(sql`SELECT current_setting('TimeZone') AS tz`);
    return String((res.rows ?? res)[0]?.tz);
  };
  assert.equal(await tzOf(shifted), OFFSET_ZONE, "fixture: the shifted pool runs on the offset zone");

  const app = Fastify({ logger: false });
  registerMessageRoutes(app, mountOn === "utc" ? db : shifted);
  await app.ready();

  const tenantId = randomUUID();
  const parent = randomUUID();
  const learnerId = randomUUID();
  const learnerUser = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId: parent });
  await db.insert(db0.learnerParents).values({
    tenantId, learnerId, userId: parent, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const parentToken = await tokenFor({ sub: parent, role: "PARENT", tenantId });
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string) => app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const openThread = async (recipients: string[], body = "Hello from home") => {
    const created = await create(parentToken, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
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
  const mkUser = async (role: string, name: string) => {
    const id = randomUUID();
    await db.insert(db0.users).values({ id, tenantId, email: `${role.toLowerCase()}-${id.slice(0, 8)}@t.test`, name, role });
    return { id, token: await tokenFor({ sub: id, role, tenantId }) };
  };

  return {
    app, db, shifted, db0, sql, eq, and, tenantId, parent, parentToken, learnerId, randomUUID,
    create, send, read, list, openThread, seatOf, mkUser,
    done: async () => {
      await app.close();
      await closeDb(shifted);
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodies = (res: any) => res.json().messages.map((m: any) => m.body);

test("c02 probe (verify-6): on a non-UTC session the LEGACY link's app-written pause stamp still bounds a paused-then-removed teacher at the pause (never withheld, never shifted), and an ended caseload ends at its ended_at", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("shifted");
  try {
    // A parent-invited teacher on the legacy table, paused, messaged during
    // the pause, then removed the way the team page does it (revoked_at
    // stamped, suspended_at LEFT in place).
    const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
    await h.db.insert(h.db0.learnerTeachers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
      status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    const t1 = await h.openThread([teacher.id]);
    await sleep(20);
    const pausedAt = new Date();
    await h.shifted.update(h.db0.learnerTeachers).set({ status: "SUSPENDED", suspendedAt: pausedAt } as any)
      .where(h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id));
    await sleep(20);
    assert.equal((await h.send(t1, h.parentToken, "during the pause")).statusCode, 201);
    // While paused, on the shifted session: bounded at the app stamp.
    const paused = await h.read(t1, teacher.token);
    assert.equal(paused.json().access.state, "suspended");
    assert.equal(paused.json().access.visibleThrough, pausedAt.toISOString());
    assert.deepEqual(bodies(paused), ["Hello from home"]);
    await sleep(20);
    const revokedAt = new Date();
    await h.shifted.update(h.db0.learnerTeachers).set({ status: "REVOKED", revokedAt } as any)
      .where(h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id));

    const ended = await h.read(t1, teacher.token);
    assert.equal(ended.statusCode, 200, ended.body);
    assert.equal(ended.json().access.state, "ended");
    assert.equal(ended.json().access.reason, "access_revoked");
    assert.equal(ended.json().access.historyWithheld, false, "an app-written pause stamp is an instant on any session: bounded, not withheld");
    assert.equal(ended.json().access.visibleThrough, pausedAt.toISOString(), "the end is the pause start, not shifted by the session offset");
    assert.equal(ended.json().access.endedAt, pausedAt.toISOString());
    assert.deepEqual(bodies(ended), ["Hello from home"]);
    const seat = await h.seatOf(t1, teacher.id);
    assert.equal(seat.accessEndedReason, "access_revoked");
    assert.equal(seat.visibilityCutoffAt?.getTime(), pausedAt.getTime(), "the stored cutoff is exactly the app-written stamp");
    assert.ok(seat.accessEndedAt && Math.abs(seat.accessEndedAt.getTime() - Date.now()) < 60_000, "access_ended_at is the database's now() as an instant, not a shifted wall time");
    // Participants (own seat for the teacher; disclosed seat for the parent).
    const own = ended.json().participants.find((p: any) => p.id === teacher.id);
    assert.equal(own.accessState, "ended");
    assert.equal(own.accessEndedAt, pausedAt.toISOString());
    const asParent = await h.read(t1, h.parentToken);
    const disclosed = asParent.json().participants.find((p: any) => p.id === teacher.id);
    assert.equal(disclosed.accessState, "ended");
    assert.equal(disclosed.accessEndedAt, pausedAt.toISOString());
    const row = (await h.list(teacher.token)).json().threads.find((t: any) => t.id === t1);
    assert.equal(row.lastMessage?.body, "Hello from home");
    assert.equal(row.access.visibleThrough, pausedAt.toISOString());

    // An ended district caseload: `ended_at` (app-written) is the end.
    const dt = await h.mkUser("THERAPIST", "Dr. Case");
    await h.db.insert(h.db0.caseloadAssignments).values({
      tenantId: h.tenantId, therapistUserId: dt.id, learnerId: h.learnerId, organizationId: h.randomUUID(), assignedBy: h.parent, status: "active",
    } as any);
    const t2 = await h.openThread([dt.id]);
    await sleep(20);
    const endedAt = new Date();
    await h.shifted.update(h.db0.caseloadAssignments).set({ status: "ended", endedAt } as any)
      .where(h.eq(h.db0.caseloadAssignments.therapistUserId, dt.id));
    await sleep(20);
    assert.equal((await h.send(t2, h.parentToken, "after the caseload ended")).statusCode, 201);
    const c = await h.read(t2, dt.token);
    assert.equal(c.json().access.state, "ended");
    assert.equal(c.json().access.reason, "access_revoked");
    assert.equal(c.json().access.visibleThrough, endedAt.toISOString());
    assert.deepEqual(bodies(c), ["Hello from home"]);
    assert.equal((await h.seatOf(t2, dt.id)).visibilityCutoffAt?.getTime(), endedAt.getTime());
  } finally {
    await h.done();
  }
});

test("c02 probe (verify-6): with clock_timestamp() the thread's last_message_at IS the message's created_at, and a current member's list order follows it", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("utc");
  try {
    const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
    await h.db.insert(h.db0.learnerTeachers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
      status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    const t1 = await h.openThread([teacher.id], "first thread");
    await sleep(5);
    const t2 = await h.openThread([teacher.id], "second thread");
    await sleep(5);
    const sent = await h.send(t1, teacher.token, "bump the first");
    assert.equal(sent.statusCode, 201, sent.body);
    const createdAt = new Date(sent.json().message.createdAt);
    const [row] = await h.db.select({ lastMessageAt: h.db0.messageThreads.lastMessageAt }).from(h.db0.messageThreads).where(h.eq(h.db0.messageThreads.id, t1));
    assert.equal(row.lastMessageAt.getTime(), createdAt.getTime(), "last_message_at is the message's own stamp");
    const [stored] = await h.db.select({ createdAt: h.db0.messages.createdAt, body: h.db0.messages.body }).from(h.db0.messages)
      .where(h.and(h.eq(h.db0.messages.threadId, t1), h.eq(h.db0.messages.body, "bump the first")));
    assert.equal(stored.createdAt.getTime(), createdAt.getTime());
    const listed = (await h.list(h.parentToken)).json().threads.map((t: any) => t.id);
    assert.deepEqual(listed.slice(0, 2), [t1, t2], "the bumped thread sorts first for a current member");
    // The opening message of t2 (also clock_timestamp()) precedes the bump.
    const [opening] = await h.db.select({ createdAt: h.db0.messages.createdAt }).from(h.db0.messages).where(h.eq(h.db0.messages.threadId, t2));
    assert.ok(opening.createdAt.getTime() < createdAt.getTime());
  } finally {
    await h.done();
  }
});

test("c02 probe (verify-6): the 0284 backfill on a non-UTC session — legacy, guardian-seat and caseload ends are the app-written stamps read as UTC; a legacy invite TTL and a live pause leave the seat alone", { skip: SKIP, timeout: 120_000 }, async () => {
  const { provisionTestDatabase, createDb, closeDb } = await import("@aivo/db");
  const db0 = await import("@aivo/db");
  const { sql, eq, and } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const DRIZZLE = path.resolve(here, "..", "..", "..", "packages", "db", "drizzle");
  const statements = fs
    .readFileSync(path.join(DRIZZLE, "0284_c02_message_participant_access_cutoff.sql"), "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const backfill = statements[statements.length - 1].replace(/^(--.*\n)+/, "").trim();
  assert.match(backfill, /^WITH seat AS/, "fixture: the shipping backfill statement");

  const base = new URL(process.env.DATABASE_URL as string);
  const name = `${base.pathname.replace(/^\//, "")}_ddl_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const admin = createDb(base.toString(), { max: 1 });
  try {
    await admin.execute(sql.raw(`CREATE DATABASE "${name}"`));
  } finally {
    await closeDb(admin);
  }
  const dedicated = new URL(base.toString());
  dedicated.pathname = `/${name}`;
  try {
    const { db, teardown } = await provisionTestDatabase(dedicated.toString());
    const shifted = createDb(dedicated.toString(), { max: 2, connection: { TimeZone: OFFSET_ZONE } });
    try {
      const tenantId = randomUUID();
      const parentId = randomUUID();
      const learnerId = randomUUID();
      const learnerUser = randomUUID();
      await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
      await db.insert(db0.users).values([
        { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "P", role: "PARENT" },
        { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
      ]);
      await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId });
      const mkUser = async (role = "TEACHER") => {
        const id = randomUUID();
        await db.insert(db0.users).values({ id, tenantId, email: `u-${id.slice(0, 8)}@t.test`, name: "U", role });
        return id;
      };
      const [thread] = await db.insert(db0.messageThreads).values({ tenantId, subject: "S", createdByUserId: parentId, learnerId, learnerTenantId: tenantId } as any).returning();
      const hours = (n: number) => new Date(Date.now() - n * 3600 * 1000);
      const acceptedAt = hours(10);
      const pausedAt = hours(3);
      const revokedAt = hours(1);
      const expiresAt = hours(2);
      const endedAt = hours(4);

      // (a) legacy teacher paused then removed (stamps kept as the team page leaves them)
      const legacyPaused = await mkUser();
      await shifted.insert(db0.learnerTeachers).values({
        tenantId, learnerId, teacherEmail: "a@t.test", teacherUserId: legacyPaused, invitedBy: parentId,
        status: "REVOKED", acceptedAt, suspendedAt: pausedAt, revokedAt,
      } as any);
      // (b) legacy caregiver, accepted, EXPIRED at expires_at
      const legacyExpired = await mkUser("CAREGIVER");
      await shifted.insert(db0.learnerCaregivers).values({
        tenantId, learnerId, caregiverEmail: "b@t.test", caregiverUserId: legacyExpired, invitedBy: parentId,
        status: "EXPIRED", acceptedAt, expiresAt,
      } as any);
      // (c) ended caseload
      const caseloadEnded = await mkUser("THERAPIST");
      await shifted.insert(db0.caseloadAssignments).values({
        tenantId, therapistUserId: caseloadEnded, learnerId, organizationId: randomUUID(), assignedBy: parentId, status: "ended", endedAt,
      } as any);
      // (d) guardian: a REVOKED learner_parents seat beside a live guardian ledger grant
      const coParent = await mkUser("PARENT");
      await shifted.insert(db0.learnerParents).values({
        tenantId, learnerId, userId: coParent, parentEmail: "d@t.test", isPrimary: false, source: "family_invitation",
        status: "REVOKED", acceptedAt, revokedAt,
      } as any);
      await shifted.insert(db0.learnerAccessGrants).values({
        tenantId, learnerId, grantedBy: parentId, userId: coParent, relationship: "guardian", invitationSource: "parent_invited",
        status: "ACCEPTED", acceptedAt,
      } as any);
      // (e) legacy teacher ACCEPTED past its INVITE TTL: live, untouched
      const ttlLive = await mkUser();
      await shifted.insert(db0.learnerTeachers).values({
        tenantId, learnerId, teacherEmail: "e@t.test", teacherUserId: ttlLive, invitedBy: parentId,
        status: "ACCEPTED", acceptedAt, expiresAt: hours(30),
      } as any);
      // (f) legacy therapist SUSPENDED (a live pause): untouched
      const livePause = await mkUser("THERAPIST");
      await shifted.insert(db0.learnerTherapists).values({
        tenantId, learnerId, therapistEmail: "f@t.test", therapistUserId: livePause, invitedBy: parentId,
        status: "SUSPENDED", acceptedAt, suspendedAt: pausedAt,
      } as any);
      // (g) two kinds: a legacy therapist revoked long ago AND a caseload that ended later — latest end wins
      const twoKinds = await mkUser("THERAPIST");
      await shifted.insert(db0.learnerTherapists).values({
        tenantId, learnerId, therapistEmail: "g@t.test", therapistUserId: twoKinds, invitedBy: parentId,
        status: "REVOKED", acceptedAt: hours(48), revokedAt: hours(40),
      } as any);
      await shifted.insert(db0.caseloadAssignments).values({
        tenantId, therapistUserId: twoKinds, learnerId, organizationId: randomUUID(), assignedBy: parentId, status: "ended", endedAt,
      } as any);
      const members = [parentId, legacyPaused, legacyExpired, caseloadEnded, coParent, ttlLive, livePause, twoKinds];
      await db.insert(db0.messageThreadParticipants).values(members.map((userId) => ({ threadId: thread.id, userId })));

      await shifted.execute(sql.raw(backfill));

      const seat = async (userId: string) => {
        const [s] = await db.select().from(db0.messageThreadParticipants)
          .where(and(eq(db0.messageThreadParticipants.threadId, thread.id), eq(db0.messageThreadParticipants.userId, userId)));
        return s;
      };
      const a = await seat(legacyPaused);
      assert.equal(a.accessEndedReason, "access_revoked");
      assert.equal(a.visibilityCutoffAt?.getTime(), pausedAt.getTime(), "(a) legacy pause stamp, read as UTC, bounds at the pause");
      const b = await seat(legacyExpired);
      assert.equal(b.accessEndedReason, "access_expired");
      assert.equal(b.visibilityCutoffAt?.getTime(), expiresAt.getTime(), "(b) legacy expires_at read as UTC");
      const c = await seat(caseloadEnded);
      assert.equal(c.accessEndedReason, "access_revoked");
      assert.equal(c.visibilityCutoffAt?.getTime(), endedAt.getTime(), "(c) caseload ended_at read as UTC");
      const d = await seat(coParent);
      assert.equal(d.accessEndedReason, "access_revoked");
      assert.equal(d.visibilityCutoffAt?.getTime(), revokedAt.getTime(), "(d) the seat's revoked_at vetoes the live guardian grant, read as UTC");
      assert.equal((await seat(ttlLive)).accessEndedAt, null, "(e) an accepted legacy row past its invite TTL is live");
      assert.equal((await seat(livePause)).accessEndedAt, null, "(f) a live pause is never recorded");
      const g = await seat(twoKinds);
      assert.equal(g.accessEndedReason, "access_revoked");
      assert.equal(g.visibilityCutoffAt?.getTime(), endedAt.getTime(), "(g) the latest proven end across kinds");
      assert.equal((await seat(parentId)).accessEndedAt, null);
      for (const s of [a, b, c, d, g]) {
        assert.ok(s.accessEndedAt && Math.abs(s.accessEndedAt.getTime() - Date.now()) < 60_000, "access_ended_at is now() as an instant on the shifted session");
        assert.ok(s.visibilityCutoffAt!.getTime() <= s.accessEndedAt.getTime());
      }
    } finally {
      await closeDb(shifted);
      await teardown();
    }
  } finally {
    const drop = createDb(base.toString(), { max: 1 });
    try {
      await drop.execute(sql.raw(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    } finally {
      await closeDb(drop);
    }
  }
});
