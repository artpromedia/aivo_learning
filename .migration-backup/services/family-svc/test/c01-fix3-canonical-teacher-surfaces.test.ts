/**
 * Audit A01 / slice C01 (fix round 3) — the mounted surfaces the round-3
 * verification refuted, driven with the shared matrix principals
 * (test/helpers/learner-read-matrix.ts):
 *
 *   1. GET  /api/teacher/curriculum-requests (inbox) and
 *      PATCH /api/curriculum-requests/:id — a teacher whose canonical
 *      relationship is REVOKED / EXPIRED / SUSPENDED beside a stale ACCEPTED
 *      learner_teachers row sees no inbox row for the learner and cannot act
 *      on the request (uniform denial with the ended-relationship reason);
 *      the live teacher keeps both.
 *   2. POST /api/teacher/weekly-plans with a LEARNER scope — `authorizeContext`
 *      is the canonical teacher decision (tombstoned relationship → 404 like
 *      any unrelated teacher); the live teacher creates the plan.
 *   3. POST /api/family/iep/:learnerId/contribute and
 *      POST /api/family/collaboration/:learnerId/insight (write side, F8) —
 *      a revoked / expired / zero-permission therapist grant beside a stale
 *      legacy link cannot author an IEP goal or an insight it can no longer
 *      read (uniform denial, nothing written); the live parent-invited
 *      therapist, the district caseload clinician and the live teacher keep
 *      the contribution (pinned product behaviour).
 *   4. Bare denials outside the inventory now carry the policy code:
 *      GET /api/family/teacher/whats-working/:learnerId for a tombstoned
 *      teacher and the session-note list's learner filter.
 *   5. Lookup failure fails CLOSED on the new list surfaces: an app whose db
 *      handle throws answers `403 { error, code: "authorization_unavailable" }`
 *      on /api/teacher/roster, connected-learners, assignable-learners and
 *      learning-contexts — never an empty list.
 *
 * Skipped without DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, assertDenied, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; requestId: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import("../src/routes/collaboration.js");
  const { registerCurriculumRequestRoutes } = await import("../src/routes/curriculum-requests.js");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerWhatsWorkingRoutes } = await import("../src/routes/whats-working.js");
  resetInviteRateLimitsForTest();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerCurriculumRequestRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await registerWeeklyPlanRoutes(app);
  await registerTherapistRoutes(app);
  await registerWhatsWorkingRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, curriculumRequests } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);
  // One open curriculum request addressed to the matrix learner; re-pointed at
  // each teacher principal by the inbox / PATCH assertions below.
  const [req] = await db
    .insert(curriculumRequests)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
      parentId: fx.parentId,
      subject: "math",
      gradeLevel: "4",
      status: "DELIVERED",
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
      statusEvents: [],
    } as any)
    .returning({ id: curriculumRequests.id });
  const app = await mountApp(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, requestId: String(req.id) };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function post(app: any, path: string, token: string, payload: unknown) {
  return app.inject({ method: "POST", url: path, headers: { authorization: `Bearer ${token}` }, payload });
}
async function patch(app: any, path: string, token: string, payload: unknown) {
  return app.inject({ method: "PATCH", url: path, headers: { authorization: `Bearer ${token}` }, payload });
}

/** Point the seeded curriculum request at `userId` (the teacher under test). */
async function assignRequestTo(db: any, requestId: string, userId: string) {
  const { curriculumRequests } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(curriculumRequests)
    .set({ teacherUserId: userId, teacherEmail: null, status: "DELIVERED", updatedAt: new Date() })
    .where(eq(curriculumRequests.id, requestId));
}

async function subOf(token: string): Promise<string> {
  const { verifyJWT } = await import("@aivo/security");
  return String(((await verifyJWT(token)) as any).sub);
}

const teacherClosed = (fx: MatrixFixture): Array<[Principal, string]> => [
  [fx.principals.teacherRevoked, "policy.denied_status_revoked"],
  [fx.principals.teacherExpired, "policy.denied_status_expired"],
  [fx.principals.teacherSuspended, "policy.denied_status_suspended"],
];
const therapistClosed = (fx: MatrixFixture): Array<[Principal, string]> => [
  [fx.principals.therapistRevoked, "policy.denied_status_revoked"],
  [fx.principals.therapistExpired, "policy.denied_status_expired"],
  [fx.principals.therapistZeroGrant, "policy.denied_no_grant"],
];

