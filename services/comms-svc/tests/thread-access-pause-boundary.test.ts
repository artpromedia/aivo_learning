/**
 * C02 fix round 3 — the END of an ended relationship is the last instant of
 * LIVE authority, never-accepted invitations are nothing, `endedAt` on the
 * wire is the authority end, the cutoff is clamped by the database clock, and
 * creation shares the send path's boundary. On the mounted routes (JSON via
 * inject, SSE over a real socket) against a real database.
 *
 * The verifier's own probes (`c02-probe-verify2/3/4-*.test.ts`) stay as the
 * primary regression tests for the findings; this file covers the shapes
 * they do not: the guardian seat, a pause with no `revoked_at`, the ledger's
 * restore / unknown-pause / permissions-update histories, never-accepted
 * invitations alone and beside real authority, a paused caseload, the
 * participant and SSE presentation of `endedAt`, a family-svc clock ahead of
 * the database, and a creation that waits for a revocation that rolls back.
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

interface SseEvent {
  event: string;
  data: any;
}

/** Open the stream over a real socket and collect events until it ends. */
async function openStream(baseUrl: string, threadId: string, token: string, abort: AbortController) {
  const res = await fetch(`${baseUrl}/api/comms/threads/${threadId}/stream`, {
    headers: { authorization: `Bearer ${token}` },
    signal: abort.signal,
  });
  const events: SseEvent[] = [];
  if (res.status === 200 && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    void (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf("\n\n")) >= 0) {
            const raw = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            let event = "message";
            let data = "";
            for (const line of raw.split("\n")) {
              if (line.startsWith("event: ")) event = line.slice(7);
              else if (line.startsWith("data: ")) data = line.slice(6);
            }
            if (!raw.startsWith(":")) events.push({ event, data: data ? JSON.parse(data) : null });
          }
        }
      } catch {
        /* closed */
      }
    })();
  }
  const waitFor = async (pred: (e: SseEvent[]) => boolean, ms = 3000) => {
    const start = Date.now();
    while (!pred(events) && Date.now() - start < ms) await sleep(15);
    return pred(events);
  };
  return { status: res.status, events, waitFor };
}

