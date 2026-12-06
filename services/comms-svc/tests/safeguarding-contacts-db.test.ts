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
      scanned: 3, unruled: 1, pendingTrigger: 0, conflicts: 0, privacyFenced: 0, destroyed: 1,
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
        period: { trigger: "account_closed", deleteWithinDays: 7 } },
    ] as const;
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: periodRules })).pendingTrigger, 2);
    await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.learnerId, s.learner.id));
    await db.execute(sql`insert into account_deletion_requests (tenant_id,user_id,scope,status)
      values (${s.tenant.id},${s.parent.id},'account','processing')`);
    const { withTenantContext } = await import("@aivo/db");
    await withTenantContext(runtime, s.tenant.id, (tx) => tx.execute(sql`
      select public.aivo_safety_record_account_closed(${s.learner.id}::uuid)
    `));
    assert.equal((await runSafetyRecordRetentionOnce(runtime, { tenantId: s.tenant.id, rules: periodRules })).pendingTrigger, 0);
    const [ended] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, schoolAlert!.id));
    const [closed] = await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.id, familyAlert!.id));
    assert.ok(ended?.servicesEndedAt);
    assert.equal(ended.keepUntil?.getTime(), ended.servicesEndedAt.getTime() + 3 * 86_400_000);
    assert.ok(closed?.accountClosedAt);
    assert.equal(closed.deleteDueAt?.getTime(), closed.accountClosedAt.getTime() + 7 * 86_400_000);
  } finally {
    await app.close();
    await closeDb(runtime);
    await closeDb(db);
  }
});
