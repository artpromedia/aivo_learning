/**
 * F2 — /api/curriculum/internal/learners/:learnerId/affiliation.
 *
 * Service-token only (family-svc allowlist), tenant-scoped, idempotent per
 * transitionId, and audited. Wrong callers get 401/403, a cross-tenant
 * school gets 422, a replay returns the prior result with no new rows.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const SKIP = !process.env.DATABASE_URL;
let db: any, closeDb: any, app: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
});
after(async () => { if (db && closeDb) await closeDb(db); });

function serviceHeaders(name: string, tenantId?: string) {
  return {
    "x-service-token": "aivo-internal-dev-token",
    "x-internal-service": name,
    "x-aivo-audience": "identity-svc",
    ...(tenantId ? { "x-tenant-id": tenantId } : {}),
    "content-type": "application/json",
  };
}

test("internal affiliation: wrong caller 403, missing token 401, cross-tenant school 422, replay idempotent", { skip: SKIP }, async () => {
  const { registerInternalAffiliationRoutes } = await import("../src/routes/internal-affiliation.js");
  const { learners, learnerAffiliationHistory, schools, tenants, users, auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const Fastify = (await import("fastify")).default;
  app = Fastify({ logger: false });
  (app as any).db = db;
  registerInternalAffiliationRoutes(app);

  const tenantId = randomUUID(), schoolTenantId = randomUUID();
  await db.insert(tenants).values([{ id: tenantId, name: "t", slug: `t-${tenantId.slice(0, 8)}` }, { id: schoolTenantId, name: "s", slug: `s-${schoolTenantId.slice(0, 8)}` }]);
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "P", role: "PARENT", email: `p-${tenantId.slice(0, 8)}@t.test` }).returning({ id: users.id });
  const [learner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Kid" }).returning({ id: learners.id });
  const [crossSchool] = await db.insert(schools).values({ id: randomUUID(), tenantId: schoolTenantId, name: "Other School" }).returning({ id: schools.id });

  const url = `/api/curriculum/internal/learners/${learner.id}/affiliation`;
  const transitionId = `tx-${randomUUID()}`;

  // No token → 401.
  const noToken = await app.inject({ method: "POST", url, payload: { transitionId, schoolId: null, externalSchool: null } });
  assert.equal(noToken.statusCode, 401);

  // Wrong caller → 403.
  const wrong = await app.inject({ method: "POST", url, headers: serviceHeaders("billing-svc", tenantId), payload: { transitionId, schoolId: null, externalSchool: null } });
  assert.equal(wrong.statusCode, 403);

  // Cross-tenant school → 422.
  const cross = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId: `tx-${randomUUID()}`, schoolId: crossSchool.id, externalSchool: null } });
  assert.equal(cross.statusCode, 422);
  assert.match(cross.body, /school_not_in_learner_tenant/);

  // Real write → replayed:false, then replay → replayed:true with no new rows.
  const ok = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId, schoolId: null, externalSchool: { name: "Home" } } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().replayed, false);

  const replay = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId, schoolId: null, externalSchool: { name: "Home" } } });
  assert.equal(replay.json().replayed, true);

  const history = await db.select().from(learnerAffiliationHistory).where(eq(learnerAffiliationHistory.learnerId, learner.id));
  assert.equal(history.length, 1, "replay must not create another history row");
});
