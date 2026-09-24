/**
 * P11 — messaging / SSE cutoff across TWO comms-svc replicas (C02 authority
 * cutoff, the "multi-replica messaging/SSE cutoff" journey of the production
 * certificate).
 *
 * The replicas are two separate OS processes booted from the deployable
 * entrypoint (support/comms-replica.ts), on ONE Postgres and — for the prompt
 * path — ONE NATS broker, which is everything production replicas share. A
 * teacher's authority over the learner is revoked in the canonical ledger
 * (the `learner_teachers` row family-svc writes); replica B is the replica
 * that observes and records the end (a co-member's send or read through it);
 * replica A holds the teacher's open SSE stream. Proven here:
 *
 *   - the prompt path: the `inbox.access.<thread>` event replica B publishes
 *     when it records the end reaches replica A over the broker and A's
 *     stream writes ONE `access_ended` event and closes within
 *     PROMPT_BOUND_MS — far inside A's (deliberately long) heartbeat, so the
 *     heartbeat cannot be what ended it; no message body written after the
 *     cutoff reaches the stream, even though B fans the co-member's
 *     post-revocation message out to A;
 *   - the bound when the prompt is LOST (no shared broker): A's heartbeat
 *     re-check alone ends the stream within COMMS_SSE_HEARTBEAT_MS (+ slack)
 *     of the revocation committing;
 *   - new sends from the revoked member are refused on BOTH replicas with
 *     the typed reason, a reconnect is refused on both, and a read through
 *     A is bounded by the immutable cutoff B recorded;
 *   - two synthetic tenants: an actor of each tenant is refused the other
 *     tenant's thread (read, stream, send) on both replicas and cannot open
 *     a thread about the other tenant's learner; positive controls on both
 *     sides so a denial cannot be route breakage.
 *
 * Requires DATABASE_URL (a migrated platform database) AND NATS_URL. It
 * NEVER skips: without either it fails at load. It is deliberately outside
 * the `tests/*.test.ts` glob of `pnpm test` (billing-integration has no
 * broker) and runs in ci.yml job `real-service-journeys`, which provides
 * both and turns its report into the certificate's execution record:
 *
 *   DATABASE_URL=postgres://… NATS_URL=nats://127.0.0.1:4222 \
 *     pnpm --filter @aivo/comms-svc run test:replicas
 */
process.env.TZ = "UTC";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as jose from "jose";
import { startReplica, type Replica } from "../support/comms-replica.js";

const DB_URL = process.env.DATABASE_URL;
const NATS_URL = process.env.NATS_URL;
const missing = [!DB_URL && "DATABASE_URL", !NATS_URL && "NATS_URL"].filter(Boolean);
if (missing.length > 0) {
  throw new Error(
    `the two-replica SSE cutoff suite needs ${missing.join(" and ")} (a migrated Postgres and a NATS broker the replicas share) — it never skips`,
  );
}

/** The cross-replica prompt must end the stream well inside this (the heartbeat below is 12x longer). */
const PROMPT_BOUND_MS = 5_000;
/** Heartbeat of the broker-connected replicas: long enough that it can never be what ends a stream here. */
const LONG_HEARTBEAT_MS = 60_000;
/** Heartbeat of the prompt-lost pair: the documented bound under test. */
const SHORT_HEARTBEAT_MS = 1_000;
/** Scheduling slack on top of the heartbeat bound (one re-check round trip on a loaded runner). */
const HEARTBEAT_SLACK_MS = 2_000;

const keys = await jose.generateKeyPair("RS256", { extractable: true });
const jwtPrivateKeyPem = await jose.exportPKCS8(keys.privateKey);
const jwtPublicKeyPem = await jose.exportSPKI(keys.publicKey);

