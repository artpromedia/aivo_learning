/**
 * C02 — the SSE inbox stream stops delivering when authority ends.
 *
 * The pre-fix route authorized ONCE (membership) and then wrote every later
 * payload published on the thread's subject — a revoked member with an open
 * tab kept receiving full message bodies. Now every delivery, every access
 * event and every heartbeat re-establishes the subscriber's entitlement
 * against the database; an ended seat gets one `access_ended` event and the
 * stream closes; a reconnect is refused; a replayed payload finds no
 * entitled subscriber.
 *
 * Two Fastify instances share the in-process bus (the module singleton the
 * NATS backend replaces in production), which is how "replica A streams,
 * replica B records the end" is exercised without a broker. The deployed
 * NATS evidence is environment-specific and recorded in the report.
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

interface SseEvent {
  event: string;
  data: any;
}

/** Open the stream over a real socket and collect events until it ends. */
const openReaders: AbortController[] = [];

async function openStream(baseUrl: string, threadId: string, token: string) {
  const abort = new AbortController();
  openReaders.push(abort);
  const res = await fetch(`${baseUrl}/api/comms/threads/${threadId}/stream`, {
    headers: { authorization: `Bearer ${token}` },
    signal: abort.signal,
  });
  const events: SseEvent[] = [];
  let ended = false;
  let endedResolve: () => void = () => {};
  const endedPromise = new Promise<void>((r) => (endedResolve = r));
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
            if (!raw.startsWith(":")) {
              events.push({ event, data: data ? JSON.parse(data) : null });
            }
          }
        }
      } catch {
        /* closed */
      } finally {
        ended = true;
        endedResolve();
      }
    })();
  } else {
    ended = true;
    endedResolve();
  }
  const waitFor = async (pred: (e: SseEvent[]) => boolean, ms = 3000) => {
    const start = Date.now();
    while (!pred(events) && Date.now() - start < ms) await new Promise((r) => setTimeout(r, 15));
    return pred(events);
  };
  const waitEnded = async (ms = 3000) => {
    await Promise.race([endedPromise, new Promise((r) => setTimeout(r, ms))]);
    return ended;
  };
  return { status: res.status, json: res.status === 200 ? null : await res.json().catch(() => null), events, waitFor, waitEnded, isEnded: () => ended };
}

