/**
 * C02 — private messaging access STOPS when authority ends, on the mounted
 * routes against a real database.
 *
 * The pre-fix service checked ACCEPTED status without expiry or action, let
 * a member whose relationship rows had vanished keep sending, returned every
 * later message to a revoked member, previewed the newest body in their list
 * and fanned every later payload into their open stream. Here the policy is
 * the canonical relationship/action trace (`lib/messaging-authority.ts`) and
 * an ended seat is frozen behind an IMMUTABLE visibility cutoff derived from
 * the ledger's own end timestamp.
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A family tenant with a learner, its primary parent, a co-parent, a
 * parent-invited teacher (legacy link), a therapist and a caregiver — every
 * relationship kind the policy resolves — plus a stranger in the tenant.
 */
async function seed() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerMessageRoutes } = await import("../src/routes/messages.js");
  const db0 = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");
  const { eq } = await import("drizzle-orm");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerMessageRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID();
  const ids = {
    parent: randomUUID(),
    coParent: randomUUID(),
    teacher: randomUUID(),
    therapist: randomUUID(),
    caregiver: randomUUID(),
    stranger: randomUUID(),
    learnerUser: randomUUID(),
  };
  const learnerId = randomUUID();
  await db.insert(db0.tenants).values({ id: tenantId, name: "T", slug: `t-${tenantId.slice(0, 8)}` });
  await db.insert(db0.users).values([
    { id: ids.parent, tenantId, email: `p-${ids.parent.slice(0, 8)}@t.test`, name: "Pat Parent", role: "PARENT" },
    { id: ids.coParent, tenantId, email: `cp-${ids.coParent.slice(0, 8)}@t.test`, name: "Sam Parent", role: "PARENT" },
    { id: ids.teacher, tenantId, email: `t-${ids.teacher.slice(0, 8)}@t.test`, name: "Ms. Rivera", role: "TEACHER" },
    { id: ids.therapist, tenantId, email: `th-${ids.therapist.slice(0, 8)}@t.test`, name: "Dr. Okafor", role: "THERAPIST" },
    { id: ids.caregiver, tenantId, email: `cg-${ids.caregiver.slice(0, 8)}@t.test`, name: "Cam Giver", role: "CAREGIVER" },
    { id: ids.stranger, tenantId, email: `s-${ids.stranger.slice(0, 8)}@t.test`, name: "Mr. Lane", role: "TEACHER" },
    { id: ids.learnerUser, tenantId, email: null, name: "Kid", role: "LEARNER" },
  ]);
  await db.insert(db0.learners).values({ id: learnerId, tenantId, userId: ids.learnerUser, name: "Kid", parentId: ids.parent });
  await db.insert(db0.learnerParents).values([
    { tenantId, learnerId, userId: ids.parent, parentEmail: "p@t.test", isPrimary: true, source: "primary_parent", status: "ACCEPTED" },
    { tenantId, learnerId, userId: ids.coParent, parentEmail: "cp@t.test", isPrimary: false, source: "family_invitation", status: "ACCEPTED" },
  ] as any);
  await db.insert(db0.learnerTeachers).values({
    tenantId, learnerId, teacherEmail: "t@t.test", teacherUserId: ids.teacher, invitedBy: ids.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
    // An accepted invite keeps its invite TTL: this must NOT read as expiry.
    expiresAt: new Date(Date.now() - 24 * 3600 * 1000),
  } as any);
  await db.insert(db0.learnerTherapists).values({
    tenantId, learnerId, therapistEmail: "th@t.test", therapistUserId: ids.therapist, invitedBy: ids.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  await db.insert(db0.learnerCaregivers).values({
    tenantId, learnerId, caregiverEmail: "cg@t.test", caregiverUserId: ids.caregiver, invitedBy: ids.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const tokens = {
    parent: await tokenFor({ sub: ids.parent, role: "PARENT", tenantId }),
    coParent: await tokenFor({ sub: ids.coParent, role: "PARENT", tenantId }),
    teacher: await tokenFor({ sub: ids.teacher, role: "TEACHER", tenantId }),
    therapist: await tokenFor({ sub: ids.therapist, role: "THERAPIST", tenantId }),
    caregiver: await tokenFor({ sub: ids.caregiver, role: "CAREGIVER", tenantId }),
    stranger: await tokenFor({ sub: ids.stranger, role: "TEACHER", tenantId }),
  };

  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const create = (token: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/comms/threads", headers: auth(token), payload });
  const send = (threadId: string, token: string, body: string, extra: Record<string, unknown> = {}) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token), payload: { body, ...extra } });
  const read = (threadId: string, token: string) =>
    app.inject({ method: "GET", url: `/api/comms/threads/${threadId}/messages`, headers: auth(token) });
  const list = (token: string, learner?: string) =>
    app.inject({ method: "GET", url: learner ? `/api/comms/threads?learnerId=${learner}` : "/api/comms/threads", headers: auth(token) });
  const markRead = (threadId: string, token: string) =>
    app.inject({ method: "POST", url: `/api/comms/threads/${threadId}/read`, headers: auth(token) });

  /** What a revoke / expiry job writes on the teacher's legacy row. */
  const setTeacher = async (patch: Record<string, unknown>) => {
    await db.update(db0.learnerTeachers).set(patch as any).where(eq(db0.learnerTeachers.teacherUserId, ids.teacher));
  };
  const seatOf = async (threadId: string, userId: string) => {
    const { and } = await import("drizzle-orm");
    const [s] = await db
      .select()
      .from(db0.messageThreadParticipants)
      .where(and(eq(db0.messageThreadParticipants.threadId, threadId), eq(db0.messageThreadParticipants.userId, userId)));
    return s;
  };

  /** A thread the parent opens with the teacher, with one opening message. */
  const openThread = async (recipients: string[], token = tokens.parent, body = "Hello from home") => {
    const created = await create(token, { subject: "Reading plan", participantUserIds: recipients, learnerId, body });
    assert.equal(created.statusCode, 201, created.body);
    return created.json().thread.id as string;
  };

  return {
    app, db, db0, teardown, tenantId, learnerId, ids, tokens,
    create, send, read, list, markRead, setTeacher, seatOf, openThread, randomUUID,
    done: async () => {
      await teardown();
      await app.close();
    },
  };
}

type H = Awaited<ReturnType<typeof seed>>;

const ended = (state: string, reason: string) => ({ state, reason });

// ─── cutoff-bound history ─────────────────────────────────────────────────

test("after a revocation the former member gets NO later body, preview, unread count or activity — by list, detail or read-marker", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  await h.send(threadId, h.tokens.teacher, "Thanks, will do");
  await sleep(20);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  await sleep(20);
  // Two messages land AFTER the revocation.
  assert.equal((await h.send(threadId, h.tokens.parent, "Private: after the change")).statusCode, 201);
  assert.equal((await h.send(threadId, h.tokens.parent, "Even more private")).statusCode, 201);

  // Detail: exactly the pre-cutoff history, with the access object.
  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.statusCode, 200);
  const j = detail.json();
  assert.deepEqual(j.messages.map((m: any) => m.body), ["Hello from home", "Thanks, will do"]);
  assert.equal(j.access.state, "ended");
  assert.equal(j.access.reason, "access_revoked");
  assert.equal(j.access.historyWithheld, false);
  assert.equal(new Date(j.access.visibleThrough).getTime(), revokedAt.getTime(), "the cutoff is the ledger's revokedAt");
  assert.equal(detail.body.includes("Private"), false, "no later body anywhere in the payload");

  // List: preview, unread and lastMessageAt are bounded by the same cutoff.
  const listed = await h.list(h.tokens.teacher);
  const row = (listed.json().threads as any[]).find((t) => t.id === threadId);
  assert.ok(row);
  assert.equal(row.lastMessage.body, "Thanks, will do");
  assert.equal(row.unread, 0, "nothing unread that the teacher may not see");
  assert.ok(new Date(row.lastMessageAt).getTime() <= revokedAt.getTime(), "no post-cutoff activity signal");
  assert.equal(row.access.state, "ended");
  assert.equal(listed.body.includes("Private"), false);

  // Read marker: never advances past the cutoff.
  const marked = await h.markRead(threadId, h.tokens.teacher);
  assert.equal(marked.statusCode, 200);
  assert.equal(marked.json().access.state, "ended");
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.ok(seat.lastReadAt.getTime() <= revokedAt.getTime());
  assert.equal(seat.visibilityCutoffAt.getTime(), revokedAt.getTime());
  assert.equal(seat.accessEndedReason, "access_revoked");

  // The parent still sees everything, and sees the teacher's seat as ended.
  const parentView = await h.read(threadId, h.tokens.parent);
  assert.equal(parentView.json().messages.length, 4);
  assert.equal(parentView.json().access.state, "current");
  const teacherSeat = parentView.json().participants.find((p: any) => p.id === h.ids.teacher);
  assert.equal(teacherSeat.accessState, "ended");
  assert.equal(teacherSeat.accessEndedReason, "access_revoked");
  await h.done();
});