test("curriculum-request inbox + PATCH: a tombstoned teacher relationship sees nothing and cannot act; the live teacher keeps both", { skip: SKIP }, async () => {
  const { app, db, fx, requestId } = await bootstrap();
  for (const [principal, code] of teacherClosed(fx)) {
    await assignRequestTo(db, requestId, await subOf(principal.token));
    const inbox = await get(app, "/api/teacher/curriculum-requests", principal.token);
    assert.equal(inbox.statusCode, 200, `${principal.label}: ${inbox.body}`);
    assert.deepEqual(inbox.json().requests, [], `${principal.label}: inbox must hide the learner's request (${inbox.body})`);
    assert.ok(!String(inbox.body).includes("Policy Kid"), `${principal.label}: inbox leaks the learner's name`);
    const act = await patch(app, `/api/curriculum-requests/${requestId}`, principal.token, { action: "accept" });
    assertDenied(act, code, `${principal.label} PATCH curriculum request`);
  }
  // Control: the LIVE teacher relationship sees the row (name/grade only) and accepts it.
  const live = fx.principals.teacher;
  await assignRequestTo(db, requestId, await subOf(live.token));
  const inbox = await get(app, "/api/teacher/curriculum-requests", live.token);
  assert.equal(inbox.statusCode, 200, inbox.body);
  const row = inbox.json().requests.find((r: any) => r.id === requestId);
  assert.ok(row, `live teacher sees the request (${inbox.body})`);
  assert.equal(row.learnerName, "Policy Kid (3-5)");
  assert.ok(!("functioningLevel" in row) && !("parentEmail" in row), "minimal disclosure: name/grade only");
  const act = await patch(app, `/api/curriculum-requests/${requestId}`, live.token, { action: "accept" });
  assert.equal(act.statusCode, 200, act.body);
  assert.equal(act.json().request.status, "ACCEPTED");
});

test("weekly-plan LEARNER scope: a tombstoned teacher relationship has no authority (404 like a stranger); the live teacher creates the plan", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const weekOf = new Date().toISOString().slice(0, 10);
  const payload = { contextType: "LEARNER", contextId: fx.learnerId, subject: "math", weekOf, objectives: ["Skip counting by fives"] };
  for (const [principal] of teacherClosed(fx)) {
    const res = await post(app, "/api/teacher/weekly-plans", principal.token, payload);
    assert.equal(res.statusCode, 404, `${principal.label}: ${res.body}`);
    assert.ok(!String(res.body).includes("Policy Kid"), `${principal.label}: denial leaks the learner's name`);
  }
  const live = await post(app, "/api/teacher/weekly-plans", fx.principals.teacher.token, payload);
  assert.equal(live.statusCode, 201, live.body);
  assert.equal(live.json().plan.scopeId, fx.learnerId);
});

