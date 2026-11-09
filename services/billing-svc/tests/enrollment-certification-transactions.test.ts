import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { eq, sql } from "drizzle-orm";
import { createDb, closeDb, tenants, users, learners } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { configureEnrollmentPolicy, enrollmentBaselineConfigDigest, enrollmentRuntimeSnapshot, withEnrollmentTransaction, withEnrollmentAuthorization, reserveCertificationNonce, UnsupportedEnrollmentError } from "../src/lib/enrollment-qualification.js";
import { registerPlanRoutes } from "../src/routes/plans.js";

const skip = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && skip) throw new Error("Certification consumer tests require real Postgres");
let db: any, redis: any;
const resources: { dir: string; app: any; namespace: string }[] = [];
before(async () => {
  if (skip) return;
  db = createDb(process.env.DATABASE_URL!);
  const Redis = createRequire(new URL("../../../packages/billing-entitlements/package.json", import.meta.url))("ioredis");
  redis = new Redis(process.env.AIVO_CERTIFICATION_TEST_REDIS_URL ?? "redis://127.0.0.1:6379", { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
  await redis.connect();
});
after(async () => {
  if (skip) return;
  for (const { app, dir, namespace } of resources) {
    await app.close(); await rm(dir, { recursive: true, force: true });
    const keys = await redis.keys(`${namespace}*`); if (keys.length) await redis.del(...keys);
  }
  await redis.quit(); await closeDb(db);
});

// Real primary DB/Redis and actual route/guard/reader code; profiles and signing inputs are synthetic local test fixtures, NEVER launch evidence.
async function setup() {
  const root = resolve(process.cwd(), "../.."), dir = await mkdtemp(join(tmpdir(), "aivo-certification-test-"));
  const { makeCertificationFixture } = await import(`${root}/scripts/release/__tests__/enrollment-certification.fixture.mjs`);
  const { certificationDigest: digest, signCertificationPermit } = await import(`${root}/scripts/release/enrollment-certification-permit.mjs`);
  const [tenant] = await db.insert(tenants).values({ name: `certification-test-${randomUUID()}` }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "Synthetic Parent", role: "PARENT", email: `${randomUUID()}@certification.test.local` }).returning();
  const children = [];
  for (let i = 0; i < 2; i++) {
    const [user] = await db.insert(users).values({ tenantId: tenant.id, name: `Synthetic child ${i}`, role: "LEARNER" }).returning();
    const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: user.id, parentId: parent.id, name: `Synthetic child ${i}` }).returning(); children.push(learner);
  }
  const f = makeCertificationFixture({ repository: `certification-test/${randomUUID()}`, request: { actorId: parent.id, actorTenantId: tenant.id, tenantId: tenant.id, learnerId: children[0].id, operation: "free", routeId: "free-enrollment", planId: "free" } });
  f.context.maxSourceAgeHours = 168; f.body.sourceMaxAgeHours = 168;
  for (const learner of children) await db.update(learners).set({ curriculumAlignment: { certificationFixtureScope: f.scope } }).where(eq(learners.id, learner.id));
  const files: Record<string, string | Buffer> = { "assessment.json": JSON.stringify(f.assessment), "catalog.json": f.offerBytes, "requirements.json": f.requirementsBytes, "matrix.json": f.matrixBytes, "p01.json": JSON.stringify(f.p01Verdict), "policy.json": f.policyBytes,
    "scope.mjs": "export async function loadLearnerScope(db, {learnerId, tenantId}) { const row = await db.query.learners.findFirst({where: (l, {eq, and}) => and(eq(l.id,learnerId),eq(l.tenantId,tenantId))}); return row?.curriculumAlignment?.certificationFixtureScope ?? null; }" };
  for (const [name, value] of Object.entries(files)) await writeFile(join(dir, name), value);
  const env: NodeJS.ProcessEnv = { AIVO_ENROLLMENT_POLICY_ROOT: join(root, "scripts/release"), AIVO_ENROLLMENT_READER_MODULE: join(root, "scripts/release/launch-enrollment-reader.mjs"), AIVO_RELEASE_SHA: f.context.candidateSha, AIVO_RELEASE_ENVIRONMENT: "production", AIVO_RELEASE_REPOSITORY: f.context.repository, AIVO_RELEASE_MANIFEST_SHA256: f.context.manifestSha256, AIVO_P11_MAX_AGE_HOURS: "1", AIVO_P11_CERTIFICATE: join(dir, "assessment.json"), AIVO_OFFER_BINDINGS: join(dir, "catalog.json"), AIVO_RELEASE_REQUIREMENTS: join(dir, "requirements.json"), AIVO_RELEASE_MATRIX: join(dir, "matrix.json"), AIVO_LEARNER_SCOPE_READER: join(dir, "scope.mjs"), AIVO_P01_PRE_MUTATION_VERDICT: join(dir, "p01.json"), AIVO_P01_POLICY: join(dir, "policy.json"), PRODUCTION_CERTIFICATE_HMAC_KEY: f.keys.p11, CANDIDATE_EVIDENCE_HMAC_KEY: f.keys.p01, AIVO_OFFER_BINDINGS_HMAC_KEY: f.keys.catalog, AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY: f.keys.certification, AIVO_CERTIFICATION_ISSUER_WORKFLOW_ID: "43", AIVO_CERTIFICATION_PERMIT_FILE: join(dir, "permit.json") };
  const baseline = await enrollmentBaselineConfigDigest(env, "billing");
  f.context.baselineConfigSha256 = baseline; f.body.baselineConfigSha256 = baseline; f.plan.baselineConfigSha256 = baseline;
  f.body.approvedPlanSha256 = digest(JSON.stringify(f.plan)); f.body.issuer.approvedPlanSha256 = f.body.approvedPlanSha256;
  await writeFile(env.AIVO_CERTIFICATION_PERMIT_FILE!, JSON.stringify(signCertificationPermit(f.body, f.keys.certification)));
  await configureEnrollmentPolicy(db, env, { service: "billing", reserveCertification: (r) => reserveCertificationNonce(redis, r) });
  const Fastify = (await import("fastify")).default, app = Fastify(); registerPlanRoutes(app, db); await app.ready();
  const bearer = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: "fixture@certification.test.local" });
  const namespace = `aivo:certification:${digest(f.context.repository)}:${f.context.candidateSha}`;
  resources.push({ dir, app, namespace });
  const effects = async () => {
    const observer = createDb(process.env.DATABASE_URL!);
    try { return await observer.execute(sql`SELECT (SELECT count(*)::int FROM audit_events WHERE tenant_id=${tenant.id}) AS audits, (SELECT count(*)::int FROM billing_outbox_events WHERE payload->>'tenantId'=${tenant.id}) AS outbox, (SELECT count(*)::int FROM subscriptions WHERE tenant_id=${tenant.id}) AS subscriptions`); } finally { await closeDb(observer); }
  };
  const post = (token = f.request.token, learnerId = children[0].id, extra: Record<string, unknown> = {}) => app.inject({ method: "POST", url: "/api/billing/free/activate", headers: { authorization: `Bearer ${bearer}`, ...(token ? { "x-aivo-certification-token": token } : {}) }, payload: { tenantId: tenant.id, learnerId, ...extra } });
  const request = { ...f.request, certificationToken: f.request.token };
  return { f, app, env, namespace, post, children, parent, tenant, request, effects, digest, signCertificationPermit };
}