async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { registerInboxStreamRoutes } = await import("../src/routes/inbox-stream.js");
  const { _resetRealtimeBusForTest } = await import("../src/realtime/bus.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { and, eq } = await import("drizzle-orm");

  delete process.env.NATS_URL;
  await _resetRealtimeBusForTest();
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false, forceCloseConnections: true });
  registerMessageRoutes(app, db);
  registerInboxStreamRoutes(app, db, { heartbeatMs: 25_000 });
  await app.listen({ port: 0, host: "127.0.0.1" });
  const baseUrl = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  const abort = new AbortController();

  const tenantId = randomUUID();
  const parent = randomUUID();
  const coParent = randomUUID();
  const teacher = randomUUID();
  const learnerId = randomUUID();
  const learnerUser = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: coParent, tenantId, email: `cp-${coParent.slice(0, 8)}@t.test`, name: "Sam Parent", role: "PARENT" },
    { id: teacher, tenantId, email: `t-${teacher.slice(0, 8)}@t.test`, name: "Ms. Rivera", role: "TEACHER" },
    { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId: parent });
  await db.insert(db0.learnerParents).values([
    { tenantId, learnerId, userId: parent, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED" },
    { tenantId, learnerId, userId: coParent, parentEmail: "cp@t.test", isPrimary: false, source: "family_invitation", status: "ACCEPTED", acceptedAt: new Date() },
  ] as any);
  await db.insert(db0.learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: teacher, invitedBy: parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const tokens = {
    parent: await tokenFor({ sub: parent, role: "PARENT", tenantId }),
    coParent: await tokenFor({ sub: coParent, role: "PARENT", tenantId }),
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
  const setCoParentSeat = async (patch: Record<string, unknown>) => {
    await db.update(db0.learnerParents).set(patch as any).where(eq(db0.learnerParents.userId, coParent));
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
  /** A caregiver with an ACCEPTED ledger grant that may message the family, plus its accept transition. */
  const mkLedgerCaregiver = async () => {
    const cg = await mkUser("CAREGIVER", "Cam Giver");
    const [grant] = await db.insert(db0.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parent, userId: cg.id,
      relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(),
    } as any).returning();
    await db.insert(db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.message.teacher", grantedBy: parent } as any);
    await db.insert(db0.relationshipStatusHistory).values({ tenantId, grantId: grant.id, fromStatus: "PENDING", toStatus: "ACCEPTED", actorUserId: cg.id } as any);
    const transition = async (patch: Record<string, unknown>, fromStatus: string, toStatus: string, occurredAt: Date) => {
      await db.update(db0.learnerAccessGrants).set({ ...patch, updatedAt: occurredAt } as any).where(eq(db0.learnerAccessGrants.id, grant.id));
      await db.insert(db0.relationshipStatusHistory).values({ tenantId, grantId: grant.id, fromStatus, toStatus, actorUserId: parent, occurredAt } as any);
    };
    return { ...cg, grantId: grant.id, transition };
  };

  return {
    app, baseUrl, abort, db, db0, tenantId, parent, coParent, teacher, learnerId, tokens, and, eq, randomUUID,
    create, send, read, list, openThread, setTeacher, setCoParentSeat, seatOf, mkUser, mkLedgerCaregiver,
    done: async () => {
      abort.abort();
      await app.close();
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodies = (res: any) => res.json().messages.map((m: any) => m.body);

// ─── the end is the last instant of LIVE authority ────────────────────────

test("a co-parent SUSPENDED and then REVOKED on the learner_parents seat never sees the pause-period messages: the guardian seat ends at the pause", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const threadId = await h.openThread([h.coParent]);
    const pausedAt = new Date();
    await h.setCoParentSeat({ status: "SUSPENDED", suspendedAt: pausedAt });
    await sleep(30);
    assert.equal((await h.send(threadId, h.tokens.parent, "said while the co-parent was paused")).statusCode, 201);
    const paused = await h.read(threadId, h.tokens.coParent);
    assert.equal(paused.json().access.state, "suspended");
    assert.deepEqual(bodies(paused), ["Hello from home"]);
    await sleep(30);
    // The team page removes the co-parent: REVOKED + revoked_at, suspended_at retained.
    const revokedAt = new Date();
    await h.setCoParentSeat({ status: "REVOKED", revokedAt });
    const after = await h.read(threadId, h.tokens.coParent);
    assert.equal(after.statusCode, 200);
    assert.equal(after.json().access.state, "ended");
    assert.equal(after.json().access.reason, "access_revoked");
    assert.deepEqual(bodies(after), ["Hello from home"], "the pause-period body stays hidden for good");
    assert.equal(after.json().access.visibleThrough, pausedAt.toISOString(), "the cutoff is the pause start");
    assert.equal(after.json().access.endedAt, pausedAt.toISOString(), "endedAt is when authority ended");
    assert.equal((await h.seatOf(threadId, h.coParent)).visibilityCutoffAt?.getTime(), pausedAt.getTime());
    const listed = (await h.list(h.tokens.coParent)).json().threads.find((t: any) => t.id === threadId);
    assert.equal(listed.lastMessage?.body, "Hello from home");
    // The co-parent never read the opening message: ONE unread — the
    // pause-period message is not counted (it would be 2 unbounded).
    assert.equal(listed.unread, 1);
  } finally {
    await h.done();
  }
});

test("a legacy link paused and then removed WITHOUT a revoked_at stamp still has a trustworthy end — the pause start — instead of a withheld history", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const threadId = await h.openThread([h.teacher]);
    assert.equal((await h.send(threadId, h.tokens.teacher, "before the pause")).statusCode, 201);
    await sleep(20);
    const pausedAt = new Date();
    await h.setTeacher({ status: "SUSPENDED", suspendedAt: pausedAt });
    await sleep(30);
    assert.equal((await h.send(threadId, h.tokens.parent, "during the pause")).statusCode, 201);
    await h.setTeacher({ status: "REVOKED", revokedAt: null });
    const detail = await h.read(threadId, h.tokens.teacher);
    assert.equal(detail.json().access.state, "ended");
    assert.equal(detail.json().access.reason, "access_revoked");
    assert.equal(detail.json().access.historyWithheld, false, "nothing after the pause was ever authorized: the pause is the end");
    assert.equal(detail.json().access.visibleThrough, pausedAt.toISOString());
    assert.deepEqual(bodies(detail), ["Hello from home", "before the pause"]);
  } finally {
    await h.done();
  }
});

test("ledger histories: a RESTORED pause does not bound the end, a revoke FROM an unrecorded pause withholds, a permissions update during the pause is not a transition", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    // 1. paused, restored, later revoked while live: the revocation is the end.
    const restored = await h.mkLedgerCaregiver();
    const t1 = await h.openThread([restored.id]);
    const p1 = new Date();
    await restored.transition({ status: "SUSPENDED", suspendedAt: p1 }, "ACCEPTED", "SUSPENDED", p1);
    await sleep(20);
    assert.equal((await h.send(t1, h.tokens.parent, "during the pause")).statusCode, 201);
    await sleep(20);
    const r1 = new Date();
    await restored.transition({ status: "ACCEPTED", suspendedAt: null }, "SUSPENDED", "ACCEPTED", r1);
    assert.equal((await h.send(t1, h.tokens.parent, "after the restore")).statusCode, 201);
    assert.equal((await h.read(t1, restored.token)).json().access.state, "current");
    await sleep(20);
    const rev1 = new Date();
    await restored.transition({ status: "REVOKED", suspendedAt: null, revokedAt: rev1 }, "ACCEPTED", "REVOKED", rev1);
    const d1 = await h.read(t1, restored.token);
    assert.equal(d1.json().access.state, "ended");
    assert.equal(d1.json().access.visibleThrough, rev1.toISOString(), "the end is the revocation: the pause was restored");
    assert.deepEqual(bodies(d1), ["Hello from home", "during the pause", "after the restore"]);

    // 2. the tombstone transition comes FROM a pause the history never
    //    recorded the start of: no trustworthy end — withheld, never guessed.
    const unknown = await h.mkLedgerCaregiver();
    const t2 = await h.openThread([unknown.id]);
    const rev2 = new Date();
    await unknown.transition({ status: "REVOKED", suspendedAt: null, revokedAt: rev2 }, "SUSPENDED", "REVOKED", rev2);
    const d2 = await h.read(t2, unknown.token);
    assert.equal(d2.json().access.state, "ended");
    assert.equal(d2.json().access.reason, "access_revoked");
    assert.equal(d2.json().access.historyWithheld, true, "paused at the end, pause start unknown: withheld");
    assert.equal(d2.json().access.visibleThrough, null);
    assert.equal(d2.json().access.endedAt, null);
    assert.deepEqual(bodies(d2), []);
    const seat2 = await h.seatOf(t2, unknown.id);
    assert.ok(seat2.accessEndedAt, "the end itself is proven and recorded");
    assert.equal(seat2.visibilityCutoffAt, null);

    // 3. a permissions update during the pause (SUSPENDED → SUSPENDED) does
    //    not move the pause start.
    const perms = await h.mkLedgerCaregiver();
    const t3 = await h.openThread([perms.id]);
    const p3 = new Date();
    await perms.transition({ status: "SUSPENDED", suspendedAt: p3 }, "ACCEPTED", "SUSPENDED", p3);
    await sleep(20);
    assert.equal((await h.send(t3, h.tokens.parent, "during the pause")).statusCode, 201);
    await sleep(20);
    await perms.transition({}, "SUSPENDED", "SUSPENDED", new Date()); // permissions updated while paused
    await sleep(20);
    const rev3 = new Date();
    await perms.transition({ status: "REVOKED", suspendedAt: null, revokedAt: rev3 }, "SUSPENDED", "REVOKED", rev3);
    const d3 = await h.read(t3, perms.token);
    assert.equal(d3.json().access.visibleThrough, p3.toISOString(), "the pause START bounds the end");
    assert.deepEqual(bodies(d3), ["Hello from home"]);
  } finally {
    await h.done();
  }
});

