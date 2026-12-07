/**
 * CX1: GET /api/billing/internal/learners/:id/plan-tutor-entitlements, the
 * plan-only answer brain-svc's legacy seed restoration reads, against a real
 * Postgres.
 *
 *   - Only brain-svc, with the internal token and the learner's tenant, gets
 *     an answer; every other caller, a missing tenant, a mismatched tenant
 *     and an unknown learner are refused.
 *   - Free allows Nova and Sage, and still does after this week's minutes
 *     are used up: usage never removes a tutor from the answer.
 *   - Pro adds the tutor of each selected subject; Premium allows every tutor.
 *   - The body has exactly the shape brain's client checks.
 *
 * Fails, never skips, when AIVO_REQUIRE_DB_CERTIFICATION=1 and there is no
 * DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.INTERNAL_SERVICE_TOKEN = "cx1-plan-tutor-entitlements-internal-token";

const url = process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") throw Error("DATABASE_URL required");
const SKIP = !url;

/** Brain's TUTOR_SUBJECTS keys (services/brain-svc/src/brain_svc/services/adaptation_profile.py). */
const BRAIN_TUTOR_KEYS = new Set([
  "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
  "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
]);

let db: any;
let app: any;
let t: any;
let internalServiceHeaders: any;
let fx: { tenantId: string; otherTenantId: string; free: string; pro: string; premium: string };

before(async () => {
  if (SKIP) return;
  t = await import("@aivo/db");
  ({ internalServiceHeaders } = await import("@aivo/security"));
  const { usageWeekKey } = await import("@aivo/billing-entitlements");
  db = t.createDb(url!);
  const stamp = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db.insert(t.tenants).values({ name: `CX1 family ${stamp}`, type: "B2C_FAMILY" }).returning();
  const [other] = await db.insert(t.tenants).values({ name: `CX1 other ${stamp}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db
    .insert(t.users)
    .values({ tenantId: tenant.id, email: `cx1-p-${stamp}@aivo.test`, name: "Synthetic Parent", role: "PARENT" })
    .returning();
  const learner = async (name: string) => {
    const [u] = await db.insert(t.users).values({ tenantId: tenant.id, name, role: "LEARNER" }).returning();
    const [l] = await db.insert(t.learners).values({ tenantId: tenant.id, userId: u.id, parentId: parent.id, name }).returning();
    return l.id as string;
  };
  const free = await learner("Synthetic Free");
  const pro = await learner("Synthetic Pro");
  const premium = await learner("Synthetic Premium");
  // Free: this week's pooled minutes are used up.
  await db.insert(t.learnerWeeklyUsage).values({
    learnerId: free,
    tenantId: tenant.id,
    usageWeek: usageWeekKey(new Date()),
    committedSeconds: 10 * 60 * 60,
    reservedSeconds: 0,
    planId: "free",
  });
  for (const [learnerId, planId] of [[pro, "pro"], [premium, "premium"]] as const) {
    await db.insert(t.learnerPlanAssignments).values({
      learnerId,
      tenantId: tenant.id,
      planId,
      planVersion: "2026-08-15.1",
      status: "active",
      sponsorshipType: "consumer",
    });
  }
  await db.insert(t.learnerSubjectSelections).values({ learnerId: pro, subjectId: "science", status: "active" });
  fx = { tenantId: tenant.id, otherTenantId: other.id, free, pro, premium };

  const Fastify = (await import("fastify")).default;
  const { registerPlanTutorEntitlementRoutes } = await import("../src/routes/plan-tutor-entitlements.js");
  app = Fastify({ logger: false });
  registerPlanTutorEntitlementRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app.close();
  await (db as any).$client?.end?.();
});

const path = (learnerId: string) => `/api/billing/internal/learners/${learnerId}/plan-tutor-entitlements`;
const brain = (tenantId?: string) =>
  internalServiceHeaders({ serviceName: "brain-svc", audience: "billing-svc", ...(tenantId ? { tenantId } : {}) });

test("CX1: only brain-svc with the learner's tenant gets an answer", { skip: SKIP }, async () => {
  const none = await app.inject({ method: "GET", url: path(fx.free) });
  assert.equal(none.statusCode, 401);
  assert.equal(none.json().code, "SERVICE_TOKEN_REQUIRED");

  const forged = await app.inject({ method: "GET", url: path(fx.free), headers: { ...brain(fx.tenantId), "x-service-token": "wrong" } });
  assert.equal(forged.statusCode, 401);

  const otherService = await app.inject({
    method: "GET",
    url: path(fx.free),
    headers: internalServiceHeaders({ serviceName: "learning-svc", audience: "billing-svc", tenantId: fx.tenantId }),
  });
  assert.equal(otherService.statusCode, 403);
  assert.equal(otherService.json().code, "SERVICE_NOT_ALLOWED");

  const wrongAudience = await app.inject({
    method: "GET",
    url: path(fx.free),
    headers: internalServiceHeaders({ serviceName: "brain-svc", audience: "comms-svc", tenantId: fx.tenantId }),
  });
  assert.equal(wrongAudience.statusCode, 401);

  const noTenant = await app.inject({ method: "GET", url: path(fx.free), headers: brain() });
  assert.equal(noTenant.statusCode, 400);
  assert.equal(noTenant.json().code, "TENANT_REQUIRED");

  const mismatch = await app.inject({ method: "GET", url: path(fx.free), headers: brain(fx.otherTenantId) });
  assert.equal(mismatch.statusCode, 403);
  assert.equal(mismatch.json().code, "TENANT_MISMATCH");

  const unknown = await app.inject({ method: "GET", url: path(crypto.randomUUID()), headers: brain(fx.tenantId) });
  assert.equal(unknown.statusCode, 404);
  const malformed = await app.inject({ method: "GET", url: path("not-a-uuid"), headers: brain(fx.tenantId) });
  assert.equal(malformed.statusCode, 404);
});

test("CX1: Free keeps Nova and Sage after this week's minutes are used up", { skip: SKIP }, async () => {
  const res = await app.inject({ method: "GET", url: path(fx.free), headers: brain(fx.tenantId) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.deepEqual(res.json(), { tenantId: fx.tenantId, learnerId: fx.free, allowedTutorKeys: ["nova", "sage"] });
});

test("CX1: Pro adds each selected subject's tutor; Premium allows every tutor", { skip: SKIP }, async () => {
  const pro = await app.inject({ method: "GET", url: path(fx.pro), headers: brain(fx.tenantId) });
  assert.equal(pro.statusCode, 200);
  assert.deepEqual(pro.json().allowedTutorKeys, ["nova", "sage", "spark"]);

  const premium = await app.inject({ method: "GET", url: path(fx.premium), headers: brain(fx.tenantId) });
  assert.equal(premium.statusCode, 200);
  const body = premium.json();
  assert.deepEqual(Object.keys(body).sort(), ["allowedTutorKeys", "learnerId", "tenantId"]);
  assert.deepEqual(new Set(body.allowedTutorKeys), BRAIN_TUTOR_KEYS, "every key is one brain accepts, and premium allows all of them");
});
