/**
 * C02 verification probes, round 4 — refutation attempts against the fix-2
 * tree, on the mounted routes (JSON + SSE over a real socket) against a real
 * database. Each test asserts what the prompt requires ("never expose
 * messages or metadata created after authority ended"; "handle races between
 * send, revocation and delivery with a defined boundary"); a failure here is
 * a defect in comms-svc, not in the test.
 *
 *  1. PAUSE then REVOKE on a legacy link. While SUSPENDED the member is
 *     (correctly) shown nothing created after `suspended_at`. family-svc's
 *     revoke paths (`learner-team.ts` DELETE /team/members, the legacy
 *     cascade in `access-grants.ts`) write `status = REVOKED, revoked_at`
 *     and leave `suspended_at` in place. The projection reads a REVOKED row
 *     as `revoked @ revoked_at` only, so the immutable cutoff lands at the
 *     revocation and every message created DURING the pause — which the
 *     member was denied at the time — becomes visible to them for good.
 *  2. The same through the ledger. `access-grants.ts` clears `suspended_at`
 *     on the revoke but records the SUSPENDED transition in
 *     `relationship_status_history`; the projection never consults it.
 *  3. `access.endedAt` on the wire is the OBSERVATION instant. When the
 *     observer is a co-member's send, that instant is the moment a
 *     post-cutoff message landed — metadata created after the member's
 *     authority ended, handed to the member.
 *  4. The send/revocation/delivery boundary fences the SENDER's relationship
 *     rows only. A co-member's revocation that is in flight (UPDATE issued,
 *     not yet committed) is invisible to the parent's send AND to the
 *     stream's per-payload re-check, so the stream delivers a body whose
 *     `created_at` is after the ledger's `revoked_at` — the very message the
 *     frozen history then hides from polling.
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
      }
    })();
  } else {
    ended = true;
  }
  const waitFor = async (pred: (e: SseEvent[]) => boolean, ms = 3000) => {
    const start = Date.now();
    while (!pred(events) && Date.now() - start < ms) await sleep(15);
    return pred(events);
  };
  return { status: res.status, events, waitFor, isEnded: () => ended };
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
  await db.insert(db0.learnerParents).values({
    tenantId, learnerId, userId: parent, parentEmail: `p-${parent.slice(0, 8)}@t.test`, isPrimary: true, source: "primary_parent", status: "ACCEPTED",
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
  /** What family-svc writes on the teacher's legacy row. */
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
  const mkUser = async (role: string, name: string) => {
    const id = randomUUID();
    await db.insert(db0.users).values({ id, tenantId, email: `${role.toLowerCase()}-${id.slice(0, 8)}@t.test`, name, role });
    return { id, token: await tokenFor({ sub: id, role, tenantId }) };
  };

  return {
    app, baseUrl, db, db0, tenantId, parent, teacher, learnerId, tokens, and, eq, randomUUID,
    create, send, read, list, openThread, setTeacher, seatOf, mkUser,
    done: async () => {
      for (const c of openReaders.splice(0)) c.abort();
      await app.close();
      await teardown();
      await _resetRealtimeBusForTest();
    },
  };
}

const bodies = (res: any) => res.json().messages.map((m: any) => m.body);

// ─── 1. pause → revoke, legacy link ───────────────────────────────────────

