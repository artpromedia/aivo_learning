/**
 * R13 (2026-09-17 recheck): GET /api/family/therapist/session-notes checked
 * the caseload only when a learnerId filter was supplied. A session-only or
 * unfiltered request reached the tenant-wide clinical-note list with no
 * permitted-learner predicate, and no note-read role was asserted — a
 * same-tenant caller could read another clinician's caseload notes.
 *
 * These cases pin the fix:
 *   - session-only reads resolve the session to ITS learner and check the
 *     caller's caseload (the shipped clients' call shape keeps working for
 *     authorized clinicians);
 *   - an unfiltered list returns only the caller's own subjects;
 *   - non-clinical roles are refused;
 *   - conflicting learner/session filters fail closed.
 *
 * Skipped without DATABASE_URL (same as session-notes-unified.test.ts).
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
  tenantBId: string;
  therapistId: string;
  otherTherapistId: string;
  parentId: string;
  parentBId: string;
  learnerA: string;
  learnerB: string;
  sessionA1: string;
  sessionB1: string;
  token: string;
  otherToken: string;
  parentToken: string;
}

/**
 * Therapist One in tenant A serves learners A and B; learner B and its
 * session are in tenant B. Therapist Two serves ONLY A. Therapist One files a note on each —
 * so Therapist Two's reads prove what the predicate lets through.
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
  const tenantBId = randomUUID();
  const therapistId = randomUUID();
  const otherTherapistId = randomUUID();
  const parentId = randomUUID();
  const parentBId = randomUUID();
  await db.insert(tenants).values([
    { id: tenantId, name: "R13 Tenant A", slug: `r13a-${tenantId.slice(0, 8)}` },
    { id: tenantBId, name: "R13 Tenant B", slug: `r13b-${tenantBId.slice(0, 8)}` },
  ]);
  await db.insert(users).values([
    { id: therapistId, tenantId, email: `t-${therapistId.slice(0, 8)}@example.test`, name: "T. One", role: "THERAPIST", timezone: "UTC" },
    { id: otherTherapistId, tenantId, email: `t2-${otherTherapistId.slice(0, 8)}@example.test`, name: "T. Two", role: "THERAPIST", timezone: "UTC" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
    { id: parentBId, tenantId: tenantBId, email: `p2-${parentBId.slice(0, 8)}@example.test`, name: "P. Parent B", role: "PARENT" },
  ]);

  const mk = async (name: string, alsoOther: boolean, learnerTenantId = tenantId, learnerParentId = parentId) => {
    const learnerId = randomUUID();
    const learnerUserId = randomUUID();
    await db.insert(users).values({ id: learnerUserId, tenantId: learnerTenantId, email: null, name, role: "LEARNER" });
    await db.insert(learners).values({ id: learnerId, tenantId: learnerTenantId, userId: learnerUserId, name, parentId: learnerParentId });
    const linkId = randomUUID();
    await db.insert(learnerTherapists).values({
      id: linkId, tenantId: learnerTenantId, learnerId, therapistUserId: therapistId, invitedBy: learnerParentId,
      therapistEmail: `t-${therapistId.slice(0, 8)}@example.test`,
      specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
    });
    if (alsoOther) {
      await db.insert(learnerTherapists).values({
        id: randomUUID(), tenantId: learnerTenantId, learnerId, therapistUserId: otherTherapistId,
        invitedBy: learnerParentId, therapistEmail: `t2-${otherTherapistId.slice(0, 8)}@example.test`,
        specialty: "OT", credentials: "OTR/L", status: "ACCEPTED",
      });
    }
    return { learnerId, linkId, tenantId: learnerTenantId };
  };
  const a = await mk("A. Learner", true);
  const b = await mk("B. Learner", false, tenantBId, parentBId);

  const mkSession = async (learnerId: string, learnerTenantId: string, linkId: string) => {
    const id = randomUUID();
    await db.insert(therapySessions).values({
      id, tenantId: learnerTenantId, learnerId, therapistId: linkId,
      sessionDate: new Date(Date.now() - 2 * DAY), duration: "45 min",
    });
    return id;
  };
  const sessionA1 = await mkSession(a.learnerId, a.tenantId, a.linkId);
  const sessionB1 = await mkSession(b.learnerId, b.tenantId, b.linkId);

  const h: Harness = {
    app, db, teardown, tenantId, tenantBId, therapistId, otherTherapistId, parentId, parentBId,
    learnerA: a.learnerId, learnerB: b.learnerId, sessionA1, sessionB1,
    token: await tokenFor({ sub: therapistId, role: "THERAPIST", tenantId }),
    otherToken: await tokenFor({ sub: otherTherapistId, role: "THERAPIST", tenantId }),
    parentToken: await tokenFor({ sub: parentId, role: "PARENT", tenantId }),
  };

  // Therapist One files a note of record on each learner's session.
  for (const [sessionId, learnerId, body] of [
    [sessionA1, a.learnerId, "note about learner A"],
    [sessionB1, b.learnerId, "note about learner B"],
  ] as const) {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/therapist/session-notes",
      headers: { authorization: `Bearer ${h.token}` },
      payload: { sessionId, learnerId, body, state: "final" },
    });
    assert.equal(res.statusCode, 201);
  }
  return h;
}

const list = (h: Harness, token: string, qs = "") =>
  h.app.inject({
    method: "GET",
    url: `/api/family/therapist/session-notes${qs}`,
    headers: { authorization: `Bearer ${token}` },
  });

test("session-only read by a therapist NOT on that learner's team is refused", { skip: SKIP }, async () => {
  const h = await seed();
  // Therapist Two holds a valid session ID for learner B (off their caseload).
  const res = await list(h, h.otherToken, `?sessionId=${h.sessionB1}`);
  assert.equal(res.statusCode, 403);
  const body = res.json() as Record<string, unknown>;
  // C01: the ONE structured denial every learner read sends — the stable
  // policy reason beside `error`, and nothing about the note or the learner.
  assert.deepEqual(Object.keys(body).sort(), ["code", "error"], "a refusal carries no note data");
  assert.equal(body.code, "no_relationship");
  assert.ok(!res.body.includes("note about learner"), "a refusal carries no note body");
  await h.teardown();
  await h.app.close();
});

test("session-only read by an authorized clinician keeps working", { skip: SKIP }, async () => {
  const h = await seed();
  // The shipped clients' call shape: sessionId only, no learnerId.
  const res = await list(h, h.otherToken, `?sessionId=${h.sessionA1}`);
  assert.equal(res.statusCode, 200);
  const rows = res.json() as any[];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].body, "note about learner A");
  await h.teardown();
  await h.app.close();
});

test("caseload authorization permits a tenant-A therapist to file and read tenant-B notes, but denies off-caseload access", { skip: SKIP }, async () => {
  const h = await seed();
  assert.notEqual(h.tenantId, h.tenantBId);
  const authorized = await list(h, h.token, `?sessionId=${h.sessionB1}`);
  assert.equal(authorized.statusCode, 200);
  const rows = authorized.json() as any[];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].learnerId, h.learnerB);
  assert.equal(rows[0].body, "note about learner B");

  const offCaseload = await list(h, h.otherToken, `?sessionId=${h.sessionB1}`);
  assert.equal(offCaseload.statusCode, 403);
  assert.deepEqual(offCaseload.json(), { error: "Access denied", code: "no_relationship" });
  await h.teardown();
  await h.app.close();
});

test("an UNFILTERED list returns only the caller's own subjects", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await list(h, h.otherToken);
  assert.equal(res.statusCode, 200);
  const rows = res.json() as any[];
  // Therapist Two serves only learner A: learner B's note must not appear.
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => r.learnerId === h.learnerA));
  await h.teardown();
  await h.app.close();
});

test("a caller with an empty caseload gets an empty list, not the tenant's notes", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  const { users } = await import("@aivo/db");
  const strangerId = randomUUID();
  await h.db.insert(users).values({
    id: strangerId, tenantId: h.tenantId,
    email: `t3-${strangerId.slice(0, 8)}@example.test`, name: "T. Three", role: "THERAPIST",
  });
  const strangerToken = await tokenFor({ sub: strangerId, role: "THERAPIST", tenantId: h.tenantId });
  const res = await list(h, strangerToken);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), []);
  await h.teardown();
  await h.app.close();
});

test("a non-clinical role cannot read the therapist note list", { skip: SKIP }, async () => {
  const h = await seed();
  const res = await list(h, h.parentToken, `?sessionId=${h.sessionA1}`);
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});

test("conflicting learner/session filters fail closed", { skip: SKIP }, async () => {
  const h = await seed();
  // Session A1 belongs to learner A; the query claims learner B.
  const res = await list(h, h.token, `?sessionId=${h.sessionA1}&learnerId=${h.learnerB}`);
  assert.equal(res.statusCode, 400);
  assert.equal((res.json() as any).error, "learner_session_mismatch");
  await h.teardown();
  await h.app.close();
});

test("an unknown session lists no notes and reveals nothing", { skip: SKIP }, async () => {
  const h = await seed();
  const { randomUUID } = await import("node:crypto");
  // C01 fix round 4 (F4): for a non-admin an UNKNOWN session id answers the
  // same uniform denial as a real session off the caller's caseload — the
  // `200 []` this test used to pin let a clinician off the caseload tell a
  // real therapy-session id (403) from a fake one (200). No note data, no
  // existence clue, in either direction.
  const unknown = await list(h, h.token, `?sessionId=${randomUUID()}`);
  const offCaseload = await list(h, h.otherToken, `?sessionId=${h.sessionB1}`);
  const unknownForOther = await list(h, h.otherToken, `?sessionId=${randomUUID()}`);
  for (const res of [unknown, offCaseload, unknownForOther]) {
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: "Access denied", code: "no_relationship" });
  }
  assert.equal(offCaseload.body, unknownForOther.body, "real-vs-unknown session ids are indistinguishable");
  // A non-uuid id is closed the same way (never reaches the query).
  const junk = await list(h, h.token, `?sessionId=not-a-session`);
  assert.equal(junk.statusCode, 403);
  assert.deepEqual(junk.json(), { error: "Access denied", code: "no_relationship" });
  await h.teardown();
  await h.app.close();
});

test("a revoked grant stops session-only reads at request time", { skip: SKIP }, async () => {
  const h = await seed();
  const { learnerTherapists } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  await h.db
    .update(learnerTherapists)
    .set({ status: "REVOKED" })
    .where(
      and(
        eq(learnerTherapists.learnerId, h.learnerA),
        eq(learnerTherapists.therapistUserId, h.otherTherapistId),
      ),
    );
  const res = await list(h, h.otherToken, `?sessionId=${h.sessionA1}`);
  assert.equal(res.statusCode, 403);
  await h.teardown();
  await h.app.close();
});
