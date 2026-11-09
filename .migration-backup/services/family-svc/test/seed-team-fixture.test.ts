/**
 * The e2e seed helper + the authenticated entitlements read it enables.
 *
 * Proves the deep journey the Playwright browser spec drives: seed a UUID-keyed
 * parent + learner + plan, then a JWT for that parent (exactly what the BFF
 * mints from the session) reads the canonical entitlements snapshot. DB-gated.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any; teardown: () => Promise<void> } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  process.env.FAMILY_TEST_MODE = "1";
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, teardown: async () => {} };
  return _shared;
}

after(async () => {
  if (_realTeardown) await _realTeardown();
  _shared = null;
  _realTeardown = null;
});

test("seed-team-fixture creates a UUID parent/learner/plan; the parent reads entitlements", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const { signJWT } = await import("@aivo/security");

  // Seed (idempotent).
  const seed = await app.inject({ method: "POST", url: "/api/__test__/seed-team-fixture", payload: {} });
  assert.equal(seed.statusCode, 200, seed.body);
  const { tenantId, parentId, learnerId, planId } = seed.json();
  assert.equal(planId, "premium");

  // A JWT for the seeded parent — exactly what the BFF mints from the session.
  const token = await signJWT({ sub: parentId, tenantId, role: "PARENT", email: "e2e-team-parent@test.local" } as any, "10m");

  const res = await app.inject({
    method: "GET",
    url: `/api/learners/${learnerId}/team/entitlements`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.planId, "premium");
  for (const role of ["parent", "caregiver", "therapist", "teacher"]) {
    assert.ok(body.roles[role], `roles.${role} present`);
  }
  assert.equal(body.roles.caregiver.limit, 2, "premium caregiver limit");
  assert.equal(body.roles.parent.activeCount, 1, "primary parent counted");

  // Idempotent: a second seed call succeeds and the read still works.
  const seed2 = await app.inject({ method: "POST", url: "/api/__test__/seed-team-fixture", payload: {} });
  assert.equal(seed2.statusCode, 200, seed2.body);
});

test("seed helper is gated off without FAMILY_TEST_MODE", { skip: SKIP }, async () => {
  // A fresh app WITHOUT FAMILY_TEST_MODE must not expose the seed route.
  const prev = process.env.FAMILY_TEST_MODE;
  delete process.env.FAMILY_TEST_MODE;
  try {
    const Fastify = (await import("fastify")).default;
    const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
    const { db } = await bootstrap();
    const app2 = Fastify({ logger: false });
    (app2 as any).db = db;
    registerTestHelperRoutes(app2);
    await app2.ready();
    const res = await app2.inject({ method: "POST", url: "/api/__test__/seed-team-fixture", payload: {} });
    assert.equal(res.statusCode, 404, "seed route absent when test mode off");
    await app2.close();
  } finally {
    if (prev !== undefined) process.env.FAMILY_TEST_MODE = prev;
  }
});