test("a status flip with no trustworthy end timestamp WITHHOLDS the history rather than guessing a cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  await h.setTeacher({ status: "REVOKED", revokedAt: null });
  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(detail.json().messages, []);
  assert.equal(detail.json().access.historyWithheld, true);
  assert.equal(detail.json().access.visibleThrough, null);
  assert.equal(detail.json().access.reason, "access_revoked");
  const row = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(row.lastMessage, null);
  assert.equal(row.unread, 0);
  assert.equal(row.access.historyWithheld, true);
  const refused = await h.send(threadId, h.tokens.teacher, "x");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  await h.done();
});

test("a member whose relationship rows are GONE is refused as access_absent — fail closed, not permission to send", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq } = await import("drizzle-orm");
  const threadId = await h.openThread([h.ids.teacher]);
  await h.db.delete(h.db0.learnerTeachers).where(eq(h.db0.learnerTeachers.teacherUserId, h.ids.teacher));
  const refused = await h.send(threadId, h.tokens.teacher, "still here?");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_absent", "an absence is not dressed up as a revocation");
  assert.deepEqual(ended(refused.json().access.state, refused.json().access.reason), ended("ended", "access_absent"));
  assert.equal(refused.json().access.historyWithheld, true);
  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(detail.json().messages, []);
  // The teacher cannot open a new thread about the learner either.
  const created = await h.create(h.tokens.teacher, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403);
  assert.equal(created.json().error, "not_authorized_for_learner");
  assert.equal(created.json().reason, "access_absent");
  // Fix round 1 (F2): an absence is a fail-closed decision, not a PROVEN end.
  // Nothing is written to the seat (the service cannot tell a hard delete
  // from rows it may not see, and no ledger timestamp exists to freeze) and
  // the wire says so (`endedAt` null); the verdict is re-evaluated on every
  // request, so restoring the relationship restores the member.
  assert.equal(refused.json().access.endedAt, null, "nothing recorded");
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.accessEndedAt, null, "an absence is never frozen");
  assert.equal(seat.accessEndedReason, null);
  await h.db.insert(h.db0.learnerTeachers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, teacherEmail: "t@t.test", teacherUserId: h.ids.teacher, invitedBy: h.ids.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const restored = await h.send(threadId, h.tokens.teacher, "the row is back");
  assert.equal(restored.statusCode, 201, restored.body);
  assert.equal((await h.read(threadId, h.tokens.teacher)).json().access.state, "current");
  // …whereas a tombstone appearing later freezes the seat with ITS cutoff.
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  const tombstoned = await h.send(threadId, h.tokens.teacher, "x");
  assert.equal(tombstoned.statusCode, 403);
  assert.equal(tombstoned.json().error, "access_revoked");
  assert.equal((await h.seatOf(threadId, h.ids.teacher)).visibilityCutoffAt.getTime(), revokedAt.getTime());
  await h.done();
});

