/**
 * C02 fix round 3 (F2) — the clock the ledger's history stamps are written by.
 *
 * `relationship_status_history.occurred_at` and `learner_access_grants.
 * created_at` are `timestamp` WITHOUT time zone columns filled by
 * `DEFAULT now()`. Postgres stores the WRITER SESSION's local wall time in
 * such a column and the driver reads it back as UTC, so under a non-UTC
 * session TimeZone a default-filled stamp is off by the session's offset,
 * while a stamp the application wrote (`revoked_at`, `suspended_at`, a
 * `new Date()` `occurredAt`) round-trips exactly. comms-svc turns the
 * SUSPENDED transition's stamp into an IMMUTABLE visibility cutoff (the
 * pause a revoked grant ended in), so a shifted stamp would expose — for
 * good — the pause-period messages of a paused-then-revoked member.
 *
 *  1. The mechanism itself, on a fixed-offset session (`Etc/GMT-2` = UTC+2,
 *     no DST, so the drift is exactly two hours whatever the date).
 *  2. The route guard: under a non-UTC session clock the history-derived
 *     pause start is not trusted — the end is untimed, the history withheld,
 *     the seat recorded — instead of the exposing cutoff the shifted stamp
 *     would give; under UTC an app-stamped history (what family-svc's
 *     `recordStatusChange` writes since this round) bounds at the pause.
 *  3. The pending bound (`learner_access_grants.created_at`, also a
 *     database default): unknown under a non-UTC session — withheld.
 *  4. The 0284 backfill mirrors the guard, and its comparisons of the
 *     ledger's app-written stamps are session-independent.
 *
 * Mounted routes against a real database, on a SECOND pool whose only
 * difference is the startup `TimeZone`. Skipped without DATABASE_URL, like
 * the other DB-backed suites.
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
/** A fixed UTC+2 zone (POSIX sign): the drift is two hours on every date. */
const OFFSET_ZONE = "Etc/GMT-2";
const OFFSET_MS = 2 * 3600 * 1000;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/**
 * Two pools on the same database: `utc` (the harness default, verified) and
 * `shifted` (startup TimeZone = UTC+2). Routes are mounted on whichever the
 * test names. Fixture writes go through `utc` unless the test says otherwise.
 */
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
  assert.ok(["UTC", "Etc/UTC", "GMT", "Etc/GMT"].includes(await tzOf(db)), "fixture: the default pool runs on UTC");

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
    tenantId, learnerId, userId: parent, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED",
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
  /**
   * A caregiver with an ACCEPTED ledger grant that may message the family.
   * `transition` updates the grant and writes the history row through the
   * given pool — with the application's stamp (`occurredAt`, what family-svc
   * `recordStatusChange` writes since C02 fix round 3) or, when `occurredAt`
   * is omitted, the column's DEFAULT now() (what it wrote before).
   */
  const mkLedgerCaregiver = async () => {
    const cg = await mkUser("CAREGIVER", "Cam Giver");
    const [grant] = await db.insert(db0.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parent, userId: cg.id,
      relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(),
    } as any).returning();
    await db.insert(db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.message.teacher", grantedBy: parent } as any);
    await db.insert(db0.relationshipStatusHistory).values({ tenantId, grantId: grant.id, fromStatus: "PENDING", toStatus: "ACCEPTED", actorUserId: cg.id, occurredAt: new Date() } as any);
    const transition = async (
      conn: any,
      patch: Record<string, unknown>,
      fromStatus: string,
      toStatus: string,
      occurredAt?: Date,
    ) => {
      await conn.update(db0.learnerAccessGrants).set({ ...patch, updatedAt: new Date() } as any).where(eq(db0.learnerAccessGrants.id, grant.id));
      await conn.insert(db0.relationshipStatusHistory).values({
        tenantId, grantId: grant.id, fromStatus, toStatus, actorUserId: parent, ...(occurredAt ? { occurredAt } : {}),
      } as any);
    };
    return { ...cg, grantId: grant.id, transition };
  };

  return {
    app, db, shifted, db0, sql, eq, and, tenantId, parent, parentToken, learnerId, randomUUID,
    create, send, read, list, openThread, seatOf, mkUser, mkLedgerCaregiver,
    done: async () => {
      await app.close();
      await closeDb(shifted);
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodies = (res: any) => res.json().messages.map((m: any) => m.body);

test("the mechanism: a DEFAULT-now() stamp in a timezone-less column reads back shifted by the session's UTC offset; an app-written stamp reads back exactly", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("utc");
  try {
    const cg = await h.mkLedgerCaregiver();
    const before = Date.now();
    // Two history rows through the shifted session: one left to the column
    // default, one stamped by the application (family-svc since this round).
    await h.shifted.insert(h.db0.relationshipStatusHistory).values({
      tenantId: h.tenantId, grantId: cg.grantId, fromStatus: "ACCEPTED", toStatus: "SUSPENDED", actorUserId: h.parent, reason: "default",
    } as any);
    const explicit = new Date();
    await h.shifted.insert(h.db0.relationshipStatusHistory).values({
      tenantId: h.tenantId, grantId: cg.grantId, fromStatus: "ACCEPTED", toStatus: "SUSPENDED", actorUserId: h.parent, reason: "explicit", occurredAt: explicit,
    } as any);
    const after = Date.now();
    for (const conn of [h.db, h.shifted]) {
      const rows = await conn
        .select({ reason: h.db0.relationshipStatusHistory.reason, occurredAt: h.db0.relationshipStatusHistory.occurredAt })
        .from(h.db0.relationshipStatusHistory)
        .where(h.eq(h.db0.relationshipStatusHistory.grantId, cg.grantId));
      const byReason = new Map(rows.map((r: any) => [r.reason, r.occurredAt as Date]));
      const drifted = byReason.get("default")!.getTime();
      assert.ok(
        drifted >= before + OFFSET_MS - 5_000 && drifted <= after + OFFSET_MS + 5_000,
        `the default-filled stamp reads back ${((drifted - before) / 60_000).toFixed(1)} min ahead — the session's local wall time, not an instant`,
      );
      assert.equal(byReason.get("explicit")!.getTime(), explicit.getTime(), "the app-written stamp is an instant whatever the session's TimeZone");
    }
  } finally {
    await h.done();
  }
});

test("under a non-UTC session clock a paused-then-revoked ledger grant's history-derived pause start is not trusted: the end is untimed and the history WITHHELD — never the exposing cutoff the shifted stamp would give", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("shifted");
  try {
    // 1. History rows written the way family-svc wrote them BEFORE this round
    //    (column default) by a session on the offset zone: the SUSPENDED stamp
    //    reads back two hours AFTER the revocation, so LEAST(pause start,
    //    revoked_at) would be revoked_at and the pause-period message exposed.
    const cg = await h.mkLedgerCaregiver();
    const t1 = await h.openThread([cg.id]);
    const pausedAt = new Date();
    await cg.transition(h.shifted, { status: "SUSPENDED", suspendedAt: pausedAt }, "ACCEPTED", "SUSPENDED");
    await sleep(20);
    assert.equal((await h.send(t1, h.parentToken, "during the pause")).statusCode, 201);
    await sleep(20);
    const revokedAt = new Date();
    await cg.transition(h.shifted, { status: "REVOKED", suspendedAt: null, revokedAt }, "SUSPENDED", "REVOKED");

    const d1 = await h.read(t1, cg.token);
    assert.equal(d1.statusCode, 200, d1.body);
    assert.equal(d1.json().access.state, "ended");
    assert.equal(d1.json().access.reason, "access_revoked");
    assert.equal(d1.json().access.historyWithheld, true, "the pause start is a session-local wall time here: untimed, withheld");
    assert.equal(d1.json().access.visibleThrough, null);
    assert.equal(d1.json().access.endedAt, null);
    assert.deepEqual(bodies(d1), [], "nothing is shown — in particular not the pause-period message");
    const seat1 = await h.seatOf(t1, cg.id);
    assert.ok(seat1.accessEndedAt, "the end itself is proven by the tombstone and recorded");
    assert.equal(seat1.accessEndedReason, "access_revoked");
    assert.equal(seat1.visibilityCutoffAt, null, "no cutoff is written that a later reconciliation could not correct");
    const row1 = (await h.list(cg.token)).json().threads.find((t: any) => t.id === t1);
    assert.equal(row1.lastMessage, null);
    assert.equal(row1.unread, 0);

    // 2. Even an APP-stamped history (an exact instant) is not read as one
    //    by a session whose clock is not UTC: the guard is on the session —
    //    comms-svc cannot tell which writer stamped a row — and fails closed.
    const stamped = await h.mkLedgerCaregiver();
    const t2 = await h.openThread([stamped.id]);
    const p2 = new Date();
    await stamped.transition(h.db, { status: "SUSPENDED", suspendedAt: p2 }, "ACCEPTED", "SUSPENDED", p2);
    await sleep(20);
    assert.equal((await h.send(t2, h.parentToken, "during the pause")).statusCode, 201);
    await sleep(20);
    const r2 = new Date();
    await stamped.transition(h.db, { status: "REVOKED", suspendedAt: null, revokedAt: r2 }, "SUSPENDED", "REVOKED", r2);
    const d2 = await h.read(t2, stamped.token);
    assert.equal(d2.json().access.historyWithheld, true);
    assert.deepEqual(bodies(d2), []);

    // 3. The row's own `suspended_at` (app-written) still bounds a grant that
    //    ended while paused — a time-expired SUSPENDED grant keeps it — so
    //    that seat is bounded at the pause, not withheld, on the same session.
    const kept = await h.mkLedgerCaregiver();
    const t3 = await h.openThread([kept.id]);
    const p3 = new Date();
    await kept.transition(h.shifted, { status: "SUSPENDED", suspendedAt: p3 }, "ACCEPTED", "SUSPENDED");
    await sleep(20);
    assert.equal((await h.send(t3, h.parentToken, "during the pause")).statusCode, 201);
    await sleep(20);
    // The grant's expiry lapses now — after the pause began, so the pause
    // start (not the expiry) is the last instant of live authority.
    await kept.transition(h.shifted, { expiresAt: new Date() }, "SUSPENDED", "SUSPENDED");
    await sleep(20);
    const d3 = await h.read(t3, kept.token);
    assert.equal(d3.json().access.state, "ended");
    assert.equal(d3.json().access.reason, "access_expired");
    assert.equal(d3.json().access.visibleThrough, p3.toISOString(), "the row's own pause stamp is an instant: bounded at the pause");
    assert.deepEqual(bodies(d3), ["Hello from home"]);
  } finally {
    await h.done();
  }
});

