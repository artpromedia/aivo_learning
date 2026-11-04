/**
 * SEC-4 — the district's approval of sensitive whole-learner (P8 health &
 * SEL) content is governed: the generic settings endpoint refuses the key,
 * and the dedicated /api/district/whole-learner/policy routes change it only
 * with a verified step-up AND a second district admin, both audited with
 * the value.
 *
 *  - PUT /api/district/settings with wholeLearnerSensitiveContent → 403
 *    platform_governed_flag, nothing written; a body that omits it keeps the
 *    stored value;
 *  - a proposal without a step-up → 403 STEP_UP_REQUIRED (whatever
 *    ADMIN_ENTERPRISE_STEP_UP_AUTH says), nothing recorded;
 *  - a proposal with a step-up → 201 proposed, the setting is NOT written;
 *  - the proposer approving their own proposal → 403 policy.same_approver;
 *  - a second admin without a step-up → 403 STEP_UP_REQUIRED;
 *  - a second admin with a step-up → 200 active, the setting is written with
 *    per-topic consent bindings, and both steps are audited with the value;
 *  - looser than the legal floor → 422 policy.looser_than_floor + citation;
 *  - a new version keeps the binding of an unchanged topic and re-binds a
 *    changed one; revoke turns everything off.
 *
 * DB-backed (Fastify.inject, real Postgres); skipped without DATABASE_URL.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const SID = "44444444-4444-4444-8444-444444444444";
const PATH = "/api/district/whole-learner/policy";

let ctx: any = null;

before(async () => {
  if (SKIP) return;
  delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictWholeLearnerPolicyRoutes } = await import("../src/routes/district-whole-learner-policy.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictWholeLearnerPolicyRoutes(app);
  await app.ready();
  ctx = { app, db, dbm, signJWT, orm: await import("drizzle-orm") };
});

after(async () => {
  if (!ctx) return;
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
});

const FLOORS = [
  {
    topic: "feelings_checkin",
    allowed: true,
    gradeBands: ["g35", "g68", "g912"],
    consentMode: "parent_opt_in_written",
    noticeLeadDays: 14,
    parentInspectionRequired: true,
    crisisProtocolRequired: true,
    citations: [{ authority: "PPRA", citation: "20 U.S.C. §1232h" }],
  },
  {
    topic: "mental_health_literacy",
    allowed: true,
    gradeBands: ["g68", "g912"],
    consentMode: "notice_opt_out",
    noticeLeadDays: 10,
    parentInspectionRequired: true,
    crisisProtocolRequired: false,
    citations: [{ authority: "Cal. Educ. Code", citation: "§51938" }],
  },
];

async function district() {
  const { db, dbm, signJWT } = ctx;
  const stamp = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `SEC4 WL ${stamp}`, type: "B2B_DISTRICT", jurisdictionCountry: "US", jurisdictionSubdivision: "US-CA" } as any)
    .returning();
  await db.insert(dbm.wholeLearnerPolicyPacks).values({
    country: "US",
    subdivision: "US-CA",
    label: `California ${stamp}`,
    version: `us-ca-${stamp}`,
    state: "active",
    floors: FLOORS,
    reviewedBy: "Counsel of record",
    reviewedAt: new Date(),
  } as any);
  const mk = async (name: string, role = "DISTRICT_ADMIN") => {
    const [u] = await db
      .insert(dbm.users)
      .values({ tenantId: tenant.id, email: `sec4-${stamp}-${name.toLowerCase()}@aivo.test`, name, role } as any)
      .returning();
    const bearer = await signJWT({ sub: u.id, role, email: u.email, name, tenantId: tenant.id, token_use: "access", sid: SID } as any);
    const stepUp = (scope = "config:update") =>
      signJWT({
        sub: u.id,
        purpose: "step-up",
        token_use: "step_up",
        stepUpCtx: { tenantId: tenant.id, role },
        sid: SID,
        scope,
        factor: "totp",
        jti: `sec4-${randomUUID()}`,
      } as any);
    return { user: u, headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, stepUp };
  };
  return { tenantId: tenant.id as string, alice: await mk("Alice"), bob: await mk("Bob") };
}

const proposal = (over: Record<string, unknown> = {}) => ({
  topics: [
    { topic: "feelings_checkin", enabled: true, gradeBands: ["g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 14 },
    { topic: "mental_health_literacy", enabled: true, gradeBands: ["g68", "g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 10 },
  ],
  crisisProtocol: { responderRole: "School counselor", hours: "8:00–16:00", afterHoursFallback: "988 and the district line" },
  boardPolicyRef: "BP 5141.6",
  titleIvFunded: false,
  dpiaOnFile: false,
  attestation: true,
  reason: "Adopt the counselor-led SEL check-ins",
  ...over,
});

function inject(method: string, url: string, headers: Record<string, string>, payload?: unknown) {
  return ctx.app.inject({ method, url, headers, payload });
}

async function setting(tenantId: string) {
  const { db, dbm, orm } = ctx;
  const [row] = await db
    .select({ featureOverrides: dbm.districtSettings.featureOverrides })
    .from(dbm.districtSettings)
    .where(orm.eq(dbm.districtSettings.tenantId, tenantId));
  return ((row?.featureOverrides ?? {}) as Record<string, any>).wholeLearnerSensitiveContent;
}

async function audits(tenantId: string, action: string) {
  const { db, dbm, orm } = ctx;
  return db
    .select()
    .from(dbm.adminAuditLog)
    .where(orm.and(orm.eq(dbm.adminAuditLog.tenantId, tenantId), orm.eq(dbm.adminAuditLog.action, action)));
}

test("the generic settings PUT refuses wholeLearnerSensitiveContent (any value) and writes nothing", { skip: SKIP }, async () => {
  const d = await district();
  for (const value of [{ approved: true, version: 1 }, { approved: false }]) {
    const res = await inject("PUT", "/api/district/settings", d.alice.headers, {
      featureOverrides: { forceMfa: true, wholeLearnerSensitiveContent: value },
    });
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().error, "platform_governed_flag");
    assert.deepEqual(res.json().keys, ["wholeLearnerSensitiveContent"]);
    assert.match(res.json().detail, /whole-learner\/policy/);
  }
  assert.equal(await setting(d.tenantId), undefined, "nothing written");
});

test("a proposal without a step-up is refused STEP_UP_REQUIRED even with the step-up rollout flag off", { skip: SKIP }, async () => {
  const d = await district();
  assert.equal(process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH, undefined);
  const res = await inject("POST", `${PATH}/proposals`, d.alice.headers, proposal());
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().code, "STEP_UP_REQUIRED");
  // A step-up minted for another scope is not a grant here.
  const wrong = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp("data:export") }, proposal());
  assert.equal(wrong.statusCode, 403);
  assert.equal(wrong.json().code, "STEP_UP_REQUIRED");
  const view = await inject("GET", PATH, d.alice.headers);
  assert.equal(view.statusCode, 200);
  assert.equal(view.json().pending, null);
});

test("two-person rule: proposal → self-approval refused → second admin needs a step-up → approved writes the setting; both audited with the value", { skip: SKIP }, async () => {
  const d = await district();
  const proposed = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, proposal());
  assert.equal(proposed.statusCode, 201, proposed.body);
  const p = proposed.json();
  assert.equal(p.state, "proposed");
  assert.equal(p.proposedBy.id, d.alice.user.id);
  assert.equal(await setting(d.tenantId), undefined, "a proposal writes nothing to the district settings");

  // The view shows the pending change to both admins.
  const view = (await inject("GET", PATH, d.bob.headers)).json();
  assert.equal(view.pending.id, p.id);
  assert.equal(view.active, null);
  assert.equal(view.jurisdiction.country, "US");
  assert.equal(view.pack.state, "active");
  assert.equal(view.floors.length, 6, "every topic has a floor; a topic the pack is silent on is not allowed");
  assert.equal(view.floors.find((f: any) => f.topic === "substance_use").allowed, false);

  // A second proposal while one is pending is a conflict.
  const second = await inject("POST", `${PATH}/proposals`, { ...d.bob.headers, "x-step-up-token": await d.bob.stepUp() }, proposal());
  assert.equal(second.statusCode, 409);
  assert.equal(second.json().error.code, "policy.version_conflict");

  // The proposer cannot approve their own proposal, even with a step-up.
  const self = await inject("POST", `${PATH}/proposals/${p.id}/approve`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, { approverName: "Alice" });
  assert.equal(self.statusCode, 403, self.body);
  assert.equal(self.json().error.code, "policy.same_approver");
  assert.equal(await setting(d.tenantId), undefined);

  // A different admin without a step-up is refused.
  const noStepUp = await inject("POST", `${PATH}/proposals/${p.id}/approve`, d.bob.headers, { approverName: "Bob" });
  assert.equal(noStepUp.statusCode, 403);
  assert.equal(noStepUp.json().code, "STEP_UP_REQUIRED");
  assert.equal(await setting(d.tenantId), undefined);

  // A different admin with their own step-up approves: now — and only now — the setting is written.
  const token = await d.bob.stepUp();
  const approved = await inject("POST", `${PATH}/proposals/${p.id}/approve`, { ...d.bob.headers, "x-step-up-token": token }, { approverName: "Bob Approver" });
  assert.equal(approved.statusCode, 200, approved.body);
  assert.equal(approved.json().state, "active");
  assert.equal(approved.json().decidedBy.id, d.bob.user.id);
  const s = await setting(d.tenantId);
  assert.equal(s.approved, true);
  assert.equal(s.policyId, p.id);
  assert.equal(s.version, p.version);
  assert.equal(s.topics.feelings_checkin.enabled, true);
  assert.equal(s.topics.feelings_checkin.binding, p.id);
  assert.deepEqual(s.topics.feelings_checkin.gradeBands, ["g68"]);
  assert.equal(s.crisisProtocolOnFile, true);

  // The step-up token is single use.
  const replay = await inject("POST", `${PATH}/revoke`, { ...d.bob.headers, "x-step-up-token": token }, {});
  assert.equal(replay.statusCode, 403);
  assert.equal(replay.json().code, "STEP_UP_REQUIRED");

  const proposedAudit = await audits(d.tenantId, "district.whole_learner_policy.proposed");
  assert.equal(proposedAudit.length, 1);
  assert.equal(proposedAudit[0].actorId, d.alice.user.id);
  assert.equal((proposedAudit[0].details as any).value.topics[0].topic, "feelings_checkin");
  assert.equal((proposedAudit[0].details as any).reason, "Adopt the counselor-led SEL check-ins");
  const approvedAudit = await audits(d.tenantId, "district.whole_learner_policy.approved");
  assert.equal(approvedAudit.length, 1);
  assert.equal(approvedAudit[0].actorId, d.bob.user.id);
  assert.equal((approvedAudit[0].details as any).value.approved, true);
  assert.equal((approvedAudit[0].details as any).proposedBy, d.alice.user.id);

  // A generic settings save that omits the key keeps the approved value.
  const save = await inject("PUT", "/api/district/settings", d.alice.headers, { featureOverrides: { forceMfa: true } });
  assert.equal(save.statusCode, 200, save.body);
  assert.equal((await setting(d.tenantId)).policyId, p.id);
});

test("a proposal looser than the legal floor is refused with the rule and its citation; a missing crisis protocol is refused", { skip: SKIP }, async () => {
  const d = await district();
  const looser = proposal({
    topics: [{ topic: "feelings_checkin", enabled: true, gradeBands: ["g68"], consentMode: "notice_opt_out", noticeLeadDays: 14 }],
  });
  const res = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, looser);
  assert.equal(res.statusCode, 422, res.body);
  assert.equal(res.json().error.code, "policy.looser_than_floor");
  assert.equal(res.json().error.topic, "feelings_checkin");
  assert.equal(res.json().error.citation.authority, "PPRA");

  const notAllowed = proposal({
    topics: [{ topic: "substance_use", enabled: true, gradeBands: ["g912"], consentMode: "parent_opt_in_separate", noticeLeadDays: 30 }],
  });
  const res2 = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, notAllowed);
  assert.equal(res2.statusCode, 422);
  assert.equal(res2.json().error.code, "policy.looser_than_floor");

  const noCrisis = proposal({ crisisProtocol: null });
  const res3 = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, noCrisis);
  assert.equal(res3.statusCode, 422);
  assert.equal(res3.json().error.code, "policy.crisis_protocol_required");
});

test("a new version keeps an unchanged topic's consent binding, re-binds a changed one; revoke turns everything off", { skip: SKIP }, async () => {
  const d = await district();
  const first = (await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, proposal())).json();
  await inject("POST", `${PATH}/proposals/${first.id}/approve`, { ...d.bob.headers, "x-step-up-token": await d.bob.stepUp() }, { approverName: "Bob" });

  const changed = proposal({
    topics: [
      { topic: "feelings_checkin", enabled: true, gradeBands: ["g68"], consentMode: "parent_opt_in_written", noticeLeadDays: 14 },
      { topic: "mental_health_literacy", enabled: true, gradeBands: ["g912"], consentMode: "parent_opt_in_written", noticeLeadDays: 10 },
    ],
  });
  const second = await inject("POST", `${PATH}/proposals`, { ...d.bob.headers, "x-step-up-token": await d.bob.stepUp() }, changed);
  assert.equal(second.statusCode, 201, second.body);
  const v2 = second.json();
  assert.equal(v2.version, first.version + 1);
  const ok = await inject("POST", `${PATH}/proposals/${v2.id}/approve`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, { approverName: "Alice" });
  assert.equal(ok.statusCode, 200, ok.body);
  const s = await setting(d.tenantId);
  assert.equal(s.policyId, v2.id);
  assert.equal(s.topics.feelings_checkin.binding, first.id, "unchanged terms: older consents stay valid");
  assert.equal(s.topics.mental_health_literacy.binding, v2.id, "changed terms: older consents lapse");

  const history = (await inject("GET", `${PATH}/history`, d.alice.headers)).json().versions;
  assert.deepEqual(history.map((v: any) => v.state), ["active", "superseded"]);

  // Rejecting needs a different admin too.
  const third = (await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, proposal())).json();
  const selfReject = await inject("POST", `${PATH}/proposals/${third.id}/reject`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, { approverName: "Alice" });
  assert.equal(selfReject.json().error.code, "policy.same_approver");
  const rejected = await inject("POST", `${PATH}/proposals/${third.id}/reject`, { ...d.bob.headers, "x-step-up-token": await d.bob.stepUp() }, { approverName: "Bob", reason: "Not this term" });
  assert.equal(rejected.statusCode, 200);
  assert.equal(rejected.json().state, "rejected");
  assert.equal((await setting(d.tenantId)).policyId, v2.id, "a rejection writes nothing");

  // Revoke: one admin with a step-up; nothing approved, nothing bound.
  const noStepUp = await inject("POST", `${PATH}/revoke`, d.alice.headers, {});
  assert.equal(noStepUp.json().code, "STEP_UP_REQUIRED");
  const revoked = await inject("POST", `${PATH}/revoke`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, {});
  assert.equal(revoked.statusCode, 200, revoked.body);
  assert.equal(revoked.json().state, "revoked");
  const off = await setting(d.tenantId);
  assert.equal(off.approved, false);
  assert.deepEqual(off.topics, {});
  assert.equal((await audits(d.tenantId, "district.whole_learner_policy.revoked")).length, 1);
});

test("a self-registered district awaiting verification cannot adopt a policy", { skip: SKIP }, async () => {
  const d = await district();
  await ctx.db.update(ctx.dbm.tenants).set({ verificationStatus: "pending" } as any).where(ctx.orm.eq(ctx.dbm.tenants.id, d.tenantId));
  const res = await inject("POST", `${PATH}/proposals`, { ...d.alice.headers, "x-step-up-token": await d.alice.stepUp() }, proposal());
  assert.equal(res.statusCode, 403, res.body);
  assert.equal(res.json().error.code, "tenant_verification_pending");
  assert.equal((await inject("GET", PATH, d.alice.headers)).json().pending, null);
});

test("an impersonated session and a non-district-admin cannot propose", { skip: SKIP }, async () => {
  const d = await district();
  const imp = await ctx.signJWT({
    sub: d.alice.user.id,
    role: "DISTRICT_ADMIN",
    tenantId: d.tenantId,
    token_use: "access",
    sid: SID,
    impersonatedBy: randomUUID(),
  } as any);
  const res = await inject("POST", `${PATH}/proposals`, { authorization: `Bearer ${imp}`, "content-type": "application/json", "x-step-up-token": await d.alice.stepUp() }, proposal());
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().error.code, "policy.impersonation_refused");

  // A sponsor-org admin reaches the district console but cannot adopt this policy.
  const [ngo] = await ctx.db
    .insert(ctx.dbm.users)
    .values({ tenantId: d.tenantId, email: `sec4-ngo-${randomUUID().slice(0, 8)}@aivo.test`, name: "Nia", role: "NONPROFIT_ADMIN" } as any)
    .returning();
  const ngoBearer = await ctx.signJWT({ sub: ngo.id, role: "NONPROFIT_ADMIN", tenantId: d.tenantId, token_use: "access", sid: SID } as any);
  const ngoRes = await inject("POST", `${PATH}/proposals`, { authorization: `Bearer ${ngoBearer}`, "content-type": "application/json" }, proposal());
  assert.equal(ngoRes.statusCode, 403);
  assert.equal(ngoRes.json().error.code, "policy.district_admin_required");
});
