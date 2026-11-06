/**
 * Whole-learner (health & SEL) district policy — WP1 against a real Postgres
 * via Fastify.inject (harness as ws4-district-school.test.ts: step-up tokens
 * minted with the caller's sid/ctx, ADMIN_ENTERPRISE_STEP_UP_AUTH=1, the
 * delegated-RBAC flag on).
 *
 * Covers, in order: GET with no jurisdiction (200, nulls, never 404); the
 * jurisdiction section of PUT /api/district/settings (step-up, NCES
 * mismatch 422); the seeded federal pack in draft (pack.state "draft",
 * floors [], proposal 409 policy.pack_not_active); counsel's legal review +
 * activation through the WP5 routes and a tightened state pack; floors with
 * citations; a looser-than-floor proposal (422 + citation — acceptance 1);
 * a missing crisis protocol (422); a valid proposal (201, GET pending);
 * the proposer cannot approve (403 policy.same_approver — acceptance 2); no
 * grant → 403; with a whole_learner_policy:approve grant → 200 active;
 * supersession; reject; revoke; missing step-up → flat STEP_UP_REQUIRED; an
 * impersonated operator → 403; the retired featureOverrides key refused and
 * stripped; history with actors and citations; and both hash chains intact
 * (acceptance 7).
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL is never read or
 * set. Skipped without DATABASE_URL (identity-svc convention).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Read at import time by @aivo/security (dynamic imports below), so set first.
process.env.ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2 ??= "1";

const SKIP = !process.env.DATABASE_URL;
const SID = "66666666-6666-4666-8666-666666666666";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPE = "config:update";

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictWholeLearnerPolicyRoutes } = await import("../src/routes/district-whole-learner-policy.js");
  const { registerAdminWholeLearnerPackRoutes } = await import("../src/routes/admin-whole-learner-packs.js");
  const { ensureWholeLearnerSeedPacks } = await import("../src/lib/whole-learner-packs.js");
  const drizzle = await import("drizzle-orm");

  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictWholeLearnerPolicyRoutes(app);
  await registerAdminWholeLearnerPackRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `WL District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  async function user(tag: string, role: string, tenantId: string | null) {
    const [row] = await db
      .insert(dbm.users)
      .values({ email: `wl-${tag}-${stamp}@aivo.test`, name: `${tag} ${stamp.slice(-4)}`, role, tenantId, passwordHash: "x" } as any)
      .returning();
    return row;
  }
  const proposer = await user("proposer", "DISTRICT_ADMIN", tenant.id);
  const approver = await user("approver", "DISTRICT_ADMIN", tenant.id);
  const outsider = await user("outsider", "DISTRICT_ADMIN", tenant.id);
  const platformA = await user("platform-a", "PLATFORM_ADMIN", null);
  const platformB = await user("platform-b", "SECURITY", null);

  const access = (u: any, extra: Record<string, unknown> = {}) =>
    signJWT({ sub: u.id, role: u.role, email: u.email, name: u.name, ...(u.tenantId ? { tenantId: u.tenantId } : {}), token_use: "access", sid: SID, ...extra } as any);
  const stepUp = (u: any, tenantId: string | null = u.tenantId ?? null) =>
    signJWT({
      sub: u.id,
      purpose: "step-up",
      token_use: "step_up",
      stepUpCtx: { tenantId, role: u.role },
      sid: SID,
      scope: SCOPE,
      factor: "totp",
      jti: `wl-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    } as any);
  const headersFor = async (u: any, withStepUp: boolean, extra: Record<string, unknown> = {}) => {
    const h: Record<string, string> = { authorization: `Bearer ${await access(u, extra)}`, "content-type": "application/json" };
    if (withStepUp) h["x-step-up-token"] = await stepUp(u, (extra.tenantId as string | undefined) ?? u.tenantId ?? null);
    return h;
  };

  // The seeded US federal baseline is a platform-wide row: a previous run may
  // have activated it, so put it back to the shipped state for this run.
  const seeded = await ensureWholeLearnerSeedPacks(db);
  const federalId = seeded.packIds[0]!;
  await db
    .update(dbm.wholeLearnerPolicyPacks)
    .set({ state: "draft", legalReview: null, reviewedBy: null, reviewedAt: null, activatedBy: null, activatedAt: null, rollbackReason: null, importedBy: null })
    .where(drizzle.eq(dbm.wholeLearnerPolicyPacks.id, federalId));
  // Earlier runs' WY fixture packs must not pre-activate (or pre-populate)
  // the state layer: this run must see it "missing" until it imports one.
  await db
    .delete(dbm.wholeLearnerPolicyPacks)
    .where(drizzle.and(drizzle.eq(dbm.wholeLearnerPolicyPacks.jurisdiction, "US-WY"), drizzle.like(dbm.wholeLearnerPolicyPacks.sourceAuthority, "%test fixture%")));

  return { app, db, dbm, drizzle, tenant, proposer, approver, outsider, platformA, platformB, headersFor, stamp, federalId };
}

async function teardown(ctx: any) {
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
}

/** A tightened `US-WY` state pack from the shipped federal rules. */
async function statePackBody(version: string) {
  const { US_FEDERAL_BASELINE_PACK } = await import("@aivo/db");
  return {
    jurisdiction: "US-WY",
    layer: "state_required",
    version,
    sourceAuthority: "Wyoming statutes (test fixture — counsel to verify)",
    rules: US_FEDERAL_BASELINE_PACK.rules
      .filter((r) => r.topic !== "nutrition_general")
      .map((r) => ({
        ...r,
        ruleId: `us-wy.${r.topic}`,
        layer: "state_required",
        noticeLeadDays: r.topic === "feelings_checkin" ? 10 : r.noticeLeadDays,
        citations: [...r.citations, { authority: "WY (test)", citation: "Test fixture citation" }],
      })),
  };
}