test("under a UTC session clock the same app-stamped history bounds the end at the pause start (what family-svc recordStatusChange now writes)", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("utc");
  try {
    const cg = await h.mkLedgerCaregiver();
    const t1 = await h.openThread([cg.id]);
    const pausedAt = new Date();
    await cg.transition(h.db, { status: "SUSPENDED", suspendedAt: pausedAt }, "ACCEPTED", "SUSPENDED", pausedAt);
    await sleep(20);
    assert.equal((await h.send(t1, h.parentToken, "during the pause")).statusCode, 201);
    await sleep(20);
    const revokedAt = new Date();
    await cg.transition(h.db, { status: "REVOKED", suspendedAt: null, revokedAt }, "SUSPENDED", "REVOKED", revokedAt);
    const d = await h.read(t1, cg.token);
    assert.equal(d.json().access.state, "ended");
    assert.equal(d.json().access.historyWithheld, false);
    assert.equal(d.json().access.visibleThrough, pausedAt.toISOString(), "the pause START is the end");
    assert.deepEqual(bodies(d), ["Hello from home"]);
  } finally {
    await h.done();
  }
});

test("a PENDING invitation's bound (learner_access_grants.created_at, a column default) is unknown under a non-UTC session clock: withheld, refused, never recorded", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed("shifted");
  try {
    // A caregiver linked through the legacy table (accepted), later re-invited
    // through the ledger: the PENDING row covers the kind (canonical
    // precedence) and bounds the reader at its created_at — a stamp this
    // session cannot read as an instant.
    const cg = await h.mkUser("CAREGIVER", "Cam Giver");
    await h.db.insert(h.db0.learnerCaregivers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, caregiverEmail: "cg@t.test", caregiverUserId: cg.id, invitedBy: h.parent,
      status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    const threadId = await h.openThread([cg.id]);
    assert.equal((await h.send(threadId, cg.token, "before the re-invite")).statusCode, 201);
    await sleep(20);
    await h.shifted.insert(h.db0.learnerAccessGrants).values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: cg.id,
      relationship: "caregiver", invitationSource: "parent_invited", status: "PENDING",
    } as any);
    const refused = await h.send(threadId, cg.token, "may I?");
    assert.equal(refused.statusCode, 403);
    assert.equal(refused.json().error, "access_pending");
    assert.equal(refused.json().access.state, "pending");
    assert.equal(refused.json().access.visibleThrough, null, "the invitation's created_at is not an instant on this session");
    assert.equal(refused.json().access.historyWithheld, true);
    const detail = await h.read(threadId, cg.token);
    assert.deepEqual(bodies(detail), [], "withheld while the invitation is open, rather than bounded at a shifted instant");
    const row = (await h.list(cg.token)).json().threads.find((t: any) => t.id === threadId);
    assert.equal(row.lastMessage, null);
    assert.equal(row.access.state, "pending");
    assert.equal((await h.seatOf(threadId, cg.id)).accessEndedAt, null, "an open invitation is never recorded as an end");
  } finally {
    await h.done();
  }
});