test("c02 probe (verify-4): a member SUSPENDED and then REVOKED never sees the messages created during the pause — the cutoff is the last instant of live authority, not the revocation (legacy link, suspended_at retained as family-svc leaves it)", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
  const threadId = await h.openThread([h.teacher]);
  const pausedAt = new Date();
  await h.setTeacher({ status: "SUSPENDED", suspendedAt: pausedAt }); // learner-team.ts:982 shape
  await sleep(30);
  assert.equal((await h.send(threadId, h.tokens.parent, "said while the teacher was paused")).statusCode, 201);
  const paused = await h.read(threadId, h.tokens.teacher);
  assert.equal(paused.json().access.state, "suspended");
  assert.deepEqual(bodies(paused), ["Hello from home"], "while paused the member sees nothing created after the pause began");

  // The team page removes the member: REVOKED + revoked_at; suspended_at is
  // not touched (learner-team.ts:1128, access-grants.ts revoke cascade).
  await sleep(30);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  const after = await h.read(threadId, h.tokens.teacher);
  assert.equal(after.statusCode, 200);
  assert.equal(after.json().access.state, "ended");
  assert.equal(after.json().access.reason, "access_revoked");
  const seen = bodies(after);
  assert.ok(
    !seen.includes("said while the teacher was paused"),
    `a message the member was denied while paused must stay hidden after the revocation; the frozen history returned ${JSON.stringify(seen)} with visibleThrough ${after.json().access.visibleThrough} (pause began ${pausedAt.toISOString()}, revoked ${revokedAt.toISOString()})`,
  );
  const seat = await h.seatOf(threadId, h.teacher);
  assert.ok(
    seat.visibilityCutoffAt === null || seat.visibilityCutoffAt.getTime() <= pausedAt.getTime(),
    `the immutable cutoff must not be later than the pause began: got ${seat.visibilityCutoffAt?.toISOString()}`,
  );
  const listed = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
  assert.notEqual(listed.lastMessage?.body, "said while the teacher was paused", "the preview must not show the pause-period body either");
  } finally {
    await h.done();
  }
});

// ─── 2. pause → revoke, ledger grant ──────────────────────────────────────

test("c02 probe (verify-4): the same through the grants ledger — family-svc clears suspended_at on the revoke but the SUSPENDED transition is in relationship_status_history; the pause-period messages must stay hidden", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
  const cg = await h.mkUser("CAREGIVER", "Cam Giver");
  const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: cg.id,
    relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED",
  } as any).returning();
  await h.db.insert(h.db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.message.teacher", grantedBy: h.parent } as any);
  await h.db.insert(h.db0.relationshipStatusHistory).values({ tenantId: h.tenantId, grantId: grant.id, fromStatus: "PENDING", toStatus: "ACCEPTED", actorUserId: cg.id } as any);
  const threadId = await h.openThread([cg.id]);

  // Suspend exactly as access-grants.ts transitionGrant does.
  const pausedAt = new Date();
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "SUSPENDED", suspendedAt: pausedAt, revokedAt: null, updatedAt: pausedAt } as any).where(h.eq(h.db0.learnerAccessGrants.id, grant.id));
  await h.db.insert(h.db0.relationshipStatusHistory).values({ tenantId: h.tenantId, grantId: grant.id, fromStatus: "ACCEPTED", toStatus: "SUSPENDED", actorUserId: h.parent, occurredAt: pausedAt } as any);
  await sleep(30);
  assert.equal((await h.send(threadId, h.tokens.parent, "said while the caregiver was paused")).statusCode, 201);
  const paused = await h.read(threadId, cg.token);
  assert.equal(paused.json().access.state, "suspended");
  assert.deepEqual(bodies(paused), ["Hello from home"]);

  // Revoke exactly as access-grants.ts:1057 does: suspended_at is CLEARED.
  await sleep(30);
  const revokedAt = new Date();
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "REVOKED", suspendedAt: null, revokedAt, revokedBy: h.parent, updatedAt: revokedAt } as any).where(h.eq(h.db0.learnerAccessGrants.id, grant.id));
  await h.db.insert(h.db0.relationshipStatusHistory).values({ tenantId: h.tenantId, grantId: grant.id, fromStatus: "SUSPENDED", toStatus: "REVOKED", actorUserId: h.parent, occurredAt: revokedAt } as any);
  const after = await h.read(threadId, cg.token);
  assert.equal(after.statusCode, 200);
  assert.equal(after.json().access.state, "ended");
  const seen = bodies(after);
  assert.ok(
    !seen.includes("said while the caregiver was paused"),
    `a message the member was denied while paused must stay hidden after the revocation (withheld, or bounded at the pause from the status history); got ${JSON.stringify(seen)} with visibleThrough ${after.json().access.visibleThrough}`,
  );
  } finally {
    await h.done();
  }
});

// ─── 3. endedAt discloses a co-member's post-cutoff action ────────────────

