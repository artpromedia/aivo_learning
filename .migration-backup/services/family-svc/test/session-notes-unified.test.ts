/**
 * GL-F06 regression suite: ONE session-note path, and saving a note must
 * actually clear the obligation it satisfies.
 *
 * Four disconnected paths existed with no common completion operation:
 *
 *   1. the web therapist Notes page POSTed a COLLABORATION INSIGHT, with no
 *      sessionId at all;
 *   2. the mobile therapist Notes screen POSTed a CAREGIVER OBSERVATION,
 *      likewise sessionless;
 *   3. the notes-due badge counted `therapy_sessions.notes` being blank;
 *   4. a fourth route wrote to a table of the same name in the web BFF's OWN,
 *      SEPARATE database.
 *
 * So a therapist could save a note successfully and still be told the
 * session's note was outstanding, and a note written on one client was
 * invisible on the other. Both client forms additionally held ONE text
 * buffer, not keyed to the learner, so switching learners carried the typed
 * note across and filed it under the new one.
 *
 * Each of those is a case below. Skipped without DATABASE_URL.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const DAY = 86_400_000;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

interface Harness {
  app: any;
  db: any;
  teardown: () => Promise<void>;
  tenantId: string;
  therapistId: string;
  otherTherapistId: string;
  learnerA: string;
  learnerB: string;
  sessionA1: string;
  sessionA2: string;
  sessionB1: string;
  token: string;
  otherToken: string;
}

/**
 * One therapist with TWO learners, each with a held session — the minimum
 * needed to prove a draft cannot follow the user from one learner to another.
 */
async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { tenants, users, learners, learnerTherapists, therapySessions } = await import("@aivo/db");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();

  const tenantId = randomUUID();
  const therapistId = randomUUID();
  const otherTherapistId = randomUUID();
  const parentId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Notes Tenant", slug: `nt-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: therapistId, tenantId, email: `t-${therapistId.slice(0, 8)}@example.test`, name: "T. One", role: "THERAPIST", timezone: "UTC" },
    { id: otherTherapistId, tenantId, email: `t2-${otherTherapistId.slice(0, 8)}@example.test`, name: "T. Two", role: "THERAPIST", timezone: "UTC" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
  ]);

  const mk = async (name: string) => {
    const learnerId = randomUUID();
    const learnerUserId = randomUUID();
    await db.insert(users).values({ id: learnerUserId, tenantId, email: null, name, role: "LEARNER" });
    await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name, parentId });
    const linkId = randomUUID();
    await db.insert(learnerTherapists).values({
      id: linkId, tenantId, learnerId, therapistUserId: therapistId, invitedBy: parentId,
      therapistEmail: `t-${therapistId.slice(0, 8)}@example.test`,
      specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
    });
    return { learnerId, linkId };
  };
  const a = await mk("A. Learner");
  const b = await mk("B. Learner");

  // The other therapist is on learner A's team too, for the amendment tests.
  await db.insert(learnerTherapists).values({
    id: randomUUID(), tenantId, learnerId: a.learnerId, therapistUserId: otherTherapistId,
    invitedBy: parentId, therapistEmail: `t2-${otherTherapistId.slice(0, 8)}@example.test`,
    specialty: "OT", credentials: "OTR/L", status: "ACCEPTED",
  });

  const mkSession = async (learnerId: string, linkId: string, daysAgo: number) => {
    const id = randomUUID();
    await db.insert(therapySessions).values({
      id, tenantId, learnerId, therapistId: linkId,
      sessionDate: new Date(Date.now() - daysAgo * DAY), duration: "45 min",
    });
    return id;
  };

  return {
    app, db, teardown, tenantId, therapistId, otherTherapistId,
    learnerA: a.learnerId, learnerB: b.learnerId,
    sessionA1: await mkSession(a.learnerId, a.linkId, 2),
    sessionA2: await mkSession(a.learnerId, a.linkId, 1),
    sessionB1: await mkSession(b.learnerId, b.linkId, 2),
    token: await tokenFor({ sub: therapistId, role: "THERAPIST", tenantId }),
    otherToken: await tokenFor({ sub: otherTherapistId, role: "THERAPIST", tenantId }),
  };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