test("a PENDING re-invite beside a live legacy link is transient: refused as access_pending, bounded at the invitation, never frozen — accepted, the member posts again", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  assert.equal((await h.send(threadId, h.tokens.teacher, "before the re-invite")).statusCode, 201);
  await sleep(20);
  // The parent invites the already-linked teacher again through the ledger
  // (family-svc access-grants invite path). Canonical precedence: the
  // PENDING row covers the teacher kind, so the legacy link is not consulted
  // — but an unanswered invitation is not an end.
  const [grant] = await h.db
    .insert(h.db0.learnerAccessGrants)
    .values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.teacher,
      relationship: "parent_invited_teacher", invitationSource: "parent_invited", status: "PENDING",
    } as any)
    .returning();
  await sleep(20);
  assert.equal((await h.send(threadId, h.tokens.parent, "while the invite is open")).statusCode, 201);

  const refused = await h.send(threadId, h.tokens.teacher, "may I?");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_pending");
  assert.deepEqual(ended(refused.json().access.state, refused.json().access.reason), ended("pending", "access_pending"));
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), grant.createdAt.getTime(), "bounded at the invitation");
  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(
    detail.json().messages.map((m: any) => m.body),
    ["Hello from home", "before the re-invite"],
    "nothing created after the invitation is shown while it is open",
  );
  const row = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(row.lastMessage.body, "before the re-invite");
  assert.equal(row.access.state, "pending");
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.accessEndedAt, null, "an open invitation is never recorded as an end");
  // The teacher cannot open a new thread about the learner while it is open.
  const created = await h.create(h.tokens.teacher, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403);
  assert.equal(created.json().reason, "access_pending");

  // Accepted: current again, everything visible, the seat untouched.
  const { eq } = await import("drizzle-orm");
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "ACCEPTED", acceptedAt: new Date() } as any).where(eq(h.db0.learnerAccessGrants.id, grant.id));
  const ok = await h.send(threadId, h.tokens.teacher, "accepted");
  assert.equal(ok.statusCode, 201, ok.body);
  const after = await h.read(threadId, h.tokens.teacher);
  assert.equal(after.json().access.state, "current");
  assert.equal(after.json().messages.length, 4);
  assert.equal((await h.seatOf(threadId, h.ids.teacher)).accessEndedAt, null);
  await h.done();
});

test("a DECLINED / CANCELLED / DRAFT ledger row covers nothing: it neither hides a live legacy link nor a legacy tombstone", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq } = await import("drizzle-orm");
  const threadId = await h.openThread([h.ids.teacher]);
  const [grant] = await h.db
    .insert(h.db0.learnerAccessGrants)
    .values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.teacher,
      relationship: "parent_invited_teacher", invitationSource: "parent_invited", status: "DECLINED",
    } as any)
    .returning();
  for (const status of ["DECLINED", "CANCELLED", "DRAFT"]) {
    await h.db.update(h.db0.learnerAccessGrants).set({ status } as any).where(eq(h.db0.learnerAccessGrants.id, grant.id));
    const res = await h.send(threadId, h.tokens.teacher, `current under ${status}`);
    assert.equal(res.statusCode, 201, `${status}: ${res.body}`);
    assert.equal((await h.seatOf(threadId, h.ids.teacher)).accessEndedAt, null, `${status}: not frozen`);
  }
  // The same rows do not hide a legacy REVOKED row: the end is proved, with
  // the legacy cutoff, not reported as an absence.
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  const refused = await h.send(threadId, h.tokens.teacher, "x");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.equal(seat.visibilityCutoffAt.getTime(), revokedAt.getTime());
  await h.done();
});

