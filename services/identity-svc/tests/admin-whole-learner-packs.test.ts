/**
 * Whole-learner policy packs — the platform lifecycle (plan WP5) against a
 * real Postgres via Fastify.inject, with step-up tokens minted for the
 * platform caller (tenant-less ctx) and ADMIN_ENTERPRISE_STEP_UP_AUTH=1.
 *
 * Uses the FICTIONAL jurisdiction ZZ / ZZ-QQ so it never touches the shipped
 * US baseline row (the district suite owns that one). Covers: the guard
 * (role + compliance:manage, flat STEP_UP_REQUIRED); import validation
 * (422 pack.invalid with every issue); a looser state pack refused with the
 * lower rule's citation (422 pack.tighten_only_violation); the importer
 * cannot sign the legal review (403 pack.same_reviewer); draft → approved →
 * active; a new version retires the prior active; rollback restores it; the
 * hash-chained platform audit records every step and no outbox row is
 * written (nothing drains a pack event yet). Skipped without DATABASE_URL.
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL is never read or
 * set: an active pack lets a district propose; it serves nothing by itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const SID = "77777777-7777-4777-8777-777777777777";
const SCOPE = "config:update";
const PACKS = "/api/admin/whole-learner/packs";

function rule(topic: string, layer: string, overrides: Record<string, unknown> = {}) {
  return {
    ruleId: `${layer === "federal_baseline" ? "zz" : "zz-qq"}.${topic}`,
    layer,
    topic,
    allowed: true,
    gradeBands: ["g35", "g68", "g912"],
    consentMode: "parent_opt_in_written",
    noticeLeadDays: 0,
    annualNoticeRequired: true,
    parentInspectionRequired: true,
    rightsTransferAge: 18,
    shareRecipients: ["parent_with_record_rights", "counselor"],
    crisisProtocolRequired: topic === "feelings_checkin",
    dpiaRequired: false,
    retentionMaxDays: 365,
    analyticsAllowed: false,
    citations: [{ authority: "ZZ statute (fictional)", citation: `ZZ Code §${topic.length}` }],
    severity: "blocking",
    ...overrides,
  };
}

const TOPICS = ["feelings_checkin", "mental_health_literacy", "human_growth_puberty", "relationships_sexual_health", "substance_use", "personal_safety_abuse_prevention"];

function federalPack(version: string) {
  return {
    jurisdiction: "ZZ",
    layer: "federal_baseline",
    version,
    sourceAuthority: "ZZ national statutes (fictional test fixture)",
    rules: TOPICS.map((t) => rule(t, "federal_baseline")),
  };
}

function statePack(version: string, overrides: Record<string, Record<string, unknown>> = {}) {
  return {
    jurisdiction: "ZZ-QQ",
    layer: "state_required",
    version,
    sourceAuthority: "ZZ-QQ provincial statutes (fictional test fixture)",
    rules: TOPICS.map((t) => rule(t, "state_required", overrides[t] ?? {})),
  };
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerAdminWholeLearnerPackRoutes } = await import("../src/routes/admin-whole-learner-packs.js");
  const drizzle = await import("drizzle-orm");

  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerAdminWholeLearnerPackRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  async function user(tag: string, role: string) {
    const [row] = await db
      .insert(dbm.users)
      .values({ email: `wlp-${tag}-${stamp}@aivo.test`, name: `${tag} ${stamp.slice(-4)}`, role, tenantId: null, passwordHash: "x" } as any)
      .returning();
    return row;
  }
  const importer = await user("importer", "PLATFORM_ADMIN");
  const reviewer = await user("reviewer", "SECURITY");
  const support = await user("support", "SUPPORT");

  const access = (u: any) => signJWT({ sub: u.id, role: u.role, email: u.email, name: u.name, token_use: "access", sid: SID } as any);
  const stepUp = (u: any) =>
    signJWT({
      sub: u.id,
      purpose: "step-up",
      token_use: "step_up",
      stepUpCtx: { tenantId: null, role: u.role },
      sid: SID,
      scope: SCOPE,
      factor: "totp",
      jti: `wlp-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    } as any);
  const headersFor = async (u: any, withStepUp: boolean) => {
    const h: Record<string, string> = { authorization: `Bearer ${await access(u)}`, "content-type": "application/json" };
    if (withStepUp) h["x-step-up-token"] = await stepUp(u);
    return h;
  };

  // Earlier runs' ZZ fixtures must not hold the active slot.
  await db
    .delete(dbm.wholeLearnerPolicyPacks)
    .where(drizzle.like(dbm.wholeLearnerPolicyPacks.sourceAuthority, "%fictional test fixture%"));

  return { app, db, dbm, drizzle, importer, reviewer, support, headersFor, stamp };
}

test("WP5: import, legal review (two people), activate, retire, rollback and the activated event", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { app, db, dbm, drizzle, importer, reviewer, support, headersFor, stamp } = ctx;
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    // ── Guard ────────────────────────────────────────────────────────────
    const anon = await app.inject({ method: "GET", url: PACKS });
    assert.equal(anon.statusCode, 401);
    const noPermission = await app.inject({ method: "GET", url: PACKS, headers: await headersFor(support, false) });
    assert.equal(noPermission.statusCode, 403, noPermission.body);
    assert.equal(noPermission.json().code, "permission_denied");
    const noStepUp = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, false), payload: federalPack(`v1-${stamp}`) });
    assert.equal(noStepUp.statusCode, 403, noStepUp.body);
    assert.equal(noStepUp.json().code, "STEP_UP_REQUIRED");
    assert.equal(typeof noStepUp.json().error, "string");

    // ── Import validation ────────────────────────────────────────────────
    const bad = federalPack(`bad-${stamp}`) as any;
    bad.rules[0] = { ...bad.rules[0], consentMode: "ask_nicely", citations: [] };
    bad.rules.push({ ...bad.rules[1] });
    const invalid = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, true), payload: bad });
    assert.equal(invalid.statusCode, 422, invalid.body);
    assert.equal(invalid.json().error.code, "pack.invalid");
    const issues: string[] = invalid.json().error.issues;
    assert.ok(issues.some((i) => /consentMode/.test(i)), issues.join("; "));
    assert.ok(issues.some((i) => /citation/.test(i)), issues.join("; "));
    assert.ok(issues.some((i) => /more than once/.test(i)), issues.join("; "));

    const wrongLayer = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, true), payload: { ...federalPack(`x-${stamp}`), jurisdiction: "ZZ-QQ" } });
    assert.equal(wrongLayer.statusCode, 422);
    assert.ok(wrongLayer.json().error.issues.some((i: string) => /federal_baseline pack names a country/.test(i)));

    // ── Federal v1: import (A) → review (B) → activate ───────────────────
    const v1 = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, true), payload: federalPack(`v1-${stamp}`) });
    assert.equal(v1.statusCode, 201, v1.body);
    assert.equal(v1.json().state, "draft");
    assert.equal(v1.json().importedBy, importer.id);
    assert.equal(v1.json().operation.persistenceStatus, "committed");
    assert.ok(/\/platform\/receipts\//.test(v1.json().operation.receiptPath), "platform receipt path");
    const v1Id = v1.json().id;

    const dupVersion = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, true), payload: federalPack(`v1-${stamp}`) });
    assert.equal(dupVersion.statusCode, 409, dupVersion.body);
    assert.equal(dupVersion.json().error.code, "pack.version_exists");

    const reviewBody = { approverName: "Counsel Q", approverRole: "Outside counsel", sourceDocuments: ["ZZ memo 1"], effectiveStart: "2026-11-01", limitations: "Fictional." };
    const sameReviewer = await app.inject({ method: "POST", url: `${PACKS}/${v1Id}/legal-review`, headers: await headersFor(importer, true), payload: reviewBody });
    assert.equal(sameReviewer.statusCode, 403, sameReviewer.body);
    assert.equal(sameReviewer.json().error.code, "pack.same_reviewer");

    const badReview = await app.inject({ method: "POST", url: `${PACKS}/${v1Id}/legal-review`, headers: await headersFor(reviewer, true), payload: { approverName: "C" } });
    assert.equal(badReview.statusCode, 400);
    assert.equal(badReview.json().error.code, "pack.invalid_review");

    const activateDraft = await app.inject({ method: "POST", url: `${PACKS}/${v1Id}/activate`, headers: await headersFor(importer, true), payload: {} });
    assert.equal(activateDraft.statusCode, 409);
    assert.equal(activateDraft.json().error.code, "pack.wrong_state");

    const reviewed = await app.inject({ method: "POST", url: `${PACKS}/${v1Id}/legal-review`, headers: await headersFor(reviewer, true), payload: reviewBody });
    assert.equal(reviewed.statusCode, 200, reviewed.body);
    assert.equal(reviewed.json().state, "approved");
    assert.equal(reviewed.json().reviewedBy, reviewer.id);
    assert.equal(reviewed.json().legalReview.approverName, "Counsel Q");
    assert.equal(reviewed.json().effectiveStart, "2026-11-01");

    const activated = await app.inject({ method: "POST", url: `${PACKS}/${v1Id}/activate`, headers: await headersFor(importer, true), payload: {} });
    assert.equal(activated.statusCode, 200, activated.body);
    assert.equal(activated.json().state, "active");
    assert.equal(activated.json().activatedBy, importer.id);
    assert.deepEqual(activated.json().retired, []);

    // No outbox row: nothing drains a pack event yet, and a row no drain claims
    // would sit pending forever. The hash-chained platform audit (asserted
    // below) is the durable record of the activation.
    const outboxAfterActivate = await db.select().from(dbm.adaptiveEventOutbox).where(drizzle.eq(dbm.adaptiveEventOutbox.aggregateId, v1Id));
    assert.equal(outboxAfterActivate.length, 0, "a pack activation writes no outbox row");

    // ── A looser state pack is refused with the lower rule's citation ───
    const looser = await app.inject({
      method: "POST",
      url: `${PACKS}/import`,
      headers: await headersFor(importer, true),
      payload: statePack(`qq-loose-${stamp}`, { feelings_checkin: { consentMode: "notice_opt_out" }, substance_use: { gradeBands: ["k2", "g35", "g68", "g912"] } }),
    });
    assert.equal(looser.statusCode, 422, looser.body);
    assert.equal(looser.json().error.code, "pack.tighten_only_violation");
    assert.equal(looser.json().error.lowerPackId, v1Id);
    const violations = looser.json().error.violations;
    assert.ok(violations.some((v: any) => v.topic === "feelings_checkin" && v.field === "consentMode" && v.floorRuleId === "zz.feelings_checkin"));
    assert.ok(violations.some((v: any) => v.topic === "substance_use" && v.field === "gradeBands"));
    assert.equal(violations[0].citation.authority, "ZZ statute (fictional)");

    // A tightened one is imported, reviewed and activated.
    const qq = await app.inject({
      method: "POST",
      url: `${PACKS}/import`,
      headers: await headersFor(importer, true),
      payload: statePack(`qq-${stamp}`, { feelings_checkin: { noticeLeadDays: 14 }, human_growth_puberty: { gradeBands: ["g68", "g912"] } }),
    });
    assert.equal(qq.statusCode, 201, qq.body);
    const qqId = qq.json().id;
    assert.equal((await app.inject({ method: "POST", url: `${PACKS}/${qqId}/legal-review`, headers: await headersFor(reviewer, true), payload: reviewBody })).statusCode, 200);
    const qqActive = await app.inject({ method: "POST", url: `${PACKS}/${qqId}/activate`, headers: await headersFor(importer, true), payload: {} });
    assert.equal(qqActive.statusCode, 200, qqActive.body);

    // ── Federal v2 retires v1; rollback restores it ──────────────────────
    const v2 = await app.inject({ method: "POST", url: `${PACKS}/import`, headers: await headersFor(importer, true), payload: federalPack(`v2-${stamp}`) });
    assert.equal(v2.statusCode, 201, v2.body);
    const v2Id = v2.json().id;
    assert.equal((await app.inject({ method: "POST", url: `${PACKS}/${v2Id}/legal-review`, headers: await headersFor(reviewer, true), payload: reviewBody })).statusCode, 200);
    const v2Active = await app.inject({ method: "POST", url: `${PACKS}/${v2Id}/activate`, headers: await headersFor(importer, true), payload: {} });
    assert.equal(v2Active.statusCode, 200, v2Active.body);
    assert.equal(v2Active.json().state, "active");
    assert.deepEqual(v2Active.json().retired.map((r: any) => r.id), [v1Id]);
    const v1AfterV2 = await app.inject({ method: "GET", url: `${PACKS}/${v1Id}`, headers: await headersFor(reviewer, false) });
    assert.equal(v1AfterV2.json().state, "retired");

    const list = await app.inject({ method: "GET", url: `${PACKS}?jurisdiction=ZZ&state=active`, headers: await headersFor(reviewer, false) });
    assert.equal(list.statusCode, 200);
    assert.deepEqual(list.json().packs.map((p: any) => p.id), [v2Id]);

    const noReason = await app.inject({ method: "POST", url: `${PACKS}/${v2Id}/rollback`, headers: await headersFor(importer, true), payload: {} });
    assert.equal(noReason.statusCode, 400);
    assert.equal(noReason.json().error.code, "pack.reason_required");

    const rolledBack = await app.inject({ method: "POST", url: `${PACKS}/${v2Id}/rollback`, headers: await headersFor(importer, true), payload: { reason: "Counsel withdrew the v2 reading" } });
    assert.equal(rolledBack.statusCode, 200, rolledBack.body);
    assert.equal(rolledBack.json().state, "rolled_back");
    assert.equal(rolledBack.json().rollbackReason, "Counsel withdrew the v2 reading");
    assert.equal(rolledBack.json().restored?.id, v1Id);
    assert.equal(rolledBack.json().restored?.state, "active");
    const v1Restored = await app.inject({ method: "GET", url: `${PACKS}/${v1Id}`, headers: await headersFor(reviewer, false) });
    assert.equal(v1Restored.json().state, "active");

    const outboxAfterRollback = await db
      .select()
      .from(dbm.adaptiveEventOutbox)
      .where(drizzle.inArray(dbm.adaptiveEventOutbox.aggregateId, [v1Id, v2Id]));
    assert.equal(outboxAfterRollback.length, 0, "a rollback and its restore write no outbox row either");

    const rollbackAgain = await app.inject({ method: "POST", url: `${PACKS}/${v2Id}/rollback`, headers: await headersFor(importer, true), payload: { reason: "again" } });
    assert.equal(rollbackAgain.statusCode, 409);
    assert.equal(rollbackAgain.json().error.code, "pack.wrong_state");

    const missing = await app.inject({ method: "GET", url: `${PACKS}/${randomUUID()}`, headers: await headersFor(reviewer, false) });
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json().error.code, "pack.not_found");

    // Every mutation left a hash-chained platform audit row (tenant NULL).
    const audits = await db
      .select({ action: dbm.adminAuditLog.action, tenantId: dbm.adminAuditLog.tenantId })
      .from(dbm.adminAuditLog)
      .where(drizzle.inArray(dbm.adminAuditLog.resourceId, [v1Id, v2Id, qqId]));
    const actions = new Set(audits.map((a: any) => a.action));
    for (const a of ["whole_learner_pack.imported", "whole_learner_pack.legal_reviewed", "whole_learner_pack.activated", "whole_learner_pack.rolled_back"]) {
      assert.ok(actions.has(a), `admin_audit_log has ${a}`);
    }
    assert.ok(audits.every((a: any) => a.tenantId === null), "platform-scoped audit rows");
    const chain = await dbm.verifyAuditChainRange(db, "admin_audit_log");
    assert.equal(chain.intact, true, JSON.stringify(chain));
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
    await ctx.app.close();
    await ctx.dbm.closeDb(ctx.db);
  }
});

test("WP5: every pack route is mounted and refuses an unauthenticated request", async () => {
  const Fastify = (await import("fastify")).default;
  const { registerAdminWholeLearnerPackRoutes } = await import("../src/routes/admin-whole-learner-packs.js");
  const app = Fastify();
  (app as any).db = {};
  await registerAdminWholeLearnerPackRoutes(app);
  await app.ready();
  try {
    const routes: Array<[string, string]> = [
      ["GET", "/api/admin/whole-learner/packs"],
      ["GET", "/api/admin/whole-learner/packs/:id"],
      ["POST", "/api/admin/whole-learner/packs/import"],
      ["POST", "/api/admin/whole-learner/packs/:id/legal-review"],
      ["POST", "/api/admin/whole-learner/packs/:id/activate"],
      ["POST", "/api/admin/whole-learner/packs/:id/rollback"],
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

test("WP5: parsePackImport reports every structural issue and normalises a good pack", async () => {
  const { parsePackImport, parseLegalReview } = await import("../src/routes/admin-whole-learner-packs.js");
  const good = parsePackImport({ ...federalPack("1.0"), jurisdiction: "zz" });
  assert.ok(good.ok);
  if (good.ok) {
    assert.equal(good.value.jurisdiction, "ZZ");
    assert.equal(good.value.rules.length, TOPICS.length);
    assert.equal(good.value.effectiveStart, null);
  }
  const badBody = parsePackImport({ jurisdiction: "usa", layer: "county", version: "", sourceAuthority: "", rules: [], state: "active", effectiveStart: "soon" });
  assert.ok(!badBody.ok);
  if (!badBody.ok) {
    for (const needle of ["jurisdiction", "layer", "version", "sourceAuthority", "rules", "draft", "effectiveStart"]) {
      assert.ok(badBody.issues.some((i) => i.includes(needle)), `${needle}: ${badBody.issues.join(" | ")}`);
    }
  }
  const review = parseLegalReview({ approverName: "Counsel", approverRole: "GC", sourceDocuments: ["memo"], effectiveEnd: "2027-01-01", effectiveStart: "2027-02-01" });
  assert.ok(!review.ok && /precede/.test(review.detail));
  assert.ok(!parseLegalReview({ approverName: "Counsel", approverRole: "GC", sourceDocuments: [] }).ok);
});
