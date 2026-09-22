/**
 * C02 verification probes, round 7 (cleanup round 4) — refutation attempts
 * against two stream observer paths no earlier suite or probe exercises:
 *
 *  1. The ENDED MEMBER'S OWN refused send is the observer. The freeze is
 *     written inside the send transaction (`recordAccessEnd(tx, …,
 *     withinSendTransaction)`), the transaction returns a 403 (no message
 *     is inserted, nothing rolls back), and the `inbox.access` event is
 *     published from inside that transaction BEFORE it commits. A stream on
 *     the other replica receives the event while the seat's UPDATE is still
 *     uncommitted: its re-check must block on the row, find the frozen seat
 *     once the 403 transaction commits, and terminate — never deliver the
 *     parent's later body, and the recorded cutoff must be the ledger's
 *     `revoked_at`, not the refusal instant.
 *
 *  2. A PENDING re-invite lands beside a live legacy link while the member's
 *     stream is open. The `pending` branch of the stream's re-check is
 *     otherwise untested: the stream must terminate with `access_pending`,
 *     nothing created after the invitation may be written, and NOTHING may
 *     be recorded on the seat (an open invitation is not an end) — after
 *     acceptance the member reconnects and streams again.
 *
 * Two Fastify instances share the in-process bus (the NATS backend replaces
 * it in production). Skipped without DATABASE_URL, like the other DB suites.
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

const openReaders: AbortController[] = [];

/** Open the stream over a real socket and collect events until it ends. */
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
            if (!raw.startsWith(":")) events.push({ event, data: data ? JSON.parse(data) : null });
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
    while (!pred(events) && Date.now() - start < ms) await sleep(15);
    return pred(events);
  };
  const waitEnded = async (ms = 3000) => {
    await Promise.race([endedPromise, sleep(ms)]);
    return ended;
  };
  return {
    status: res.status,
    json: res.status === 200 ? null : await res.json().catch(() => null),
    events,
    waitFor,
    waitEnded,
    isEnded: () => ended,
  };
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

  // "Replica A" serves the stream; "replica B" serves JSON. Same DB, same bus.
  const mk = async () => {
    const app = Fastify({ logger: false, forceCloseConnections: true });
    registerMessageRoutes(app, db);
    registerInboxStreamRoutes(app, db, { heartbeatMs: 25_000 });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const address = app.server.address() as { port: number };
    return { app, baseUrl: `http://127.0.0.1:${address.port}` };
  };
  const a = await mk();
  const b = await mk();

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
  await db.insert(db0.learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: teacher, invitedBy: parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const tokens = {
    parent: await tokenFor({ sub: parent, role: "PARENT", tenantId }),
    teacher: await tokenFor({ sub: teacher, role: "TEACHER", tenantId }),
  };
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  const created = await b.app.inject({
    method: "POST", url: "/api/comms/threads", headers: auth(tokens.parent),
    payload: { subject: "Reading plan", participantUserIds: [teacher], learnerId, body: "Hello from home" },
  });
  assert.equal(created.statusCode, 201, created.body);
  const threadId = created.json().thread.id as string;

  const sendViaB = (token: string, body: string) =>
    b.app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const readViaB = (token: string) =>
    b.app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const listViaB = (token: string) => b.app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const seatOf = async (userId: string) => {
    const [s] = await db
      .select()
      .from(db0.messageThreadParticipants)
      .where(and(eq(db0.messageThreadParticipants.threadId, threadId), eq(db0.messageThreadParticipants.userId, userId)));
    return s;
  };
  const setTeacher = async (patch: Record<string, unknown>) => {
    await db.update(db0.learnerTeachers).set(patch as any).where(eq(db0.learnerTeachers.teacherUserId, teacher));
  };

  return {
    db, db0, a, b, threadId, tenantId, parent, teacher, learnerId, tokens, eq,
    sendViaB, readViaB, listViaB, seatOf, setTeacher,
    done: async () => {
      for (const c of openReaders.splice(0)) c.abort();
      await a.app.close();
      await b.app.close();
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodiesOf = (events: SseEvent[]) => events.filter((e) => e.event === "message").map((e) => e.data.message.body);

// ─── 1. the ended member's OWN refused send is the observer ────────────────

test("c02 probe (verify-7): the revoked member's own refused send freezes the seat inside the 403 transaction and its pre-commit access event terminates the stream on the other replica — cutoff = revoked_at, no later body, no reconnect", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const stream = await openStream(h.a.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(stream.status, 200);
  assert.equal((await h.sendViaB(h.tokens.parent, "before")).statusCode, 201);
  assert.ok(await stream.waitFor((e) => bodiesOf(e).length === 1), "a current member streams");
  await sleep(20);

  // family-svc revokes the teacher (team page: REVOKED + revoked_at).
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  await sleep(20);

  // The teacher tries to post from replica B. This request is the FIRST to
  // observe the end: the freeze is written on the send transaction, the
  // transaction ends with a typed 403 (no insert), and the access event is
  // published before the commit.
  const refused = await h.sendViaB(h.tokens.teacher, "may I still?");
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(refused.json().access.state, "ended");
  assert.equal(refused.json().access.historyWithheld, false);
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime(), "the cutoff is the ledger's revoked_at");
  assert.equal(new Date(refused.json().access.endedAt).getTime(), revokedAt.getTime(), "endedAt is the authority end, not the refusal instant");

  // The freeze COMMITTED although the request was refused (a 403 return is
  // not a rollback), with the ledger's stamp as the cutoff.
  const seat = await h.seatOf(h.teacher);
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.ok(seat.accessEndedAt, "the seat is frozen by the refused send");
  assert.equal(seat.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  assert.ok((seat.visibilityCutoffAt as Date).getTime() <= (seat.accessEndedAt as Date).getTime());

  // The stream on replica A ended on the access event — with the typed
  // reason, and no body.
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")), "terminated by the pre-commit access event");
  assert.ok(await stream.waitEnded(), "the stream closed");
  const end = stream.events.find((e) => e.event === "access_ended")!;
  assert.equal(end.data.reason, "access_revoked");
  assert.equal(end.data.access.state, "ended");
  assert.equal(new Date(end.data.access.visibleThrough).getTime(), revokedAt.getTime());
  assert.equal(stream.events.filter((e) => e.event === "access_ended").length, 1, "exactly one access_ended event");

  // A later private message reaches nobody who ended: not the closed stream,
  // not polling, not the list preview, not the unread count.
  assert.equal((await h.sendViaB(h.tokens.parent, "PRIVATE — after the end")).statusCode, 201);
  await sleep(150);
  assert.deepEqual(bodiesOf(stream.events), ["before"]);
  assert.equal(JSON.stringify(stream.events).includes("PRIVATE"), false);
  const detail = await h.readViaB(h.tokens.teacher);
  assert.equal(detail.statusCode, 200, detail.body);
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "before"]);
  assert.equal(detail.json().access.reason, "access_revoked");
  const row = (await h.listViaB(h.tokens.teacher)).json().threads.find((t: any) => t.id === h.threadId);
  assert.equal(row.lastMessage.body, "before");
  assert.equal(row.access.state, "ended");
  assert.equal(new Date(row.lastMessageAt).getTime() <= revokedAt.getTime(), true, "lastMessageAt never passes the cutoff");
  assert.equal(JSON.stringify(row).includes("PRIVATE"), false);

  // Reconnect on either replica: refused, typed.
  const againA = await openStream(h.a.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(againA.status, 403);
  assert.equal(againA.json.error, "access_revoked");
  const againB = await openStream(h.b.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(againB.status, 403);
  assert.equal(againB.json.error, "access_revoked");

  // The seat stayed frozen exactly as the refused send wrote it.
  const seatAfter = await h.seatOf(h.teacher);
  assert.equal(seatAfter.accessEndedAt?.getTime(), seat.accessEndedAt?.getTime());
  assert.equal(seatAfter.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  await h.done();
});

// ─── 2. a PENDING re-invite lands while the stream is open ─────────────────

test("c02 probe (verify-7): a PENDING re-invite beside the live legacy link ends the open stream with access_pending, delivers nothing created after the invitation, records nothing on the seat — accepted, the member streams again", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const stream = await openStream(h.a.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(stream.status, 200);
  assert.equal((await h.sendViaB(h.tokens.parent, "before the re-invite")).statusCode, 201);
  assert.ok(await stream.waitFor((e) => bodiesOf(e).length === 1));
  await sleep(20);

  // The parent re-invites the already-linked teacher through the ledger:
  // canonical precedence — the PENDING row covers the teacher kind.
  const [grant] = await h.db
    .insert(h.db0.learnerAccessGrants)
    .values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: h.teacher,
      relationship: "parent_invited_teacher", invitationSource: "parent_invited", status: "PENDING",
    } as any)
    .returning();
  await sleep(20);

  // Nothing has observed the invitation yet. The parent's send is delivered
  // to the stream's re-check first.
  assert.equal((await h.sendViaB(h.tokens.parent, "while the invite is open")).statusCode, 201);
  assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended")), "the stream ended on the pending re-check");
  assert.ok(await stream.waitEnded());
  const end = stream.events.find((e) => e.event === "access_ended")!;
  assert.equal(end.data.reason, "access_pending");
  assert.equal(end.data.access.state, "pending");
  assert.equal(end.data.access.reason, "access_pending");
  assert.equal(end.data.access.endedAt, null, "an open invitation is not an end");
  assert.equal(new Date(end.data.access.visibleThrough).getTime(), grant.createdAt.getTime(), "bounded at the invitation");
  assert.deepEqual(bodiesOf(stream.events), ["before the re-invite"], "nothing created after the invitation was written");
  assert.equal(JSON.stringify(stream.events).includes("while the invite is open"), false);

  // Never recorded: the seat is untouched, and a reconnect is refused with
  // the transient reason (not a frozen end).
  const seat = await h.seatOf(h.teacher);
  assert.equal(seat.accessEndedAt, null);
  assert.equal(seat.accessEndedReason, null);
  assert.equal(seat.visibilityCutoffAt, null);
  const again = await openStream(h.a.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(again.status, 403);
  assert.equal(again.json.error, "access_pending");
  assert.equal(again.json.access.state, "pending");
  // Polling is bounded the same way.
  const detail = await h.readViaB(h.tokens.teacher);
  assert.equal(detail.statusCode, 200, detail.body);
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "before the re-invite"]);
  assert.equal(detail.json().access.state, "pending");

  // Accepted: the member is current again and streams the next message.
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "ACCEPTED", acceptedAt: new Date() } as any).where(h.eq(h.db0.learnerAccessGrants.id, grant.id));
  const restored = await openStream(h.a.baseUrl, h.threadId, h.tokens.teacher);
  assert.equal(restored.status, 200);
  assert.equal((await h.sendViaB(h.tokens.parent, "after acceptance")).statusCode, 201);
  assert.ok(await restored.waitFor((e) => bodiesOf(e).includes("after acceptance")), "the restored member streams again");
  assert.equal((await h.seatOf(h.teacher)).accessEndedAt, null, "still nothing recorded");
  await h.done();
});
