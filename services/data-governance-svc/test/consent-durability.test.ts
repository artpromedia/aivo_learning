/**
 * Consent durability (ADR 0014 Decision 7) — real-DB integration suite.
 *
 * The consent ledger used to live in a process-local array while brain-svc's
 * clone-job worker read the durable Postgres `consents` table — a table
 * NOTHING wrote, so the COPPA gate could never open in the microservice
 * topology. This suite pins the durable semantics against a real database:
 *
 *   • grant (internal upsert route + public /consent route) writes rows the
 *     worker's EXACT SQL predicate matches;
 *   • idempotent re-grant refreshes rather than duplicating rows;
 *   • revoke stamps revoked_at + granted=false on every active row, closing
 *     the worker predicate;
 *   • re-grant after revoke reopens the gate;
 *   • the internal route is x-service-token only and fails CLOSED (503)
 *     when INTERNAL_SERVICE_TOKEN is unconfigured.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Run: tsx --test test/*.test.ts
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;

const SERVICE_TOKEN = "test-internal-service-token";

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { db, teardown } = await provisionTestDatabase(URL);
  const { initConsentStoreFromDb } = await import("../src/services/consent-store.js");
  const { registerConsentRoutes } = await import("../src/routes/consent/index.js");
  initConsentStoreFromDb(db);
  const app = Fastify({ logger: false });
  // Stand-in for the enterprise auth hook: a platform admin context so the
  // pre-existing /consent route contract can be exercised end-to-end (the
  // public write routes also need an x-support-reason and a real learner).
  app.addHook("onRequest", (req: any, _reply: any, done: () => void) => {
    req.enterpriseContext = {
      actorId: randomUUID(),
      actorRole: "platform_admin",
      tenant: { tenantId: null },
    };
    done();
  });
  registerConsentRoutes(app, db);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  await cleanupSeededLearners();
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

/** brain-svc clone_job_worker._has_active_consent — the EXACT predicate. */
async function workerGateOpen(db: any, subjectId: string): Promise<boolean> {
  const { sql } = await import("drizzle-orm");
  const rows = await db.execute(sql`
    SELECT 1 FROM consents
     WHERE subject_id = ${subjectId} AND granted = true AND revoked_at IS NULL
       AND consent_type IN ('child_data_collection', 'ai_personalization')
     LIMIT 1
  `);
  const arr = Array.isArray(rows) ? rows : (rows?.rows ?? []);
  return arr.length > 0;
}

async function countRows(db: any, subjectId: string): Promise<number> {
  const { consents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(consents).where(eq(consents.subjectId, subjectId));
  return rows.length;
}

const seededTenants: string[] = [];

/** A real learner row: the public /consent routes authorize against it. */
async function seedLearner(db: any): Promise<string> {
  const { tenants, users, learners } = await import("@aivo/db");
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const userId = randomUUID();
  const learnerId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Consent Durability Tenant", type: "B2C_FAMILY" });
  await db.insert(users).values([
    { id: parentId, tenantId, name: "Durability Parent", role: "PARENT" },
    { id: userId, tenantId, name: "Durability Child", role: "LEARNER" },
  ]);
  await db.insert(learners).values({ id: learnerId, tenantId, userId, parentId, name: "Durability Learner" });
  seededTenants.push(tenantId);
  return learnerId;
}

async function cleanupSeededLearners() {
  if (!_shared || seededTenants.length === 0) return;
  const { tenants, users, learners, consents } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const { db } = _shared;
  const ls = await db.select({ id: learners.id }).from(learners).where(inArray(learners.tenantId, seededTenants));
  const ids = ls.map((l: { id: string }) => l.id);
  if (ids.length > 0) {
    await db.delete(consents).where(inArray(consents.subjectId, ids));
    await db.delete(learners).where(inArray(learners.id, ids));
  }
  await db.delete(users).where(inArray(users.tenantId, seededTenants));
  await db.delete(tenants).where(inArray(tenants.id, seededTenants));
}

const SUPPORT = { "x-support-reason": "SUP-1234 durability check" };

function internalUpsert(app: any, body: Record<string, unknown>, token: string | null = SERVICE_TOKEN) {
  return app.inject({
    method: "POST",
    url: "/api/data-governance/internal/consents",
    headers: token ? { "x-service-token": token } : {},
    payload: body,
  });
}

test("internal upsert grant opens the worker's exact SQL gate", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = randomUUID();

  assert.equal(await workerGateOpen(db, subjectId), false, "gate must start closed");

  const res = await internalUpsert(app, {
    subjectId,
    consentTypes: ["child_data_collection", "ai_personalization"],
    granted: true,
    policyVersion: "coppa-2026-01",
    source: "web_bff_parent_consent",
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.ok, true);
  assert.equal(body.updated, 2);

  assert.equal(await workerGateOpen(db, subjectId), true, "grant must open the gate");
  assert.equal(await countRows(db, subjectId), 2); // one row per consent type
});

test("idempotent re-grant refreshes instead of duplicating rows", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = randomUUID();
  const grant = () =>
    internalUpsert(app, {
      subjectId,
      consentTypes: ["child_data_collection", "ai_personalization"],
      granted: true,
      source: "web_bff_parent_consent",
    });

  assert.equal((await grant()).statusCode, 200);
  assert.equal((await grant()).statusCode, 200);
  assert.equal((await grant()).statusCode, 200);

  assert.equal(await countRows(db, subjectId), 2, "re-grants must not multiply rows");
  assert.equal(await workerGateOpen(db, subjectId), true);
});