test("a paused district caseload (no pause stamp on the table) withholds everything while it lasts, records nothing, and is back in full when active again", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const dt = await h.mkUser("THERAPIST", "District SLP");
    const [row] = await h.db.insert(h.db0.caseloadAssignments).values({
      tenantId: h.tenantId, therapistUserId: dt.id, learnerId: h.learnerId, organizationId: h.randomUUID(), assignedBy: h.parent, status: "active",
    } as any).returning();
    const threadId = await h.openThread([dt.id]);
    await h.db.update(h.db0.caseloadAssignments).set({ status: "paused" } as any).where(h.eq(h.db0.caseloadAssignments.id, row.id));
    assert.equal((await h.send(threadId, h.tokens.parent, "while paused")).statusCode, 201);
    const refused = await h.send(threadId, dt.token, "x");
    assert.equal(refused.statusCode, 403);
    assert.equal(refused.json().error, "access_suspended");
    assert.equal(refused.json().access.historyWithheld, true, "no pause instant exists: nothing is guessed");
    assert.deepEqual(bodies(await h.read(threadId, dt.token)), []);
    assert.equal((await h.seatOf(threadId, dt.id)).accessEndedAt, null, "a pause is never recorded as an end");
    await h.db.update(h.db0.caseloadAssignments).set({ status: "active" } as any).where(h.eq(h.db0.caseloadAssignments.id, row.id));
    const back = await h.read(threadId, dt.token);
    assert.equal(back.json().access.state, "current");
    assert.deepEqual(bodies(back), ["Hello from home", "while paused"]);
  } finally {
    await h.done();
  }
});

