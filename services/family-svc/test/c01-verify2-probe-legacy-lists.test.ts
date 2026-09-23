/**
 * C01 verifier probe (round 2) — refutation attempts against "every mounted
 * family-svc endpoint decides canonically" and "functioning level … must not
 * ride along on an ordinary read without the corresponding policy", aimed at
 * the mounted LIST surfaces the round-2 inventory did not cover:
 *
 *   1. GET /api/family/collaboration/connected-learners (routes/collaboration.ts)
 *      unions ACCEPTED legacy teacher/caregiver/therapist links with no
 *      canonical decision and returns each learner's `functioningLevel`.
 *   2. GET /api/teacher/curriculum/assignable-learners (routes/curriculum-
 *      workspace.ts) and GET /api/teacher/learning-contexts (routes/weekly-
 *      plans.ts) list learners on ACCEPTED legacy `learner_teachers` rows.
 *   3. GET /api/family/therapist/session-notes/:sessionId/history answers 404
 *      for an unknown session BEFORE the caseload check, so a principal with
 *      no relationship can tell a real therapy-session id from a fake one.
 *
 * Every assertion uses the shared matrix principals (test/helpers/
 * learner-read-matrix.ts), i.e. exactly the states the audit names: a REVOKED
 * canonical grant beside a stale ACCEPTED legacy link, a time-expired grant,
 * a SUSPENDED grant, a zero-permission grant, a cross-tenant legacy caregiver
 * without clinical scope. The list assertions are soft-collected so one run
 * names every leaking surface.
 *
 * Skipped without DATABASE_URL (repo skip-clean convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, type MatrixFixture, type Principal } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; sessionId: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountProbeApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import("../src/routes/collaboration.js");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  resetInviteRateLimitsForTest();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerCurriculumWorkspaceRoutes(app);
  await registerWeeklyPlanRoutes(app);
  await registerTherapistRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, therapySessions } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);
  const [session] = await db
    .insert(therapySessions)
    .values({
      tenantId: fx.tenantA,
      learnerId: fx.learnerId,
      sessionDate: new Date(Date.now() - 3_600_000),
      notes: "Articulation drill — /r/ in initial position",
    } as any)
    .returning({ id: therapySessions.id });
  const app = await mountProbeApp(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, sessionId: String(session.id) };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

/** Soft-collect list leaks so one run names every surface. */
function listLeaks(res: any, principal: Principal, path: string, learnerId: string, failures: string[]) {
  assert.equal(res.statusCode, 200, `${principal.label} on ${path}: ${res.body}`);
  const body = String(res.body);
  if (body.includes(learnerId)) failures.push(`${principal.label} on ${path}: lists the learner id (${body.slice(0, 200)})`);
  if (body.includes("Policy Kid")) failures.push(`${principal.label} on ${path}: leaks the learner's name`);
  if (body.includes("SUPPORTED")) failures.push(`${principal.label} on ${path}: leaks the functioning level`);
}

test("connected-learners: an ended / empty relationship lists nothing (and never the functioning level)", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const closed: Principal[] = [
    p.revokedWithLegacy,
    p.removedLegacy,
    p.teacherRevoked,
    p.teacherExpired,
    p.teacherSuspended,
    p.therapistRevoked,
    p.therapistExpired,
    p.therapistZeroGrant,
  ];
  const failures: string[] = [];
  for (const principal of closed) {
    const res = await get(app, "/api/family/collaboration/connected-learners", principal.token);
    listLeaks(res, principal, "/api/family/collaboration/connected-learners", fx.learnerId, failures);
  }
  assert.deepEqual(failures, [], `connected-learners still authorizes on legacy-link existence:\n${failures.join("\n")}`);
});

test("connected-learners: a LIVE non-clinical relationship never receives the functioning level", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const failures: string[] = [];
  // These principals legitimately hold the learner (catalogue defaults / teacher
  // relationship) but NONE carries the clinical category, so /detail withholds
  // `functioningLevel` for them — connected-learners must not disclose it.
  for (const principal of [p.crossTenant, p.parentInvitedTherapist, p.teacher]) {
    const res = await get(app, "/api/family/collaboration/connected-learners", principal.token);
    assert.equal(res.statusCode, 200, `${principal.label}: ${res.body}`);
    const row = (res.json() as any[]).find((r) => r.id === fx.learnerId);
    if (row && row.functioningLevel != null) {
      failures.push(`${principal.label}: connected-learners carries functioningLevel=${JSON.stringify(row.functioningLevel)} without the clinical policy`);
    }
  }
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("teacher curriculum / weekly-plan learner lists: an ended teacher relationship lists nothing", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const p = fx.principals;
  const failures: string[] = [];
  for (const principal of [p.teacherRevoked, p.teacherExpired, p.teacherSuspended]) {
    for (const path of ["/api/teacher/curriculum/assignable-learners", "/api/teacher/learning-contexts"]) {
      const res = await get(app, path, principal.token);
      listLeaks(res, principal, path, fx.learnerId, failures);
    }
  }
  // Control: the LIVE teacher relationship keeps both surfaces.
  for (const path of ["/api/teacher/curriculum/assignable-learners", "/api/teacher/learning-contexts"]) {
    const res = await get(app, path, p.teacher.token);
    assert.equal(res.statusCode, 200, `${p.teacher.label} on ${path}: ${res.body}`);
    assert.ok(String(res.body).includes(fx.learnerId), `${p.teacher.label} on ${path}: live teacher keeps the learner`);
  }
  assert.deepEqual(failures, [], `teacher learner lists still authorize on legacy-link existence:\n${failures.join("\n")}`);
});

test("session-note history: a principal off the caseload cannot tell a real session id from a fake one", { skip: SKIP }, async () => {
  const { app, fx, sessionId } = await bootstrap();
  const ghost = "00000000-0000-4000-8000-00000000c002";
  const failures: string[] = [];
  for (const principal of [fx.principals.stranger, fx.principals.therapistRevoked, fx.principals.therapistExpired]) {
    const real = await get(app, `/api/family/therapist/session-notes/${sessionId}/history`, principal.token);
    const fake = await get(app, `/api/family/therapist/session-notes/${ghost}/history`, principal.token);
    assert.notEqual(real.statusCode, 200, `${principal.label}: must not read the note history (${real.body})`);
    if (real.statusCode !== fake.statusCode || real.body !== fake.body) {
      failures.push(`${principal.label}: real session → ${real.statusCode} ${real.body}; unknown session → ${fake.statusCode} ${fake.body}`);
    }
  }
  assert.deepEqual(failures, [], `session-note history reveals session existence:\n${failures.join("\n")}`);
});
