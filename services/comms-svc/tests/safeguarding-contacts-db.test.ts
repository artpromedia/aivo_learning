/**
 * DV13 on real Postgres: designated reporters and counselors come from the
 * school's named safeguarding contacts (DB-08), and every routed safety flag
 * is recorded as a `safety_concern` adult alert (DB-07) without the child's
 * words. An abuse disclosure is never recorded as sent to a parent.
 */
import { after, test } from "node:test";
import { cleanupTenants } from "./cleanup-tenants.js";
import assert from "node:assert/strict";
import crypto from "node:crypto";

if (process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1" && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for safeguarding certification");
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

/** A family deletion request being carried out for one learner: processing,
 * with an identity-verified erasure DSAR in `fulfilling`. Only then does
 * deleting the learner row date their family safety records (0508). */
async function verifiedFamilyErasure(db: any, tenantId: string, parentId: string, learnerId: string) {
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`with q as (
      insert into account_deletion_requests (tenant_id,user_id,learner_id,scope,status)
      values (${tenantId}::uuid,${parentId}::uuid,${learnerId}::uuid,'learner','processing') returning id),
    d as (
      insert into dsar_requests (tenant_id,type,subject_id,subject_type,requester_id,requester_role,on_behalf_of_minor,status,identity_verified)
      values (${tenantId}::uuid,'erasure',${learnerId}::uuid,'learner',${parentId}::uuid,'parent',true,'fulfilling',true) returning id)
    insert into family_deletion_subjects (request_id,subject_id,subject_type,dsar_id,disposition)
    select q.id,${learnerId}::uuid,'learner',d.id,'erase' from q, d`);
}

