/**
 * Enterprise collaboration-limit provisioning (platform-admin).
 *
 * Verifies the spec §16 invariants: limits are explicitly provisioned (a
 * missing per-learner field is a 400 — never silently unlimited), null means
 * "unlimited for this contract", reads reflect the provisioned values, and a
 * non-platform-admin is rejected.
 *
 * Since redesign addendum C3 (WS1) every PUT also needs a fresh step-up
 * grant (config:update) and a `reason`; those refusals are covered in
 * ws1-platform-mutations.test.ts. The writes here carry both.
 *
 * DB-gated; auto-migrates via provisionTestDatabase.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let _shared: { app: any; db: any; teardown: () => Promise<void> } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { registerCollaborationLimitRoutes } = await import("../src/routes/collaboration-limits.js");
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerCollaborationLimitRoutes(app, db);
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

async function tokenFor(role: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: `00000000-0000-4000-8000-${Date.now().toString().slice(-12).padStart(12, "0")}`, role, email: `${role}@test.local`, tenantId: null } as any, "10m");
}

async function stepUp() {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ purpose: "step-up", token_use: "step_up", scope: "config:update" } as any, "5m");
}

let n = 0;
async function makeContract(db: any) {
  const { tenants, enterpriseContracts } = await import("@aivo/db");
  n += 1;
  const [t] = await db
    .insert(tenants)
    .values({ name: `org-${Date.now()}-${n}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [c] = await db
    .insert(enterpriseContracts)
    .values({ tenantId: t.id, organizationName: "Test ISD", status: "active" } as any)
    .returning();
  return c.id as string;
}

test("provision: explicit limits set collaboration_limits_provisioned + values", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const contractId = await makeContract(db);
  const adminToken = await tokenFor("PLATFORM_ADMIN");

  const res = await app.inject({
    method: "PUT",
    url: `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`,
    headers: { authorization: `Bearer ${adminToken}`, "x-step-up-token": await stepUp() },
    payload: {
      reason: "Initial contract provisioning",
      contractVersion: "2026-pilot.1",
      limits: {
        parentsPerLearner: 3,
        caregiversPerLearner: 4,
        parentInvitedTherapistsPerLearner: 2,
        parentInvitedTeachersPerLearner: 5,
      },
      allow: { allowTherapistInvitations: false },
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const b = res.json();
  assert.equal(b.collaborationLimitsProvisioned, true);
  assert.equal(b.limits.caregiversPerLearner, 4);
  assert.equal(b.limits.parentInvitedTeachersPerLearner, 5);
  assert.equal(b.allow.allowTherapistInvitations, false);
  assert.equal(b.allow.allowCaregiverInvitations, true);

  // GET reflects the provisioned values.
  const get = await app.inject({
    method: "GET",
    url: `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`,
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(get.statusCode, 200);
  assert.equal(get.json().limits.parentsPerLearner, 3);
  assert.equal(get.json().contractVersion, "2026-pilot.1");
});

test("provision: a missing per-learner field is rejected (never silent unlimited)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const contractId = await makeContract(db);
  const adminToken = await tokenFor("PLATFORM_ADMIN");

  const res = await app.inject({
    method: "PUT",
    url: `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`,
    headers: { authorization: `Bearer ${adminToken}`, "x-step-up-token": await stepUp() },
    payload: {
      reason: "Initial contract provisioning",
      limits: {
        parentsPerLearner: 2,
        caregiversPerLearner: 2,
        parentInvitedTherapistsPerLearner: 2,
        // parentInvitedTeachersPerLearner intentionally omitted
      },
    },
  });
  assert.equal(res.statusCode, 400, res.body);
  assert.match(res.json().error, /parentInvitedTeachersPerLearner/);
});

test("provision: null means unlimited for that role", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const contractId = await makeContract(db);
  const adminToken = await tokenFor("PLATFORM_ADMIN");

  const res = await app.inject({
    method: "PUT",
    url: `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`,
    headers: { authorization: `Bearer ${adminToken}`, "x-step-up-token": await stepUp() },
    payload: {
      reason: "Initial contract provisioning",
      limits: {
        parentsPerLearner: 2,
        caregiversPerLearner: null,
        parentInvitedTherapistsPerLearner: 1,
        parentInvitedTeachersPerLearner: 1,
      },
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().limits.caregiversPerLearner, null);
});

test("provision: non-platform-admin is rejected (403)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const contractId = await makeContract(db);
  const districtToken = await tokenFor("DISTRICT_ADMIN");

  const res = await app.inject({
    method: "PUT",
    url: `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`,
    headers: { authorization: `Bearer ${districtToken}` },
    payload: {
      limits: {
        parentsPerLearner: 1,
        caregiversPerLearner: 1,
        parentInvitedTherapistsPerLearner: 1,
        parentInvitedTeachersPerLearner: 1,
      },
    },
  });
  assert.equal(res.statusCode, 403, res.body);
});