test("IEP contribute + insight (write side): an ended / empty relationship writes nothing; live care-team members and the caseload clinician keep contributing", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const { iepGoals, brainInsights } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const goalsBefore = (await db.select().from(iepGoals).where(eq(iepGoals.learnerId, fx.learnerId))).length;
  const insightsBefore = (await db.select().from(brainInsights).where(eq(brainInsights.learnerId, fx.learnerId))).length;

  // [principal, IEP-contribute reason, insight reason]. IEP_GOAL_CONTRIBUTE is
  // a teacher / therapist authority (no caregiver key), so a caregiver's
  // denial there is "no grant" whatever the state of their caregiver grant —
  // the reason follows the ACTION; the insight (caregiver.progress.view is a
  // declared action) names the revoked relationship.
  const closedWriters: Array<[Principal, string, string]> = [
    ...therapistClosed(fx).map(([p, c]) => [p, c, c] as [Principal, string, string]),
    ...teacherClosed(fx).map(([p, c]) => [p, c, c] as [Principal, string, string]),
    [fx.principals.revokedWithLegacy, "policy.denied_no_grant", "policy.denied_status_revoked"],
    [fx.principals.stranger, "policy.denied_no_grant", "policy.denied_no_grant"],
  ];
  for (const [principal, goalCode, insightCode] of closedWriters) {
    const goal = await post(app, `/api/family/iep/${fx.learnerId}/contribute`, principal.token, { goalText: "should not land", domain: "Therapy" });
    assertDenied(goal, goalCode, `${principal.label} IEP contribute`);
    const insight = await post(app, `/api/family/collaboration/${fx.learnerId}/insight`, principal.token, { insightText: "should not land" });
    assertDenied(insight, insightCode, `${principal.label} insight`);
  }
  assert.equal((await db.select().from(iepGoals).where(eq(iepGoals.learnerId, fx.learnerId))).length, goalsBefore, "denied contributions wrote no IEP goal");
  assert.equal((await db.select().from(brainInsights).where(eq(brainInsights.learnerId, fx.learnerId))).length, insightsBefore, "denied contributions wrote no insight");

  // Positives — the pinned product behaviour (iep-cutover / therapist-scope):
  // an accepted parent-invited therapist (catalogue defaults), the district
  // caseload clinician and the live teacher contribute; the author role is
  // attributed from the DECISION.
  const positives: Array<[Principal, string]> = [
    [fx.principals.parentInvitedTherapist, "therapist"],
    [fx.principals.caseloadTherapist, "therapist"],
    [fx.principals.teacher, "teacher"],
    [fx.principals.parent, "parent"],
  ];
  for (const [principal, role] of positives) {
    const goal = await post(app, `/api/family/iep/${fx.learnerId}/contribute`, principal.token, { goalText: `from ${principal.label}`, domain: "Therapy" });
    assert.equal(goal.statusCode, 200, `${principal.label} IEP contribute: ${goal.body}`);
    const insight = await post(app, `/api/family/collaboration/${fx.learnerId}/insight`, principal.token, { insightText: `from ${principal.label}` });
    assert.equal(insight.statusCode, 201, `${principal.label} insight: ${insight.body}`);
    assert.equal(insight.json().authorRole, role, `${principal.label}: author role from the decision`);
  }
});

test("bare denials outside the inventory carry the policy code: whats-working (tombstoned teacher) and the session-note learner filter", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  for (const [principal, code] of teacherClosed(fx)) {
    assertDenied(await get(app, `/api/family/teacher/whats-working/${fx.learnerId}`, principal.token), code, `${principal.label} whats-working`);
  }
  assertDenied(await get(app, `/api/family/teacher/whats-working/${fx.learnerId}`, fx.principals.stranger.token), "policy.denied_no_grant", "stranger whats-working");
  assert.equal((await get(app, `/api/family/teacher/whats-working/${fx.learnerId}`, fx.principals.teacher.token)).statusCode, 200, "live teacher keeps whats-working");
  for (const [principal] of therapistClosed(fx)) {
    assertDenied(await get(app, `/api/family/therapist/session-notes?learnerId=${fx.learnerId}`, principal.token), "no_relationship", `${principal.label} session-notes filter`);
  }
});

test("lookup failure fails CLOSED on the list surfaces: authorization_unavailable, never an empty list", { skip: SKIP }, async () => {
  const { fx } = await bootstrap();
  // A db handle whose every query/transaction fails: the relationship lookup
  // cannot be decided, so the surfaces must refuse rather than serve [] (or
  // the classroom half of a roster) as the whole answer.
  const broken: any = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === "transaction") return async () => { throw new Error("authorization store unreachable"); };
        if (prop === "then") return undefined;
        return () => { throw new Error("authorization store unreachable"); };
      },
    },
  );
  const app = await mountApp(broken);
  try {
    for (const [path, principal] of [
      ["/api/teacher/roster", fx.principals.teacher],
      ["/api/teacher/curriculum/assignable-learners", fx.principals.teacher],
      ["/api/teacher/learning-contexts", fx.principals.teacher],
      ["/api/family/collaboration/connected-learners", fx.principals.fullSupport],
    ] as Array<[string, Principal]>) {
      const res = await get(app, path, principal.token);
      assertDenied(res, "authorization_unavailable", `${principal.label} on ${path} with an unreachable authorization store`);
    }
  } finally {
    await app.close();
  }
});
