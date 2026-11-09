/**
 * C02 verification probes, round 3 — refutation attempts against the fix-2
 * tree, on the mounted routes against a real database.
 *
 * Each test asserts what the prompt requires; a failure here is a defect in
 * comms-svc, not in the test.
 *
 *  1. The shipping 0284 backfill statement beside a CONCURRENT freeze. The
 *     statement is documented as idempotent and re-runnable (the operator
 *     reconciliation path). Its `seat` CTE filters `access_ended_at IS NULL`
 *     but its final UPDATE does not, so under READ COMMITTED a seat another
 *     transaction froze after the CTE's snapshot is re-fetched, still
 *     matches the UPDATE's WHERE, and trips the immutability trigger — the
 *     whole statement aborts and every other seat's freeze rolls back.
 *  2. Thread CREATION races a RECIPIENT's revocation. The send path takes
 *     SHARE locks on the caller's relationship rows in the same transaction
 *     as the insert; creation resolves every recipient with a plain SELECT
 *     in one transaction and inserts the seats in another. A recipient
 *     revoked in flight is seated and handed the opening message.
 *  3. An SSE stream whose member's ledger grant time-EXPIRES while the
 *     stream is silent: the heartbeat re-check must end it with
 *     `access_expired`, the seat freezes at `expires_at`, reconnect is 403.
 *  4. A SUSPENDED legacy link with NO `suspended_at` stamp: nothing is shown
 *     (withheld, not guessed), nothing is recorded, sends are refused.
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

function backfillStatement(): string {
  const statements = fs
    .readFileSync(MIGRATION, "utf8")
    .split(/-->\s*statement-breakpoint/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const backfill = statements[statements.length - 1];
  assert.match(backfill.replace(/^(--.*\n)+/, ""), /^WITH seat AS/);
  return backfill;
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
  const learnerId = randomUUID();
  const learnerUser = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parent, tenantId, email: `p-${parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUser, name: "Kid", parentId: parent });
  await db.insert(db0.learnerParents).values({
    tenantId, learnerId, userId: parent, parentEmail: `p-${parent.slice(0, 8)}@t.test`, isPrimary: true, source: "primary_parent", status: "ACCEPTED",
  } as any);

  const mkUser = async (role: string, name: string) => {
    const id = randomUUID();
    await db.insert(db0.users).values({ id, tenantId, email: `${role.toLowerCase()}-${id.slice(0, 8)}@t.test`, name, role });
    return { id, token: await tokenFor({ sub: id, role, tenantId }) };
  };
  const parentToken = await tokenFor({ sub: parent, role: "PARENT", tenantId });
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string) => app.inject({ method: "GET", url: "/api/comms/threads", headers: auth(token) });
  const openThread = async (recipients: string[], token = parentToken, body = "Hello from home") => {
    const created = await create(token, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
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

  return {
    app, db, db0, tenantId, parent, parentToken, learnerId, mkUser, create, send, read, list, openThread, seatOf, randomUUID, and, eq,
    done: async () => {
      await app.close();
      await teardown();
    },
  };
}

// ─── 1. the shipping backfill beside a concurrent freeze ──────────────────

test("c02 probe (verify-3): the shipping 0284 backfill statement completes beside a CONCURRENT freeze — the first writer wins, the statement does not abort", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const { sql } = await import("drizzle-orm");
  const revokedAt = new Date(Date.now() - 3600_000);
  const frozenByService = await h.mkUser("TEACHER", "Frozen by a route");
  const frozenByBackfill = await h.mkUser("TEACHER", "Frozen by the backfill");
  for (const t of [frozenByService, frozenByBackfill]) {
    await h.db.insert(h.db0.learnerTeachers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: t.id, invitedBy: h.parent,
      status: "REVOKED", acceptedAt: new Date(Date.now() - 7200_000), revokedAt,
    } as any);
  }
  // A legacy-era thread: seats written directly, as they stood before 0284.
  const threadId = h.randomUUID();
  await h.db.insert(h.db0.messageThreads).values({ id: threadId, tenantId: h.tenantId, subject: "care", learnerId: h.learnerId, createdByUserId: h.parent });
  await h.db.insert(h.db0.messageThreadParticipants).values([
    { threadId, userId: h.parent }, { threadId, userId: frozenByService.id }, { threadId, userId: frozenByBackfill.id },
  ]);
  const seatA = await h.seatOf(threadId, frozenByService.id);

  // A route on another replica freezes seat A (the same guarded UPDATE
  // `recordAccessEnd` issues) and holds its transaction open a moment.
  let issued = false;
  const freeze = h.db.transaction(async (tx: any) => {
    await tx
      .update(h.db0.messageThreadParticipants)
      .set({ accessEndedAt: new Date(), accessEndedReason: "access_revoked", visibilityCutoffAt: revokedAt })
      .where(h.and(h.eq(h.db0.messageThreadParticipants.id, seatA.id), sql`${h.db0.messageThreadParticipants.accessEndedAt} IS NULL`));
    issued = true;
    await sleep(600);
  });
  while (!issued) await sleep(5);

  // The shipping statement runs meanwhile (an operator re-run on a live
  // database). It must not abort.
  let backfillError: unknown = null;
  try {
    await h.db.execute(sql.raw(backfillStatement()));
  } catch (err) {
    backfillError = err;
  }
  await freeze;
  assert.equal(
    backfillError,
    null,
    `the backfill must skip a seat frozen concurrently instead of tripping the immutability trigger: ${String((backfillError as any)?.cause?.message ?? (backfillError as any)?.message ?? "")}`,
  );
  const a = await h.seatOf(threadId, frozenByService.id);
  assert.equal(a.visibilityCutoffAt?.getTime(), revokedAt.getTime(), "seat A keeps the first writer's record");
  const b = await h.seatOf(threadId, frozenByBackfill.id);
  assert.ok(b.accessEndedAt, "seat B was frozen by the backfill (the statement was not rolled back)");
  assert.equal(b.accessEndedReason, "access_revoked");
  assert.equal(b.visibilityCutoffAt?.getTime(), revokedAt.getTime());
  await h.done();
});

// ─── 2. thread creation vs an in-flight RECIPIENT revocation ──────────────

test("c02 probe (verify-3): a RECIPIENT's revocation committed DURING thread creation is honoured — the revoked recipient is not seated and receives no opening message", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const revokedAt = new Date();
  let updateIssued = false;
  let committedAt = 0;
  const revocation = h.db
    .transaction(async (tx: any) => {
      await tx
        .update(h.db0.learnerTeachers)
        .set({ status: "REVOKED", revokedAt } as any)
        .where(h.and(h.eq(h.db0.learnerTeachers.learnerId, h.learnerId), h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id)));
      updateIssued = true;
      await sleep(700);
    })
    .then(() => {
      committedAt = Date.now();
    });
  while (!updateIssued) await sleep(5);

  // The parent opens a thread naming the teacher while the revocation is
  // uncommitted. The send path would wait on the relationship row; creation
  // must do the same for its recipients and refuse.
  let answeredAt = 0;
  const created = await h
    .create(h.parentToken, { subject: "Racing the recipient's revocation", participantUserIds: [teacher.id], learnerId: h.learnerId, body: "opening message to a member whose authority ended" })
    .then((r) => {
      answeredAt = Date.now();
      return r;
    });
  await revocation;

  assert.equal(created.statusCode, 403, `creation must not seat a recipient whose revocation is in flight: ${created.body}`);
  assert.equal(created.json().error, "recipient_not_on_care_team");
  assert.ok(answeredAt >= committedAt, "creation waited for the revocation to commit, as the send path does");
  // The teacher holds no seat and lists nothing.
  const listed = await h.list(teacher.token);
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(listed.json().threads, []);
  await h.done();
});

// ─── 3. an SSE stream whose grant time-expires in silence ──────────────────

interface SseEvent { event: string; data: any }

async function openStream(baseUrl: string, threadId: string, token: string, abort: AbortController) {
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
  return { status: res.status, json: res.status === 200 ? null : await res.json().catch(() => null), events, waitFor, isEnded: () => ended };
}

test("c02 probe (verify-3): a silent stream ends with access_expired when the member's ledger grant runs out, the seat freezes at expires_at, reconnect is refused", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const Fastify = (await import("fastify")).default;
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const { registerInboxStreamRoutes } = await import("../src/routes/inbox-stream.js");
  const { _resetRealtimeBusForTest } = await import("../src/realtime/bus.js");
  delete process.env.NATS_URL;
  await _resetRealtimeBusForTest();
  const streamer = Fastify({ logger: false, forceCloseConnections: true });
  registerMessageRoutes(streamer, h.db);
  registerInboxStreamRoutes(streamer, h.db, { heartbeatMs: 60 });
  await streamer.listen({ port: 0, host: "127.0.0.1" });
  const baseUrl = `http://127.0.0.1:${(streamer.server.address() as { port: number }).port}`;
  const abort = new AbortController();
  try {
    const cg = await h.mkUser("CAREGIVER", "Cam Giver");
    // Thread + stream + first ping must all land while the grant is live, even on a slow runner.
    const expiresAt = new Date(Date.now() + 2_000);
    const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: cg.id,
      relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(), expiresAt,
    } as any).returning();
    await h.db.insert(h.db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.message.teacher", grantedBy: h.parent } as any);
    const threadId = await h.openThread([cg.id]);

    const stream = await openStream(baseUrl, threadId, cg.token, abort);
    assert.equal(stream.status, 200);
    assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "ping")), "heartbeats flow while the grant is live");
    // Nothing is sent, no revocation event is published: the grant simply runs out.
    assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "access_ended"), 4000), "the heartbeat re-check ended the stream");
    const end = stream.events.find((e) => e.event === "access_ended")!;
    assert.equal(end.data.reason, "access_expired");
    assert.equal(end.data.access.reason, "access_expired");
    assert.equal(new Date(end.data.access.visibleThrough).getTime(), expiresAt.getTime(), "the cutoff is the ledger's expires_at");
    assert.equal(stream.events.filter((e) => e.event === "message").length, 0);
    const seat = await h.seatOf(threadId, cg.id);
    assert.equal(seat.accessEndedReason, "access_expired");
    assert.equal(seat.visibilityCutoffAt?.getTime(), expiresAt.getTime());
    // A message after the expiry never reaches the caregiver by any route.
    assert.equal((await h.send(threadId, h.parentToken, "after the grant ran out")).statusCode, 201);
    const again = await openStream(baseUrl, threadId, cg.token, abort);
    assert.equal(again.status, 403);
    assert.equal(again.json.error, "access_expired");
    const detail = await h.read(threadId, cg.token);
    assert.equal(detail.statusCode, 200);
    assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home"]);
  } finally {
    abort.abort();
    await streamer.close();
    await _resetRealtimeBusForTest();
    await h.done();
  }
});

// ─── 4. an untimed pause withholds rather than guesses ────────────────────

test("c02 probe (verify-3): a SUSPENDED legacy link with no suspended_at withholds everything while paused, records nothing, refuses sends", { skip: SKIP }, async () => {
  const h = await seed();
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const threadId = await h.openThread([teacher.id]);
  assert.equal((await h.send(threadId, teacher.token, "before the pause")).statusCode, 201);
  await h.db
    .update(h.db0.learnerTeachers)
    .set({ status: "SUSPENDED", suspendedAt: null } as any)
    .where(h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id));
  assert.equal((await h.send(threadId, h.parentToken, "while paused")).statusCode, 201);

  const refused = await h.send(threadId, teacher.token, "x");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_suspended");
  assert.equal(refused.json().access.historyWithheld, true, "no trustworthy pause instant: nothing is guessed");
  const detail = await h.read(threadId, teacher.token);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(detail.json().messages, []);
  assert.equal(detail.body.includes("while paused"), false);
  const row = (await h.list(teacher.token)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(row.lastMessage, null);
  assert.equal(row.unread, 0);
  assert.equal((await h.seatOf(threadId, teacher.id)).accessEndedAt, null, "a pause is never recorded as an end");
  // Restored: everything is back.
  await h.db
    .update(h.db0.learnerTeachers)
    .set({ status: "ACCEPTED" } as any)
    .where(h.eq(h.db0.learnerTeachers.teacherUserId, teacher.id));
  const restored = await h.read(threadId, teacher.token);
  assert.equal(restored.json().access.state, "current");
  assert.equal(restored.json().messages.length, 3);
  await h.done();
});
