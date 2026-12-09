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
  const { registerInternalAffiliationRoutes } = await import("../src/routes/internal-affiliation.js");
  const Fastify = (await import("fastify")).default;
  app = Fastify({ logger: false });
  app.db = db;
  registerInternalAffiliationRoutes(app);
});
after(async () => {
  if (app) await app.close();
  if (db && closeDb) await closeDb(db);
});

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
  const { learners, learnerAffiliationHistory, schools, tenants, users } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");

  const tenantId = randomUUID(), schoolTenantId = randomUUID();
  await db.insert(tenants).values([{ id: tenantId, name: "t", slug: `t-${tenantId.slice(0, 8)}` }, { id: schoolTenantId, name: "s", slug: `s-${schoolTenantId.slice(0, 8)}` }]);
  const [parent] = await db.insert(users).values({ id: randomUUID(), tenantId, name: "P", role: "PARENT", email: `p-${tenantId.slice(0, 8)}@t.test` }).returning({ id: users.id });
  const [learner] = await db.insert(learners).values({ id: randomUUID(), tenantId, userId: parent.id, parentId: parent.id, name: "Kid" }).returning({ id: learners.id });
  const [crossSchool] = await db.insert(schools).values({ id: randomUUID(), tenantId: schoolTenantId, name: "Other School" }).returning({ id: schools.id });

  const [homeSchool] = await db.insert(schools).values({ id: randomUUID(), tenantId, name: "Local school" }).returning({ id: schools.id });
  await db.update(learners).set({ schoolId: homeSchool.id }).where(eq(learners.id, learner.id));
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

  const external = await app.inject({
    method: "POST", url, headers: serviceHeaders("family-svc", tenantId),
    payload: { transitionId: `programme-${transitionId}`, externalSchool: { name: "Partner campus" } },
  });
  assert.equal(external.statusCode, 200, external.body);
  assert.equal(external.json().affiliation.schoolId, homeSchool.id);
  assert.equal(external.json().affiliation.externalSchool.name, "Partner campus");
  // Real write → replayed:false, then replay → replayed:true with no new rows.
  const ok = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId, schoolId: null, externalSchool: { name: "Home" } } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().replayed, false);

  // Represent a receipt written by the previous service version: it recorded
  // the result and transition, but not whether schoolId had been supplied.
  await db.update(learnerAffiliationHistory).set({
    evidence: sql`${learnerAffiliationHistory.evidence} - 'schoolIdProvided'`,
  }).where(and(eq(learnerAffiliationHistory.learnerId, learner.id), sql`${learnerAffiliationHistory.evidence}->>'transitionId' = ${transitionId}`));
  const replay = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId, schoolId: null, externalSchool: { name: "Home" } } });
  assert.equal(replay.statusCode, 200, replay.body);
  assert.deepEqual(replay.json(), { ...ok.json(), replayed: true });
  const changed = await app.inject({ method: "POST", url, headers: serviceHeaders("family-svc", tenantId), payload: { transitionId, schoolId: homeSchool.id, externalSchool: { name: "Home" } } });
  assert.equal(changed.statusCode, 409, changed.body);

  const history = await db.select().from(learnerAffiliationHistory).where(eq(learnerAffiliationHistory.learnerId, learner.id));
  assert.equal(history.filter(row => (row.evidence as {transitionId?: string})?.transitionId === transitionId).length, 1, "replay must not create another history row");
  assert.equal(history.length, 2, "the two distinct affiliation writes were recorded");
});

test("a late affiliation redelivery returns the original receipt without changing current affiliation, history or audit", { skip: SKIP }, async () => {
  const { learners, learnerAffiliationHistory, schools, tenants, users, auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const tenantId = randomUUID(), parentId = randomUUID(), learnerId = randomUUID(), schoolId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Family", slug: `f-${tenantId}` });
  await db.insert(users).values({ id: parentId, tenantId, name: "Parent", role: "PARENT", email: `${parentId}@example.test` });
  await db.insert(schools).values({ id: schoolId, tenantId, name: "Home school" });
  await db.insert(learners).values({ id: learnerId, tenantId, userId: parentId, parentId, schoolId, name: "Learner" });
  const send = (payload: Record<string, unknown>, scope = tenantId) => app.inject({
    method: "POST", url: `/api/curriculum/internal/learners/${learnerId}/affiliation`,
    headers: serviceHeaders("family-svc", scope), payload,
  });
  const original = { transitionId: randomUUID(), externalSchool: { name: "First programme", city: "Springfield" } };
  const first = await send(original);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().replayed, false);
  const receipt = first.json().affiliation;
  assert.equal(receipt.schoolId, schoolId);

  for (let index = 0; index < 6; index++) {
    const next = await send({ transitionId: randomUUID(), schoolId: null, externalSchool: { name: `Subsequent programme ${index}` } });
    assert.equal(next.statusCode, 200, next.body);
    assert.equal(next.json().replayed, false);
  }
  async function readState() {
    const [current] = await db.select().from(learners).where(eq(learners.id, learnerId));
    const history = await db.select({ id: learnerAffiliationHistory.id }).from(learnerAffiliationHistory).where(eq(learnerAffiliationHistory.learnerId, learnerId)).orderBy(learnerAffiliationHistory.id);
    const audit = await db.select({ id: auditEvents.id }).from(auditEvents).where(eq(auditEvents.resourceId, learnerId)).orderBy(auditEvents.id);
    return { current, history, audit };
  }
  const beforeReplay = await readState();
  assert.equal(beforeReplay.current.schoolId, null);
  assert.equal(beforeReplay.current.externalSchool.name, "Subsequent programme 5");
  assert.equal(beforeReplay.history.length, 7);
  assert.equal(beforeReplay.audit.length, 7);

  const replay = await send({ ...original, externalSchool: { city: "Springfield", name: " First programme " } });
  assert.equal(replay.statusCode, 200, replay.body);
  assert.deepEqual(replay.json(), { learnerId, affiliation: receipt, replayed: true });
  for (const different of [
    { ...original, externalSchool: { name: "Different programme" } },
    { ...original, schoolId },
  ]) {
    const conflict = await send(different);
    assert.equal(conflict.statusCode, 409, conflict.body);
    assert.equal(conflict.json().error, "idempotency_conflict");
  }
  const wrongTenant = await send(original, randomUUID());
  assert.equal(wrongTenant.statusCode, 403);
  assert.deepEqual(await readState(), beforeReplay);
});