test("archived first-GO cycle: actual Free journey commits audit/outbox only under one-use fixture while genuine signed assessment stays HOLD and public remains denied", { skip }, async () => {
  const s = await setup(), before = await s.effects();
  assert.equal((await s.post("")).statusCode, 409);
  assert.deepEqual(await s.effects(), before);
  const result = await s.post(); assert.equal(result.statusCode, 200, result.body); assert.equal(result.json().plan, "free");
  const after = await s.effects(); assert.ok(after[0].audits > before[0].audits); assert.ok(after[0].outbox > before[0].outbox);
  assert.equal(await redis.xlen(`${s.namespace}:audit`), 1);
  assert.equal((await s.post()).statusCode, 409); assert.deepEqual(await s.effects(), after);
  assert.equal((await s.post("")).statusCode, 409); assert.deepEqual(await s.effects(), after);
  assert.equal(s.f.assessment.outcome, "HOLD");
  const snapshot: any = await enrollmentRuntimeSnapshot(db); assert.equal(snapshot.state, "ACTIVE"); assert.equal(snapshot.service, "billing"); assert.equal(snapshot.certificationPermitSha256, s.signCertificationPermit(s.f.body, s.f.keys.certification).integrity.sha256);
});

for (const [name, mutate] of [
  ["unapproved sibling", async (s: any) => s.post(s.f.request.token, s.children[1].id)],
  ["unknown nonce", async (s: any) => s.post("unknown-fixture-nonce")],
  ["outside serving-primary scope", async (s: any) => { await db.update(learners).set({ curriculumAlignment: { certificationFixtureScope: { ...s.f.scope, language: "fr" } } }).where(eq(learners.id, s.children[0].id)); return s.post(); }],
  ["request JSON impersonation", async (s: any) => s.post(s.f.request.token, s.children[1].id, { actorId: s.parent.id, routeId: "free-enrollment", scope: s.f.scope })],
]) test(`${name} cannot reserve nonce or produce durable effects on the actual Free route`, { skip }, async () => {
  const s = await setup(), before = await s.effects(); const result = await mutate(s);
  assert.ok([400, 409].includes(result.statusCode), result.body);
  assert.deepEqual(await s.effects(), before); assert.equal(await redis.xlen(`${s.namespace}:audit`), 0);
});