test("revoke stamps revoked_at + granted=false and closes the gate", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = randomUUID();

  await internalUpsert(app, {
    subjectId,
    consentTypes: ["child_data_collection", "ai_personalization"],
    granted: true,
    source: "web_bff_parent_consent",
  });
  assert.equal(await workerGateOpen(db, subjectId), true);

  const res = await internalUpsert(app, {
    subjectId,
    consentTypes: ["child_data_collection", "ai_personalization"],
    granted: false,
    source: "web_bff_parent_revoke",
  });
  assert.equal(res.statusCode, 200);

  assert.equal(await workerGateOpen(db, subjectId), false, "revoke must close the gate");

  // Every row for the subject is now either a stamped grant or a revocation
  // marker: granted=false AND revoked_at set — nothing satisfies the worker.
  const { consents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(consents).where(eq(consents.subjectId, subjectId));
  assert.ok(rows.length >= 2);
  for (const row of rows) {
    assert.equal(row.granted, false);
    assert.ok(row.revokedAt instanceof Date, "revoked_at must be stamped");
  }
});

test("re-grant after revoke reopens the gate", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = randomUUID();
  const types = ["child_data_collection", "ai_personalization"];

  await internalUpsert(app, { subjectId, consentTypes: types, granted: true, source: "s" });
  await internalUpsert(app, { subjectId, consentTypes: types, granted: false, source: "s" });
  assert.equal(await workerGateOpen(db, subjectId), false);

  await internalUpsert(app, { subjectId, consentTypes: types, granted: true, source: "s" });
  assert.equal(await workerGateOpen(db, subjectId), true, "re-grant must reopen the gate");
});

test("a partial grant (one type only) still opens the gate; unrelated types never do", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = randomUUID();

  await internalUpsert(app, { subjectId, consentTypes: ["marketing_email"], granted: true, source: "s" });
  assert.equal(await workerGateOpen(db, subjectId), false, "unrelated consent type must not open the COPPA gate");

  await internalUpsert(app, { subjectId, consentTypes: ["child_data_collection"], granted: true, source: "s" });
  assert.equal(await workerGateOpen(db, subjectId), true);
});

test("internal route auth: 401 on wrong/missing token, 400 on bad body", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const subjectId = randomUUID();
  const good = { subjectId, consentTypes: ["child_data_collection"], granted: true };

  assert.equal((await internalUpsert(app, good, "wrong-token")).statusCode, 401);
  assert.equal((await internalUpsert(app, good, null)).statusCode, 401);
  assert.equal((await internalUpsert(app, { ...good, subjectId: "not-a-uuid" })).statusCode, 400);
  assert.equal((await internalUpsert(app, { ...good, consentTypes: [] })).statusCode, 400);
  assert.equal((await internalUpsert(app, { ...good, consentTypes: "child_data_collection" })).statusCode, 400);
  assert.equal((await internalUpsert(app, { subjectId, consentTypes: ["x"] })).statusCode, 400); // granted missing
});

test("internal route fails CLOSED (503) when INTERNAL_SERVICE_TOKEN is unset", { skip: SKIP }, async () => {
  const { app } = await bootstrap();
  const saved = process.env.INTERNAL_SERVICE_TOKEN;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  try {
    const res = await internalUpsert(app, {
      subjectId: randomUUID(),
      consentTypes: ["child_data_collection"],
      granted: true,
    });
    assert.equal(res.statusCode, 503);
  } finally {
    process.env.INTERNAL_SERVICE_TOKEN = saved;
  }
});

test("pre-existing /consent route contract still works against the durable store", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = await seedLearner(db);

  // Record (grant).
  const created = await app.inject({
    method: "POST",
    url: "/consent",
    headers: SUPPORT,
    payload: {
      subjectId,
      consentType: "child_data_collection",
      granted: true,
      method: "verified_parental_consent",
      policyVersion: "coppa-2026-01",
    },
  });
  assert.equal(created.statusCode, 201);
  const rec = created.json();
  assert.equal(rec.subjectId, subjectId);
  assert.equal(rec.granted, true);
  assert.equal(rec.revokedAt, null);
  assert.equal(rec.subjectType, "learner");
  assert.equal(rec.policyVersion, "coppa-2026-01");
  assert.ok(rec.id);
  assert.ok(rec.createdAt);

  // Search (platform admin sees it).
  const listed = await app.inject({ method: "GET", url: `/consent?subjectId=${subjectId}` });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.json().consents.length, 1);

  // Revoke via the pre-existing route closes the worker gate too.
  const revoked = await app.inject({
    method: "POST",
    url: "/consent/revoke",
    headers: SUPPORT,
    payload: { subjectId, consentType: "child_data_collection" },
  });
  assert.equal(revoked.statusCode, 201);
  assert.equal(revoked.json().granted, false);
  assert.ok(revoked.json().revokedAt);
  assert.equal(await workerGateOpen(db, subjectId), false);
});

test("recording granted=false via /consent behaves as a revoke (gate stays closed)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const subjectId = await seedLearner(db);

  await app.inject({
    method: "POST",
    url: "/consent",
    headers: SUPPORT,
    payload: { subjectId, consentType: "ai_personalization", granted: true },
  });
  assert.equal(await workerGateOpen(db, subjectId), true);

  const res = await app.inject({
    method: "POST",
    url: "/consent",
    headers: SUPPORT,
    payload: { subjectId, consentType: "ai_personalization", granted: false },
  });
  assert.equal(res.statusCode, 201);
  assert.equal(await workerGateOpen(db, subjectId), false);
});