const post = (h: Harness, body: Record<string, unknown>, token?: string) =>
  h.app.inject({
    method: "POST",
    url: "/api/family/therapist/session-notes",
    headers: auth(token ?? h.token),
    payload: body,
  });

const notesDue = async (h: Harness, token?: string) => {
  const res = await h.app.inject({
    method: "GET",
    url: "/api/family/therapist/notes-due-count",
    headers: auth(token ?? h.token),
  });
  return (res.json() as { count: number }).count;
};

// ── the core defect: a filed note must clear the obligation ────────────────

test("filing a note CLEARS that session's notes-due obligation", { skip: SKIP }, async () => {
  const h = await seed();
  // Three held sessions, none with a note.
  assert.equal(await notesDue(h), 3);

  const res = await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "Worked initial /r/.", state: "final" });
  assert.equal(res.statusCode, 201);
  const payload = res.json() as { note: any; clearedNotesDue: boolean };
  assert.equal(payload.note.state, "final");
  assert.equal(payload.note.version, 1);
  // The pre-fix paths wrote a collaboration insight or a caregiver
  // observation and this count never moved.
  assert.equal(payload.clearedNotesDue, true);
  assert.equal(await notesDue(h), 2);
  await h.teardown();
  await h.app.close();
});

test("a DRAFT does NOT clear the obligation — saving is not filing", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "half-written", state: "draft" });
  assert.equal(res.statusCode, 201);
  const payload = res.json() as { note: any; clearedNotesDue: boolean };
  assert.equal(payload.note.state, "draft");
  assert.equal(payload.clearedNotesDue, false);
  assert.equal(await notesDue(h), 3, "a working copy is not a note of record");
  await h.teardown();
  await h.app.close();
});

test("a draft is REPLACED, not logged, and is superseded when filed", { skip: SKIP }, async () => {
  const h = await seed();
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "first pass", state: "draft" });
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "second pass", state: "draft" });

  const own = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/session-notes?sessionId=${h.sessionA1}`,
    headers: auth(h.token),
  });
  const rows = own.json() as any[];
  assert.equal(rows.length, 1, "one draft, updated in place");
  assert.equal(rows[0].body, "second pass");

  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "final text", state: "final" });
  const after = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes?sessionId=${h.sessionA1}`,
      headers: auth(h.token),
    })
  ).json() as any[];
  // The draft is gone: a stale working copy must not be re-filable later.
  assert.equal(after.length, 1);
  assert.equal(after[0].state, "final");
  assert.equal(after[0].body, "final text");
  await h.teardown();
  await h.app.close();
});

// ── the draft-follows-the-wrong-learner defect ─────────────────────────────

test("a note submitted for the WRONG learner is REFUSED, not reassigned", { skip: SKIP }, async () => {
  const h = await seed();
  // This is the shape the pre-fix clients produced: the text was typed while
  // learner A was active, the user switched to B, and the save carried the
  // text with learner B's id.
  const res = await post(h, {
    sessionId: h.sessionA1, // learner A's session
    learnerId: h.learnerB, // but submitted as learner B
    body: "Observations about the other child",
    state: "final",
  });
  assert.equal(res.statusCode, 409);
  const body = res.json() as { error: string; sessionLearnerId: string };
  assert.equal(body.error, "learner_mismatch");
  assert.equal(body.sessionLearnerId, h.learnerA);
  // Nothing was written, and no obligation was cleared.
  assert.equal(await notesDue(h), 3);
  await h.teardown();
  await h.app.close();
});

