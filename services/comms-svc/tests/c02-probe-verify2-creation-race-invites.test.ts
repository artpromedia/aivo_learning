/**
 * C02 verification probes, round 2 — refutation attempts against the fix-2
 * tree, on the mounted routes against a real database.
 *
 * Each test asserts what the prompt and the CANONICAL policy (family-svc
 * `lib/policy.ts`) require; a failure here is a defect in the comms-svc
 * projection, not in the test.
 *
 *  1. Thread CREATION races a revocation. The send path resolves the caller
 *     with SHARE locks inside the same transaction as the insert, so an
 *     in-flight revocation commits strictly before (refused) or strictly
 *     after (message precedes the end). Creation with an opening message is
 *     a send too, but its authority check (`inThreadContext`, no lock) and
 *     its insert (`db.transaction`) are two transactions: a revocation that
 *     commits between them lands the opening message AFTER the member's
 *     authority ended, delivered to every recipient. The prompt: "Handle
 *     races between send, revocation and delivery with a defined boundary."
 *  2. A legacy invitation that was NEVER accepted (family-svc cancels a
 *     PENDING invite with CANCELLED, learner-team.ts:942; revokes a PENDING
 *     invite with REVOKED and no revokedAt, collaboration.ts:2478 — both
 *     leave accepted_at NULL) "neither grants nor tombstones" in the
 *     canonical policy (it loads ACCEPTED / SUSPENDED legacy rows only).
 *     comms-svc step 4 turns it into an UNTIMED revocation tombstone, so a
 *     member whose real authority (a district ledger grant of another kind)
 *     later EXPIRES is recorded — immutably — as `access_revoked` with a
 *     NULL cutoff: an invented revocation reason and a withheld history
 *     although the ledger holds the exact expiry. Route path and the
 *     shipping 0284 backfill.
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
    app, db, db0, tenantId, parent, parentToken, learnerId, mkUser, create, send, read, openThread, seatOf, randomUUID, and, eq,
    done: async () => {
      await app.close();
      await teardown();
    },
  };
}

// ─── 1. thread creation vs an in-flight revocation ────────────────────────

test("c02 probe (verify-2): a revocation committed DURING thread creation is honoured — the opening message must not land after the creator's authority ended", { skip: SKIP, timeout: 30_000 }, async () => {
  const h = await seed();
  const teacher = await h.mkUser("TEACHER", "Ms. Rivera");
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  // family-svc stamps revokedAt, issues the UPDATE and commits a little later
  // (the same shape the verify-1 probe uses against the send path).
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

  // The teacher opens a thread with an opening message while the revocation
  // is uncommitted.
  let answeredAt = 0;
  const created = await h
    .create(teacher.token, { subject: "Racing the revocation", participantUserIds: [h.parent], learnerId: h.learnerId, body: "opening message after the end?" })
    .then((r) => {
      answeredAt = Date.now();
      return r;
    });
  await revocation;

  assert.equal(created.statusCode, 403, `creation must not slip past an in-flight revocation (the send path refuses this exact race): ${created.body}`);
  assert.equal(created.json().error, "not_authorized_for_learner");
  assert.ok(answeredAt >= committedAt, "creation waited for the revocation to commit (SHARE lock), as the send path does");
  // No thread — and so no opening message delivered to the parent.
  const rows = await h.db
    .select({ id: h.db0.messageThreads.id })
    .from(h.db0.messageThreads)
    .where(h.eq(h.db0.messageThreads.createdByUserId, teacher.id));
  assert.equal(rows.length, 0, "no thread was created by the revoked teacher");
  await h.done();
});

// ─── 2. never-accepted legacy invitations are not tombstones ──────────────

/**
 * The two shapes family-svc writes for an invitation that never became a
 * relationship on the legacy tables (accepted_at stays NULL):
 *   - learner-team.ts:942  cancel invite   → status CANCELLED, no revokedAt
 *   - collaboration.ts:2478 revoke invite  → status REVOKED,   no revokedAt
 */
const NEVER_ACCEPTED = [
  { label: "cancelled invite", status: "CANCELLED" },
  { label: "revoked invite", status: "REVOKED" },
] as const;