async function tokenFor(claims: { sub: string; role: string; tenantId: string }) {
  return new jose.SignJWT({ ...claims, token_use: "access" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setIssuer("aivo:identity-svc")
    .setExpirationTime("30m")
    .sign(keys.privateKey);
}

// ── database (seeding + the canonical ledger write) ─────────────────────────
const db0 = await import("@aivo/db");
const { eq, and } = await import("drizzle-orm");
const { db, teardown } = await db0.provisionTestDatabase(DB_URL);

interface Family {
  tenantId: string;
  parentId: string;
  teacherId: string;
  learnerId: string;
  parentToken: string;
  teacherToken: string;
}

/** One synthetic tenant: a family with a learner, its parent and an ACCEPTED teacher. */
async function seedFamily(label: string): Promise<Family> {
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const teacherId = randomUUID();
  const learnerUserId = randomUUID();
  const learnerId = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: `P11 ${label}`, slug: `p11-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@p11.test`, name: `${label} Parent`, role: "PARENT" },
    { id: teacherId, tenantId, email: `t-${teacherId.slice(0, 8)}@p11.test`, name: `${label} Teacher`, role: "TEACHER" },
    { id: learnerUserId, tenantId, email: null, name: `${label} Kid`, role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: `${label} Kid`, parentId });
  await db.insert(db0.learnerTeachers).values({
    tenantId,
    learnerId,
    teacherEmail: `t-${teacherId.slice(0, 8)}@p11.test`,
    teacherUserId: teacherId,
    invitedBy: parentId,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  return {
    tenantId,
    parentId,
    teacherId,
    learnerId,
    parentToken: await tokenFor({ sub: parentId, role: "PARENT", tenantId }),
    teacherToken: await tokenFor({ sub: teacherId, role: "TEACHER", tenantId }),
  };
}

/** The ledger write family-svc performs when the parent revokes the teacher; returns when it has committed. */
async function revokeTeacher(f: Family): Promise<number> {
  await db
    .update(db0.learnerTeachers)
    .set({ status: "REVOKED", revokedAt: new Date() } as any)
    .where(and(eq(db0.learnerTeachers.learnerId, f.learnerId), eq(db0.learnerTeachers.teacherUserId, f.teacherId)));
  return Date.now();
}

// ── HTTP against a replica ───────────────────────────────────────────────────
async function call(r: Replica, method: string, url: string, token: string, body?: unknown) {
  const res = await fetch(`${r.baseUrl}${url}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, json, text };
}

async function createThread(r: Replica, f: Family, body = "Hello from home"): Promise<string> {
  const res = await call(r, "POST", "/api/comms/threads", f.parentToken, {
    subject: "Reading plan",
    participantUserIds: [f.teacherId],
    learnerId: f.learnerId,
    body,
  });
  assert.equal(res.status, 201, `thread creation through ${r.label}: ${res.text}`);
  return res.json.thread.id as string;
}

const send = (r: Replica, threadId: string, token: string, body: string) =>
  call(r, "POST", `/api/comms/threads/${threadId}/messages`, token, { body });
const read = (r: Replica, threadId: string, token: string) => call(r, "GET", `/api/comms/threads/${threadId}/messages`, token);

// ── SSE over a real socket ───────────────────────────────────────────────────
interface SseEvent {
  event: string;
  data: any;
  at: number;
}
const openReaders: AbortController[] = [];

async function openStream(r: Replica, threadId: string, token: string) {
  const abort = new AbortController();
  openReaders.push(abort);
  const res = await fetch(`${r.baseUrl}/api/comms/threads/${threadId}/stream`, {
    headers: { authorization: `Bearer ${token}` },
    signal: abort.signal,
  });
  const events: SseEvent[] = [];
  let endedAt: number | null = null;
  let resolveEnded: () => void = () => {};
  const ended = new Promise<void>((resolve) => (resolveEnded = resolve));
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
            if (raw.startsWith(":")) continue;
            let event = "message";
            let data = "";
            for (const line of raw.split("\n")) {
              if (line.startsWith("event: ")) event = line.slice(7);
              else if (line.startsWith("data: ")) data = line.slice(6);
            }
            events.push({ event, data: data ? JSON.parse(data) : null, at: Date.now() });
          }
        }
      } catch {
        /* aborted by the test */
      } finally {
        endedAt = Date.now();
        resolveEnded();
      }
    })();
  } else {
    endedAt = Date.now();
    resolveEnded();
  }
  const json = res.status === 200 ? null : await res.json().catch(() => null);
  const waitFor = async (pred: (e: SseEvent[]) => boolean, ms: number) => {
    const start = Date.now();
    while (!pred(events) && Date.now() - start < ms) await new Promise((res2) => setTimeout(res2, 10));
    return pred(events);
  };
  const waitEnded = async (ms: number) => {
    await Promise.race([ended, new Promise((res2) => setTimeout(res2, ms))]);
    return endedAt;
  };
  return {
    status: res.status,
    json,
    events,
    waitFor,
    waitEnded,
    bodies: () => events.filter((e) => e.event === "message").map((e) => e.data?.message?.body),
  };
}

// ── the broker-connected pair (production transport) ─────────────────────────
let A: Replica;
let B: Replica;

before(async () => {
  const common = { databaseUrl: DB_URL!, natsUrl: NATS_URL!, heartbeatMs: LONG_HEARTBEAT_MS, jwtPrivateKeyPem, jwtPublicKeyPem };
  [A, B] = await Promise.all([startReplica({ ...common, label: "A" }), startReplica({ ...common, label: "B" })]);
});

after(async () => {
  for (const c of openReaders.splice(0)) c.abort();
  await Promise.all([A?.stop(), B?.stop()]);
  await teardown();
});

test(
  "a revocation replica B records on a send ends the teacher's stream on replica A within the prompt bound; no post-cutoff body; new sends refused on both replicas",
  { timeout: 60_000 },
  async (t) => {
    const f = await seedFamily("prompt-send");
    const threadId = await createThread(B, f);
    const stream = await openStream(A, threadId, f.teacherToken);
    assert.equal(stream.status, 200, "the current teacher subscribes on replica A");

    // Positive control: the replicas share only the database and the broker,
    // yet a message sent through B reaches the stream open on A.
    assert.equal((await send(B, threadId, f.parentToken, "before")).status, 201);
    assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "message"), PROMPT_BOUND_MS), "cross-replica fan-out over the broker");
    assert.deepEqual(stream.bodies(), ["before"]);

    await revokeTeacher(f);
    // The bound is measured from the moment B is asked (the end cannot be recorded earlier).
    const t0 = Date.now();
    const observed = await send(B, threadId, f.parentToken, "after the revocation — private");
    assert.equal(observed.status, 201, "the parent's own authority is current; B records the teacher's end on this send");

    const endedAt = await stream.waitEnded(PROMPT_BOUND_MS + 1_000);
    assert.ok(endedAt !== null, `replica A's stream is still open ${PROMPT_BOUND_MS + 1_000}ms after replica B recorded the end`);
    t.diagnostic(`replica A's stream ended ${endedAt! - t0}ms after replica B was asked to record the end on a send (bound ${PROMPT_BOUND_MS}ms; A's heartbeat ${LONG_HEARTBEAT_MS}ms)`);
    assert.ok(endedAt! - t0 <= PROMPT_BOUND_MS, `A's stream ended ${endedAt! - t0}ms after B was asked to record the end (bound ${PROMPT_BOUND_MS}ms, heartbeat ${LONG_HEARTBEAT_MS}ms)`);
    const end = stream.events.find((e) => e.event === "access_ended");
    assert.ok(end, "the stream says why it ended");
    assert.equal(end!.data.reason, "access_revoked");
    assert.equal(end!.data.access.state, "ended");
    assert.equal(stream.events.filter((e) => e.event === "access_ended").length, 1, "exactly one access_ended event");
    assert.deepEqual(stream.bodies(), ["before"], "no body written after the cutoff reached the stream");
    assert.equal(JSON.stringify(stream.events).includes("private"), false);

    // New sends from the revoked member: refused on BOTH replicas, typed.
    for (const r of [A, B]) {
      const refused = await send(r, threadId, f.teacherToken, `from the revoked teacher via ${r.label}`);
      assert.equal(refused.status, 403, `send via ${r.label}: ${refused.text}`);
      assert.equal(refused.json.error, "access_revoked");
      assert.equal(refused.json.access.state, "ended");
      const again = await openStream(r, threadId, f.teacherToken);
      assert.equal(again.status, 403, `reconnect via ${r.label}`);
      assert.equal(again.json.error, "access_revoked");
    }
    // A read through A is bounded by the immutable cutoff B recorded.
    const history = await read(A, threadId, f.teacherToken);
    assert.equal(history.status, 200);
    assert.deepEqual(history.json.messages.map((m: any) => m.body), ["Hello from home", "before"]);
    assert.equal(history.json.access.state, "ended");
    assert.equal(history.text.includes("private"), false);
  },
);

test(
  "the access event replica B publishes when it merely observes the end (a read, nothing sent) ends the stream on replica A within the prompt bound",
  { timeout: 60_000 },
  async (t) => {
    const f = await seedFamily("prompt-read");
    const threadId = await createThread(B, f);
    const stream = await openStream(A, threadId, f.teacherToken);
    assert.equal(stream.status, 200);

    await revokeTeacher(f);
    // Nothing is sent: the parent opens the thread on B, which freezes the
    // teacher's seat and publishes inbox.access.<thread> on the broker.
    const t0 = Date.now();
    assert.equal((await read(B, threadId, f.parentToken)).status, 200);

    const endedAt = await stream.waitEnded(PROMPT_BOUND_MS + 1_000);
    assert.ok(endedAt !== null, "replica A's stream outlived the cross-replica access event");
    t.diagnostic(`replica A's stream ended ${endedAt! - t0}ms after replica B was asked to observe the end on a read (bound ${PROMPT_BOUND_MS}ms)`);
    assert.ok(endedAt! - t0 <= PROMPT_BOUND_MS, `ended ${endedAt! - t0}ms after B was asked to observe the end (bound ${PROMPT_BOUND_MS}ms)`);
    assert.equal(stream.events.find((e) => e.event === "access_ended")?.data.reason, "access_revoked");
    assert.equal(stream.events.filter((e) => e.event === "message").length, 0);
  },
);

test(
  "with the cross-replica prompt lost (no shared broker) replica A's heartbeat re-check alone ends the stream within COMMS_SSE_HEARTBEAT_MS, and A refuses the revoked member's send by itself",
  { timeout: 90_000 },
  async (t) => {
    const common = { databaseUrl: DB_URL!, heartbeatMs: SHORT_HEARTBEAT_MS, jwtPrivateKeyPem, jwtPublicKeyPem };
    const [lostA, lostB] = await Promise.all([
      startReplica({ ...common, label: "A (pod-local bus)" }),
      startReplica({ ...common, label: "B (pod-local bus)" }),
    ]);
    try {
      const f = await seedFamily("prompt-lost");
      const threadId = await createThread(lostB, f);
      const stream = await openStream(lostA, threadId, f.teacherToken);
      assert.equal(stream.status, 200);
      assert.ok(await stream.waitFor((e) => e.some((x) => x.event === "ping"), SHORT_HEARTBEAT_MS * 3), "heartbeats flow while the teacher is current");

      const t0 = await revokeTeacher(f);
      // B records the end and publishes on ITS OWN bus — the event never reaches A.
      assert.equal((await send(lostB, threadId, f.parentToken, "after the revocation — private")).status, 201);

      const endedAt = await stream.waitEnded(SHORT_HEARTBEAT_MS + HEARTBEAT_SLACK_MS + 2_000);
      assert.ok(endedAt !== null, "replica A's stream outlived its own heartbeat bound");
      t.diagnostic(`prompt lost: replica A's stream ended ${endedAt! - t0}ms after the revocation committed (heartbeat ${SHORT_HEARTBEAT_MS}ms + ${HEARTBEAT_SLACK_MS}ms slack)`);
      assert.ok(
        endedAt! - t0 <= SHORT_HEARTBEAT_MS + HEARTBEAT_SLACK_MS,
        `ended ${endedAt! - t0}ms after the revocation committed (bound ${SHORT_HEARTBEAT_MS}ms + ${HEARTBEAT_SLACK_MS}ms slack)`,
      );
      assert.equal(stream.events.find((e) => e.event === "access_ended")?.data.reason, "access_revoked");
      assert.equal(stream.events.filter((e) => e.event === "message").length, 0);
      assert.equal(JSON.stringify(stream.events).includes("private"), false);

      const refused = await send(lostA, threadId, f.teacherToken, "from the revoked teacher");
      assert.equal(refused.status, 403);
      assert.equal(refused.json.error, "access_revoked");
    } finally {
      for (const c of openReaders.splice(0)) c.abort();
      await Promise.all([lostA.stop(), lostB.stop()]);
    }
  },
);

test(
  "two synthetic tenants: an actor of each tenant is refused the other tenant's thread on both replicas and cannot open one about the other tenant's learner",
  { timeout: 60_000 },
  async () => {
    const tenantA = await seedFamily("tenant-a");
    const tenantB = await seedFamily("tenant-b");
    const threadA = await createThread(A, tenantA, "tenant A private note");
    const threadB = await createThread(B, tenantB, "tenant B private note");

    // Positive controls: each tenant reads its own thread (through the OTHER replica than created it).
    const ownA = await read(B, threadA, tenantA.parentToken);
    assert.equal(ownA.status, 200);
    assert.deepEqual(ownA.json.messages.map((m: any) => m.body), ["tenant A private note"]);
    const ownB = await read(A, threadB, tenantB.parentToken);
    assert.equal(ownB.status, 200);
    assert.deepEqual(ownB.json.messages.map((m: any) => m.body), ["tenant B private note"]);

    const attempts: Array<{ direction: string; actor: string; token: string; thread: string; secret: string; foreign: Family; own: Family }> = [
      { direction: "b-denied-a", actor: "tenant B parent", token: tenantB.parentToken, thread: threadA, secret: "tenant A private note", foreign: tenantA, own: tenantB },
      { direction: "b-denied-a", actor: "tenant B teacher", token: tenantB.teacherToken, thread: threadA, secret: "tenant A private note", foreign: tenantA, own: tenantB },
      { direction: "a-denied-b", actor: "tenant A parent", token: tenantA.parentToken, thread: threadB, secret: "tenant B private note", foreign: tenantB, own: tenantA },
      { direction: "a-denied-b", actor: "tenant A teacher", token: tenantA.teacherToken, thread: threadB, secret: "tenant B private note", foreign: tenantB, own: tenantA },
    ];
    for (const at of attempts) {
      for (const r of [A, B]) {
        const where = `${at.direction}: ${at.actor} via replica ${r.label}`;
        const r1 = await read(r, at.thread, at.token);
        assert.equal(r1.status, 403, `${where} read: ${r1.text}`);
        assert.equal(r1.json.error, "not_participant");
        assert.equal(r1.text.includes(at.secret), false, `${where}: the refusal carries no message body`);
        const s1 = await openStream(r, at.thread, at.token);
        assert.equal(s1.status, 403, `${where} stream`);
        assert.equal(s1.json.error, "not_participant");
        const w1 = await send(r, at.thread, at.token, `${at.direction} injection`);
        assert.equal(w1.status, 403, `${where} send: ${w1.text}`);
        assert.equal(w1.json.error, "not_participant");
        const list = await call(r, "GET", "/api/comms/threads", at.token);
        assert.equal(list.status, 200);
        assert.equal(list.text.includes(at.thread), false, `${where}: the foreign thread is absent from the actor's inbox`);
      }
    }
    // No thread about the other tenant's learner can be opened (the recipients are the other tenant's members).
    for (const [direction, actor, victim] of [["b-denied-a", tenantB, tenantA], ["a-denied-b", tenantA, tenantB]] as const) {
      const created = await call(A, "POST", "/api/comms/threads", actor.parentToken, {
        subject: "cross-tenant",
        participantUserIds: [victim.parentId],
        learnerId: victim.learnerId,
        body: "cross-tenant opener",
      });
      assert.equal(created.status, 403, `${direction} thread creation: ${created.text}`);
      assert.equal(created.json.error, "not_authorized_for_learner");
    }
    // Nothing the refused actors attempted was written.
    for (const t of [threadA, threadB]) {
      const rows = await db.select({ body: db0.messages.body }).from(db0.messages).where(eq(db0.messages.threadId, t));
      assert.equal(rows.some((m: any) => /injection/.test(m.body)), false);
    }
    const crossThreads = await db
      .select({ id: db0.messageThreads.id })
      .from(db0.messageThreads)
      .where(eq(db0.messageThreads.subject, "cross-tenant"));
    assert.equal(crossThreads.length, 0);
  },
);