test("without a learner hint the note still files against the SESSION's learner", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await post(h, { sessionId: h.sessionA1, body: "note", state: "final" });
  assert.equal(res.statusCode, 201);
  assert.equal((res.json() as any).note.learnerId, h.learnerA);
  await h.teardown();
  await h.app.close();
});

// ── one shared history ────────────────────────────────────────────────────

test("a note filed once is visible to BOTH clients' history read", { skip: SKIP }, async () => {
  const h = await seed();
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "shared note", state: "final" });

  // By session (what the Notes page reads).
  const bySession = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes?sessionId=${h.sessionA1}`,
      headers: auth(h.token),
    })
  ).json() as any[];
  // By learner (what the Sessions surface reads).
  const byLearner = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes?learnerId=${h.learnerA}`,
      headers: auth(h.token),
    })
  ).json() as any[];

  assert.equal(bySession.length, 1);
  assert.equal(byLearner.length, 1);
  // The SAME row — one store, not two.
  assert.equal(bySession[0].id, byLearner[0].id);
  assert.equal(bySession[0].body, "shared note");
  await h.teardown();
  await h.app.close();
});

test("another author's DRAFT is private; their filed note is shared", { skip: SKIP }, async () => {
  const h = await seed();
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "my private draft", state: "draft" });
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "their filed note", state: "final" }, h.otherToken);

  const mine = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes?sessionId=${h.sessionA1}`,
      headers: auth(h.token),
    })
  ).json() as any[];
  const theirs = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes?sessionId=${h.sessionA1}`,
      headers: auth(h.otherToken),
    })
  ).json() as any[];

  // I see my own draft plus their filed note.
  assert.equal(mine.length, 2);
  // They see only the filed note — a draft is a working copy, not a record.
  assert.equal(theirs.length, 1);
  assert.equal(theirs[0].body, "their filed note");
  await h.teardown();
  await h.app.close();
});

// ── amendments are append-only ────────────────────────────────────────────