test("the recorded end is IMMUTABLE: a later grant does not reopen the frozen seat, and the database refuses to move the cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq } = await import("drizzle-orm");
  const threadId = await h.openThread([h.ids.teacher]);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  assert.equal((await h.send(threadId, h.tokens.teacher, "x")).statusCode, 403);
  const frozen = await h.seatOf(threadId, h.ids.teacher);
  assert.ok(frozen.accessEndedAt);

  // Re-granted through the ledger since: current authority for NEW threads…
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.teacher,
    relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED",
  } as any);
  const fresh = await h.create(h.tokens.teacher, { subject: "New term", participantUserIds: [h.ids.parent], learnerId: h.learnerId, body: "hi" });
  assert.equal(fresh.statusCode, 201, fresh.body);
  // …but the frozen seat stays frozen.
  const again = await h.send(threadId, h.tokens.teacher, "back?");
  assert.equal(again.statusCode, 403);
  assert.equal(again.json().error, "access_revoked");
  assert.equal(new Date(again.json().access.visibleThrough).getTime(), revokedAt.getTime());

  // The trigger refuses any change to the recorded end or cutoff. (drizzle
  // wraps the Postgres error; its message is on `cause`.)
  const pgSays = (re: RegExp) => (err: any) => re.test(String(err?.cause?.message ?? err?.message));
  await assert.rejects(
    h.db
      .update(h.db0.messageThreadParticipants)
      .set({ visibilityCutoffAt: new Date() })
      .where(eq(h.db0.messageThreadParticipants.id, frozen.id)),
    pgSays(/visibility cutoff is immutable/),
  );
  await assert.rejects(
    h.db
      .update(h.db0.messageThreadParticipants)
      .set({ accessEndedAt: null, accessEndedReason: null, visibilityCutoffAt: null })
      .where(eq(h.db0.messageThreadParticipants.id, frozen.id)),
    pgSays(/access end is immutable/),
  );
  // The CHECK refuses a half-written end.
  await assert.rejects(
    h.db.insert(h.db0.messageThreadParticipants).values({ threadId, userId: h.ids.stranger, accessEndedAt: new Date() } as any),
    pgSays(/access_end_ck/),
  );
  const stillFrozen = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(stillFrozen.visibilityCutoffAt.getTime(), revokedAt.getTime());
  await h.done();
});

// ─── the grants ledger: expiry, empty and academic-only seats ─────────────

test("an ACCEPTED grant past its expiresAt is expired authority: cannot create, cannot send, cutoff = expiresAt", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = h;
  const cgId = randomUUID();
  await h.db.insert(h.db0.users).values({ id: cgId, tenantId: h.tenantId, email: `x-${cgId.slice(0, 8)}@t.test`, name: "Ex Caregiver", role: "CAREGIVER" });
  // Setup before the "while live" send took >200 ms on a CI runner (billing-integration, run 36003442248).
  const expiresAt = new Date(Date.now() + 2_000);
  const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: cgId,
    relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", expiresAt,
  } as any).returning();
  await h.db.insert(h.db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: "caregiver.message.teacher", grantedBy: h.ids.parent } as any);
  const cgToken = await tokenFor({ sub: cgId, role: "CAREGIVER", tenantId: h.tenantId });
  // While live: a thread with the parent opens.
  const threadId = await h.openThread([cgId]);
  assert.equal((await h.send(threadId, cgToken, "on it")).statusCode, 201);
  await sleep(Math.max(0, expiresAt.getTime() - Date.now()) + 100); // the grant runs out
  const refused = await h.send(threadId, cgToken, "late");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_expired");
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), expiresAt.getTime());
  const created = await h.create(cgToken, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403);
  assert.equal(created.json().reason, "access_expired");
  // …and the parent cannot add them as a recipient either.
  const asRecipient = await h.create(h.tokens.parent, { subject: "x", participantUserIds: [cgId], learnerId: h.learnerId });
  assert.equal(asRecipient.statusCode, 403);
  assert.equal(asRecipient.json().error, "recipient_not_on_care_team");
  await h.done();
});

test("an ACCEPTED grant with an EMPTY permission set cannot create, send or be a recipient", { skip: SKIP }, async () => {
  const h = await seed();
  const cgId = h.randomUUID();
  await h.db.insert(h.db0.users).values({ id: cgId, tenantId: h.tenantId, email: `e-${cgId.slice(0, 8)}@t.test`, name: "Empty Grant", role: "CAREGIVER" });
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: cgId,
    relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED",
  } as any);
  const cgToken = await tokenFor({ sub: cgId, role: "CAREGIVER", tenantId: h.tenantId });
  const created = await h.create(cgToken, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403);
  assert.equal(created.json().error, "messaging_not_permitted");
  const asRecipient = await h.create(h.tokens.parent, { subject: "x", participantUserIds: [cgId], learnerId: h.learnerId });
  assert.equal(asRecipient.statusCode, 403);
  assert.equal(asRecipient.json().error, "recipient_messaging_not_permitted");
  await h.done();
});

test("an academic-only caregiver seat may message the teacher but not the therapist; a view-only seat messages nobody", { skip: SKIP }, async () => {
  const h = await seed();
  const { permissionsForPreset } = await import("@aivo/security");
  const mk = async (preset: "caregiver.academic_only" | "caregiver.view_only") => {
    const id = h.randomUUID();
    await h.db.insert(h.db0.users).values({ id, tenantId: h.tenantId, email: `a-${id.slice(0, 8)}@t.test`, name: preset, role: "CAREGIVER" });
    const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: id,
      relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED", preset,
    } as any).returning();
    for (const key of permissionsForPreset(preset)) {
      await h.db.insert(h.db0.accessGrantPermissions).values({ grantId: grant.id, permissionKey: key, grantedBy: h.ids.parent } as any);
    }
    return { id, token: await tokenFor({ sub: id, role: "CAREGIVER", tenantId: h.tenantId }) };
  };
  const academic = await mk("caregiver.academic_only");
  const viewOnly = await mk("caregiver.view_only");

  const withTeacher = await h.create(academic.token, { subject: "hw", participantUserIds: [h.ids.teacher], learnerId: h.learnerId, body: "hi" });
  assert.equal(withTeacher.statusCode, 201, withTeacher.body);
  const withTherapist = await h.create(academic.token, { subject: "otp", participantUserIds: [h.ids.therapist], learnerId: h.learnerId });
  assert.equal(withTherapist.statusCode, 403);
  assert.equal(withTherapist.json().error, "messaging_not_permitted");
  // The therapist may not open one with them either: THEIR seat lacks the action.
  const therapistOpens = await h.create(h.tokens.therapist, { subject: "otp", participantUserIds: [academic.id], learnerId: h.learnerId });
  assert.equal(therapistOpens.statusCode, 403);
  assert.equal(therapistOpens.json().error, "recipient_messaging_not_permitted");

  const viewOnlyTeacher = await h.create(viewOnly.token, { subject: "hw", participantUserIds: [h.ids.teacher], learnerId: h.learnerId });
  assert.equal(viewOnlyTeacher.statusCode, 403);
  assert.equal(viewOnlyTeacher.json().error, "messaging_not_permitted");
  await h.done();
});