async function seed(db: any) {
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, schoolSafeguardingContacts } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `d14-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  CREATED_TENANTS.push(t.id);
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `School ${stamp}`, state: "Iowa" } as any).returning();
  const mk = async (role: string, tag: string) =>
    (await db.insert(users).values({ tenantId: t.id, name: tag, role, email: `${tag}-${stamp}@test.local`, schoolId: school.id } as any).returning())[0];
  const admin = await mk("SCHOOL_ADMIN", "admin");
  const reporter = await mk("TEACHER", "reporter");
  const counselor = await mk("COUNSELOR", "counselor");
  const revoked = await mk("TEACHER", "revoked");
  const unnamedCounselor = await mk("COUNSELOR", "unnamed");
  const parent = await mk("PARENT", "parent");
  const [learnerUser] = await db.insert(users).values({ tenantId: t.id, name: "Ari", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Ari" } as any).returning();
  const [room] = await db.insert(classrooms).values({ tenantId: t.id, schoolId: school.id, name: "Room 4" } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id } as any);
  const name = (userId: string, role: string) => ({ tenantId: t.id, schoolId: school.id, userId, role, namedBy: admin.id });
  await db.insert(schoolSafeguardingContacts).values([name(reporter.id, "designated_reporter"), name(counselor.id, "counselor"), name(revoked.id, "designated_reporter")]);
  const { eq, and } = await import("drizzle-orm");
  await db
    .update(schoolSafeguardingContacts)
    .set({ revokedAt: new Date(), revokedBy: admin.id })
    .where(and(eq(schoolSafeguardingContacts.userId, revoked.id), eq(schoolSafeguardingContacts.role, "designated_reporter")));
  return { tenant: t, school, admin, learner, reporter, counselor, revoked, unnamedCounselor, parent };
}

test("named, unrevoked safeguarding contacts are the school's reporters and counselors", { skip: SKIP }, async () => {
  const { createDb } = await import("@aivo/db");
  const { dbSafetyContactResolver } = await import("../src/lib/safety-routing.js");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const s = await seed(db);
    const contacts = await dbSafetyContactResolver(db)({ learnerId: s.learner.id, tenantId: s.tenant.id });
    assert.equal(contacts.context, "school");
    assert.deepEqual(contacts.designatedReporters, [s.reporter.email]);
    assert.deepEqual(contacts.counselors, [s.counselor.email], "a COUNSELOR the school did not name is not used");
    assert.equal(contacts.userIds?.[s.reporter.email.toLowerCase()], s.reporter.id);
  } finally {
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("a routed abuse disclosure is recorded without the guardian, idempotent on its correlation id", { skip: SKIP }, async () => {
  const { createDb, learnerAdultAlerts, learnerAdultAlertRecipients } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { dbSafetyContactResolver, recordSafetyAlert, routeSafetyFlag } = await import("../src/lib/safety-routing.js");
  const db = createDb(process.env.DATABASE_URL!);
  try {
    const s = await seed(db);
    const contacts = await dbSafetyContactResolver(db)({ learnerId: s.learner.id, tenantId: s.tenant.id });
    const routing = routeSafetyFlag({ category: "abuse_disclosure", severity: "hard", guardianAddr: s.parent.email, moderatorAddr: "mod@test.local", contacts });
    const correlationId = crypto.randomUUID();
    const input = {
      learnerId: s.learner.id,
      tenantId: s.tenant.id,
      correlationId,
      category: "abuse_disclosure",
      contacts,
      recipients: routing.recipients.map((r) => ({ ...r, status: "sent" as const, messageId: "m-1" })),
    };
    const alertId = await recordSafetyAlert(db, input);
    assert.ok(alertId);
    assert.equal(await recordSafetyAlert(db, input), null, "a retried flag keeps its first record");
    const [alert] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alertId!));
    assert.equal(alert.jurisdiction, "US-IA");
    assert.equal(alert.serviceContext, "school");
    assert.deepEqual(
      { reason: alert.reason, category: alert.safetyCategory, context: alert.context, urgency: alert.urgency },
      { reason: "safety_concern", category: "abuse_disclosure", context: "school_session", urgency: "immediate" },
    );
    const rows = await db.select().from(learnerAdultAlertRecipients).where(eq(learnerAdultAlertRecipients.alertId, alertId!));
    assert.deepEqual(rows.map((r: any) => r.role).sort(), ["designated_reporter", "safety_moderator"]);
    assert.equal(rows.find((r: any) => r.role === "designated_reporter")?.userId, s.reporter.id);
    assert.equal(rows.find((r: any) => r.role === "safety_moderator")?.userId, null);

    // A guardian on an abuse disclosure is refused before anything is written.
    const refused = await recordSafetyAlert(db, {
      ...input,
      correlationId: crypto.randomUUID(),
      recipients: [{ address: s.parent.email, role: "guardian", status: "sent" }],
    });
    assert.equal(refused, null);
  } finally {
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("home safety alerts keep school custody for active class enrollments without guessing between schools", { skip: SKIP }, async () => {
  const { createDb, closeDb, learners, learnerAdultAlerts, schools, classrooms, classroomEnrollments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { recordSafetyAlert } = await import("../src/lib/safety-routing.js");
  const db = createDb(process.env.DATABASE_URL!);
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required for the live custody test");
  const runtime = createDb(runtimeUrl);
  try {
    const s = await seed(db);
    assert.equal(s.learner.schoolId, null);
    await db.update(learners).set({ country: "US", region: "Utah" }).where(eq(learners.id, s.learner.id));

    const homeAlert = async () => {
      const id = await recordSafetyAlert(runtime, {
        learnerId: s.learner.id,
        tenantId: s.tenant.id,
        correlationId: crypto.randomUUID(),
        category: "distress",
        contacts: { context: "home", designatedReporters: [], counselors: [] },
        recipients: [],
      });
      assert.ok(id);
      const [alert] = await db.select({
        context: learnerAdultAlerts.context,
        serviceContext: learnerAdultAlerts.serviceContext,
        schoolId: learnerAdultAlerts.schoolId,
        jurisdiction: learnerAdultAlerts.jurisdiction,
      }).from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, id));
      return alert;
    };

    assert.deepEqual(await homeAlert(), {
      context: "home", serviceContext: "school", schoolId: s.school.id, jurisdiction: "US-IA",
    });

    const [otherSchool] = await db.insert(schools).values({ tenantId: s.tenant.id, name: "Other school", state: "Utah" }).returning();
    const [otherRoom] = await db.insert(classrooms).values({ tenantId: s.tenant.id, schoolId: otherSchool!.id, name: "Other room" }).returning();
    await db.insert(classroomEnrollments).values({ classroomId: otherRoom!.id, learnerId: s.learner.id });
    assert.deepEqual(await homeAlert(), {
      context: "home", serviceContext: "school", schoolId: null, jurisdiction: null,
    });

    await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.learnerId, s.learner.id));
    assert.deepEqual(await homeAlert(), {
      context: "home", serviceContext: "family", schoolId: null, jurisdiction: "US-UT",
    });
  } finally {
    await closeDb(runtime);
    await closeDb(db);
  }
});

test("the child's words are kept apart and read only by a named reporter, every read logged", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, safetyDisclosureExcerptReads, withTenantContext } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const { dbSafetyContactResolver, recordSafetyAlert } = await import("../src/lib/safety-routing.js");
  const { registerSafetyExcerptRoutes } = await import("../src/routes/safety-excerpts.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSafetyExcerptRoutes(app, db);
  await app.ready();
  try {
    const s = await seed(db);
    const contacts = await dbSafetyContactResolver(db)({ learnerId: s.learner.id, tenantId: s.tenant.id });
    const alertId = await recordSafetyAlert(db, {
      learnerId: s.learner.id,
      tenantId: s.tenant.id,
      correlationId: crypto.randomUUID(),
      category: "abuse_disclosure",
      contacts,
      excerpt: "  he hurts me when mum is out  ",
      recipients: [{ address: s.reporter.email, role: "designated_reporter", status: "sent" }],
    });
    assert.ok(alertId);
    const bearer = async (u: any) => ({ authorization: `Bearer ${await signJWT({ sub: u.id, tenantId: s.tenant.id, role: u.role } as any)}` });

    const list = await app.inject({ method: "GET", url: `/api/comms/safety-excerpts?learnerId=${s.learner.id}`, headers: await bearer(s.reporter) });
    assert.equal(list.statusCode, 200, list.body);
    const [meta] = list.json().excerpts;
    assert.equal(meta.alertId, alertId);
    assert.equal(meta.excerpt, undefined, "a list never carries the words");

    for (const outsider of [s.revoked, s.counselor, s.parent]) {
      const r = await app.inject({ method: "POST", url: `/api/comms/safety-excerpts/${meta.id}/read`, headers: await bearer(outsider), payload: {} });
      assert.equal(r.statusCode, 403, `${outsider.role}: ${r.body}`);
    }
    const read = await app.inject({ method: "POST", url: `/api/comms/safety-excerpts/${meta.id}/read`, headers: await bearer(s.reporter), payload: {} });
    assert.equal(read.statusCode, 200, read.body);
    assert.equal(read.json().excerpt, "he hurts me when mum is out");
    const reads = await withTenantContext(db, s.tenant.id, (tx: any) =>
      tx.select().from(safetyDisclosureExcerptReads).where(eq(safetyDisclosureExcerptReads.excerptId, meta.id)),
    );
    assert.deepEqual((reads as any[]).map((r) => [r.readerUserId, r.readerRole]), [[s.reporter.id, "designated_reporter"]]);

    const { auditEvents, schoolSafeguardingContacts } = await import("@aivo/db");
    const { and, asc, sql } = await import("drizzle-orm");
    await db.insert(schoolSafeguardingContacts).values({
      tenantId: s.tenant.id, schoolId: s.school.id, userId: s.counselor.id, role: "designated_reporter", namedBy: s.admin.id,
    });
    const unaddressed = await app.inject({ method: "POST", url: `/api/comms/safety-excerpts/${meta.id}/read`, headers: await bearer(s.counselor), payload: {} });
    assert.equal(unaddressed.statusCode, 404);
    const requestUrl = "/api/comms/safety-record-requests";
    const payload = { learnerId: s.learner.id, action: "destroy" };
    const missingOfficer = await app.inject({ method: "POST", url: requestUrl, headers: await bearer(s.parent), payload });
    assert.equal(missingOfficer.statusCode, 409);
    await db.insert(schoolSafeguardingContacts).values({
      tenantId: s.tenant.id, schoolId: s.school.id, userId: s.admin.id, role: "records_officer", namedBy: s.admin.id,
    });
    for (const action of ["view", "destroy"]) {
      const request = await app.inject({ method: "POST", url: requestUrl, headers: await bearer(s.parent), payload: { ...payload, action } });
      assert.equal(request.statusCode, 202, request.body);
      assert.deepEqual(request.json(), { status: "queued", custodian: "school" });
    }
    for (let i = 0; i < 2; i++) {
      const request = await app.inject({ method: "POST", url: requestUrl, headers: await bearer(s.parent), payload });
      assert.equal(request.statusCode, 202, request.body);
    }
    const throttled = await app.inject({ method: "POST", url: requestUrl, headers: await bearer(s.parent), payload });
    assert.equal(throttled.statusCode, 429);
    assert.ok(Number(throttled.headers["retry-after"]) > 0);
    const emails = await db.execute(sql`select to_email, text_body from email_outbox where tenant_id = ${s.tenant.id} and tag = 'school-records-request'`);
    assert.equal(emails.length, 4);
    assert.ok(emails.every((email) => email.to_email === s.admin.email && !String(email.text_body).includes("he hurts me")));
    const requestAudits = await db.select().from(auditEvents).where(and(
      eq(auditEvents.tenantId, s.tenant.id), eq(auditEvents.eventType, "SAFETY_RECORD_REQUEST_SUBMITTED"),
    )).orderBy(asc(auditEvents.seq));
    assert.deepEqual(requestAudits.map((row) => row.details), [
      { action: "destroy", outcome: "unavailable" },
      { action: "view", outcome: "queued" },
      { action: "destroy", outcome: "queued" },
      { action: "destroy", outcome: "queued" },
      { action: "destroy", outcome: "queued" },
    ].map((details) => ({ learnerId: s.learner.id, callerRole: null, ...details })));
    assert.ok(requestAudits.every((row) => row.userId === s.parent.id && row.resourceType === "learner" &&
      row.resourceId === s.learner.id && row.createdAt instanceof Date));
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});

test("retention keeps unruled and abuse records and destroys only a due record under a checked rule", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required for the live retention test");
  const { createDb, closeDb, learnerAdultAlerts, safetyRecordDestructions, schools, classroomEnrollments } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { runSafetyRecordRetentionOnce } = await import("../src/lib/safety-record-retention.js");
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  const app = (await import("fastify")).default();
  try {
    const [identity] = await runtime.execute(sql`select rolbypassrls, rolsuper from pg_roles where rolname = current_user`);
    assert.equal(identity?.rolbypassrls, false);
    assert.equal(identity?.rolsuper, false);
    const s = await seed(db);
    const make = (category: string, jurisdiction: string | null) => ({
      tenantId: s.tenant.id, learnerId: s.learner.id, requestKey: crypto.randomUUID(), reason: "safety_concern",
      urgency: "immediate", context: "school_session", serviceContext: "school", safetyCategory: category,
      sourceService: "comms-svc", jurisdiction, raisedAt: new Date("2000-01-01T00:00:00Z"),
    });
    const [due, abuse, unknown] = await db.insert(learnerAdultAlerts)
      .values([make("distress", "CA"), make("abuse_disclosure", "US-IA"), make("distress", null)]).returning();
    const rule = {
      id: "fixture-school.v1", jurisdiction: "CA", serviceContext: "school", custodianDecides: false,
      readers: ["designated_reporter"], automaticDestruction: true, parentNoticeByCustodian: false, publishAccessList: false,
      period: { trigger: "alert_raised", keepAtLeastDays: 1, deleteWithinDays: 2 },
      citations: [{ provision: "Test fixture", requires: "Test fixture", url: "https://example.test/rule", readOn: "2000-01-01" }],
      check: { writer: "test-writer", checker: "codex", checkedOn: "2000-01-02", batch: "test" },
    } as const;
    const options = { tenantId: s.tenant.id, now: new Date("2001-01-01T00:00:00Z") };
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { ...options, rules: [{ ...rule, check: null }] })).unruled, 3);
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.tenantId, s.tenant.id))).length, 3);
    const schoolRule = { ...rule, id: "fixture-idea.v1", jurisdiction: "US-IA", ideaOnly: true, custodianDecides: true,
      automaticDestruction: false, parentNoticeByCustodian: true, period: undefined };
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { ...options, rules: [rule, schoolRule] }), {
      scanned: 3, unruled: 1, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, legalHold: 0, destroyed: 1, decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
    });
    const rows = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.tenantId, s.tenant.id));
    assert.deepEqual(rows.map((r) => r.id).sort(), [abuse!.id, unknown!.id].sort());
    assert.ok(rows.every((r) => r.deleteDueAt === null));
    const [logged] = await db.select().from(safetyRecordDestructions).where(eq(safetyRecordDestructions.alertId, due!.id));
    assert.equal(logged?.basis, "retention_rule");
    assert.deepEqual(logged?.retentionRuleIds, [rule.id]);

    const { schoolSafeguardingContacts } = await import("@aivo/db");
    const [otherSchool] = await db.insert(schools).values({ tenantId: s.tenant.id, name: "Other school" }).returning();
    await db.insert(schoolSafeguardingContacts).values({
      tenantId: s.tenant.id, schoolId: s.school.id, userId: s.admin.id, role: "records_officer", namedBy: s.admin.id,
    });
    await db.insert(schoolSafeguardingContacts).values({
      tenantId: s.tenant.id, schoolId: otherSchool!.id, userId: s.counselor.id, role: "records_officer", namedBy: s.admin.id,
    });
    const { registerSafetyExcerptRoutes } = await import("../src/routes/safety-excerpts.js");
    const { initKeys, signJWT } = await import("@aivo/security");
    await initKeys();
    registerSafetyExcerptRoutes(app, runtime, [rule, schoolRule]);
    const destroy = async (user: typeof s.admin, parentNoticeConfirmed: boolean) => app.inject({
      method: "POST", url: `/api/comms/safety-records/${abuse!.id}/destroy`, payload: { parentNoticeConfirmed },
      headers: { authorization: `Bearer ${await signJWT({ sub: user.id, tenantId: s.tenant.id, role: user.role })}` },
    });
    assert.equal(abuse!.servedUnderIdea, null);
    assert.equal((await destroy(s.counselor, true)).statusCode, 404);
    const noNotice = await destroy(s.admin, false);
    assert.equal(noNotice.statusCode, 409, noNotice.body);
    assert.equal(noNotice.json().error, "notice_required");
    const destroyed = await destroy(s.admin, true);
    assert.equal(destroyed.statusCode, 200, destroyed.body);
    const [instruction] = await db.select().from(safetyRecordDestructions).where(eq(safetyRecordDestructions.alertId, abuse!.id));
    assert.equal(instruction?.instructedBy, s.admin.id);
    assert.equal(instruction?.instructionRole, "records_officer");
    assert.equal(instruction?.schoolId, s.school.id);
    assert.ok(instruction?.destroyedAt);
    const { auditEvents } = await import("@aivo/db");
    const { and, asc } = await import("drizzle-orm");
    const destructionAudits = await db.select().from(auditEvents).where(and(
      eq(auditEvents.tenantId, s.tenant.id), eq(auditEvents.eventType, "SAFETY_RECORD_DESTRUCTION_REQUESTED"),
    )).orderBy(asc(auditEvents.seq));
    assert.deepEqual(destructionAudits.map((row) => ({ actor: row.userId, details: row.details })), [
      { actor: s.counselor.id, details: { outcome: "not_found" } },
      { actor: s.admin.id, details: { outcome: "notice_required" } },
      { actor: s.admin.id, details: { outcome: "destroyed", destructionId: instruction?.id } },
    ].map(({ actor, details }) => ({ actor, details: { action: "destroy", learnerId: null, callerRole: null, ...details } })));
    assert.ok(destructionAudits.every((row) => row.resourceType === "safety_record" &&
      row.resourceId === abuse!.id && row.createdAt instanceof Date));

    const [schoolAlert, familyAlert] = await db.insert(learnerAdultAlerts).values([
      make("distress", "US-IA"),
      { ...make("distress", "US"), context: "home", serviceContext: "family" },
    ]).returning();
    const periodRules = [
      { ...schoolRule, period: { trigger: "services_ended", keepAtLeastDays: 3 } },
      { ...rule, id: "fixture-account.v1", jurisdiction: "US", serviceContext: "family",
        period: { trigger: "account_closed", deleteWithinYears: 7 } },
    ] as const;
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: periodRules })).pendingTrigger, 2);
    await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.learnerId, s.learner.id));
    // Even a deletion request in processing does not close a district learner's
    // account: only a verified family erasure that removes the profile does
    // (0508), and that never happens in a district tenant.
    await db.execute(sql`insert into account_deletion_requests (tenant_id,user_id,scope,status)
      values (${s.tenant.id},${s.parent.id},'account','processing')`);
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: periodRules })).pendingTrigger, 1);
    const [ended] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, schoolAlert!.id));
    const [open] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, familyAlert!.id));
    assert.ok(ended?.servicesEndedAt);
    assert.equal(ended.keepUntil?.getTime(), ended.servicesEndedAt.getTime() + 3 * 86_400_000);
    assert.equal(open?.accountClosedAt, null);
    assert.equal(open?.deleteDueAt, null);
  } finally {
    await app.close();
    await closeDb(runtime);
    await closeDb(db);
  }
});

test("a closed family record keeps its age rule after the learner row is deleted", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required for the live retention test");
  const { createDb, closeDb, tenants, users, learners, learnerAdultAlerts, safetyRecordSubjects } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { runSafetyRecordRetentionOnce } = await import("../src/lib/safety-record-retention.js");
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  try {
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tenants).values({ name: `d14-family-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    CREATED_TENANTS.push(t!.id);
    const [parent] = await db.insert(users).values({ tenantId: t!.id, name: "parent", role: "PARENT", email: `parent-${stamp}@test.local` } as any).returning();
    const [login] = await db.insert(users).values({ tenantId: t!.id, name: "Ari", role: "LEARNER" } as any).returning();
    const [learner] = await db.insert(learners).values({
      tenantId: t!.id, userId: login!.id, parentId: parent!.id, name: "Ari", dateOfBirth: "2015-03-04",
    } as any).returning();
    const [alert] = await db.insert(learnerAdultAlerts).values({
      tenantId: t!.id, learnerId: learner!.id, requestKey: crypto.randomUUID(), reason: "safety_concern", urgency: "immediate",
      context: "home", serviceContext: "family", safetyCategory: "distress", sourceService: "comms-svc", jurisdiction: "US",
      raisedAt: new Date("2020-01-01T00:00:00Z"),
    } as any).returning();
    // A verified family erasure removes the profile, and that transaction
    // dates the closure (0508).
    await verifiedFamilyErasure(db, t!.id, parent!.id, learner!.id);
    await db.delete(learners).where(eq(learners.id, learner!.id));
    const [kept] = await db.select().from(safetyRecordSubjects).where(eq(safetyRecordSubjects.learnerId, learner!.id));
    assert.equal(kept?.dateOfBirth, "2015-03-04");
    const [closed] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id));
    assert.ok(closed?.accountClosedAt);

    // Seven calendar years: the anniversary, never a day later (CX13).
    const sevenYears = {
      id: "fixture-family-7y.v1", jurisdiction: "US", serviceContext: "family", custodianDecides: false,
      readers: ["safety_moderator"], automaticDestruction: true, parentNoticeByCustodian: false, publishAccessList: false,
      period: { trigger: "account_closed", deleteWithinYears: 7 },
      citations: [{ provision: "Test fixture", requires: "Test fixture", url: "https://example.test/rule", readOn: "2000-01-01" }],
      check: { writer: "test-writer", checker: "codex", checkedOn: "2000-01-02", batch: "test" },
    } as const;
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { tenantId: t!.id, rules: [sevenYears] })).pendingTrigger, 0);
    const [dated] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id));
    const anniversary = new Date(closed.accountClosedAt);
    anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 7);
    if (anniversary.getUTCDate() !== closed.accountClosedAt.getUTCDate()) anniversary.setUTCDate(0);
    // Planned two days ahead, so a daily sweep that runs a day late still
    // destroys it before the anniversary (CX13 re-check, finding 3).
    assert.equal(dated?.deleteDueAt?.getTime(), anniversary.getTime() - 2 * 86_400_000);

    const underThirteen = {
      id: "fixture-family-under-13.v1", jurisdiction: "US", serviceContext: "family", underAge: 13, custodianDecides: false,
      readers: ["safety_moderator"], automaticDestruction: true, parentNoticeByCustodian: false, publishAccessList: false,
      period: { trigger: "account_closed", deleteWithinDays: 7 },
      citations: [{ provision: "Test fixture", requires: "Test fixture", url: "https://example.test/rule", readOn: "2000-01-01" }],
      check: { writer: "test-writer", checker: "codex", checkedOn: "2000-01-02", batch: "test" },
    } as const;
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: t!.id, rules: [underThirteen] }), {
      scanned: 1, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, legalHold: 0, destroyed: 0, decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
    }, "the age comes from the kept date of birth, so the under-13 rule still applies");
    const [ruled] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id));
    assert.deepEqual(ruled?.retentionRuleIds, [underThirteen.id]);
    assert.ok(ruled?.accountClosedAt);
    assert.equal(ruled.deleteDueAt?.getTime(), ruled.accountClosedAt.getTime() + (7 - 2) * 86_400_000);
  } finally {
    await closeDb(runtime);
    await closeDb(db);
  }
});