test("c02 probe (verify-2): a never-accepted legacy invitation (CANCELLED / REVOKED, accepted_at NULL) does not turn a later EXPIRY into an untimed 'access_revoked' — route path", { skip: SKIP }, async () => {
  const h = await seed();
  for (const shape of NEVER_ACCEPTED) {
    const teacher = await h.mkUser("TEACHER", `Teacher ${shape.label}`);
    // The parent once invited the teacher and withdrew the invite before it
    // was accepted (legacy row, never a relationship).
    await h.db.insert(h.db0.learnerTeachers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
      status: shape.status, acceptedAt: null, revokedAt: null,
    } as any);
    // This term the district assigned the teacher through the ledger, with an
    // end date (a different kind: the legacy row stays uncovered beside it).
    // The end date is provisional until the teacher's reply exists (fix
    // round 4): since round 3 a message is stamped `clock_timestamp()` at
    // INSERT — after the send's locked policy reads — so a fixed
    // "now + 250 ms" window was load-sensitive under the parallel package
    // run: the reply could land past the expiry and drop out of the
    // teacher's own frozen history (fail-closed and correct, but not the
    // shape this probe stages). The expiry is pinned from the reply's own
    // returned stamp instead, so the reply is inside the window whatever
    // the load, and the parent's later message is outside it.
    const grantId = h.randomUUID();
    await h.db.insert(h.db0.learnerAccessGrants).values({
      id: grantId, tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: teacher.id,
      relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    } as any);
    const threadId = await h.openThread([teacher.id]);
    const replied = await h.send(threadId, teacher.token, "reply from the district seat");
    assert.equal(replied.statusCode, 201, replied.body);
    // The wire carries milliseconds; the stored stamp is < that ms + 1, so
    // an expiry of "reply + 1 ms" is strictly after the reply's INSERT.
    const expiresAt = new Date(new Date(replied.json().message.createdAt).getTime() + 1);
    await h.db.update(h.db0.learnerAccessGrants).set({ expiresAt }).where(h.eq(h.db0.learnerAccessGrants.id, grantId));
    while (Date.now() <= expiresAt.getTime() + 5) await sleep(10); // the district assignment runs out
    assert.equal((await h.send(threadId, h.parentToken, "after the expiry")).statusCode, 201);

    const detail = await h.read(threadId, teacher.token);
    assert.equal(detail.statusCode, 200, detail.body);
    assert.equal(detail.json().access.state, "ended");
    assert.equal(
      detail.json().access.reason,
      "access_expired",
      `${shape.label}: the authority EXPIRED — a never-accepted invitation is not a revocation (got ${detail.json().access.reason})`,
    );
    assert.equal(detail.json().access.historyWithheld, false, `${shape.label}: the ledger holds the exact expiry — nothing to withhold`);
    assert.equal(new Date(detail.json().access.visibleThrough).getTime(), expiresAt.getTime(), `${shape.label}: the cutoff is the grant's expiresAt`);
    assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "reply from the district seat"]);
    assert.equal(detail.body.includes("after the expiry"), false);
    const seat = await h.seatOf(threadId, teacher.id);
    assert.equal(seat.accessEndedReason, "access_expired", `${shape.label}: the recorded (immutable) reason is truthful`);
    assert.equal(seat.visibilityCutoffAt?.getTime(), expiresAt.getTime());
  }
  await h.done();
});

test("c02 probe (verify-2): the same shape through the shipping 0284 backfill — a cancelled invite beside an expired district grant freezes as access_expired with the expiry as cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const { sql } = await import("drizzle-orm");
  const expiresAt = new Date(Date.now() - 30 * 60 * 1000);
  const seats: Array<{ label: string; userId: string }> = [];
  for (const shape of NEVER_ACCEPTED) {
    const teacher = await h.mkUser("TEACHER", `Teacher ${shape.label}`);
    await h.db.insert(h.db0.learnerTeachers).values({
      tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: teacher.id, invitedBy: h.parent,
      status: shape.status, acceptedAt: null, revokedAt: null,
    } as any);
    await h.db.insert(h.db0.learnerAccessGrants).values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.parent, userId: teacher.id,
      relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: new Date(Date.now() - 3600_000), expiresAt,
    } as any);
    seats.push({ label: shape.label, userId: teacher.id });
  }
  // A legacy-era thread: seats written directly, as they stood before 0284.
  const threadId = h.randomUUID();
  await h.db.insert(h.db0.messageThreads).values({ id: threadId, tenantId: h.tenantId, subject: "care", learnerId: h.learnerId, createdByUserId: h.parent });
  await h.db.insert(h.db0.messageThreadParticipants).values([{ threadId, userId: h.parent }, ...seats.map((s) => ({ threadId, userId: s.userId }))]);

  await h.db.execute(sql.raw(backfillStatement()));

  for (const s of seats) {
    const seat = await h.seatOf(threadId, s.userId);
    assert.ok(seat.accessEndedAt, `${s.label}: the expired district seat is frozen`);
    assert.equal(seat.accessEndedReason, "access_expired", `${s.label}: expired, not revoked (got ${seat.accessEndedReason})`);
    assert.equal(seat.visibilityCutoffAt?.getTime(), expiresAt.getTime(), `${s.label}: the ledger's expiry is the cutoff, not NULL (withheld)`);
  }
  await h.done();
});