test("real Postgres rollback never releases consumed nonce; concurrent workers cannot both reach mutation", { skip }, async () => {
  const s = await setup(), before = await s.effects();
  await assert.rejects(withEnrollmentTransaction(db, s.request as any, async (tx) => { await tx.update(learners).set({ name: "Should roll back" }).where(eq(learners.id, s.children[0].id)); throw new Error("fixture rollback"); }), /fixture rollback/);
  const stored = await db.select().from(learners).where(eq(learners.id, s.children[0].id)); assert.equal(stored[0].name, s.children[0].name);
  assert.equal((await s.post()).statusCode, 409); assert.deepEqual(await s.effects(), before); assert.equal(await redis.xlen(`${s.namespace}:audit`), 1);
  const fresh = await setup();
  const results = await Promise.all([fresh.post(), fresh.post()]); assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]); assert.equal(await redis.xlen(`${fresh.namespace}:audit`), 1);
});

test("private nested provider capability cannot change learner, operation or full subject selection, nor survive its closure", { skip }, async () => {
  const s = await setup(); let saved: any;
  await withEnrollmentAuthorization(db, s.request as any, async (authorized) => {
    saved = authorized;
    await assert.rejects(withEnrollmentTransaction(authorized, { ...s.request, learnerId: s.children[1].id } as any, async () => assert.fail("wrong learner mutation")), UnsupportedEnrollmentError);
    await assert.rejects(withEnrollmentTransaction(authorized, { ...s.request, operation: "checkout" } as any, async () => assert.fail("wrong operation mutation")), UnsupportedEnrollmentError);
    await assert.rejects(withEnrollmentTransaction(authorized, { ...s.request, subjects: ["math"] } as any, async () => assert.fail("wrong subject mutation")), UnsupportedEnrollmentError);
    await withEnrollmentTransaction(authorized, s.request as any, async () => {});
  });
  await assert.rejects(withEnrollmentTransaction(saved, s.request as any, async () => assert.fail("escaped mutation")), UnsupportedEnrollmentError);
  assert.equal(await redis.xlen(`${s.namespace}:audit`), 1);
});

test("actual server authentication refuses a non-fixture parent in the same tenant and an actor from another tenant before any reservation", { skip }, async () => {
  const s = await setup(), before = await s.effects();
  for (const tenantId of [s.tenant.id, randomUUID()]) {
    const bearer = await signJWT({ sub: randomUUID(), tenantId, role: "PARENT" });
    const response = await s.app.inject({ method: "POST", url: "/api/billing/free/activate", headers: { authorization: `Bearer ${bearer}`, "x-aivo-certification-token": s.f.request.token }, payload: { tenantId: s.tenant.id, learnerId: s.children[0].id } });
    assert.equal(response.statusCode, 403, response.body);
  }
  assert.deepEqual(await s.effects(), before); assert.equal(await redis.xlen(`${s.namespace}:audit`), 0);
});

for (const [name, mutate] of [
  ["tampered permit", (s: any) => { s.f.body.fixtures[0].actorId = randomUUID(); }],
  ["expired permit", (s: any) => { s.f.body.expiresAt = new Date(Date.now() - 1).toISOString(); }],
  ["wrong service", (s: any) => { s.f.body.service = "web"; }],
  ["wrong candidate", (s: any) => { s.f.body.candidateSha = "f".repeat(40); }],
  ["narrowed offer", (s: any) => { s.f.body.fixtures[0].sliceIds = ["operator-guessed-slice"]; }],
]) test(`${name} cannot create effects through the actual canonical consumer`, { skip }, async () => {
  const s = await setup(), before = await s.effects(); mutate(s);
  const permit = s.signCertificationPermit(s.f.body, s.f.keys.certification);
  if (name === "tampered permit") permit.fixtures[0].actorId = s.parent.id;
  await writeFile(s.env.AIVO_CERTIFICATION_PERMIT_FILE!, JSON.stringify(permit));
  await configureEnrollmentPolicy(db, s.env, { service: "billing", reserveCertification: (r) => reserveCertificationNonce(redis, r) });
  const response = await s.post(); assert.equal(response.statusCode, 409, response.body);
  assert.deepEqual(await s.effects(), before); assert.equal(await redis.xlen(`${s.namespace}:audit`), 0);
});

test("corrupt Redis audit type fails atomically without claiming nonce or emitting product writes", { skip }, async () => {
  const s = await setup(), before = await s.effects(); await redis.set(`${s.namespace}:audit`, "corrupt-test-audit");
  const response = await s.post(); assert.equal(response.statusCode, 409, response.body);
  assert.deepEqual(await s.effects(), before); assert.deepEqual(await redis.keys(`${s.namespace}:*`), [`${s.namespace}:audit`]);
});

test("key rotation makes installed configuration STALE instead of preserving an ACTIVE claim", { skip }, async () => {
  const s = await setup(); s.env.PRODUCTION_CERTIFICATE_HMAC_KEY = "changed-synthetic-test-key";
  assert.equal((await enrollmentRuntimeSnapshot(db)).state, "STALE");
});