test("tombstone precedence: a REVOKED ledger grant is not resurrected by a stale ACCEPTED legacy link of the same kind", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  // The district ledger revoked the teacher; the parent-era legacy row is
  // still ACCEPTED but its kind (district_teacher, source=district) is covered.
  await h.setTeacher({ source: "district" });
  const revokedAt = new Date();
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.teacher,
    relationship: "district_teacher", invitationSource: "district", status: "REVOKED", revokedAt,
  } as any);
  const refused = await h.send(threadId, h.tokens.teacher, "still a teacher?");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime());
  await h.done();
});

test("a SUSPENDED relationship pauses without freezing: no sends, nothing after the pause, everything back on restore", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  const suspendedAt = new Date();
  await h.setTeacher({ status: "SUSPENDED", suspendedAt });
  await sleep(20);
  assert.equal((await h.send(threadId, h.tokens.parent, "while paused")).statusCode, 201);
  const refused = await h.send(threadId, h.tokens.teacher, "x");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_suspended");
  assert.equal(refused.json().access.state, "suspended");
  const paused = await h.read(threadId, h.tokens.teacher);
  assert.deepEqual(paused.json().messages.map((m: any) => m.body), ["Hello from home"]);
  assert.equal((await h.seatOf(threadId, h.ids.teacher)).accessEndedAt, null, "a pause is not recorded as an end");
  await h.setTeacher({ status: "ACCEPTED", suspendedAt: null });
  const restored = await h.read(threadId, h.tokens.teacher);
  assert.equal(restored.json().access.state, "current");
  assert.equal(restored.json().messages.length, 2);
  assert.equal((await h.send(threadId, h.tokens.teacher, "back")).statusCode, 201);
  await h.done();
});

// ─── valid care-team cases keep working ───────────────────────────────────

