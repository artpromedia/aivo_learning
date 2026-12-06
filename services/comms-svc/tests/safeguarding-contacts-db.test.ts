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
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `School ${stamp}` } as any).returning();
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
  return { tenant: t, learner, reporter, counselor, revoked, unnamedCounselor, parent };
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
  } finally {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  }
});