test("c02 probe (verify-4): access.endedAt handed to the ended member must not disclose WHEN a co-member acted after the cutoff (the observation instant of a send is the instant a post-cutoff message landed)", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
  const threadId = await h.openThread([h.teacher]);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  // Nobody touches the thread for a while; then the parent posts. The
  // parent's send freezes the teacher's seat in the same transaction.
  await sleep(1500);
  const sent = await h.send(threadId, h.tokens.parent, "PRIVATE — after the end");
  assert.equal(sent.statusCode, 201, sent.body);
  const sentAt = new Date(sent.json().message.createdAt).getTime();

  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.json().access.state, "ended");
  assert.deepEqual(bodies(detail), ["Hello from home"], "the body itself is hidden");
  const wireEndedAt = detail.json().access.endedAt ? new Date(detail.json().access.endedAt).getTime() : null;
  const selfSeat = detail.json().participants.find((p: any) => p.self);
  const selfEndedAt = selfSeat?.accessEndedAt ? new Date(selfSeat.accessEndedAt).getTime() : null;
  for (const [label, at] of [["access.endedAt", wireEndedAt], ["participants[self].accessEndedAt", selfEndedAt]] as const) {
    if (at === null) continue;
    assert.ok(
      at <= revokedAt.getTime() + 250,
      `${label} = ${new Date(at).toISOString()} is ${at - revokedAt.getTime()} ms after the ledger's revoked_at (${revokedAt.toISOString()}) and within ${Math.abs(at - sentAt)} ms of the parent's post-cutoff message (${new Date(sentAt).toISOString()}): it tells the ended member when a co-member acted after their authority ended`,
    );
  }
  } finally {
    await h.done();
  }
});

// ─── 4. the stream and an in-flight co-member revocation ──────────────────

test("c02 probe (verify-4): the SSE stream must not deliver a body whose created_at is after the ledger's revoked_at — a co-member's revocation that is in flight during the parent's send is not fenced by the send transaction or by the delivery re-check", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  try {
  const threadId = await h.openThread([h.teacher]);
  const stream = await openStream(h.baseUrl, threadId, h.tokens.teacher);
  assert.equal(stream.status, 200);

  // family-svc revokes the teacher: the UPDATE is issued, the transaction
  // stays open a moment before it commits (a multi-statement revoke tx).
  const revokedAt = new Date();
  let issued = false;
  const revocation = h.db.transaction(async (tx: any) => {
    await tx
      .update(h.db0.learnerTeachers)
      .set({ status: "REVOKED", revokedAt } as any)
      .where(h.and(h.eq(h.db0.learnerTeachers.learnerId, h.learnerId), h.eq(h.db0.learnerTeachers.teacherUserId, h.teacher)));
    issued = true;
    await sleep(1500);
  });
  while (!issued) await sleep(5);
  await sleep(50);

  // Meanwhile the parent posts. The parent's own rows are SHARE-locked; the
  // teacher's are not, so this send is not fenced by the revocation.
  const sent = await h.send(threadId, h.tokens.parent, "PRIVATE — created after revoked_at");
  assert.equal(sent.statusCode, 201, sent.body);
  const createdAt = new Date(sent.json().message.createdAt);
  assert.ok(createdAt.getTime() > revokedAt.getTime(), "fixture: the message is created after the ledger's revoked_at");
  await stream.waitFor((e) => e.some((ev) => ev.event === "message" || ev.event === "access_ended"), 1000);
  await revocation;

  // Once the revocation is committed, the frozen history hides the message…
  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.json().access.state, "ended");
  assert.equal(detail.json().access.visibleThrough, revokedAt.toISOString());
  assert.deepEqual(bodies(detail), ["Hello from home"], "polling hides the post-revoked_at message");
  // …so the stream must not have handed it over either.
  const delivered = stream.events.filter((ev) => ev.event === "message").map((ev) => ev.data?.message?.body);
  assert.deepEqual(
    delivered.filter((b: string) => String(b).includes("PRIVATE")),
    [],
    `the stream delivered ${JSON.stringify(delivered)} — a body created after revoked_at (${revokedAt.toISOString()}) that the member's own frozen history hides`,
  );
  } finally {
    await h.done();
  }
});
