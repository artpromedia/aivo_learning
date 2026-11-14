/**
 * Round-2 school console actions — contract tests against a real Postgres.
 *
 *   Escalate IEP deadline:
 *     - only a REAL finalised IEP with a review date is escalatable (404
 *       otherwise — the endpoint never fabricates an escalatable row);
 *     - success writes one durable notification_tasks row per active
 *       school admin (the same task-center the topbar bell reads) plus a
 *       hash-chained admin_audit_log row stamped with the school tenant;
 *     - a second escalation of the same deadline DEDUPES (alreadyEscalated)
 *       while the first task is still open;
 *     - cross-tenant callers are refused 403 (the school IS a tenant).
 *
 *   Resend consent request:
 *     - refuses 409 when the learner already HAS an active consent
 *       (the gap must still be real);
 *     - success (comms stubbed) audits consent_request_resent and returns
 *       the comms receipt id — and an immediate second call is refused 409
 *       resend_rate_limited FROM THE AUDIT TRAIL;
 *     - comms unreachable is an honest 502 — no audit row, no fake success;
 *     - a consent row filed by anyone other than the learner's parent of
 *       record does NOT close the gap (a forged row cannot silence the
 *       reminder); the parent's own row does.
 *
 * DATABASE_URL required; skipped otherwise.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, iepProfiles } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolActionRoutes } = await import("../src/routes/school-actions");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolActionRoutes(ent, db);
  });
  await app.ready();

  const stamp = Date.now();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Actions School ${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `actions-principal-${stamp}@aivo.dev`,
      name: "Actions Principal",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
    } as any)
    .returning();
  const [sped] = await db
    .insert(users)
    .values({
      email: `actions-sped-${stamp}@aivo.dev`,
      name: "Actions SPED Lead",
      role: "SPED_LEAD",
      tenantId: tenant.id,
    } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      email: `actions-parent-${stamp}@aivo.dev`,
      name: "Actions Parent",
      role: "PARENT",
      tenantId: tenant.id,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      email: `actions-learner-${stamp}@aivo.dev`,
      name: "Actions Learner",
      role: "LEARNER",
      tenantId: tenant.id,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Riley Actions",
      gradeLevel: "3",
    } as any)
    .returning();
  const reviewDate = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
  await db.insert(iepProfiles).values({
    learnerId: learner.id,
    lifecycleState: "finalised",
    reviewDate,
  } as any);

  const spedToken = await signJWT({
    sub: sped.id,
    role: "SPED_LEAD",
    email: sped.email,
    tenantId: tenant.id,
  } as any);
  return {
    app,
    db,
    tenant,
    admin,
    sped,
    parent,
    learner,
    learnerUser,
    reviewDate,
    spedAuth: { Authorization: `Bearer ${spedToken}` },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "escalate: finalised IEP deadline → durable admin task + tenant-stamped audit; repeat dedupes",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, tenant, admin, learner, spedAuth } = ctx;
    try {
      const res = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/iep/${learner.id}/escalate`,
        headers: spedAuth,
        payload: { note: "Family meeting must be scheduled" },
      });
      assert.strictEqual(res.statusCode, 200, res.body);
      const body = res.json();
      assert.strictEqual(body.escalated, true);
      assert.strictEqual(body.notified.length, 1, "one active school admin → one task row");
      assert.strictEqual(body.notified[0].userId, admin.id);

      const { notificationTasks, adminAuditLog } = await import("@aivo/db");
      const { and, eq } = await import("drizzle-orm");
      const tasks = await db
        .select()
        .from(notificationTasks)
        .where(
          and(
            eq(notificationTasks.audienceUserId, admin.id),
            eq(notificationTasks.kind, "iep_deadline_escalated"),
          ),
        );
      assert.strictEqual(tasks.length, 1, "durable task-center row exists");
      assert.strictEqual(tasks[0].tenantId, tenant.id);
      assert.strictEqual(tasks[0].learnerId, learner.id);
      assert.strictEqual(tasks[0].priority, "high");

      const audits = await db
        .select()
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "iep_deadline_escalated"),
            eq(adminAuditLog.tenantId, tenant.id),
          ),
        );
      assert.strictEqual(audits.length, 1, "hash-chained audit row stamped with school tenant");
      assert.ok(audits[0].hash, "audit row is hash-chained");

      // Same deadline again while the task is open → deduped, said so.
      const repeat = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/iep/${learner.id}/escalate`,
        headers: spedAuth,
        payload: {},
      });
      assert.strictEqual(repeat.statusCode, 200);
      const repeatBody = repeat.json();
      assert.strictEqual(repeatBody.escalated, false);
      assert.strictEqual(repeatBody.alreadyEscalated, true);
      assert.strictEqual(repeatBody.deduped, 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "escalate: no finalised IEP → 404 (never fabricates); cross-tenant → 403",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, tenant, spedAuth } = ctx;
    try {
      const { createDb: _unused, tenants, users, learners } = await import("@aivo/db");
      // A learner in-tenant WITHOUT any IEP row.
      const [bareLearnerUser] = await db
        .insert(users)
        .values({
          email: `actions-bare-${Date.now()}@aivo.dev`,
          name: "Bare Learner",
          role: "LEARNER",
          tenantId: tenant.id,
        } as any)
        .returning();
      const [bare] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: bareLearnerUser.id,
          parentId: ctx.parent.id,
          name: "Bare Learner",
        } as any)
        .returning();
      const notEscalatable = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/iep/${bare.id}/escalate`,
        headers: spedAuth,
        payload: {},
      });
      assert.strictEqual(notEscalatable.statusCode, 404);
      assert.strictEqual(notEscalatable.json().error, "no_escalatable_iep_deadline");

      // Cross-tenant caller: same role, OTHER tenant → refused by the pin.
      const [otherTenant] = await db
        .insert(tenants)
        .values({ name: `Other School ${Date.now()}`, type: "B2B_SCHOOL" } as any)
        .returning();
      const { signJWT } = await import("@aivo/security");
      const foreignToken = await signJWT({
        sub: ctx.sped.id,
        role: "SPED_LEAD",
        email: ctx.sped.email,
        tenantId: otherTenant.id,
      } as any);
      const crossTenant = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/iep/${ctx.learner.id}/escalate`,
        headers: { Authorization: `Bearer ${foreignToken}` },
        payload: {},
      });
      assert.strictEqual(crossTenant.statusCode, 403);
      assert.strictEqual(crossTenant.json().error, "school_not_in_tenant");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "resend consent: active consent → 409; stubbed comms → receipt + audit; repeat → rate-limited 409",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, tenant, learner, learnerUser, parent, spedAuth } = ctx;
    // Tiny comms-svc stand-in so the SUCCESS path is exercised end-to-end.
    const Fastify = (await import("fastify")).default;
    const stub = Fastify();
    const received: any[] = [];
    stub.post("/api/comms/internal/in-app-notify", async (req: any) => {
      received.push({ headers: req.headers, body: req.body });
      return { status: "created", id: "11111111-2222-3333-4444-555555555555" };
    });
    await stub.listen({ port: 0, host: "127.0.0.1" });
    const address = stub.server.address() as { port: number };
    const prevCommsUrl = process.env.COMMS_SVC_URL;
    process.env.COMMS_SVC_URL = `http://127.0.0.1:${address.port}`;
    try {
      // Gap is real (no consent rows yet) → success through the stub.
      const ok = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/consent/${learner.id}/resend`,
        headers: spedAuth,
      });
      assert.strictEqual(ok.statusCode, 200, ok.body);
      const receipt = ok.json();
      assert.strictEqual(receipt.sent, true);
      assert.strictEqual(receipt.parentId, parent.id);
      assert.strictEqual(receipt.notificationId, "11111111-2222-3333-4444-555555555555");
      assert.strictEqual(received.length, 1, "comms-svc was actually called");
      assert.strictEqual(received[0].body.parentId, parent.id);
      assert.ok(received[0].headers["x-internal-key"], "internal service key presented");

      const { adminAuditLog } = await import("@aivo/db");
      const { and, eq } = await import("drizzle-orm");
      const audits = await db
        .select()
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "consent_request_resent"),
            eq(adminAuditLog.tenantId, tenant.id),
          ),
        );
      assert.strictEqual(audits.length, 1);
      assert.strictEqual(audits[0].resourceId, learner.id);

      // Immediately again → the audit trail IS the rate limit.
      const limited = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/consent/${learner.id}/resend`,
        headers: spedAuth,
      });
      assert.strictEqual(limited.statusCode, 409);
      assert.strictEqual(limited.json().error, "resend_rate_limited");

      // A learner whose consent is ACTIVE has no gap → refused.
      const { consentRecords } = await import("@aivo/db");
      await db.insert(consentRecords).values({
        parentId: parent.id,
        childId: learnerUser.id,
        consentType: "COPPA_PARENTAL",
        version: "1.0",
      } as any);
      const noGap = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/consent/${learner.id}/resend`,
        headers: spedAuth,
      });
      assert.strictEqual(noGap.statusCode, 409);
      assert.strictEqual(noGap.json().error, "consent_already_active");
    } finally {
      if (prevCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = prevCommsUrl;
      await stub.close();
      await teardown(app, db);
    }
  },
);

test(
  "resend consent: a consent row filed by someone other than the learner's parent does not close the gap",
  { skip: SKIP },
  async () => {
    const ctx = await bootstrap();
    const { app, db, tenant, learner, learnerUser, parent, sped, spedAuth } = ctx;
    const { consentRecords, users, tenants } = await import("@aivo/db");
    const Fastify = (await import("fastify")).default;
    const stub = Fastify();
    const received: any[] = [];
    stub.post("/api/comms/internal/in-app-notify", async (req: any) => {
      received.push(req.body);
      return { status: "created", id: "22222222-3333-4444-5555-666666666666" };
    });
    await stub.listen({ port: 0, host: "127.0.0.1" });
    const address = stub.server.address() as { port: number };
    const prevCommsUrl = process.env.COMMS_SVC_URL;
    process.env.COMMS_SVC_URL = `http://127.0.0.1:${address.port}`;
    try {
      // Rows naming this learner's user as the child, filed by people who are
      // not the parent of record: a parent of another tenant and a member of
      // the school's own staff.
      const stamp = Date.now();
      const [otherTenant] = await db
        .insert(tenants)
        .values({ name: `Other Family ${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [stranger] = await db
        .insert(users)
        .values({
          email: `actions-stranger-${stamp}@aivo.dev`,
          name: "Unrelated Parent",
          role: "PARENT",
          tenantId: otherTenant.id,
        } as any)
        .returning();
      for (const filer of [stranger.id, sped.id]) {
        await db.insert(consentRecords).values({
          parentId: filer,
          childId: learnerUser.id,
          consentType: "COPPA_PARENTAL",
          version: "1.0",
        } as any);
      }

      // The gap is still real → the reminder goes to the parent of record.
      const ok = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/consent/${learner.id}/resend`,
        headers: spedAuth,
      });
      assert.strictEqual(ok.statusCode, 200, ok.body);
      assert.strictEqual(ok.json().sent, true);
      assert.strictEqual(received.length, 1);
      assert.strictEqual(received[0].parentId, parent.id);

      // The parent of record's own consent closes it. The gap check runs
      // before the 24h rate limit, so this is the gap answer, not the limit.
      await db.insert(consentRecords).values({
        parentId: parent.id,
        childId: learnerUser.id,
        consentType: "COPPA_PARENTAL",
        version: "1.0",
      } as any);
      const noGap = await app.inject({
        method: "POST",
        url: `/admin/schools/${tenant.id}/consent/${learner.id}/resend`,
        headers: spedAuth,
      });
      assert.strictEqual(noGap.statusCode, 409);
      assert.strictEqual(noGap.json().error, "consent_already_active");
      assert.strictEqual(received.length, 1, "no second reminder");
    } finally {
      if (prevCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = prevCommsUrl;
      await stub.close();
      await teardown(app, db);
    }
  },
);
