/**
 * Codex's CX13 re-check, finding 4, on real Postgres (migration 0510): an
 * abuse disclosure is never destroyed on a timer, so the sweep gives it a
 * decision date and asks its custodian once the date has passed, weekly
 * until they decide; the custodian sees the dates, keeps a record until a
 * review date, or, for a family record, destroys it once its date has come.
 * The request names the record by id, never the child or the child's words.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cleanupTenants } from "./cleanup-tenants.js";

if (process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1" && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for safety-record decision certification");
}
const SKIP = !process.env.DATABASE_URL ? "DATABASE_URL not set" : false;
const CREATED_TENANTS: string[] = [];
after(async () => {
  if (SKIP || CREATED_TENANTS.length === 0) return;
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    await cleanupTenants(db, CREATED_TENANTS);
  } finally {
    await closeDb(db);
  }
});

const CHECK = { writer: "test-writer", checker: "codex", checkedOn: "2000-01-02", batch: "test" } as const;
const CITATIONS = [{ provision: "Test fixture", requires: "Test fixture", url: "https://example.test/rule", readOn: "2000-01-01" }];
/** Deleted a day after the alert, so a 2020 record is long past its decision date. */
const rule = (id: string, jurisdiction: string, serviceContext: "school" | "family") => ({
  id, jurisdiction, serviceContext, custodianDecides: false,
  readers: [serviceContext === "school" ? "designated_reporter" : "safety_moderator"],
  automaticDestruction: true, parentNoticeByCustodian: false, publishAccessList: false,
  period: { trigger: "alert_raised", deleteWithinDays: 1 }, citations: CITATIONS, check: CHECK,
}) as const;
const SCHOOL_RULE = rule("fixture-school-abuse.v1", "US-IA", "school");
const FAMILY_RULE = rule("fixture-family-abuse.v1", "US", "family");
const RULES = [SCHOOL_RULE, FAMILY_RULE] as any;
const ZERO = {
  scanned: 0, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, legalHold: 0, destroyed: 0,
  decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
};

async function seed(db: any) {
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, learnerAdultAlerts } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [district] = await db.insert(tenants).values({ name: `decisions-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [family] = await db.insert(tenants).values({ name: `decisions-family-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  CREATED_TENANTS.push(district.id, family.id);
  const [school] = await db.insert(schools).values({ tenantId: district.id, name: `School ${stamp}`, state: "Iowa" } as any).returning();
  const [otherSchool] = await db.insert(schools).values({ tenantId: district.id, name: `Other ${stamp}`, state: "Iowa" } as any).returning();
  const mk = async (tenantId: string, role: string, tag: string) =>
    (await db.insert(users).values({ tenantId, name: tag, role, email: `${tag}-${stamp}@test.local` } as any).returning())[0];
  const admin = await mk(district.id, "SCHOOL_ADMIN", "admin");
  const officer = await mk(district.id, "SCHOOL_ADMIN", "officer");
  const otherOfficer = await mk(district.id, "SCHOOL_ADMIN", "other-officer");
  const parent = await mk(district.id, "PARENT", "parent");
  const [login] = await db.insert(users).values({ tenantId: district.id, name: "Ari", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: district.id, userId: login.id, parentId: parent.id, name: "Ari", schoolId: school.id } as any).returning();
  const [room] = await db.insert(classrooms).values({ tenantId: district.id, schoolId: school.id, name: "Room 4" } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id } as any);

  const familyParent = await mk(family.id, "PARENT", "family-parent");
  const [familyLogin] = await db.insert(users).values({ tenantId: family.id, name: "Bo", role: "LEARNER" } as any).returning();
  const [familyLearner] = await db.insert(learners).values({ tenantId: family.id, userId: familyLogin.id, parentId: familyParent.id, name: "Bo", dateOfBirth: "2014-05-06" } as any).returning();
  const granter = await mk(family.id, "PLATFORM_ADMIN", "granter");
  const moderator = await mk(family.id, "PLATFORM_ADMIN", "moderator");
  const ungranted = await mk(family.id, "PLATFORM_ADMIN", "ungranted");

  const alert = (o: { tenantId: string; learnerId: string; context: "school" | "family"; schoolId?: string; category?: string }) => ({
    tenantId: o.tenantId, learnerId: o.learnerId, requestKey: crypto.randomUUID(), reason: "safety_concern", urgency: "immediate",
    context: o.context === "school" ? "school_session" : "home", serviceContext: o.context, schoolId: o.schoolId ?? null,
    safetyCategory: o.category ?? "abuse_disclosure", sourceService: "comms-svc",
    jurisdiction: o.context === "school" ? "US-IA" : "US", raisedAt: new Date("2020-01-01T00:00:00Z"),
  });
  const [schoolRecord] = await db.insert(learnerAdultAlerts).values(alert({ tenantId: district.id, learnerId: learner.id, context: "school", schoolId: school.id })).returning();
  const [familyRecord] = await db.insert(learnerAdultAlerts).values(alert({ tenantId: family.id, learnerId: familyLearner.id, context: "family" })).returning();
  return { district, family, school, otherSchool, admin, officer, otherOfficer, learner, familyLearner, familyParent, granter, moderator, ungranted, schoolRecord, familyRecord };
}