function proposalFor(floors: any[], overrides: Record<string, Partial<any>> = {}, extra: Record<string, unknown> = {}) {
  return {
    topics: floors.map((f) => ({
      topic: f.topic,
      enabled: f.topic === "feelings_checkin" || f.topic === "human_growth_puberty",
      gradeBands: f.topic === "human_growth_puberty" ? ["g68"] : [...f.gradeBands],
      consentMode: f.consentMode,
      noticeLeadDays: f.noticeLeadDays,
      ...(overrides[f.topic] ?? {}),
    })),
    crisisProtocol: { responderRole: "School counselor", hours: "07:30–16:00 school days", afterHoursFallback: "988 Suicide & Crisis Lifeline" },
    boardPolicyRef: "Board Policy 5141.52",
    titleIvFunded: true,
    dpiaOnFile: false,
    attestation: true,
    ...extra,
  };
}

test("WP1: jurisdiction, pack lifecycle, floors, two-person policy, revoke, history and audit chains", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db, dbm, drizzle, tenant, proposer, approver, outsider, platformA, platformB, headersFor, stamp, federalId } = ctx;
  const POLICY = "/api/district/whole-learner/policy";
  const PACKS = "/api/admin/whole-learner/packs";
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const proposerH = await headersFor(proposer, false);

    // ── No jurisdiction: 200 with nulls, never 404 ──────────────────────
    const empty = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(empty.statusCode, 200, empty.body);
    assert.deepEqual(empty.json(), { jurisdiction: null, pack: null, floors: [], active: null, pending: null, viewerId: proposer.id });

    const history0 = await app.inject({ method: "GET", url: `${POLICY}/history`, headers: proposerH });
    assert.equal(history0.statusCode, 200);
    assert.deepEqual(history0.json(), { versions: [] });

    // ── Jurisdiction on PUT settings ─────────────────────────────────────
    const ncesId = `T${String(Date.now()).slice(-9)}`;
    await db.insert(dbm.ncesDistricts).values({ ncesId, name: `Test LEA ${stamp}`, state: "CA" } as any);

    const noStepUp = await app.inject({ method: "PUT", url: "/api/district/settings", headers: proposerH, payload: { jurisdiction: { country: "US", subdivision: "WY" } } });
    assert.equal(noStepUp.statusCode, 403, noStepUp.body);
    assert.equal(noStepUp.json().code, "STEP_UP_REQUIRED");
    assert.equal(typeof noStepUp.json().error, "string", "STEP_UP_REQUIRED stays flat");

    const mismatch = await app.inject({
      method: "PUT",
      url: "/api/district/settings",
      headers: await headersFor(proposer, true),
      payload: { jurisdiction: { country: "US", subdivision: "WY", ncesId } },
    });
    assert.equal(mismatch.statusCode, 422, mismatch.body);
    assert.equal(mismatch.json().error.code, "policy.jurisdiction_mismatch");
    assert.equal(mismatch.json().error.ncesState, "CA");

    const noSubdivision = await app.inject({
      method: "PUT",
      url: "/api/district/settings",
      headers: await headersFor(proposer, true),
      payload: { jurisdiction: { country: "US" } },
    });
    assert.equal(noSubdivision.statusCode, 400, noSubdivision.body);
    assert.equal(noSubdivision.json().error.code, "policy.invalid_jurisdiction");

    await db.update(dbm.ncesDistricts).set({ state: "WY" }).where(drizzle.eq(dbm.ncesDistricts.ncesId, ncesId));
    const setJ = await app.inject({
      method: "PUT",
      url: "/api/district/settings",
      headers: await headersFor(proposer, true),
      payload: { jurisdiction: { country: "US", subdivision: "wy", ncesId } },
    });
    assert.equal(setJ.statusCode, 200, setJ.body);
    assert.equal(setJ.json().jurisdictionCountry, "US");
    assert.equal(setJ.json().jurisdictionSubdivision, "WY");
    assert.ok(setJ.json().jurisdictionVerifiedAt, "verified against NCES");
    assert.equal(setJ.json().operation?.persistenceStatus, "committed");
    assert.ok(UUID_RE.test(setJ.json().receipt?.operationId));

    const settings = await app.inject({ method: "GET", url: "/api/district/settings", headers: proposerH });
    assert.equal(settings.statusCode, 200);
    assert.equal(settings.json().jurisdiction.country, "US");
    assert.equal(settings.json().jurisdiction.subdivision, "WY");
    assert.equal(settings.json().jurisdiction.label, "Wyoming, United States");
    assert.equal(settings.json().jurisdiction.source, "configured");

    // ── Retired override key: refused on write, stripped from storage ───
    const retired = await app.inject({
      method: "PUT",
      url: "/api/district/settings",
      headers: proposerH,
      payload: { featureOverrides: { wholeLearnerSensitiveContent: { approved: true } } },
    });
    assert.equal(retired.statusCode, 403, retired.body);
    assert.equal(retired.json().error, "platform_governed_flag");
    assert.deepEqual(retired.json().keys, ["wholeLearnerSensitiveContent"]);
    await db
      .update(dbm.districtSettings)
      .set({ featureOverrides: { wholeLearnerSensitiveContent: { approved: true }, keep: true } })
      .where(drizzle.eq(dbm.districtSettings.tenantId, tenant.id));
    const stripped = await app.inject({ method: "PUT", url: "/api/district/settings", headers: proposerH, payload: { featureOverrides: { keep: true } } });
    assert.equal(stripped.statusCode, 200, stripped.body);
    const [storedRow] = await db.select().from(dbm.districtSettings).where(drizzle.eq(dbm.districtSettings.tenantId, tenant.id));
    assert.deepEqual(storedRow.featureOverrides, { keep: true });
    assert.equal(storedRow.jurisdictionCountry, "US", "an unrelated settings write keeps the jurisdiction");

    // ── Seeded federal pack still draft: fail closed ─────────────────────
    const draftView = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(draftView.statusCode, 200);
    assert.deepEqual(draftView.json().jurisdiction, { country: "US", subdivision: "WY", label: "Wyoming, United States" });
    assert.equal(draftView.json().pack?.id, federalId);
    assert.equal(draftView.json().pack?.state, "draft");
    assert.equal(draftView.json().pack?.reviewedBy, null);
    assert.deepEqual(draftView.json().floors, []);

    const blocked = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: {} });
    assert.equal(blocked.statusCode, 409, blocked.body);
    assert.equal(blocked.json().error.code, "policy.pack_not_active");
    assert.equal(blocked.json().error.blocking.layer, "federal_baseline");
    assert.equal(blocked.json().error.blocking.state, "draft");

    // ── Counsel: legal review + activate the federal pack (WP5) ─────────
    const review = await app.inject({
      method: "POST",
      url: `${PACKS}/${federalId}/legal-review`,
      headers: await headersFor(platformB, true),
      payload: { approverName: "Counsel B", approverRole: "Outside counsel", sourceDocuments: ["PPRA memo 2026-11"], effectiveStart: "2026-11-01" },
    });
    assert.equal(review.statusCode, 200, review.body);
    assert.equal(review.json().state, "approved");
    const activate = await app.inject({ method: "POST", url: `${PACKS}/${federalId}/activate`, headers: await headersFor(platformA, true), payload: {} });
    assert.equal(activate.statusCode, 200, activate.body);
    assert.equal(activate.json().state, "active");

    // State layer missing: still fail closed (D4), the card names the national pack.
    const missingState = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(missingState.json().pack?.id, federalId);
    assert.equal(missingState.json().pack?.state, "missing");
    assert.equal(missingState.json().pack?.reviewedBy, "Counsel B");
    assert.deepEqual(missingState.json().floors, []);
    const blockedState = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: {} });
    assert.equal(blockedState.statusCode, 409);
    assert.equal(blockedState.json().error.blocking.layer, "state_required");
    assert.equal(blockedState.json().error.blocking.state, "missing");

    // Import + review + activate a tightened WY pack.
    const imported = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(platformA, true), payload: await statePackBody(`wy-${stamp}`) });
    assert.equal(imported.statusCode, 201, imported.body);
    assert.equal(imported.json().state, "draft");
    const wyId = imported.json().id;
    const wyReview = await app.inject({
      method: "POST",
      url: `${PACKS}/${wyId}/legal-review`,
      headers: await headersFor(platformB, true),
      payload: { approverName: "Counsel B", approverRole: "Outside counsel", sourceDocuments: ["WY memo"] },
    });
    assert.equal(wyReview.statusCode, 200, wyReview.body);
    const wyActivate = await app.inject({ method: "POST", url: `${PACKS}/${wyId}/activate`, headers: await headersFor(platformA, true), payload: {} });
    assert.equal(wyActivate.statusCode, 200, wyActivate.body);

    // ── Floors with citations ────────────────────────────────────────────
    const ready = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(ready.statusCode, 200);
    const view = ready.json();
    assert.equal(view.pack.id, wyId, "the most specific applicable pack");
    assert.equal(view.pack.state, "active");
    assert.equal(view.floors.length, 6);
    const checkin = view.floors.find((f: any) => f.topic === "feelings_checkin");
    assert.equal(checkin.consentMode, "parent_opt_in_written");
    assert.equal(checkin.noticeLeadDays, 10, "state layer tightened the lead time");
    assert.ok(checkin.citations.some((c: any) => c.authority === "PPRA"));
    assert.ok(checkin.citations.some((c: any) => c.authority === "WY (test)"));
    assert.equal(checkin.crisisProtocolRequired, true);

    // ── Acceptance 1: looser than floor → 422 with the citation ─────────
    const looser = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals`,
      headers: await headersFor(proposer, true),
      payload: proposalFor(view.floors, { feelings_checkin: { consentMode: "notice_opt_out" } }, { titleIvFunded: false }),
    });
    assert.equal(looser.statusCode, 422, looser.body);
    assert.equal(looser.json().error.code, "policy.looser_than_floor");
    assert.equal(looser.json().error.topic, "feelings_checkin");
    assert.equal(looser.json().error.field, "consentMode");
    assert.ok(looser.json().error.ruleId, "the floor rule id");
    assert.ok(looser.json().error.citation?.authority, "the citation is returned");
    assert.ok(looser.json().error.citation?.citation);

    const shortLead = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals`,
      headers: await headersFor(proposer, true),
      payload: proposalFor(view.floors, { feelings_checkin: { noticeLeadDays: 3 } }),
    });
    assert.equal(shortLead.statusCode, 422);
    assert.equal(shortLead.json().error.field, "noticeLeadDays");
    assert.equal(shortLead.json().error.ruleId, "us-wy.feelings_checkin", "the state rule that set the floor is cited");

    // ── Crisis protocol missing with feelings_checkin → 422 ─────────────
    const noCrisis = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals`,
      headers: await headersFor(proposer, true),
      payload: proposalFor(view.floors, {}, { crisisProtocol: null }),
    });
    assert.equal(noCrisis.statusCode, 422, noCrisis.body);
    assert.equal(noCrisis.json().error.code, "policy.crisis_protocol_required");
    assert.deepEqual(noCrisis.json().error.topics, ["feelings_checkin"]);

    const malformed = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: { topics: [] } });
    assert.equal(malformed.statusCode, 400);
    assert.equal(malformed.json().error.code, "policy.invalid_proposal");

    // ── Missing step-up on a proposal → flat STEP_UP_REQUIRED ───────────
    const noSu = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: proposerH, payload: proposalFor(view.floors) });
    assert.equal(noSu.statusCode, 403);
    assert.equal(noSu.json().code, "STEP_UP_REQUIRED");
    assert.equal(noSu.json().scope, SCOPE);

    // ── Impersonated operator → 403 ──────────────────────────────────────
    const impersonated = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals`,
      headers: await headersFor(proposer, true, { impersonatedBy: platformA.id }),
      payload: proposalFor(view.floors),
    });
    assert.equal(impersonated.statusCode, 403, impersonated.body);
    assert.equal(impersonated.json().error.code, "policy.impersonation_not_allowed");

    // ── Valid proposal → 201, GET pending ───────────────────────────────
    const proposed = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: proposalFor(view.floors) });
    assert.equal(proposed.statusCode, 201, proposed.body);
    const v1 = proposed.json();
    assert.equal(v1.state, "proposed");
    assert.equal(v1.version, 1);
    assert.deepEqual(v1.proposedBy, { id: proposer.id, name: proposer.name });
    assert.equal(v1.decidedBy, null);
    assert.equal(v1.boardPolicyRef, "Board Policy 5141.52");
    assert.equal(v1.topics.length, 6);
    assert.equal(v1.operation.persistenceStatus, "committed");
    assert.equal(v1.operation.auditStatus, "confirmed");

    const pendingView = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(pendingView.json().pending?.id, v1.id);
    assert.equal(pendingView.json().active, null);

    const dup = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: proposalFor(view.floors) });
    assert.equal(dup.statusCode, 409, dup.body);
    assert.equal(dup.json().error.code, "policy.version_conflict");

    // ── Grants: proposer + approver hold whole_learner_policy:approve ───
    for (const u of [proposer, approver]) {
      await db.insert(dbm.delegatedAdminGrants).values({
        tenantId: tenant.id,
        userId: u.id,
        permission: "whole_learner_policy:approve",
        scopeType: "district",
        scopeId: tenant.id,
        grantedBy: platformA.id,
      } as any);
    }

    // Acceptance 2: the proposer cannot approve their own proposal.
    const self = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(proposer, true), payload: { approverName: "Pat Proposer" } });
    assert.equal(self.statusCode, 403, self.body);
    assert.equal(self.json().error.code, "policy.same_approver");

    // A different user WITHOUT the grant → 403 (flat permission_denied).
    const noGrant = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(outsider, true), payload: { approverName: "Olive Outsider" } });
    assert.equal(noGrant.statusCode, 403, noGrant.body);
    assert.equal(noGrant.json().code, "permission_denied");

    // Approver without step-up → flat STEP_UP_REQUIRED.
    const approveNoSu = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(approver, false), payload: { approverName: "Alex Approver" } });
    assert.equal(approveNoSu.statusCode, 403);
    assert.equal(approveNoSu.json().code, "STEP_UP_REQUIRED");

    const shortName = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(approver, true), payload: { approverName: "A" } });
    assert.equal(shortName.statusCode, 400);
    assert.equal(shortName.json().error.code, "policy.approver_name_required");

    const unknown = await app.inject({ method: "POST", url: `${POLICY}/proposals/${randomUUID()}/approve`, headers: await headersFor(approver, true), payload: { approverName: "Alex Approver" } });
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.json().error.code, "policy.proposal_not_found");

    // With the grant → 200 active.
    const approved = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(approver, true), payload: { approverName: "Alex Approver" } });
    assert.equal(approved.statusCode, 200, approved.body);
    assert.equal(approved.json().state, "active");
    assert.deepEqual(approved.json().decidedBy, { id: approver.id, name: "Alex Approver" });
    assert.ok(approved.json().effectiveFrom);
    assert.ok(approved.json().decidedAt);

    const activeView = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(activeView.json().active?.id, v1.id);
    assert.equal(activeView.json().active?.state, "active");
    assert.equal(activeView.json().pending, null);

    const decideAgain = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v1.id}/approve`, headers: await headersFor(approver, true), payload: { approverName: "Alex Approver" } });
    assert.equal(decideAgain.statusCode, 409);
    assert.equal(decideAgain.json().error.code, "policy.version_conflict");

    // ── Second version supersedes the first ──────────────────────────────
    const proposed2 = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals`,
      headers: await headersFor(proposer, true),
      payload: proposalFor(view.floors, { human_growth_puberty: { enabled: false } }),
    });
    assert.equal(proposed2.statusCode, 201, proposed2.body);
    const v2 = proposed2.json();
    assert.equal(v2.version, 2);
    const approved2 = await app.inject({ method: "POST", url: `${POLICY}/proposals/${v2.id}/approve`, headers: await headersFor(approver, true), payload: { approverName: "Alex Approver" } });
    assert.equal(approved2.statusCode, 200, approved2.body);
    const [v1Row] = await db.select().from(dbm.districtWholeLearnerPolicies).where(drizzle.eq(dbm.districtWholeLearnerPolicies.id, v1.id));
    assert.equal(v1Row.state, "superseded");
    assert.ok(v1Row.supersededAt);
    const afterSupersede = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(afterSupersede.json().active?.id, v2.id);

    // ── Reject a third proposal ──────────────────────────────────────────
    const proposed3 = await app.inject({ method: "POST", url: `${POLICY}/proposals`, headers: await headersFor(proposer, true), payload: proposalFor(view.floors) });
    assert.equal(proposed3.statusCode, 201, proposed3.body);
    const rejected = await app.inject({
      method: "POST",
      url: `${POLICY}/proposals/${proposed3.json().id}/reject`,
      headers: await headersFor(approver, true),
      payload: { approverName: "Alex Approver", rejectionReason: "Board has not adopted the policy yet" },
    });
    assert.equal(rejected.statusCode, 200, rejected.body);
    assert.equal(rejected.json().state, "rejected");
    assert.equal(rejected.json().rejectionReason, "Board has not adopted the policy yet");
    const afterReject = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(afterReject.json().pending, null);
    assert.equal(afterReject.json().active?.id, v2.id);

    // ── Revoke: one person, step-up ──────────────────────────────────────
    const revokeNoSu = await app.inject({ method: "POST", url: `${POLICY}/revoke`, headers: proposerH, payload: {} });
    assert.equal(revokeNoSu.statusCode, 403);
    assert.equal(revokeNoSu.json().code, "STEP_UP_REQUIRED");
    const revoked = await app.inject({ method: "POST", url: `${POLICY}/revoke`, headers: await headersFor(proposer, true), payload: { reason: "Pausing for the board" } });
    assert.equal(revoked.statusCode, 200, revoked.body);
    assert.equal(revoked.json().state, "revoked");
    assert.equal(revoked.json().id, v2.id);
    assert.equal(revoked.json().revokedBy?.id, proposer.id);
    const afterRevoke = await app.inject({ method: "GET", url: POLICY, headers: proposerH });
    assert.equal(afterRevoke.json().active, null);
    const revokeAgain = await app.inject({ method: "POST", url: `${POLICY}/revoke`, headers: await headersFor(proposer, true), payload: {} });
    assert.equal(revokeAgain.statusCode, 409);
    assert.equal(revokeAgain.json().error.code, "policy.nothing_active");

    // ── History: every version, newest first, actors and citations ──────
    const history = await app.inject({ method: "GET", url: `${POLICY}/history`, headers: proposerH });
    assert.equal(history.statusCode, 200);
    const versions = history.json().versions;
    assert.deepEqual(versions.map((v: any) => v.version), [3, 2, 1]);
    assert.deepEqual(versions.map((v: any) => v.state), ["rejected", "revoked", "superseded"]);
    for (const v of versions) {
      assert.equal(v.proposedBy.id, proposer.id);
      assert.ok(v.proposedBy.name);
      assert.equal(v.decidedBy.id, approver.id);
      assert.equal(v.decidedBy.name, "Alex Approver");
      assert.ok(Array.isArray(v.citations) && v.citations.length > 0, "citations from the floor snapshot");
      assert.ok(v.citations.some((c: any) => c.authority === "PPRA"));
    }
    assert.equal(versions[1].revokedBy.id, proposer.id);
    assert.ok(versions[1].revokedBy.name);

    // ── Acceptance 7: both hash chains verify ────────────────────────────
    const adminChain = await dbm.verifyAuditChainRange(db, "admin_audit_log");
    assert.equal(adminChain.intact, true, JSON.stringify(adminChain));
    assert.ok(adminChain.checkedRows > 0);
    const activityChain = await dbm.verifyAuditChainRange(db, "district_activity_log");
    assert.equal(activityChain.intact, true, JSON.stringify(activityChain));

    const audits = await db
      .select({ action: dbm.adminAuditLog.action })
      .from(dbm.adminAuditLog)
      .where(drizzle.eq(dbm.adminAuditLog.tenantId, tenant.id));
    const actions = new Set(audits.map((a: any) => a.action));
    for (const a of [
      "district.settings.jurisdiction_set",
      "whole_learner_policy.proposed",
      "whole_learner_policy.approved",
      "whole_learner_policy.rejected",
      "whole_learner_policy.revoked",
      "district_whole_learner_policy_view",
    ]) {
      assert.ok(actions.has(a), `admin_audit_log has ${a}`);
    }
    const activity = await db
      .select({ action: dbm.districtActivityLog.action })
      .from(dbm.districtActivityLog)
      .where(drizzle.eq(dbm.districtActivityLog.tenantId, tenant.id));
    const activityActions = new Set(activity.map((a: any) => a.action));
    for (const a of ["settings.jurisdiction_set", "whole_learner_policy.proposed", "whole_learner_policy.approved", "whole_learner_policy.rejected", "whole_learner_policy.revoked"]) {
      assert.ok(activityActions.has(a), `district_activity_log has ${a}`);
    }
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
    await teardown(ctx);
  }
});

