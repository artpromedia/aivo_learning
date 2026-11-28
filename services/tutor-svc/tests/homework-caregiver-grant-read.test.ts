/**
 * Decision 3 (docs/redesign/backend-decisions-2026-11-02.md, workstream G):
 * the homework READS honour a caregiver's grant: the learner's list
 * (GET /api/tutors/homework/learner/:learnerId), one assignment
 * (GET /api/tutors/homework/:assignmentId), its recognition
 * (GET /api/tutors/homework/:assignmentId/recognition) and a homework
 * session's state (GET /api/tutors/homework/session/:sessionId/state).
 *
 * Real Postgres (skips without DATABASE_URL). The list read decides on the
 * canonical learner read policy (@aivo/db authorizeLearnerRead,
 * CAREGIVER_ASSIGNMENTS_READ) after the unchanged owner / self / admin
 * drilldown paths:
 *   - an accepted canonical grant carrying `caregiver.assignments.view`, an
 *     accepted legacy learner_caregivers link (catalogue defaults) and a live
 *     learner_teachers link read the list (200, real rows);
 *   - a grant carrying none of the policy's keys, and revoked / suspended /
 *     expired grants, get 403 `learner_access_denied` with the policy reason;
 *   - the admin drilldown still needs `x-support-reason` and still writes the
 *     durable TUTOR_SUPPORT_ACCESS_READ row; without a reason it is refused
 *     and never falls through to the policy;
 *   - writes (upload, session start) still refuse the granted caregiver.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let h: any = null;

before(async () => {
  if (SKIP) return;
  const s: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { eq, and } = await import("drizzle-orm");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  await sec.initKeys();
  const { db, teardown } = await s.provisionTestDatabase();
  app = Fastify({ logger: false });
  registerHomeworkRoutes(app, db);
  await app.ready();

  const tenantId = randomUUID(), parentId = randomUUID(), learnerUserId = randomUUID(), learnerId = randomUUID();
  const ids = {
    granted: randomUUID(), meetingsOnly: randomUUID(), revoked: randomUUID(), suspended: randomUUID(),
    expired: randomUUID(), legacy: randomUUID(), stranger: randomUUID(), teacher: randomUUID(), admin: randomUUID(),
  };
  await db.insert(s.tenants).values({ id: tenantId, name: "G homework", slug: `g-hw-${tenantId.slice(0, 8)}` });
  await db.insert(s.users).values([
    { id: parentId, tenantId, name: "Parent", email: `${parentId}@t.test`, role: "PARENT" },
    { id: learnerUserId, tenantId, name: "Kid", role: "LEARNER" },
    { id: ids.teacher, tenantId, name: "Teacher", email: `${ids.teacher}@t.test`, role: "TEACHER" },
    { id: ids.admin, tenantId, name: "Admin", email: `${ids.admin}@t.test`, role: "PLATFORM_ADMIN" },
    ...[ids.granted, ids.meetingsOnly, ids.revoked, ids.suspended, ids.expired, ids.legacy, ids.stranger].map((id) => ({
      id, tenantId, name: "Caregiver", email: `${id}@t.test`, role: "CAREGIVER",
    })),
  ]);
  await db.insert(s.learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
  const grant = async (userId: string, keys: string[], over: Record<string, unknown> = {}) => {
    const [g] = await db.insert(s.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parentId, userId, relationship: "caregiver",
      invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(), ...over,
    }).returning();
    await db.insert(s.accessGrantPermissions).values(keys.map((permissionKey) => ({ grantId: g.id, permissionKey, grantedBy: parentId })));
  };
  await grant(ids.granted, ["caregiver.assignments.view"]);
  await grant(ids.meetingsOnly, ["caregiver.meetings.view"]);
  await grant(ids.revoked, ["caregiver.assignments.view"], { status: "REVOKED", revokedAt: new Date(), revokedBy: parentId });
  await grant(ids.suspended, ["caregiver.assignments.view"], { status: "SUSPENDED", suspendedAt: new Date() });
  await grant(ids.expired, ["caregiver.assignments.view"], { expiresAt: new Date(Date.now() - 60_000) });
  await db.insert(s.learnerCaregivers).values({
    tenantId, learnerId, caregiverUserId: ids.legacy, caregiverEmail: `${ids.legacy}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId,
  });
  await db.insert(s.learnerTeachers).values({
    tenantId, learnerId, teacherUserId: ids.teacher, teacherEmail: `${ids.teacher}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId,
  });
  const [assignment] = await db.insert(s.homeworkAssignments).values({
    learnerId, subject: "MATH", teacherReviewSharedAt: new Date(), status: "READY", homeworkMode: "SUPPORTED", extractedProblems: [{ q: "2+2" }], adaptedProblems: [],
  } as any).returning();

  const [session] = await db.insert(s.homeworkSessions).values({
    homeworkAssignmentId: assignment.id, learnerId, tutorSku: "ADDON_TUTOR_MATH", messages: [{ role: "tutor", content: "Let's start." }],
  } as any).returning();

  const auditRows = async () =>
    (
      await db
        .select()
        .from(s.auditEvents)
        .where(and(eq(s.auditEvents.tenantId, tenantId), eq(s.auditEvents.eventType, "TUTOR_SUPPORT_ACCESS_READ")))
    ).filter((r: any) => r.details?.learnerId === learnerId);
  h = { db, teardown, sec, tenantId, parentId, learnerId, ids, assignmentId: assignment.id, sessionId: session.id, auditRows };
});

after(async () => {
  if (!h) return;
  await app.close();
  await h.teardown();
});

async function list(sub: string, role = "CAREGIVER", headers: Record<string, string> = {}) {
  const token = await h.sec.signJWT({ sub, tenantId: h.tenantId, role, email: `${sub}@t.test` }, "5m");
  const res = await app.inject({
    method: "GET",
    url: `/api/tutors/homework/learner/${h.learnerId}`,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });
  return { status: res.statusCode, body: res.json() };
}

async function getAs(url: string, sub: string, role = "CAREGIVER", headers: Record<string, string> = {}) {
  const token = await h.sec.signJWT({ sub, tenantId: h.tenantId, role, email: `${sub}@t.test` }, "5m");
  const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}`, ...headers } });
  return { status: res.statusCode, body: res.json() };
}
const otherReads = () => [
  `/api/tutors/homework/${h.assignmentId}`,
  `/api/tutors/homework/${h.assignmentId}/recognition`,
  `/api/tutors/homework/session/${h.sessionId}/state`,
];

describe("homework list honours the caregiver's grant (decision 3)", { skip: SKIP }, () => {
  it("the owning parent still reads the list", async () => {
    const res = await list(h.parentId, "PARENT");
    assert.equal(res.status, 200);
    assert.equal(res.body.assignments[0]?.id, h.assignmentId);
  });

  it("a caregiver whose accepted grant carries caregiver.assignments.view reads it", async () => {
    const res = await list(h.ids.granted);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.assignments.length, 1);
    assert.equal(res.body.assignments[0].problemCount, 1);
    if (process.env.G_FIXTURES === "1") console.log(`G_FIXTURE tutor.200 ${JSON.stringify(res.body)}`);
  });

  it("an accepted legacy caregiver link (catalogue defaults) and a live teacher link read it", async () => {
    assert.equal((await list(h.ids.legacy)).status, 200);
    assert.equal((await list(h.ids.teacher, "TEACHER")).status, 200);
  });

  it("a grant without the policy's keys is denied typed, with the policy reason", async () => {
    const res = await list(h.ids.meetingsOnly);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "learner_access_denied");
    assert.equal(res.body.reason, "policy.denied_no_grant");
    if (process.env.G_FIXTURES === "1") console.log(`G_FIXTURE tutor.403 ${JSON.stringify(res.body)}`);
  });

  it("no relationship, and revoked / suspended / expired grants, stay denied", async () => {
    for (const [sub, reason] of [
      [h.ids.stranger, "policy.denied_no_grant"],
      [h.ids.revoked, "policy.denied_status_revoked"],
      [h.ids.suspended, "policy.denied_status_suspended"],
      [h.ids.expired, "policy.denied_status_expired"],
    ] as const) {
      const res = await list(sub);
      assert.equal(res.status, 403, sub);
      assert.equal(res.body.code, "learner_access_denied");
      assert.equal(res.body.reason, reason);
    }
  });

  it("the admin drilldown is unchanged: refused without a reason, audited with one", async () => {
    const before = (await h.auditRows()).length;
    const refused = await list(h.ids.admin, "PLATFORM_ADMIN");
    assert.equal(refused.status, 403, "a bare PLATFORM_ADMIN role never falls through to the policy");
    assert.equal(refused.body.code, "learner_access_denied");
    assert.equal((await h.auditRows()).length, before, "nothing audited for a refused drilldown");
    const admitted = await list(h.ids.admin, "PLATFORM_ADMIN", { "x-support-reason": "ticket #77" });
    assert.equal(admitted.status, 200);
    const rows = await h.auditRows();
    assert.equal(rows.length, before + 1, "one durable TUTOR_SUPPORT_ACCESS_READ row");
    assert.equal((rows.at(-1) as any).details.supportReason, "ticket #77");
  });

  it("one assignment, its recognition and a session's state follow the same decision", async () => {
    // Granted caregiver, legacy caregiver and live teacher link: past the
    // access decision (recognition has no version row here, so it answers its
    // own typed 404 after authorization).
    for (const [sub, role] of [[h.ids.granted, "CAREGIVER"], [h.ids.legacy, "CAREGIVER"], [h.ids.teacher, "TEACHER"], [h.parentId, "PARENT"]]) {
      const detail = await getAs(otherReads()[0], sub, role);
      assert.equal(detail.status, 200, `${role} detail ${JSON.stringify(detail.body)}`);
      assert.equal(detail.body.id, h.assignmentId);
      const recognition = await getAs(otherReads()[1], sub, role);
      assert.ok(recognition.status === 200 || recognition.body.code === "unknown_version", `${role} recognition ${JSON.stringify(recognition.body)}`);
      const state = await getAs(otherReads()[2], sub, role);
      assert.equal(state.status, 200, `${role} state ${JSON.stringify(state.body)}`);
      assert.equal(state.body.sessionId, h.sessionId);
    }
    for (const [sub, reason] of [
      [h.ids.meetingsOnly, "policy.denied_no_grant"],
      [h.ids.stranger, "policy.denied_no_grant"],
      [h.ids.revoked, "policy.denied_status_revoked"],
      [h.ids.suspended, "policy.denied_status_suspended"],
      [h.ids.expired, "policy.denied_status_expired"],
    ] as const) {
      for (const url of otherReads()) {
        const res = await getAs(url, sub);
        assert.equal(res.status, 403, `${url} ${sub}`);
        assert.equal(res.body.code, "learner_access_denied", url);
        assert.equal(res.body.reason, reason, url);
      }
    }
  });

  it("the admin drilldown on the other reads is unchanged: refused without a reason, audited with one", async () => {
    for (const url of otherReads()) {
      const before = (await h.auditRows()).length;
      const refused = await getAs(url, h.ids.admin, "PLATFORM_ADMIN");
      assert.equal(refused.status, 403, url);
      assert.equal((await h.auditRows()).length, before, `${url}: nothing audited for a refused drilldown`);
      const admitted = await getAs(url, h.ids.admin, "PLATFORM_ADMIN", { "x-support-reason": "ticket #78" });
      assert.notEqual(admitted.status, 403, url);
      assert.equal((await h.auditRows()).length, before + 1, `${url}: one durable drilldown row`);
    }
  });

  it("writes stay owner-only: the granted caregiver cannot upload or start a session", async () => {
    const token = await h.sec.signJWT({ sub: h.ids.granted, tenantId: h.tenantId, role: "CAREGIVER" }, "5m");
    const upload = await app.inject({
      method: "POST", url: "/api/tutors/homework/upload", headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: h.learnerId, textInput: "2+2" },
    });
    assert.equal(upload.statusCode, 403, upload.body);
    const start = await app.inject({
      method: "POST", url: "/api/tutors/homework/session/start", headers: { authorization: `Bearer ${token}` },
      payload: { learnerId: h.learnerId, assignmentId: h.assignmentId },
    });
    assert.equal(start.statusCode, 403, start.body);
    const message = await app.inject({
      method: "POST", url: `/api/tutors/homework/session/${h.sessionId}/message`, headers: { authorization: `Bearer ${token}` },
      payload: { message: "hi" },
    });
    assert.equal(message.statusCode, 403, message.body);
    const cancel = await app.inject({
      method: "POST", url: `/api/tutors/homework/${h.assignmentId}/cancel`, headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    assert.equal(cancel.statusCode, 403, cancel.body);
  });
});