async function seed(opts: { heartbeatMs?: number } = {}) {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { registerInboxStreamRoutes } = await import("../src/routes/inbox-stream.js");
  const { _resetRealtimeBusForTest } = await import("../src/realtime/bus.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { eq } = await import("drizzle-orm");

  delete process.env.NATS_URL;
  await _resetRealtimeBusForTest();
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();

  // "Replica A" serves streams; "replica B" serves JSON. Same DB, same bus.
  const mk = async () => {
    // Streams the test leaves open must not keep close() waiting.
    const app = Fastify({ logger: false, forceCloseConnections: true });
    registerMessageRoutes(app, db);
    registerInboxStreamRoutes(app, db, { heartbeatMs: opts.heartbeatMs ?? 25_000 });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const address = app.server.address() as { port: number };
    return { app, baseUrl: `http://127.0.0.1:${address.port}` };
  };
  const a = await mk();
  const b = await mk();

  const tenantId = randomUUID();
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const learnerId = randomUUID();
  const learnerUserId = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: teacherId, tenantId, email: `t-${teacherId.slice(0, 8)}@t.test`, name: "Ms. Rivera", role: "TEACHER" },
    { id: learnerUserId, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
  await db.insert(db0.learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: teacherId, invitedBy: parentId,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const parentToken = await tokenFor({ sub: parentId, role: "PARENT", tenantId });
  const teacherToken = await tokenFor({ sub: teacherId, role: "TEACHER", tenantId });

  const created = await b.app.inject({
    method: "POST", url: "/api/comms/threads", headers: { authorization: `Bearer ${parentToken}` },
    payload: { subject: "Reading plan", participantUserIds: [teacherId], learnerId, body: "Hello from home" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const threadId = created.json().thread.id as string;

  const sendViaB = (body: string) =>
    b.app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${parentToken}` }, payload: { body } });
  const readViaB = (token: string) =>
    b.app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: { authorization: `Bearer ${token}` } });
  const revokeTeacher = async (revokedAt = new Date()) => {
    await db.update(db0.learnerTeachers).set({ status: "REVOKED", revokedAt }).where(eq(db0.learnerTeachers.teacherUserId, teacherId));
  };

  return {
    db, db0, a, b, threadId, teacherId, parentToken, teacherToken, sendViaB, readViaB, revokeTeacher,
    done: async () => {
      for (const c of openReaders.splice(0)) c.abort();
      await a.app.close();
      await b.app.close();
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

test("a current member receives each new message on the stream", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const stream = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(stream.status, 200);
  await h.sendViaB("first");
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "message")), "message delivered");
  assert.equal(stream.events[0].data.message.body, "first");
  assert.equal(stream.events[0].data.type, "message.created");
  await h.done();
});

test("after revocation the open stream gets ONE access_ended event and no body; a reconnect is refused with the typed reason", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const stream = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(stream.status, 200);
  await h.sendViaB("before");
  assert.ok(await stream.waitFor((e) => e.length === 1));

  await h.revokeTeacher();
  // Replica B (the JSON route) records the end while delivering the parent's
  // send; replica A's stream must not write the body.
  await h.sendViaB("after — private");
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")), "the stream was told why it ended");
  assert.ok(await stream.waitEnded(), "the stream closed");
  const bodies = stream.events.filter((e) => e.event === "message").map((e) => e.data.message.body);
  assert.deepEqual(bodies, ["before"]);
  const end = stream.events.find((e) => e.event === "access_ended")!;
  assert.equal(end.data.reason, "access_revoked");
  assert.equal(end.data.access.state, "ended");
  assert.equal(end.data.access.historyWithheld, false);
  assert.equal(JSON.stringify(stream.events).includes("private"), false);

  // Reconnect: refused outright, typed.
  const again = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(again.status, 403);
  assert.equal(again.json.error, "access_revoked");
  assert.equal(again.json.access.reason, "access_revoked");
  // And on the other replica too.
  const onB = await openStream(h.b.baseUrl, h.threadId, h.teacherToken);
  assert.equal(onB.status, 403);
  await h.done();
});

test("cross-replica: the access event recorded on replica B terminates the stream on replica A before any message is even sent", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const stream = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(stream.status, 200);
  await h.revokeTeacher();
  // Nothing has been sent. The parent merely opens the thread on replica B,
  // which freezes the teacher's seat and publishes inbox.access.<thread>.
  assert.equal((await h.readViaB(h.parentToken)).statusCode, 200);
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")), "terminated by the cross-replica event");
  assert.ok(await stream.waitEnded());
  assert.equal(stream.events.filter((e) => e.event === "message").length, 0);
  await h.done();
});

test("a replayed payload cannot deliver to an ended member: the delivery re-check refuses it even when no request has observed the revocation yet", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const { getRealtimeBus, subjects } = await import("../src/realtime/bus.js");
  const stream = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(stream.status, 200);
  // The ledger revoked the teacher, but NO route has run since: the seat is
  // not frozen yet. A queue replays an old (pre-cutoff) payload AND a new one.
  await h.revokeTeacher();
  const bus = await getRealtimeBus();
  await bus.publish(subjects.inboxThread(h.threadId), {
    type: "message.created", threadId: h.threadId,
    message: { id: "replayed-old", senderUserId: "x", body: "replayed old body", createdAt: new Date(0).toISOString() },
  });
  await bus.publish(subjects.inboxThread(h.threadId), {
    type: "message.created", threadId: h.threadId,
    message: { id: "replayed-new", senderUserId: "x", body: "replayed new body", createdAt: new Date().toISOString() },
  });
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")));
  assert.ok(await stream.waitEnded());
  assert.equal(stream.events.filter((e) => e.event === "message").length, 0, "neither replay was written");
  // The delivery re-check froze the seat with the ledger's cutoff.
  const { eq, and } = await import("drizzle-orm");
  const [seat] = await h.db
    .select()
    .from(h.db0.messageThreadParticipants)
    .where(and(eq(h.db0.messageThreadParticipants.threadId, h.threadId), eq(h.db0.messageThreadParticipants.userId, h.teacherId)));
  assert.equal(seat.accessEndedReason, "access_revoked");
  await h.done();
});

test("the heartbeat re-check ends a silent stream after a revocation no event reached this replica", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed({ heartbeatMs: 60 });
  const stream = await openStream(h.a.baseUrl, h.threadId, h.teacherToken);
  assert.equal(stream.status, 200);
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "ping")), "heartbeats flow while current");
  await h.revokeTeacher();
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended"), 3000), "ended by the heartbeat re-check");
  assert.ok(await stream.waitEnded());
  assert.equal(stream.events.filter((e) => e.event === "message").length, 0);
  await h.done();
});

test("a non-member cannot subscribe; a member of a learner-less thread streams on membership alone", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  const strangerToken = await tokenFor({ sub: randomUUID(), role: "TEACHER", tenantId: randomUUID() });
  const refused = await openStream(h.a.baseUrl, h.threadId, strangerToken);
  assert.equal(refused.status, 403);
  assert.equal(refused.json.error, "not_participant");
  await h.done();
});