test("WP1: the policy routes are tenant-gated and mounted", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictWholeLearnerPolicyRoutes } = await import("../src/routes/district-whole-learner-policy.js");
  const app = Fastify();
  (app as any).db = {};
  registerDistrictTenantScope(app);
  await registerDistrictWholeLearnerPolicyRoutes(app);
  await app.ready();
  try {
    const routes: Array<[string, string]> = [
      ["GET", "/api/district/whole-learner/policy"],
      ["GET", "/api/district/whole-learner/policy/history"],
      ["POST", "/api/district/whole-learner/policy/proposals"],
      ["POST", "/api/district/whole-learner/policy/proposals/:id/approve"],
      ["POST", "/api/district/whole-learner/policy/proposals/:id/reject"],
      ["POST", "/api/district/whole-learner/policy/revoke"],
    ];
    for (const [method, url] of routes) {
      assert.ok((app as any).hasRoute({ method, url }), `${method} ${url} mounted`);
      const res = await app.inject({ method: method as any, url: url.replace(":id", randomUUID()), headers: { "content-type": "application/json" }, payload: method === "POST" ? "{}" : undefined });
      assert.equal(res.statusCode, 401, `${method} ${url} rejects an unauthenticated request`);
    }
  } finally {
    await app.close();
  }
});
