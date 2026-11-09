/**
 * Smoke tests for the two parent-shortcut routes:
 *   - POST /api/family/invite-guardian
 *   - POST /api/family/pin-gate/help-requested
 *
 * Both endpoints back-fill psc-* regression gaps (the web data layer was
 * already calling these paths via viaServiceWrite; the routes simply did
 * not exist). The tests assert the canonical happy path persists rows on
 * the right tables and the audit-event surface fires, plus a guardrail
 * check that ownership is enforced on the PIN-help path.
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL so CI without a DB just no-ops.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerGuardianAndPinHelpRoutes } = await import(
    "../src/routes/guardian-and-pin-help.js"
  );
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerGuardianAndPinHelpRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** learners.user_id is NOT NULL — every learner needs a backing LEARNER user row. */
async function makeLearner(db: any, tenantId: string, parentId: string, name: string) {
  const { users, learners } = await import("@aivo/db");
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId,
      name,
      role: "LEARNER",
      email: `learner-${crypto.randomUUID()}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId, name } as any)
    .returning();
  return learner;
}

test(
  "guardian-and-pin-help: invite-guardian persists per-learner invitations",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, accessInvitations, auditEvents, learnerPlanAssignments } =
      await import("@aivo/db");
    const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    const [tenantA] = await db
      .insert(tenants)
      .values({ name: `guardian-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenantA.id,
        name: "Guardian Parent",
        role: "PARENT",
        email: `gparent-${stamp}@test.local`,
      } as any)
      .returning();
    const learner = await makeLearner(db, tenantA.id, parent.id, "Child One");
    // A co-parent occupies a canonical learner_parents seat (the primary
    // holds seat 1), so the learner must be on a plan with a second parent
    // seat — Free would be denied by the seat gate this route now enforces.
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: tenantA.id,
      accountOwnerId: parent.id,
      planId: "premium",
      planVersion: PLAN_CATALOG_VERSION,
      status: "active",
      sponsorshipType: "consumer",
    } as any);

    const token = await tokenFor({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenantA.id,
      email: parent.email,
    });

    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/family/invite-guardian",
        headers: { authorization: `Bearer ${token}` },
        payload: {
          email: `coparent-${stamp}@test.local`,
          role: "co-parent",
          message: "Hi! Please join us.",
        },
      });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.ok(body.invitationId, "primary invitationId is returned");
      assert.equal(body.status, "PENDING");
      assert.equal(body.invitations.length, 1, "one invite per learner");

      const rows = await db
        .select()
        .from(accessInvitations)
        .where(eq(accessInvitations.invitedBy, parent.id));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].relationship, "guardian", "co-parent maps to guardian");
      assert.equal(rows[0].invitationSource, "parent_invited");
      assert.equal(rows[0].learnerId, learner.id);
      assert.equal(rows[0].recipientEmail, `coparent-${stamp}@test.local`);

      // Audit event surfaces with the correct event type.
      const audits = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.resourceId, rows[0].id));
      const guardianRow = audits.find((a: any) => a.eventType === "GUARDIAN_INVITED");
      assert.ok(guardianRow, "GUARDIAN_INVITED audit row exists");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "guardian-and-pin-help: invite-guardian rejects unknown role",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners } = await import("@aivo/db");
    const stamp = Date.now();

    const [tenantA] = await db
      .insert(tenants)
      .values({ name: `guardian-bad-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenantA.id,
        name: "P",
        role: "PARENT",
        email: `p-${stamp}@test.local`,
      } as any)
      .returning();
    await makeLearner(db, tenantA.id, parent.id, "Kid");

    const token = await tokenFor({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenantA.id,
      email: parent.email,
    });

    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/family/invite-guardian",
        headers: { authorization: `Bearer ${token}` },
        payload: { email: `x-${stamp}@test.local`, role: "stranger" },
      });
      assert.equal(res.statusCode, 400);
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "guardian-and-pin-help: pin-gate help-requested persists notification + audits",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, parentNotifications, auditEvents } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    const [tenantA] = await db
      .insert(tenants)
      .values({ name: `pinhelp-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenantA.id,
        name: "Pin Parent",
        role: "PARENT",
        email: `pinparent-${stamp}@test.local`,
      } as any)
      .returning();
    const learner = await makeLearner(db, tenantA.id, parent.id, "Pin Kid");

    const token = await tokenFor({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenantA.id,
      email: parent.email,
    });

    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/family/pin-gate/help-requested",
        headers: { authorization: `Bearer ${token}` },
        payload: { learnerId: learner.id },
      });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.ok(body.requestId);

      // Notification row landed on the parent's inbox.
      const rows = await db
        .select()
        .from(parentNotifications)
        .where(eq(parentNotifications.parentId, parent.id));
      assert.equal(rows.length, 1);
      assert.equal(rows[0].type, "pin_gate_help_requested");
      assert.equal(rows[0].learnerId, learner.id);
      assert.equal(rows[0].urgency, "high");

      // Audit row landed too.
      const audits = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.resourceId, rows[0].id));
      const pinAudit = audits.find((a: any) => a.eventType === "PIN_GATE_HELP_REQUESTED");
      assert.ok(pinAudit, "PIN_GATE_HELP_REQUESTED audit row exists");
    } finally {
      await app.close();
      await teardown();
    }
  },
);

test(
  "guardian-and-pin-help: pin-gate help-requested rejects non-parent caller",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners } = await import("@aivo/db");
    const stamp = Date.now();

    const [tenantA] = await db
      .insert(tenants)
      .values({ name: `pinhelp-deny-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenantA.id,
        name: "Owner",
        role: "PARENT",
        email: `owner-${stamp}@test.local`,
      } as any)
      .returning();
    const [stranger] = await db
      .insert(users)
      .values({
        tenantId: tenantA.id,
        name: "Stranger",
        role: "PARENT",
        email: `stranger-${stamp}@test.local`,
      } as any)
      .returning();
    const learner = await makeLearner(db, tenantA.id, parent.id, "Kid");

    const strangerToken = await tokenFor({
      sub: stranger.id,
      role: "PARENT",
      tenantId: tenantA.id,
      email: stranger.email,
    });

    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/family/pin-gate/help-requested",
        headers: { authorization: `Bearer ${strangerToken}` },
        payload: { learnerId: learner.id },
      });
      assert.equal(res.statusCode, 403, "non-parent must be denied");
    } finally {
      await app.close();
      await teardown();
    }
  },
);
