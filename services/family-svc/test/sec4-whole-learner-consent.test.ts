/**
 * SEC-4 — per-topic parent consent for sensitive whole-learner (P8 health &
 * SEL) content, bound to the district policy version.
 *
 *  - GET/PUT /api/family/learners/:learnerId/whole-learner/consents: the
 *    guardian of record only (a same-tenant parent of another child, a
 *    teacher and a parent of another tenant are refused), the tenant from
 *    the verified token, every write audited;
 *  - a topic the district does not offer (or not for the learner's grade)
 *    reads offered:false and cannot be decided (409 consent.not_required);
 *  - a write naming a stale policy version is refused
 *    (409 consent.policy_version_stale) and a newer binding makes an older
 *    grant read `not_granted` again;
 *  - the internal read learning-svc calls needs a verified learning-svc
 *    service identity and takes the tenant from it.
 *
 * Skipped without DATABASE_URL (repo pattern).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const SERVICE_TOKEN = "sec4-family-internal-token";
let ctx: any = null;

before(async () => {
  if (SKIP) return;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerWholeLearnerConsentRoutes } = await import("../src/routes/whole-learner-consent.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerWholeLearnerConsentRoutes(app);
  await app.ready();
  ctx = { app, db, dbm, signJWT, orm: await import("drizzle-orm") };
});

after(async () => {
  if (!ctx) return;
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
});

const POLICY_V1 = randomUUID();

function setting(policyId: string, bindings: Record<string, string>, extra: Record<string, unknown> = {}) {
  return {
    wholeLearnerSensitiveContent: {
      approved: true,
      version: 1,
      policyId,
      crisisProtocolOnFile: true,
      decidedAt: new Date().toISOString(),
      topics: {
        feelings_checkin: { enabled: true, gradeBands: ["g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 14, binding: bindings.feelings_checkin ?? policyId },
        mental_health_literacy: { enabled: true, gradeBands: ["g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 10, binding: bindings.mental_health_literacy ?? policyId },
      },
      ...extra,
    },
  };
}

async function family() {
  const { db, dbm, signJWT } = ctx;
  const stamp = randomUUID().slice(0, 8);
  const [tenant] = await db.insert(dbm.tenants).values({ name: `sec4-fam-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const mk = async (name: string, role: string) => {
    const [u] = await db.insert(dbm.users).values({ tenantId: tenant.id, name, role, email: `sec4-${stamp}-${name}@t.local` } as any).returning();
    return u;
  };
  const parent = await mk("parent", "PARENT");
  const other = await mk("other", "PARENT");
  const teacher = await mk("teacher", "TEACHER");
  const kid = await mk("kid", "LEARNER");
  const [learner] = await db
    .insert(dbm.learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Kid", gradeLevel: "7" } as any)
    .returning();
  await db.insert(dbm.districtSettings).values({ tenantId: tenant.id, featureOverrides: setting(POLICY_V1, {}) } as any);
  const bearer = (u: any) => signJWT({ sub: u.id, role: u.role, tenantId: tenant.id, token_use: "access" } as any);
  return {
    tenantId: tenant.id as string,
    learnerId: learner.id as string,
    parent: { authorization: `Bearer ${await bearer(parent)}` },
    other: { authorization: `Bearer ${await bearer(other)}` },
    teacher: { authorization: `Bearer ${await bearer(teacher)}` },
  };
}

const url = (learnerId: string) => `/api/family/learners/${learnerId}/whole-learner/consents`;
const internalUrl = (learnerId: string) => `/api/family/internal/learners/${learnerId}/whole-learner/consents`;

function serviceHeaders(tenantId: string, serviceName = "learning-svc") {
  return {
    "x-service-token": SERVICE_TOKEN,
    "x-internal-service": serviceName,
    "x-aivo-audience": "family-svc",
    "x-tenant-id": tenantId,
  };
}

test("the guardian sees which topics are offered for the learner's grade, each bound to the district policy version", { skip: SKIP }, async () => {
  const f = await family();
  const res = await ctx.app.inject({ method: "GET", url: url(f.learnerId), headers: f.parent });
  assert.equal(res.statusCode, 200, res.body);
  const topics = res.json().topics as any[];
  assert.equal(topics.length, 6);
  const checkin = topics.find((t) => t.topic === "feelings_checkin");
  assert.deepEqual(checkin, { topic: "feelings_checkin", offered: true, consentMode: "parent_opt_in_written", state: "not_granted", policyVersion: POLICY_V1, materialsHref: null });
  // Offered by the district, but not for grade 7.
  assert.equal(topics.find((t) => t.topic === "mental_health_literacy").offered, false);
  assert.equal(topics.find((t) => t.topic === "substance_use").offered, false);
});

test("only the guardian of record may read or decide; others are refused and nothing is written", { skip: SKIP }, async () => {
  const f = await family();
  for (const headers of [f.other, f.teacher]) {
    const get = await ctx.app.inject({ method: "GET", url: url(f.learnerId), headers });
    assert.equal(get.statusCode, 403);
    assert.equal(get.json().error.code, "consent.guardian_required");
    const put = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers, payload: { topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1 } });
    assert.equal(put.statusCode, 403);
  }
  // A guardian of the same id in ANOTHER tenant's token is not this learner's guardian.
  const g = await family();
  const cross = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: g.parent, payload: { topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1 } });
  assert.equal(cross.statusCode, 403);
  const rows = await ctx.db.select().from(ctx.dbm.consents).where(ctx.orm.eq(ctx.dbm.consents.subjectId, f.learnerId));
  assert.equal(rows.length, 0);
});

test("grant → granted (audited); a stale or unoffered decision is refused; a re-bound topic needs a new decision", { skip: SKIP }, async () => {
  const f = await family();
  const stale = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "feelings_checkin", granted: true, policyVersion: randomUUID() } });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().error.code, "consent.policy_version_stale");
  assert.equal(stale.json().error.policyVersion, POLICY_V1);

  const notOffered = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "mental_health_literacy", granted: true, policyVersion: POLICY_V1 } });
  assert.equal(notOffered.statusCode, 409);
  assert.equal(notOffered.json().error.code, "consent.not_required");

  const unknown = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "astrology", granted: true, policyVersion: POLICY_V1 } });
  assert.equal(unknown.statusCode, 400);
  assert.equal(unknown.json().error.code, "consent.unknown_topic");

  const ok = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1 } });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().state, "granted");
  const [row] = await ctx.db
    .select()
    .from(ctx.dbm.consents)
    .where(ctx.orm.and(ctx.orm.eq(ctx.dbm.consents.subjectId, f.learnerId), ctx.orm.isNull(ctx.dbm.consents.revokedAt)));
  assert.equal(row.consentType, "whole_learner.feelings_checkin");
  assert.equal(row.policyVersion, POLICY_V1);
  assert.equal(row.method, "family_whole_learner_consent");
  assert.equal(row.tenantId, f.tenantId);
  const audits = await ctx.db
    .select()
    .from(ctx.dbm.auditEvents)
    .where(ctx.orm.and(ctx.orm.eq(ctx.dbm.auditEvents.eventType, "WHOLE_LEARNER_CONSENT_CHANGED"), ctx.orm.eq(ctx.dbm.auditEvents.resourceId, row.id)));
  assert.equal(audits.length, 1);
  assert.equal((audits[0].details as any).topic, "feelings_checkin");
  assert.equal((audits[0].details as any).granted, true);

  // A newer district version changes the check-in's terms → new binding: the old grant no longer counts.
  const v2 = randomUUID();
  await ctx.db.update(ctx.dbm.districtSettings).set({ featureOverrides: setting(v2, {}) }).where(ctx.orm.eq(ctx.dbm.districtSettings.tenantId, f.tenantId));
  const after = (await ctx.app.inject({ method: "GET", url: url(f.learnerId), headers: f.parent })).json().topics.find((t: any) => t.topic === "feelings_checkin");
  assert.equal(after.state, "not_granted");
  assert.equal(after.policyVersion, v2);

  // Withdraw: the latest decision is a refusal.
  const withdraw = await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "feelings_checkin", granted: false, policyVersion: v2 } });
  assert.equal(withdraw.statusCode, 200);
  assert.equal(withdraw.json().state, "not_granted");
});

test("internal read: learning-svc's verified service identity only, tenant from the identity", { skip: SKIP }, async () => {
  const f = await family();
  await ctx.app.inject({ method: "PUT", url: url(f.learnerId), headers: f.parent, payload: { topic: "feelings_checkin", granted: true, policyVersion: POLICY_V1 } });

  const noToken = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId) });
  assert.equal(noToken.statusCode, 401);
  assert.equal(noToken.json().code, "service_identity_required");
  const wrongToken = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId), headers: { ...serviceHeaders(f.tenantId), "x-service-token": "nope" } });
  assert.equal(wrongToken.statusCode, 401);
  const otherService = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId), headers: serviceHeaders(f.tenantId, "comms-svc") });
  assert.equal(otherService.statusCode, 401);
  const parentBearer = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId), headers: f.parent });
  assert.equal(parentBearer.statusCode, 401);

  const ok = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId), headers: serviceHeaders(f.tenantId) });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().rightsTransferred, false);
  assert.deepEqual(
    ok.json().consents.map((c: any) => [c.topic, c.granted, c.policyVersion]),
    [["feelings_checkin", true, POLICY_V1]],
  );

  // Another tenant's scope does not reach this learner.
  const g = await family();
  const cross = await ctx.app.inject({ method: "GET", url: internalUrl(f.learnerId), headers: serviceHeaders(g.tenantId) });
  assert.equal(cross.statusCode, 404);
});
