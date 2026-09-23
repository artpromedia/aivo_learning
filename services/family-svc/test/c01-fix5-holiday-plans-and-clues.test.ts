/**
 * Audit A01 / slice C01 — fix round 5 (this run's fix-3): what the verifier's
 * probe (c01-verify5-probe-role-gates.test.ts, kept as the regression for
 * F1–F3) and the shared matrix (§12 in helpers/learner-read-matrix.ts) do
 * not pin:
 *
 *   1. holiday-plan MUTATION authority is unchanged and explicit — the
 *      parent-owner only; every other reader (co-parent, caregiver grant,
 *      caseload clinician) is read-only and refused on the write;
 *   2. PLATFORM_ADMIN keeps the plain 404 for an unknown learner id (full
 *      authority — the /detail rule) and reads a real learner read-only;
 *   3. an authorization lookup failure on the holiday reads is a structured
 *      403 `authorization_unavailable` — never a 500, never the plan;
 *   4. POST /api/family/task-requests: the create still works for a live
 *      requester + eligible recipient (positive control); an authorized
 *      requester naming an unknown learner and a PLATFORM_ADMIN naming one
 *      get, respectively, the uniform denial and the plain 404 — and a
 *      same-tenant stranger's two bodies are byte-identical (F3).
 *
 * Skipped without DATABASE_URL (repo convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, get, assertDenied, type MatrixFixture } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";
const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture; adminToken: string } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function mountApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  const { registerTaskRequestRoutes } = await import("../src/routes/task-requests.js");
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerHolidayPlanRoutes(app);
  await registerTaskRequestRoutes(app);
  await app.ready();
  return app;
}

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const fx = await seedMatrix(db);
  const adminToken = await signJWT(
    { sub: "00000000-0000-4000-8000-0000000000ad", tenantId: fx.tenantA, role: "PLATFORM_ADMIN", email: "c01-admin@test.local" },
    "10m",
  );
  const app = await mountApp(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx, adminToken };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function subOf(token: string): Promise<string> {
  const { verifyJWT } = await import("@aivo/security");
  return String(((await verifyJWT(token)) as any).sub);
}

function post(app: any, path: string, token: string, payload: unknown) {
  return app.inject({ method: "POST", url: path, headers: { authorization: `Bearer ${token}` }, payload });
}

const GHOST = "00000000-0000-4000-8000-00000000c051";

test("holiday plans: mutation authority stays the parent-owner's — every other reader is read-only and refused on the write", { skip: SKIP }, async () => {
  const { app, db, fx } = await bootstrap();
  const p = fx.principals;
  const base = `/api/family/learners/${fx.learnerId}/holiday-plans/${fx.holidayPlanId}`;
  const { holidayLearningPlans } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const statusOf = async () => {
    const [row] = await db.select({ status: holidayLearningPlans.status }).from(holidayLearningPlans).where(eq(holidayLearningPlans.id, fx.holidayPlanId));
    return String(row.status);
  };
  assert.equal(await statusOf(), "ACTIVE");
  // Readers who are NOT the parent-owner: they read (readOnly: true) but the
  // pause write is refused with the explicit read-only reason, and the row
  // is untouched.
  for (const principal of [p.coParentGrant, p.coParentSeat, p.fullSupport, p.scheduleGrant, p.caseloadTherapist, p.crossTenant, p.self]) {
    const read = await get(app, base, principal.token);
    assert.equal(read.statusCode, 200, `${principal.label}: ${read.body}`);
    assert.equal(read.json().readOnly, true, `${principal.label}: readOnly`);
    const res = await post(app, `${base}/pause`, principal.token, {});
    assert.equal(res.statusCode, 403, `${principal.label} must not pause the plan: ${res.body}`);
    assert.match(res.json().error, /Read-only access/, `${principal.label}: explicit read-only refusal`);
    assert.equal(await statusOf(), "ACTIVE", `${principal.label}: row unchanged`);
  }
  // A principal with NO read is refused on the write with the uniform body
  // (no "read-only" hint that the plan exists).
  for (const principal of [p.stranger, p.expiredGrant, p.teacher]) {
    const res = await post(app, `${base}/pause`, principal.token, {});
    assertDenied(res, /^policy\.denied_[a-z_]+$/, `${principal.label} on pause`);
    assert.equal(await statusOf(), "ACTIVE", `${principal.label}: row unchanged`);
  }
  // The parent-owner holds the write: ACTIVE → PAUSED → ACTIVE.
  const paused = await post(app, `${base}/pause`, p.parent.token, {});
  assert.equal(paused.statusCode, 200, `parent pause: ${paused.body}`);
  assert.equal(await statusOf(), "PAUSED");
  const resumed = await post(app, `${base}/resume`, p.parent.token, {});
  assert.equal(resumed.statusCode, 200, `parent resume: ${resumed.body}`);
  assert.equal(await statusOf(), "ACTIVE");
});

test("holiday plans: PLATFORM_ADMIN reads read-only and keeps the plain 404 for an unknown learner id", { skip: SKIP }, async () => {
  const { app, fx, adminToken } = await bootstrap();
  const real = await get(app, `/api/family/learners/${fx.learnerId}/holiday-plans`, adminToken);
  assert.equal(real.statusCode, 200, real.body);
  assert.equal(real.json().readOnly, true, "platform staff never hold the parent's write");
  assert.equal(real.json().plans.length, 1);
  for (const suffix of ["holiday-plans", `holiday-plans/${fx.holidayPlanId}`, "holiday-plans/eligibility"]) {
    const ghost = await get(app, `/api/family/learners/${GHOST}/${suffix}`, adminToken);
    assert.equal(ghost.statusCode, 404, `${suffix}: ${ghost.body}`);
    assert.deepEqual(ghost.json(), { error: "Learner not found" });
  }
  // …while a non-admin reader gets the uniform body for the same unknown id.
  const parentGhost = await get(app, `/api/family/learners/${GHOST}/holiday-plans`, fx.principals.parent.token);
  assertDenied(parentGhost, "policy.denied_no_grant", "parent on an unknown learner id");
});

test("holiday plans: an authorization lookup failure is a structured 403 authorization_unavailable — never a 500, never the plan", { skip: SKIP }, async () => {
  const { fx } = await bootstrap();
  const { createDb, closeDb } = await import("@aivo/db");
  const broken = createDb("postgres://postgres:postgres@127.0.0.1:1/aivo_c01_does_not_exist");
  const app = await mountApp(broken);
  try {
    for (const principal of [fx.principals.fullSupport, fx.principals.coParentGrant, fx.principals.scheduleGrant]) {
      for (const suffix of ["holiday-plans", `holiday-plans/${fx.holidayPlanId}`, "holiday-plans/eligibility"]) {
        const res = await get(app, `/api/family/learners/${fx.learnerId}/${suffix}`, principal.token);
        assertDenied(res, "authorization_unavailable", `${principal.label} on ${suffix} with the authorization store down`);
      }
    }
  } finally {
    await app.close();
    await closeDb(broken);
  }
});

test("task-request create: positive control works; unknown learner → uniform denial for a non-admin, plain 404 for PLATFORM_ADMIN; stranger bodies identical", { skip: SKIP }, async () => {
  const { app, fx, adminToken } = await bootstrap();
  const p = fx.principals;
  const recipient = await subOf(p.academicGrant.token); // caregiver.progress.view → may receive an observation request
  const body = (learnerId: string) => ({ kind: "observation_requested", learnerId, recipientUserId: recipient, note: "fix-5 probe" });

  // Positive control: the parent-owner asks the academic caregiver for an observation.
  const created = await post(app, "/api/family/task-requests", p.parent.token, body(fx.learnerId));
  assert.equal(created.statusCode, 201, created.body);
  assert.equal(created.json().request.learnerId, fx.learnerId);

  // The parent naming an unknown learner id: the requester decision closes
  // first, with the same uniform body a stranger gets.
  const parentGhost = await post(app, "/api/family/task-requests", p.parent.token, body(GHOST));
  assertDenied(parentGhost, "policy.denied_no_grant", "parent on an unknown learner id");

  // A same-tenant stranger: real and unknown learner ids are byte-identical (F3).
  const strangerReal = await post(app, "/api/family/task-requests", p.stranger.token, body(fx.learnerId));
  const strangerGhost = await post(app, "/api/family/task-requests", p.stranger.token, body(GHOST));
  assertDenied(strangerReal, "policy.denied_no_grant", "stranger on the real learner");
  assert.equal(strangerGhost.statusCode, strangerReal.statusCode);
  assert.equal(strangerGhost.body, strangerReal.body, "the stranger's two bodies must be identical");

  // Ended THERAPIST relationships (the catalogue default carries the
  // requester key) name their reason on the real learner — the caller already
  // knows they HAD a relationship — still never the learner row. Caregivers
  // never raise requests, so an ended caregiver grant is simply "no grant".
  assertDenied(await post(app, "/api/family/task-requests", p.therapistExpired.token, body(fx.learnerId)), "policy.denied_status_expired", "expired therapist grant");
  assertDenied(await post(app, "/api/family/task-requests", p.therapistRevoked.token, body(fx.learnerId)), "policy.denied_status_revoked", "revoked therapist grant");
  assertDenied(await post(app, "/api/family/task-requests", p.expiredGrant.token, body(fx.learnerId)), "policy.denied_no_grant", "expired caregiver grant (never held the requester key)");
  assertDenied(await post(app, "/api/family/task-requests", p.revokedWithLegacy.token, body(fx.learnerId)), "policy.denied_no_grant", "revoked caregiver grant (never held the requester key)");

  // PLATFORM_ADMIN holds full authority, so the plain 404 stays theirs.
  const adminGhost = await post(app, "/api/family/task-requests", adminToken, body(GHOST));
  assert.equal(adminGhost.statusCode, 404, adminGhost.body);
  assert.deepEqual(adminGhost.json(), { error: "Learner not found" });
});