test("a destruction the database refuses answers 409 and still leaves an audit event", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required for the live destruction test");
  const { createDb, closeDb, learnerAdultAlerts, safetyRecordDestructions, schoolSafeguardingContacts, auditEvents } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  const app = (await import("fastify")).default();
  let fencedTenant: string | undefined;
  try {
    const s = await seed(db);
    fencedTenant = s.tenant.id;
    const [alert] = await db.insert(learnerAdultAlerts).values({
      tenantId: s.tenant.id, learnerId: s.learner.id, requestKey: crypto.randomUUID(), reason: "safety_concern",
      urgency: "immediate", context: "school_session", serviceContext: "school", safetyCategory: "distress",
      sourceService: "comms-svc", jurisdiction: "CA", raisedAt: new Date("2000-01-01T00:00:00Z"),
    } as any).returning();
    await db.insert(schoolSafeguardingContacts).values({
      tenantId: s.tenant.id, schoolId: s.school.id, userId: s.admin.id, role: "records_officer", namedBy: s.admin.id,
    } as any);
    // A privacy erasure of this learner is under way: every write for them is fenced.
    const [policy] = await db.execute(sql`insert into privacy_execution_policies (version,manifest_json,manifest_hash,proposed_by)
      values (${"d14-fence-" + crypto.randomUUID()},'{}'::jsonb,${"a".repeat(64)},${s.admin.id}::uuid) returning id`);
    const [job] = await db.execute(sql`insert into privacy_execution_jobs
      (tenant_id,subject_id,operation,policy_id,requested_by,operation_hash,request_hash,plan_json,status)
      values (${s.tenant.id}::uuid,${s.learner.id}::uuid,'erase',${policy!.id}::uuid,${s.admin.id}::uuid,${"b".repeat(64)},${"c".repeat(64)},'{}','running')
      returning id`);
    await db.execute(sql`insert into privacy_erasure_fences (tenant_id,subject_id,job_id) values (${s.tenant.id}::uuid,${s.learner.id}::uuid,${job!.id}::uuid)`);

    const rule = {
      id: "fixture-school.v1", jurisdiction: "CA", serviceContext: "school", custodianDecides: false,
      readers: ["designated_reporter"], automaticDestruction: true, parentNoticeByCustodian: false, publishAccessList: false,
      period: { trigger: "alert_raised", keepAtLeastDays: 1, deleteWithinDays: 2 },
      citations: [{ provision: "Test fixture", requires: "Test fixture", url: "https://example.test/rule", readOn: "2000-01-01" }],
      check: { writer: "test-writer", checker: "codex", checkedOn: "2000-01-02", batch: "test" },
    } as const;
    const { registerSafetyExcerptRoutes } = await import("../src/routes/safety-excerpts.js");
    const { initKeys, signJWT } = await import("@aivo/security");
    await initKeys();
    registerSafetyExcerptRoutes(app, runtime, [rule]);
    const refused = await app.inject({
      method: "POST", url: `/api/comms/safety-records/${alert!.id}/destroy`, payload: { parentNoticeConfirmed: true },
      headers: { authorization: `Bearer ${await signJWT({ sub: s.admin.id, tenantId: s.tenant.id, role: s.admin.role })}` },
    });
    assert.equal(refused.statusCode, 409, refused.body);
    assert.deepEqual(refused.json(), { error: "refused", code: "subject_erasure_fenced" });
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id))).length, 1);
    assert.equal((await db.select().from(safetyRecordDestructions).where(eq(safetyRecordDestructions.alertId, alert!.id))).length, 0);
    const audits = await db.select().from(auditEvents).where(and(
      eq(auditEvents.tenantId, s.tenant.id), eq(auditEvents.eventType, "SAFETY_RECORD_DESTRUCTION_REQUESTED"),
    ));
    assert.deepEqual(audits.map((row) => ({ actor: row.userId, resource: row.resourceId, details: row.details })), [{
      actor: s.admin.id, resource: alert!.id,
      details: { action: "destroy", outcome: "refused", refusal: "subject_erasure_fenced", learnerId: null, callerRole: null },
    }]);

    // The sweep cannot write a fenced record's decision, so it passes the
    // decision to the fenced destruction function instead (0508). An active
    // legal hold on the learner keeps the record; once released, it goes.
    const { runSafetyRecordRetentionOnce } = await import("../src/lib/safety-record-retention.js");
    const [hold] = await db.execute(sql`insert into legal_holds (tenant_id,scope_type,scope_id,reason,custodian)
      values (${s.tenant.id}::uuid,'learner',${s.learner.id},'Synthetic matter','Synthetic counsel') returning id`);
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: [rule] }), {
      scanned: 1, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 1, legalHold: 1, destroyed: 0, decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
    });
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id))).length, 1);
    await db.execute(sql`update legal_holds set released_at = now(), released_by = 'Synthetic counsel', release_reason = 'Matter closed'
      where id = ${hold!.id}::uuid`);
    assert.deepEqual(await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: [rule] }), {
      scanned: 1, unruled: 0, pendingTrigger: 0, conflicts: 0, privacyFenced: 1, legalHold: 0, destroyed: 1, decisionsOverdue: 0, decisionsEscalated: 0, decisionsUnroutable: 0,
    });
    assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, alert!.id))).length, 0);
    const [byRule] = await db.select().from(safetyRecordDestructions).where(eq(safetyRecordDestructions.alertId, alert!.id));
    assert.equal(byRule?.basis, "retention_rule");
    assert.deepEqual(byRule?.retentionRuleIds, [rule.id]);
    assert.equal(byRule?.instructedBy, null);
  } finally {
    // Lift the fence, or the tenant cleanup's own writes for this learner are refused.
    if (fencedTenant) await db.execute(sql`delete from privacy_erasure_fences where tenant_id = ${fencedTenant}::uuid`);
    await app.close();
    await closeDb(runtime);
    await closeDb(db);
  }
});