test("the 0284 backfill mirrors the guard: on a non-UTC session a history-only pause start is withheld, the row's own pause stamp still bounds, and the ledger's app-written stamps are compared as UTC", { skip: SKIP, timeout: 120_000 }, async () => {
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

  // A database of its own: the backfill statement touches every unmarked
  // learner-scoped seat, and on a shifted session it must not be run beside
  // the other suites' fixtures.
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
      const mkUser = async () => {
        const id = randomUUID();
        await db.insert(db0.users).values({ id, tenantId, email: `cg-${id.slice(0, 8)}@t.test`, name: "CG", role: "CAREGIVER" });
        return id;
      };
      const [thread] = await db.insert(db0.messageThreads).values({ tenantId, subject: "S", createdByUserId: parentId, learnerId, learnerTenantId: tenantId } as any).returning();
      const pausedAt = new Date(Date.now() - 3 * 3600 * 1000);
      const revokedAt = new Date(Date.now() - 1 * 3600 * 1000);
      const grantFor = async (userId: string, patch: Record<string, unknown>) => {
        const [g] = await db.insert(db0.learnerAccessGrants).values({
          tenantId, learnerId, grantedBy: parentId, userId, relationship: "caregiver", invitationSource: "parent_invited",
          acceptedAt: new Date(pausedAt.getTime() - 3600 * 1000), ...patch,
        } as any).returning();
        return g.id;
      };
      // (a) paused then revoked; the pause start is on the history ONLY, and
      //     the history rows were left to the column default by a shifted
      //     session (the SUSPENDED stamp reads back after revoked_at).
      const historyOnly = await mkUser();
      const gA = await grantFor(historyOnly, { status: "REVOKED", revokedAt, suspendedAt: null });
      await shifted.insert(db0.relationshipStatusHistory).values([
        { tenantId, grantId: gA, fromStatus: "ACCEPTED", toStatus: "SUSPENDED", actorUserId: parentId },
        { tenantId, grantId: gA, fromStatus: "SUSPENDED", toStatus: "REVOKED", actorUserId: parentId },
      ] as any);
      // (b) a time-expired SUSPENDED grant: the row's own suspended_at bounds.
      const rowStamp = await mkUser();
      await grantFor(rowStamp, { status: "SUSPENDED", suspendedAt: pausedAt, expiresAt: revokedAt });
      // (c) an ACCEPTED grant expiring 90 minutes from now: live — a session
      //     offset of +2 h read through the session's TimeZone would call it
      //     expired.
      const soon = await mkUser();
      await grantFor(soon, { status: "ACCEPTED", expiresAt: new Date(Date.now() + 90 * 60 * 1000) });
      await db.insert(db0.messageThreadParticipants).values([parentId, historyOnly, rowStamp, soon].map((userId) => ({ threadId: thread.id, userId })));

      await shifted.execute(sql.raw(backfill));

      const seat = async (userId: string) => {
        const [s] = await db.select().from(db0.messageThreadParticipants)
          .where(and(eq(db0.messageThreadParticipants.threadId, thread.id), eq(db0.messageThreadParticipants.userId, userId)));
        return s;
      };
      const a = await seat(historyOnly);
      assert.ok(a.accessEndedAt, "(a) the end is proven and recorded");
      assert.equal(a.accessEndedReason, "access_revoked");
      assert.equal(a.visibilityCutoffAt, null, "(a) the history-derived pause start is not an instant on this session: withheld");
      const b = await seat(rowStamp);
      assert.equal(b.accessEndedReason, "access_expired");
      assert.equal(b.visibilityCutoffAt?.getTime(), pausedAt.getTime(), "(b) the row's own suspended_at, compared as UTC, bounds at the pause");
      const c = await seat(soon);
      assert.equal(c.accessEndedAt, null, "(c) an app-written expires_at 90 min ahead is still ahead on a +2 h session");
      assert.equal((await seat(parentId)).accessEndedAt, null);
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