test("co-parent, teacher, parent-invited therapist and district-caseload therapist all create and send", { skip: SKIP }, async () => {
  const h = await seed();
  // Co-parent (learner_parents ACCEPTED, not the primary).
  const byCoParent = await h.create(h.tokens.coParent, { subject: "pickup", participantUserIds: [h.ids.teacher], learnerId: h.learnerId, body: "hi" });
  assert.equal(byCoParent.statusCode, 201, byCoParent.body);
  assert.equal((await h.send(byCoParent.json().thread.id, h.tokens.teacher, "noted")).statusCode, 201);
  // Parent-invited therapist: catalogue default carries therapist.message.parent.
  const byTherapist = await h.create(h.tokens.therapist, { subject: "goals", participantUserIds: [h.ids.parent], learnerId: h.learnerId, body: "hi" });
  assert.equal(byTherapist.statusCode, 201, byTherapist.body);
  // …but not therapist.message.staff by default, so not with the teacher.
  const therapistToTeacher = await h.create(h.tokens.therapist, { subject: "goals", participantUserIds: [h.ids.teacher], learnerId: h.learnerId });
  assert.equal(therapistToTeacher.statusCode, 403);
  assert.equal(therapistToTeacher.json().error, "messaging_not_permitted");
  // District caseload therapist (no grant row): district defaults include both.
  const dtId = h.randomUUID();
  await h.db.insert(h.db0.users).values({ id: dtId, tenantId: h.tenantId, email: `dt-${dtId.slice(0, 8)}@t.test`, name: "District SLP", role: "THERAPIST" });
  await h.db.insert(h.db0.caseloadAssignments).values({
    tenantId: h.tenantId, therapistUserId: dtId, learnerId: h.learnerId, organizationId: h.randomUUID(), assignedBy: h.ids.parent, status: "active",
  } as any);
  const dtToken = await tokenFor({ sub: dtId, role: "THERAPIST", tenantId: h.tenantId });
  const byDistrict = await h.create(dtToken, { subject: "IEP", participantUserIds: [h.ids.parent, h.ids.teacher], learnerId: h.learnerId, body: "hi" });
  assert.equal(byDistrict.statusCode, 201, byDistrict.body);
  // The learner themself is on the allowed set too.
  const learnerToken = await tokenFor({ sub: h.ids.learnerUser, role: "LEARNER", tenantId: h.tenantId });
  const toLearner = await h.create(h.tokens.parent, { subject: "note", participantUserIds: [h.ids.learnerUser], learnerId: h.learnerId, body: "hi" });
  assert.equal(toLearner.statusCode, 201, toLearner.body);
  assert.equal((await h.send(toLearner.json().thread.id, learnerToken, "ok")).statusCode, 201);
  // A stranger in the tenant is still nobody.
  const stranger = await h.create(h.tokens.stranger, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(stranger.statusCode, 403);
  await h.done();
});

test("a caregiver from ANOTHER tenant with an ACCEPTED link is a legitimate cross-tenant member: creation, detail and send work", { skip: SKIP }, async () => {
  const h = await seed();
  const otherTenant = h.randomUUID();
  const cgId = h.randomUUID();
  await h.db.insert(h.db0.tenants).values({ id: otherTenant, name: "Agency", slug: `a-${otherTenant.slice(0, 8)}` });
  await h.db.insert(h.db0.users).values({ id: cgId, tenantId: otherTenant, email: `ag-${cgId.slice(0, 8)}@a.test`, name: "Agency Aide", role: "CAREGIVER" });
  await h.db.insert(h.db0.learnerCaregivers).values({
    tenantId: h.tenantId, learnerId: h.learnerId, caregiverEmail: "ag@a.test", caregiverUserId: cgId, invitedBy: h.ids.parent,
    status: "ACCEPTED", acceptedAt: new Date(),
  } as any);
  const cgToken = await tokenFor({ sub: cgId, role: "CAREGIVER", tenantId: otherTenant });
  const threadId = await h.openThread([cgId]);
  const detail = await h.read(threadId, cgToken);
  assert.equal(detail.statusCode, 200, detail.body);
  assert.equal(detail.json().access.state, "current");
  // Named inside the thread's tenant only: the aide's user row is elsewhere.
  const me = detail.json().participants.find((p: any) => p.id === cgId);
  assert.equal(me.displayName, null);
  assert.equal(me.self, true);
  assert.equal((await h.send(threadId, cgToken, "arrived")).statusCode, 201);
  // Same tenant is never a relationship: a same-tenant stranger stays out.
  assert.equal((await h.read(threadId, h.tokens.stranger)).statusCode, 403);
  await h.done();
});

test("a learner-less household thread is untouched by the learner policy", { skip: SKIP }, async () => {
  const h = await seed();
  const created = await h.create(h.tokens.parent, { subject: "Front office", participantUserIds: [h.ids.stranger], body: "Open Friday?" });
  assert.equal(created.statusCode, 201, created.body);
  const id = created.json().thread.id;
  const reply = await h.send(id, h.tokens.stranger, "Until 3pm.");
  assert.equal(reply.statusCode, 201);
  const detail = await h.read(id, h.tokens.stranger);
  assert.equal(detail.json().access.state, "current");
  assert.equal(detail.json().messages.length, 2);
  await h.done();
});

// ─── races ────────────────────────────────────────────────────────────────

test("send/revocation/delivery boundary: a message created after the ledger's revokedAt is never shown to the revoked member, whoever observes the end first", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  await sleep(20);
  // The parent's send and the teacher's poll race. Whichever runs first, the
  // teacher's seat freezes at revokedAt (the ledger's fact, not the observer's
  // clock) and the parent's message — created after it — is never visible.
  const [sent, polled] = await Promise.all([
    h.send(threadId, h.tokens.parent, "after revocation"),
    h.read(threadId, h.tokens.teacher),
  ]);
  assert.equal(sent.statusCode, 201, sent.body);
  assert.equal(polled.statusCode, 200);
  assert.equal(polled.body.includes("after revocation"), false);
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.visibilityCutoffAt.getTime(), revokedAt.getTime());
  const later = await h.read(threadId, h.tokens.teacher);
  assert.deepEqual(later.json().messages.map((m: any) => m.body), ["Hello from home"]);
  const listed = (await h.list(h.tokens.teacher)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(listed.lastMessage.body, "Hello from home");
  // The teacher never read the opening message, so ONE is unread — the
  // post-revocation message is not counted (it would be 2 unbounded).
  assert.equal(listed.unread, 1);
  await h.done();
});

test("concurrent observers of one revocation record ONE end — the first writer wins and both read the same cutoff", { skip: SKIP }, async () => {
  const h = await seed();
  const threadId = await h.openThread([h.ids.teacher]);
  const revokedAt = new Date();
  await h.setTeacher({ status: "REVOKED", revokedAt });
  const results = await Promise.all([
    h.read(threadId, h.tokens.teacher),
    h.list(h.tokens.teacher),
    h.send(threadId, h.tokens.teacher, "x"),
    h.read(threadId, h.tokens.parent),
    h.markRead(threadId, h.tokens.teacher),
  ]);
  for (const r of results) assert.ok(r.statusCode < 500, r.body);
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.visibilityCutoffAt.getTime(), revokedAt.getTime());
  assert.equal(seat.accessEndedReason, "access_revoked");
  const cutoffs = new Set(
    results
      .map((r) => r.json())
      .map((j) => j.access?.visibleThrough ?? j.threads?.find((t: any) => t.id === threadId)?.access?.visibleThrough)
      .filter(Boolean),
  );
  assert.deepEqual([...cutoffs], [revokedAt.toISOString()]);
  await h.done();
});

// ─── the guardian two-store rule (fix round 2, F1) ────────────────────────

/**
 * family-svc `resolveGuardianSeat`: the ledger's guardian grants and the
 * `learner_parents` seats must AGREE — an ended or suspended row in EITHER
 * store fails the read closed even when the other store still shows an
 * accepted row. The product's co-parent flows produce exactly that shape:
 * the guardian-and-pin-help invite creates the ledger invitation ALONGSIDE a
 * learner_parents seat, and the team page's DELETE /team/members/:id revokes
 * the SEAT alone (REVOKED + revokedAt), never the ledger grant.
 */