// ─── never-accepted invitations ───────────────────────────────────────────

test("a never-accepted legacy invitation is neither grant nor tombstone: alone it is an absence (refused, never recorded), beside a live district grant the teacher is current", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const shapes = [
      { status: "CANCELLED", revokedAt: null, expiresAt: null },
      { status: "REVOKED", revokedAt: null, expiresAt: null },
      { status: "EXPIRED", revokedAt: null, expiresAt: new Date(Date.now() - 3600_000) },
    ];
    for (const shape of shapes) {
      const t = await h.mkUser("TEACHER", `Teacher ${shape.status}`);
      await h.db.insert(h.db0.learnerTeachers).values({
        tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: t.id, invitedBy: h.parent,
        acceptedAt: null, ...shape,
      } as any);
      // Alone: no relationship at all — fail closed as an absence, not an invented end.
      const refused = await h.create(t.token, { subject: "x", participantUserIds: [h.parent], learnerId: h.learnerId, body: "hi" });
      assert.equal(refused.statusCode, 403, `${shape.status}: ${refused.body}`);
      assert.equal(refused.json().reason, "access_absent");
      const asRecipient = await h.create(h.tokens.parent, { subject: "x", participantUserIds: [t.id], learnerId: h.learnerId, body: "hi" });
      assert.equal(asRecipient.statusCode, 403);
      assert.equal(asRecipient.json().error, "recipient_not_on_care_team");
      // Beside a live district grant: current, and the invitation invents nothing.
      await h.db.insert(h.db0.learnerAccessGrants).values({
        tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: t.id,
        relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: new Date(),
      } as any);
      const threadId = await h.openThread([t.id]);
      assert.equal((await h.send(threadId, t.token, "from the district seat")).statusCode, 201);
      const detail = await h.read(threadId, t.token);
      assert.equal(detail.json().access.state, "current");
      assert.equal((await h.seatOf(threadId, t.id)).accessEndedAt, null);
    }
  } finally {
    await h.done();
  }
});

// ─── endedAt on the wire ──────────────────────────────────────────────────

test("participants[] and the SSE access_ended event present endedAt as the authority end (the cutoff), never the instant a co-member's send recorded it", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const threadId = await h.openThread([h.teacher]);
    const stream = await openStream(h.baseUrl, threadId, h.tokens.teacher, h.abort);
    assert.equal(stream.status, 200);
    const revokedAt = new Date();
    await h.setTeacher({ status: "REVOKED", revokedAt });
    await sleep(600);
    // The parent's send is the first thing to observe the end: it freezes
    // the teacher's seat in its own transaction.
    assert.equal((await h.send(threadId, h.tokens.parent, "PRIVATE — after the end")).statusCode, 201);
    assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")), "the stream ended");
    const end = stream.events.find((e) => e.event === "access_ended")!;
    assert.equal(end.data.access.endedAt, revokedAt.toISOString(), "SSE endedAt = the ledger's revoked_at");
    assert.equal(end.data.access.visibleThrough, revokedAt.toISOString());
    assert.equal(stream.events.filter((e) => e.event === "message").length, 0);

    const seat = await h.seatOf(threadId, h.teacher);
    assert.ok(seat.accessEndedAt!.getTime() > revokedAt.getTime() + 500, "fixture: the observation instant is well after the end");
    // The teacher's own view.
    const mine = await h.read(threadId, h.tokens.teacher);
    assert.equal(mine.json().access.endedAt, revokedAt.toISOString());
    const self = mine.json().participants.find((p: any) => p.self);
    assert.equal(self.accessState, "ended");
    assert.equal(self.accessEndedAt, revokedAt.toISOString(), "own seat: the authority end, not the observation");
    assert.equal(mine.body.includes(seat.accessEndedAt!.toISOString()), false, "the observation instant is nowhere in the response");
    // The parent's view of the teacher's seat (the parent's own post-end
    // message legitimately carries the send's timestamp, so the check here
    // is on the seat fields, not the whole body).
    const theirs = await h.read(threadId, h.tokens.parent);
    const teacherSeat = theirs.json().participants.find((p: any) => p.id === h.teacher);
    assert.equal(teacherSeat.accessState, "ended");
    assert.equal(teacherSeat.accessEndedAt, revokedAt.toISOString());
    assert.equal(teacherSeat.accessEndedReason, "access_revoked");
    assert.notEqual(teacherSeat.accessEndedAt, seat.accessEndedAt!.toISOString());
  } finally {
    await h.done();
  }
});