/** A running erasure fences the family learner (0353): their alert rows can no longer be written. */
async function fence(db: any, tenantId: string, learnerId: string, requestedBy: string) {
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`with p as (
      insert into privacy_execution_policies (version, manifest_json, manifest_hash, proposed_by)
      values (${`decisions-fence-${crypto.randomUUID()}`}, '{}'::jsonb, ${"a".repeat(64)}, ${requestedBy}::uuid) returning id),
    j as (
      insert into privacy_execution_jobs (tenant_id, subject_id, operation, policy_id, requested_by, operation_hash, request_hash, plan_json, status)
      select ${tenantId}::uuid, ${learnerId}::uuid, 'erase', p.id, ${requestedBy}::uuid, ${"b".repeat(64)}, ${"c".repeat(64)}, '{}', 'running' from p returning id)
    insert into privacy_erasure_fences (tenant_id, subject_id, job_id) select ${tenantId}::uuid, ${learnerId}::uuid, j.id from j`);
}

test("abuse disclosures get a decision date and their custodians are asked once it passes", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required for the live decision test");
  const { createDb, closeDb, learnerAdultAlerts, safetyRecordDecisionTargets, safetyRecordDestructions, schoolSafeguardingContacts, platformSafetyModeratorGrants, auditEvents } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  const { runSafetyRecordRetentionOnce } = await import("../src/lib/safety-record-retention.js");
  const { registerSafetyRecordDecisionRoutes } = await import("../src/routes/safety-record-decisions.js");
  const { initKeys, signJWT } = await import("@aivo/security");
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  const app = (await import("fastify")).default();
  const previousModerator = process.env.SAFETY_MODERATOR_EMAIL;
  process.env.SAFETY_MODERATOR_EMAIL = "safety-moderator@aivo.test";
  try {
    const s = await seed(db);
    const outbox = async (tenantId: string) => [...(await db.execute(sql`
      select to_email, subject, text_body, dedupe_key from email_outbox where tenant_id = ${tenantId}::uuid and tag = 'safety-record-decision'
      order by created_at, to_email`)) as unknown as Array<{ to_email: string; subject: string; text_body: string; dedupe_key: string }>];
    const target = async (alertId: string) =>
      (await db.select().from(safetyRecordDecisionTargets).where(eq(safetyRecordDecisionTargets.alertId, alertId)))[0];

    // The family learner's erasure is running: their alert is fenced, but its decision date is not.
    await fence(db, s.family.id, s.familyLearner.id, s.familyParent.id);

    // School: nobody is named records officer yet, so nobody can be asked.
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.district.id, rules: RULES }), {
      ...ZERO, scanned: 1, decisionsOverdue: 1, decisionsUnroutable: 1,
    });
    const schoolTarget = await target(s.schoolRecord.id);
    // The rule's deadline less the 30-day lead: 2020-01-02 minus 30 days.
    assert.equal(schoolTarget?.ruleDueAt.toISOString(), "2019-12-03T00:00:00.000Z");
    assert.deepEqual(schoolTarget?.retentionRuleIds, [SCHOOL_RULE.id]);
    assert.equal(schoolTarget?.escalationCount, 0);
    const [undated] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, s.schoolRecord.id));
    assert.equal(undated?.deleteDueAt, null, "an abuse disclosure still carries no destruction date");
    assert.deepEqual(await outbox(s.district.id), []);

    // Name the records officers; the next sweep asks the record's own school's officer.
    await db.insert(schoolSafeguardingContacts).values([
      { tenantId: s.district.id, schoolId: s.school.id, userId: s.officer.id, role: "records_officer", namedBy: s.admin.id },
      { tenantId: s.district.id, schoolId: s.otherSchool.id, userId: s.otherOfficer.id, role: "records_officer", namedBy: s.admin.id },
    ] as any);
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.district.id, rules: RULES }), {
      ...ZERO, scanned: 1, decisionsOverdue: 1, decisionsEscalated: 1,
    });
    const asked = await outbox(s.district.id);
    assert.deepEqual(asked.map((m) => m.to_email), [s.officer.email]);
    assert.equal(asked[0]!.subject, "Safety record decision due");
    assert.match(asked[0]!.text_body, new RegExp(`Record ID: ${s.schoolRecord.id}`));
    assert.doesNotMatch(asked[0]!.text_body, /Ari/, "the request never names the child");
    assert.equal((await target(s.schoolRecord.id))?.escalationCount, 1);
    // Asked once a week, not every run.
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.district.id, rules: RULES }), {
      ...ZERO, scanned: 1, decisionsOverdue: 1,
    });
    assert.equal((await outbox(s.district.id)).length, 1);

    // Family: the fenced record is dated and AIVO's on-call moderator is asked.
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.family.id, rules: RULES }), {
      ...ZERO, scanned: 1, privacyFenced: 1, decisionsOverdue: 1, decisionsEscalated: 1,
    });
    const familyAsked = await outbox(s.family.id);
    assert.deepEqual(familyAsked.map((m) => m.to_email), ["safety-moderator@aivo.test"]);
    assert.doesNotMatch(familyAsked[0]!.text_body, /Bo\b/);

    // The custodian screen.
    await initKeys();
    registerSafetyRecordDecisionRoutes(app, runtime);
    await app.ready();
    const bearer = async (u: any, tenantId?: string) => ({
      authorization: `Bearer ${await signJWT({ sub: u.id, role: u.role, ...(tenantId ? { tenantId } : {}) } as any)}`,
    });

    const officerList = await app.inject({ method: "GET", url: "/api/comms/safety-records/decisions", headers: await bearer(s.officer, s.district.id) });
    assert.equal(officerList.statusCode, 200, officerList.body);
    const [item] = officerList.json().items;
    assert.equal(item.alertId, s.schoolRecord.id);
    assert.equal(item.overdue, true);
    assert.equal(item.escalationCount, 1);
    assert.equal(item.lastKeep, null);
    assert.doesNotMatch(officerList.body, /Ari|learnerId/);
    const otherList = await app.inject({ method: "GET", url: "/api/comms/safety-records/decisions", headers: await bearer(s.otherOfficer, s.district.id) });
    assert.deepEqual(otherList.json().items, [], "another school's officer sees none of this school's records");
    const notOfficer = await app.inject({ method: "GET", url: "/api/comms/safety-records/decisions", headers: await bearer(s.admin, s.district.id) });
    assert.equal(notOfficer.statusCode, 403);

    // Keep: a review date at most a year away, and a reason.
    const keepUrl = `/api/comms/safety-records/${s.schoolRecord.id}/keep`;
    const tooFar = await app.inject({ method: "POST", url: keepUrl, headers: await bearer(s.officer, s.district.id),
      payload: { reason: "Open referral", reviewAt: new Date(Date.now() + 400 * 86_400_000).toISOString() } });
    assert.equal(tooFar.statusCode, 400, tooFar.body);
    assert.equal(tooFar.json().code, "safety_keep_review_date");
    const wrongOfficer = await app.inject({ method: "POST", url: keepUrl, headers: await bearer(s.otherOfficer, s.district.id),
      payload: { reason: "Open referral", reviewAt: new Date(Date.now() + 90 * 86_400_000).toISOString() } });
    assert.equal(wrongOfficer.statusCode, 403);
    const reviewAt = new Date(Date.now() + 90 * 86_400_000);
    const kept = await app.inject({ method: "POST", url: keepUrl, headers: await bearer(s.officer, s.district.id),
      payload: { reason: "  Open child-protection referral  ", reviewAt: reviewAt.toISOString() } });
    assert.equal(kept.statusCode, 201, kept.body);
    assert.equal(new Date(kept.json().decisionDueAt).getTime(), reviewAt.getTime());
    const keptAudit = await db.select().from(auditEvents).where(and(eq(auditEvents.resourceId, s.schoolRecord.id), eq(auditEvents.eventType, "SAFETY_RECORD_KEEP_DECISION")));
    // The review date too far off and the other school's officer were both refused, and both audited.
    assert.deepEqual(keptAudit.map((e: any) => e.details?.outcome).sort(), ["kept", "refused", "refused"]);
    assert.ok(keptAudit.every((e: any) => !JSON.stringify(e.details).includes("child-protection")), "the audit keeps the reason's length, not its text");
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.district.id, rules: RULES }), { ...ZERO, scanned: 1 },
      "a kept record is not due again until its review date");
    const afterKeep = await app.inject({ method: "GET", url: "/api/comms/safety-records/decisions", headers: await bearer(s.officer, s.district.id) });
    assert.equal(afterKeep.json().items[0].overdue, false);
    assert.equal(afterKeep.json().items[0].lastKeep.deciderRole, "records_officer");

    // Family: only a granted moderator sees or decides, and only once the date has come.
    const moderatorList = async (u: any) =>
      app.inject({ method: "GET", url: `/api/comms/safety-records/decisions?tenantId=${s.family.id}`, headers: await bearer(u) });
    assert.equal((await moderatorList(s.moderator)).statusCode, 403, "no grant yet");
    await db.insert(platformSafetyModeratorGrants).values({ userId: s.moderator.id, grantedBy: s.granter.id, reason: "Moderator rota" } as any);
    const familyList = await moderatorList(s.moderator);
    assert.equal(familyList.statusCode, 200, familyList.body);
    assert.deepEqual(familyList.json().items.map((i: any) => i.alertId), [s.familyRecord.id]);

    const destroyUrl = `/api/comms/safety-records/${s.familyRecord.id}/decision-destroy`;
    const byOfficer = await app.inject({ method: "POST", url: destroyUrl, headers: await bearer(s.officer, s.district.id), payload: { tenantId: s.family.id } });
    assert.equal(byOfficer.statusCode, 403);
    const byUngranted = await app.inject({ method: "POST", url: destroyUrl, headers: await bearer(s.ungranted), payload: { tenantId: s.family.id } });
    assert.equal(byUngranted.statusCode, 403);
    const schoolByModerator = await app.inject({ method: "POST", url: `/api/comms/safety-records/${s.schoolRecord.id}/decision-destroy`,
      headers: await bearer(s.moderator), payload: { tenantId: s.district.id } });
    assert.equal(schoolByModerator.statusCode, 409);
    assert.equal(schoolByModerator.json().code, "safety_destruction_not_family_abuse_disclosure");
    const wrongTenant = await app.inject({ method: "POST", url: destroyUrl, headers: await bearer(s.moderator), payload: { tenantId: s.district.id } });
    assert.equal(wrongTenant.statusCode, 404, "the record is not found under a tenant it is not in");
    const destroyed = await app.inject({ method: "POST", url: destroyUrl, headers: await bearer(s.moderator), payload: { tenantId: s.family.id } });
    assert.equal(destroyed.statusCode, 200, destroyed.body);
    const [logged] = await db.select().from(safetyRecordDestructions).where(eq(safetyRecordDestructions.alertId, s.familyRecord.id));
    assert.deepEqual({ basis: logged?.basis, role: logged?.instructionRole, by: logged?.instructedBy },
      { basis: "custodian_instruction", role: "safety_moderator", by: s.moderator.id });
    assert.equal(await target(s.familyRecord.id), undefined, "the decision date goes with the record");
    const decisionAudit = await db.select().from(auditEvents).where(and(eq(auditEvents.resourceId, s.familyRecord.id), eq(auditEvents.eventType, "SAFETY_RECORD_MODERATOR_DECISION")));
    assert.ok(decisionAudit.some((e: any) => e.details?.outcome === "destroyed" && e.details?.basis === "decision_date"));
  } finally {
    if (previousModerator === undefined) delete process.env.SAFETY_MODERATOR_EMAIL;
    else process.env.SAFETY_MODERATOR_EMAIL = previousModerator;
    await app.close();
    await closeDb(runtime);
    await closeDb(db);
  }
});

test("a decision is asked for 30 days ahead of the rule's deadline, never before keep-until", async () => {
  const { plannedDecision, DECISION_LEAD_MS, decisionNotice } = await import("../src/lib/safety-record-retention.js");
  const deadline = new Date("2030-06-01T00:00:00Z");
  assert.equal(DECISION_LEAD_MS, 30 * 86_400_000);
  assert.equal(plannedDecision(deadline, null).toISOString(), "2030-05-02T00:00:00.000Z");
  assert.equal(plannedDecision(deadline, new Date("2030-05-20T00:00:00Z")).toISOString(), "2030-05-20T00:00:00.000Z");
  const notice = decisionNotice("family", "00000000-0000-4000-8000-000000000000");
  assert.match(notice.textBody, /does not contain the record/);
});