test("guardian two-store rule: a REVOKED / EXPIRED / SUSPENDED learner_parents seat vetoes a live guardian ledger grant, a CANCELLED seat does not, and the ledger's tombstone vetoes a live seat", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq, and } = await import("drizzle-orm");
  // The co-parent holds BOTH rows after accepting the invite.
  const [grant] = await h.db
    .insert(h.db0.learnerAccessGrants)
    .values({
      tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.coParent,
      relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(),
    } as any)
    .returning();
  const setSeat = (patch: Record<string, unknown>) =>
    h.db
      .update(h.db0.learnerParents)
      .set(patch as any)
      .where(and(eq(h.db0.learnerParents.learnerId, h.learnerId), eq(h.db0.learnerParents.userId, h.ids.coParent)));
  const setGrant = (patch: Record<string, unknown>) =>
    h.db.update(h.db0.learnerAccessGrants).set(patch as any).where(eq(h.db0.learnerAccessGrants.id, grant.id));

  // Both live: the co-parent messages.
  const threadId = await h.openThread([h.ids.coParent]);
  assert.equal((await h.send(threadId, h.tokens.coParent, "both rows live")).statusCode, 201);

  // A CANCELLED seat is an invitation that never became a relationship —
  // family-svc cancels PENDING seats — so it vetoes nothing.
  await setSeat({ status: "CANCELLED" });
  assert.equal((await h.send(threadId, h.tokens.coParent, "seat cancelled, grant live")).statusCode, 201);
  await setSeat({ status: "ACCEPTED" });

  // A SUSPENDED seat pauses (the grant is still ACCEPTED): no sends, nothing
  // recorded — a pause is not an end.
  const suspendedAt = new Date();
  await setSeat({ status: "SUSPENDED", suspendedAt });
  const paused = await h.send(threadId, h.tokens.coParent, "x");
  assert.equal(paused.statusCode, 403);
  assert.equal(paused.json().error, "access_suspended");
  assert.equal((await h.seatOf(threadId, h.ids.coParent)).accessEndedAt, null);
  await setSeat({ status: "ACCEPTED", suspendedAt: null });
  assert.equal((await h.send(threadId, h.tokens.coParent, "restored")).statusCode, 201);
  await sleep(20);

  // What the team page writes for a removed co-parent: the seat REVOKED with
  // revokedAt; the ledger grant untouched. Authority ends at the seat's
  // revokedAt, the seat freezes, later messages are hidden, no new thread.
  const revokedAt = new Date();
  await setSeat({ status: "REVOKED", revokedAt });
  await sleep(20);
  assert.equal((await h.send(threadId, h.tokens.parent, "private — after the removal")).statusCode, 201);
  const refused = await h.send(threadId, h.tokens.coParent, "still here?");
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), revokedAt.getTime(), "the cutoff is the seat's revokedAt");
  const detail = await h.read(threadId, h.tokens.coParent);
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "both rows live", "seat cancelled, grant live", "restored"]);
  assert.equal(detail.body.includes("private"), false);
  const listed = (await h.list(h.tokens.coParent)).json().threads.find((t: any) => t.id === threadId);
  assert.equal(listed.lastMessage.body, "restored");
  assert.equal(listed.access.state, "ended");
  const created = await h.create(h.tokens.coParent, { subject: "x", participantUserIds: [h.ids.parent], learnerId: h.learnerId });
  assert.equal(created.statusCode, 403, "a removed co-parent cannot open a new thread about the learner");
  assert.equal(created.json().reason, "access_revoked");
  const seat = await h.seatOf(threadId, h.ids.coParent);
  assert.equal(seat.accessEndedReason, "access_revoked");
  assert.equal(seat.visibilityCutoffAt.getTime(), revokedAt.getTime());
  // …and the parent cannot add them as a recipient either.
  const asRecipient = await h.create(h.tokens.parent, { subject: "x", participantUserIds: [h.ids.coParent], learnerId: h.learnerId });
  assert.equal(asRecipient.statusCode, 403);
  assert.equal(asRecipient.json().error, "recipient_not_on_care_team");

  // An EXPIRED seat beside a live grant: expired authority, cutoff = the
  // seat's expires_at (a fresh thread, since the first seat is frozen).
  const expiresAt = new Date(Date.now() - 60_000);
  await setSeat({ status: "ACCEPTED", revokedAt: null });
  const second = await h.openThread([h.ids.coParent]);
  await setSeat({ status: "EXPIRED", expiresAt });
  const expired = await h.send(second, h.tokens.coParent, "x");
  assert.equal(expired.statusCode, 403);
  assert.equal(expired.json().error, "access_expired");
  assert.equal(new Date(expired.json().access.visibleThrough).getTime(), expiresAt.getTime());

  // The other direction: the ledger's guardian tombstone vetoes a live seat.
  await setSeat({ status: "ACCEPTED", expiresAt: null });
  const third = await h.openThread([h.ids.coParent]);
  const grantRevokedAt = new Date();
  await setGrant({ status: "REVOKED", revokedAt: grantRevokedAt });
  const byLedger = await h.send(third, h.tokens.coParent, "x");
  assert.equal(byLedger.statusCode, 403);
  assert.equal(byLedger.json().error, "access_revoked");
  assert.equal(new Date(byLedger.json().access.visibleThrough).getTime(), grantRevokedAt.getTime());
  await h.done();
});