// ─── the database clock bounds the cutoff ─────────────────────────────────

test("a ledger stamp from a clock AHEAD of the database cannot expose the message that froze the seat: the cutoff is clamped in SQL, strictly below the send's created_at", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    const threadId = await h.openThread([h.teacher]);
    // family-svc's clock runs 1.5 s ahead: revoked_at is in the database's future.
    const revokedAt = new Date(Date.now() + 1500);
    await h.setTeacher({ status: "REVOKED", revokedAt });
    const sent = await h.send(threadId, h.tokens.parent, "PRIVATE — after the end");
    assert.equal(sent.statusCode, 201, sent.body);
    const createdAt = new Date(sent.json().message.createdAt);
    const seat = await h.seatOf(threadId, h.teacher);
    assert.ok(seat.accessEndedAt, "the parent's send froze the teacher's seat");
    assert.ok(
      seat.visibilityCutoffAt!.getTime() < createdAt.getTime(),
      `the cutoff (${seat.visibilityCutoffAt!.toISOString()}) must be strictly before the message (${createdAt.toISOString()}), whatever the writer's clock says (${revokedAt.toISOString()})`,
    );
    assert.ok(seat.visibilityCutoffAt!.getTime() <= seat.accessEndedAt!.getTime());
    const detail = await h.read(threadId, h.tokens.teacher);
    assert.deepEqual(bodies(detail), ["Hello from home"], "the message created after the end is hidden");
    const listed = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
    assert.equal(listed.lastMessage.body, "Hello from home");
    // The same clamp on a plain read: a poll that observes a future-stamped
    // end records a cutoff no later than the database's now.
    const t2 = await h.openThread([h.coParent]);
    const futureEnd = new Date(Date.now() + 1500);
    await h.setCoParentSeat({ status: "REVOKED", revokedAt: futureEnd });
    const before = Date.now();
    const polled = await h.read(t2, h.tokens.coParent);
    assert.equal(polled.json().access.state, "ended");
    const cutoff = new Date(polled.json().access.visibleThrough).getTime();
    assert.ok(cutoff < futureEnd.getTime() && cutoff <= Date.now() && cutoff >= before - 1000, "clamped to the database clock");
  } finally {
    await h.done();
  }
});

// ─── creation shares the send boundary ────────────────────────────────────

test("thread creation waits for an in-flight recipient revocation and, when that transaction ROLLS BACK, seats the recipient — the lock waits, it does not refuse blindly", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
    let issued = false;
    let rolledBackAt = 0;
    const attempt = h.db
      .transaction(async (tx: any) => {
        await tx
          .update(h.db0.learnerTeachers)
          .set({ status: "REVOKED", revokedAt: new Date() } as any)
          .where(h.eq(h.db0.learnerTeachers.teacherUserId, h.teacher));
        issued = true;
        await sleep(600);
        throw new Error("the revocation is abandoned");
      })
      .catch(() => {
        rolledBackAt = Date.now();
      });
    while (!issued) await sleep(5);
    let answeredAt = 0;
    const created = await h
      .create(h.tokens.parent, { subject: "Racing an abandoned revocation", participantUserIds: [h.teacher], learnerId: h.learnerId, body: "still on the team" })
      .then((r) => {
        answeredAt = Date.now();
        return r;
      });
    await attempt;
    assert.equal(created.statusCode, 201, created.body);
    assert.ok(answeredAt >= rolledBackAt, "creation waited for the revoking transaction to settle");
    const threadId = created.json().thread.id;
    const detail = await h.read(threadId, h.tokens.teacher);
    assert.equal(detail.json().access.state, "current");
    assert.deepEqual(bodies(detail), ["still on the team"]);
    // And a learner-less thread is still written atomically and works.
    const stranger = await h.mkUser("TEACHER", "Front office");
    const household = await h.create(h.tokens.parent, { subject: "Front office", participantUserIds: [stranger.id], body: "Open Friday?" });
    assert.equal(household.statusCode, 201, household.body);
    assert.deepEqual(bodies(await h.read(household.json().thread.id, stranger.token)), ["Open Friday?"]);
  } finally {
    await h.done();
  }
});