test("filing over an existing note records an AMENDMENT and keeps the original", { skip: SKIP }, async () => {
  const h = await seed();
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "original", state: "final" });
  const second = await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "corrected", state: "final" });
  assert.equal(second.statusCode, 201);
  const note = (second.json() as any).note;
  assert.equal(note.state, "amended");
  assert.equal(note.version, 2);
  assert.ok(note.supersedesId, "the amendment points at what it supersedes");

  const history = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes/${h.sessionA1}/history`,
      headers: auth(h.token),
    })
  ).json() as any[];
  assert.equal(history.length, 2, "the original survives");
  assert.deepEqual(history.map((n) => n.version), [1, 2]);
  assert.equal(history[0].body, "original");
  await h.teardown();
  await h.app.close();
});

test("the mirror the badge reads follows the LATEST amendment", { skip: SKIP }, async () => {
  const h = await seed();
  const { therapySessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "original", state: "final" });
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "corrected", state: "final" });
  const [session] = await h.db
    .select({ notes: therapySessions.notes })
    .from(therapySessions)
    .where(eq(therapySessions.id, h.sessionA1));
  assert.equal(session.notes, "corrected");
  assert.equal(await notesDue(h), 2, "still cleared after the amendment");
  await h.teardown();
  await h.app.close();
});

test("a stale baseVersion is a CONFLICT, not an overwrite", { skip: SKIP }, async () => {
  const h = await seed();
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "v1", state: "final" });
  // Another clinician amends it while this author is still typing.
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "v2 by colleague", state: "final" }, h.otherToken);

  const stale = await post(h, {
    sessionId: h.sessionA1,
    learnerId: h.learnerA,
    body: "my edit, written against v1",
    state: "final",
    baseVersion: 1,
  });
  assert.equal(stale.statusCode, 409);
  const body = stale.json() as { error: string; currentVersion: number; currentBody: string };
  assert.equal(body.error, "version_conflict");
  assert.equal(body.currentVersion, 2);
  // The current text is handed back so the author can reconcile rather than
  // overwrite a colleague's amendment.
  assert.equal(body.currentBody, "v2 by colleague");
  await h.teardown();
  await h.app.close();
});

// ── idempotency, authorization, validation ────────────────────────────────

test("a retried submit is the SAME note, not a duplicate clinical record", { skip: SKIP }, async () => {
  const h = await seed();
  const payload = {
    sessionId: h.sessionA1,
    learnerId: h.learnerA,
    body: "double-tapped",
    state: "final",
    clientRequestId: "req-abc-123",
  };
  const first = await post(h, payload);
  const retry = await post(h, payload);
  assert.equal(first.statusCode, 201);
  // 200, not 201: the note already exists.
  assert.equal(retry.statusCode, 200);
  assert.equal((retry.json() as any).deduped, true);
  assert.equal((retry.json() as any).note.id, (first.json() as any).note.id);

  const history = (
    await h.app.inject({
      method: "GET",
      url: `/api/family/therapist/session-notes/${h.sessionA1}/history`,
      headers: auth(h.token),
    })
  ).json() as any[];
  assert.equal(history.length, 1, "one note, not two");
  await h.teardown();
  await h.app.close();
});

test("a revoked grant stops the write at SUBMIT time", { skip: SKIP }, async () => {
  const h = await seed();
  const { learnerTherapists } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  // The author had access when the draft was typed; it is revoked before the
  // submit lands. The server re-checks, rather than trusting what the client
  // held.
  await h.db
    .update(learnerTherapists)
    .set({ status: "REVOKED" })
    .where(
      and(
        eq(learnerTherapists.learnerId, h.learnerA),
        eq(learnerTherapists.therapistUserId, h.therapistId),
      ),
    );
  const res = await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "after revocation", state: "final" });
  assert.equal(res.statusCode, 403);
  assert.equal((res.json() as any).error, "not_authorized");
  await h.teardown();
  await h.app.close();
});

test("an unknown session is 404, and an empty body is 400", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  const missing = await post(h, { sessionId: randomUUID(), body: "x", state: "final" });
  assert.equal(missing.statusCode, 404);
  const empty = await post(h, { sessionId: h.sessionA1, body: "   ", state: "final" });
  assert.equal(empty.statusCode, 400);
  await h.teardown();
  await h.app.close();
});

test("history is caseload-scoped", { skip: SKIP }, async () => {
  const h = await seed();
  // The other therapist is NOT on learner B's team.
  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/session-notes/${h.sessionB1}/history`,
    headers: auth(h.otherToken),
  });
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});

test("each session's obligation clears independently", { skip: SKIP }, async () => {
  const h = await seed();
  assert.equal(await notesDue(h), 3);
  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "one", state: "final" });
  assert.equal(await notesDue(h), 2);
  await post(h, { sessionId: h.sessionA2, learnerId: h.learnerA, body: "two", state: "final" });
  assert.equal(await notesDue(h), 1);
  await post(h, { sessionId: h.sessionB1, learnerId: h.learnerB, body: "three", state: "final" });
  assert.equal(await notesDue(h), 0);
  await h.teardown();
  await h.app.close();
});

test("the sessions feed reports hasNote once the note is filed", { skip: SKIP }, async () => {
  const h = await seed();
  const before = (
    await h.app.inject({ method: "GET", url: "/api/family/therapist/sessions", headers: auth(h.token) })
  ).json() as any[];
  assert.equal(before.every((s) => s.hasNote === false), true);

  await post(h, { sessionId: h.sessionA1, learnerId: h.learnerA, body: "filed", state: "final" });
  const after = (
    await h.app.inject({ method: "GET", url: "/api/family/therapist/sessions", headers: auth(h.token) })
  ).json() as any[];
  // The same fact the note-taking UI uses to label a session "note due".
  assert.equal(after.find((s) => s.id === h.sessionA1).hasNote, true);
  assert.equal(after.filter((s) => s.hasNote).length, 1);
  await h.teardown();
  await h.app.close();
});