test("guardian two-store rule: the kind ended at the EARLIEST veto in either store — a later seat revocation does not extend a cutoff the ledger's revocation already fixed", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq, and } = await import("drizzle-orm");
  const T1 = new Date(Date.now() - 3600 * 1000);
  const T2 = new Date(Date.now() - 60 * 1000);
  // The ledger revoked the co-parent an hour ago; the seat lived on (the two
  // paths are independent writes) until the team page revoked it a minute
  // ago. Canonical: denied from T1 — every message between T1 and T2 was
  // sent while the co-parent had no authority.
  const threadId = await h.openThread([h.ids.coParent]);
  await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.coParent,
    relationship: "guardian", invitationSource: "parent_invited", status: "REVOKED", revokedAt: T1,
  } as any);
  await h.db
    .update(h.db0.learnerParents)
    .set({ status: "REVOKED", revokedAt: T2 } as any)
    .where(and(eq(h.db0.learnerParents.learnerId, h.learnerId), eq(h.db0.learnerParents.userId, h.ids.coParent)));
  const refused = await h.send(threadId, h.tokens.coParent, "x");
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().error, "access_revoked");
  assert.equal(new Date(refused.json().access.visibleThrough).getTime(), T1.getTime(), "the earliest guardian veto");
  const detail = await h.read(threadId, h.tokens.coParent);
  assert.deepEqual(detail.json().messages, [], "the opening message (sent after T1) is not shown");
  assert.equal(detail.json().access.historyWithheld, false, "bounded, not withheld: the cutoff is proven");
  await h.done();
});

// ─── the cutoff is the LATEST end across kinds (fix round 2, F2) ──────────

test("an older uncovered tombstone of another kind does not become the cutoff of a seat granted later: the cutoff is the latest proven end", { skip: SKIP }, async () => {
  const h = await seed();
  const { eq } = await import("drizzle-orm");
  // Last month the parent-invited link ended (legacy REVOKED at T1).
  const T1 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  await h.setTeacher({ status: "REVOKED", revokedAt: T1 });
  // This term the district assigned the same teacher (ledger district_teacher
  // — a different kind, so the old tombstone stays uncovered beside it).
  const [grant] = await h.db.insert(h.db0.learnerAccessGrants).values({
    tenantId: h.tenantId, learnerId: h.learnerId, grantedBy: h.ids.parent, userId: h.ids.teacher,
    relationship: "district_teacher", invitationSource: "district", status: "ACCEPTED", acceptedAt: new Date(),
  } as any).returning();
  const threadId = await h.openThread([h.ids.teacher]);
  assert.equal((await h.send(threadId, h.tokens.teacher, "reply from the district seat")).statusCode, 201);
  await sleep(20);
  const T4 = new Date();
  await h.db.update(h.db0.learnerAccessGrants).set({ status: "REVOKED", revokedAt: T4 } as any).where(eq(h.db0.learnerAccessGrants.id, grant.id));
  await sleep(20);
  assert.equal((await h.send(threadId, h.tokens.parent, "after the district revoked")).statusCode, 201);

  const detail = await h.read(threadId, h.tokens.teacher);
  assert.equal(detail.json().access.state, "ended");
  assert.equal(detail.json().access.reason, "access_revoked");
  assert.equal(new Date(detail.json().access.visibleThrough).getTime(), T4.getTime(), "the end of the district authority, not the month-old tombstone");
  assert.deepEqual(detail.json().messages.map((m: any) => m.body), ["Hello from home", "reply from the district seat"]);
  assert.equal(detail.json().access.historyWithheld, false);
  const seat = await h.seatOf(threadId, h.ids.teacher);
  assert.equal(seat.visibilityCutoffAt.getTime(), T4.getTime());
  // Any UNTIMED ended outcome still withholds: nothing is guessed.
  const other = await h.openThread([h.ids.therapist]);
  await h.db
    .update(h.db0.learnerTherapists)
    .set({ status: "REVOKED", revokedAt: null } as any)
    .where(eq(h.db0.learnerTherapists.therapistUserId, h.ids.therapist));
  await h.db.insert(h.db0.caseloadAssignments).values({
    tenantId: h.tenantId, therapistUserId: h.ids.therapist, learnerId: h.learnerId, organizationId: h.randomUUID(),
    assignedBy: h.ids.parent, status: "ended", endedAt: new Date(),
  } as any);
  const withheld = await h.read(other, h.tokens.therapist);
  assert.equal(withheld.json().access.historyWithheld, true);
  assert.deepEqual(withheld.json().messages, []);
  await h.done();
});

// ─── a foreign subject is refused, never a 500 (fix round 2, F5) ──────────

test("a JWT sub that is a UUID but not one the tenant context accepts is refused with a typed 403 on creation, and lists nothing", { skip: SKIP }, async () => {
  const h = await seed();
  const nil = "00000000-0000-0000-0000-000000000000";
  const token = await tokenFor({ sub: nil, role: "PARENT", tenantId: h.tenantId });
  const created = await h.create(token, { subject: "x", participantUserIds: [h.ids.teacher], learnerId: h.learnerId, body: "hi" });
  assert.equal(created.statusCode, 403, created.body);
  assert.equal(created.json().error, "not_authorized_for_learner");
  assert.equal(created.json().reason, "access_absent");
  const listed = await h.list(token);
  assert.equal(listed.statusCode, 200);
  assert.deepEqual(listed.json().threads, []);
  // A household thread opened by such a subject is listed without a 500 too.
  const household = await h.create(token, { subject: "office", participantUserIds: [h.ids.stranger], body: "hi" });
  assert.equal(household.statusCode, 201, household.body);
  const again = await h.list(token);
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().threads.length, 1);
  await h.done();
});
