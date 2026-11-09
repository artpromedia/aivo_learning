/**
 * Audit A01 / slice C01 — every family learner READ is a per-action policy
 * decision, driven through the MOUNTED handlers against a real Postgres.
 *
 * The retired `verifyLearnerAccess` union let an ACCEPTED grant with zero
 * permission keys, or one past its `expires_at`, read /reports, /sessions,
 * /detail (functioning level + IEP existence) and /activity. This suite runs
 * the full scenario matrix (test/helpers/learner-read-matrix.ts):
 *
 *   zero-permission ACCEPTED grant · past expiresAt with ACCEPTED status ·
 *   academic-only grant requesting clinical/detail/report metadata ·
 *   clinical key without its category · revoked canonical grant + legacy link
 *   · removed legacy link · same-tenant unrelated principal · legitimate
 *   scoped caregiver (full support) · parent / self · legitimate cross-tenant
 *   collaborator · parent-invited therapist · teacher · district caseload
 *
 * and asserts denied cases return neither sensitive fields nor existence
 * clues while the positives stay usable with the minimum payload per action.
 *
 * Skipped without DATABASE_URL (repo skip-clean convention). The same matrix
 * runs on the RLS-enforced app_runtime role in
 * learner-read-policy-rls-role.test.ts.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, mountReadRoutes, runReadMatrix, get, assertDenied, type MatrixFixture } from "./helpers/learner-read-matrix.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; fx: MatrixFixture } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = await mountReadRoutes(db);
  const fx = await seedMatrix(db);
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, fx };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test("family learner reads: per-action policy matrix on the owner connection", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  await runReadMatrix(app, fx, "owner");
});

test("retired helper: verifyLearnerAccess requires a policy and decides per action", { skip: SKIP }, async () => {
  const { db, fx } = await bootstrap();
  const { verifyLearnerAccess } = await import("../src/auth.js");
  const { PROGRESS_READ, CLINICAL_PROFILE_READ } = await import("../src/lib/learner-read-access.js");
  const { verifyJWT } = await import("@aivo/security");
  const claimsOf = async (token: string) => (await verifyJWT(token)) as any;

  const zero = await claimsOf(fx.principals.zeroGrant.token);
  const academic = await claimsOf(fx.principals.academicGrant.token);
  const expired = await claimsOf(fx.principals.expiredGrant.token);
  // C01 fix round 2 (F3): the helper returns the STRUCTURED decision (the
  // Boolean is gone), so every caller sends the uniform { error, code } body.
  assert.deepEqual(await verifyLearnerAccess(db, zero, fx.learnerId, PROGRESS_READ), { allow: false, reason: "policy.denied_no_grant" }, "zero-permission grant");
  assert.deepEqual(await verifyLearnerAccess(db, expired, fx.learnerId, PROGRESS_READ), { allow: false, reason: "policy.denied_status_expired" }, "expired grant");
  assert.equal((await verifyLearnerAccess(db, academic, fx.learnerId, PROGRESS_READ)).allow, true, "academic grant reads progress");
  assert.equal((await verifyLearnerAccess(db, academic, fx.learnerId, CLINICAL_PROFILE_READ)).allow, false, "academic grant is not clinical");
  // The signature itself is the guard: a 3-argument call no longer compiles
  // (see the package typecheck) and, at runtime, an undefined policy denies.
  assert.deepEqual(await (verifyLearnerAccess as any)(db, academic, fx.learnerId), { allow: false, reason: "authorization_unavailable" }, "missing policy fails closed");
});

test("authorization lookup failure denies (never a 500, never an allow)", { skip: SKIP }, async () => {
  const { fx } = await bootstrap();
  const { createDb, closeDb } = await import("@aivo/db");
  // A connection that cannot serve the relationship lookup at all: the
  // resolver's withTenantContext throws, and the route must answer 403 with
  // the authorization_unavailable reason — not 500, not the payload.
  const broken = createDb("postgres://postgres:postgres@127.0.0.1:1/aivo_c01_does_not_exist");
  const app = await mountReadRoutes(broken);
  try {
    const res = await get(app, `/api/family/learners/${fx.learnerId}/detail`, fx.principals.academicGrant.token);
    assertDenied(res, "authorization_unavailable", "broken authorization lookup");
    const reports = await get(app, `/api/family/learners/${fx.learnerId}/reports`, fx.principals.fullSupport.token);
    assertDenied(reports, "authorization_unavailable", "broken authorization lookup (reports)");
  } finally {
    await app.close();
    await closeDb(broken);
  }
});

test("mutations keep explicit authority: report request stays parent-only", { skip: SKIP }, async () => {
  const { app, fx } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${fx.learnerId}/reports/request`,
    headers: { authorization: `Bearer ${fx.principals.fullSupport.token}` },
    payload: { type: "custom" },
  });
  assert.equal(res.statusCode, 403, `a full-support caregiver may READ reports but not request one: ${res.body}`);
});