test("destruction is planned two days ahead of the rule's deadline, never before keep-until", async () => {
  const { plannedDestruction, DESTRUCTION_LEAD_MS } = await import("../src/lib/safety-record-retention.js");
  assert.equal(DESTRUCTION_LEAD_MS, 2 * 86_400_000);
  const deadline = new Date("2033-03-04T10:00:00Z");
  assert.equal(plannedDestruction(deadline, null).toISOString(), "2033-03-02T10:00:00.000Z");
  assert.equal(plannedDestruction(deadline, new Date("2020-01-01T00:00:00Z")).toISOString(), "2033-03-02T10:00:00.000Z");
  assert.equal(plannedDestruction(deadline, new Date("2033-03-03T00:00:00Z")).toISOString(), "2033-03-03T00:00:00.000Z",
    "a keep-until inside the lead wins");
});

test("database refusals of a destruction map to the answers the custodian screen reads", async () => {
  const { safetyDestructionRefusal } = await import("../src/routes/safety-excerpts.js");
  const failed = (code: string, message: string) =>
    Object.assign(new Error("Failed query"), { cause: Object.assign(new Error(message), { code }) });
  assert.deepEqual(
    safetyDestructionRefusal(failed("42501", "safety_destruction_not_custodian: a school record is destroyed on the instruction of the records officer")),
    { refusal: "safety_destruction_not_custodian", status: 403, body: { error: "Forbidden" } },
  );
  assert.deepEqual(
    safetyDestructionRefusal(failed("23514", "safety_destruction_before_keep_until: the law where the child is served requires keeping it until 2031-01-01")),
    { refusal: "safety_destruction_before_keep_until", status: 409, body: { error: "retained" } },
  );
  assert.deepEqual(
    safetyDestructionRefusal(failed("23514", "safety_destruction_context_unknown: record the alert's service context first")),
    { refusal: "safety_destruction_context_unknown", status: 409, body: { error: "refused", code: "safety_destruction_context_unknown" } },
  );
  assert.deepEqual(
    safetyDestructionRefusal(failed("23514", "safety_destruction_legal_hold: an active legal hold covers this record's tenant, learner or district")),
    { refusal: "safety_destruction_legal_hold", status: 409, body: { error: "legal_hold" } },
  );
  assert.equal(safetyDestructionRefusal(failed("40001", "could not serialize access")), null);
  assert.equal(safetyDestructionRefusal(new Error("connection reset")), null);
});
