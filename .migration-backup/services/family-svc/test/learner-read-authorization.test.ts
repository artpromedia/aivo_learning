/**
 * Audit A01 — learner-scoped READ authorization must be AUTHORITATIVE, not
 * relationship-existence.
 *
 * The old Boolean `verifyLearnerAccess` accepted any ACCEPTED
 * `learner_access_grants` row, so a ZERO-permission grant and an EXPIRED grant
 * both leaked the dashboard, and every accepted relationship could read the
 * clinical brain/sensory profile. These tests drive the real engagement routes
 * through `authorizeLearnerRead` (`../src/lib/learner-read-access.ts`) and
 * assert:
 *
 *   1. an ACCEPTED grant carrying NO permission keys is DENIED,
 *   2. an EXPIRED grant is DENIED even with the right permission key,
 *   3. an academic (progress) grant reads /engagement but is DENIED on the
 *      clinical /brain endpoint (sensitive-category gate),
 *   4. a clinical grant reads /brain,
 *   5. the parent-owner reads everything and a stranger is denied.
 *
 * Skipped without DATABASE_URL (same opt-in as the other DB-gated suites).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerEngagementRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function setupFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("read"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: `${uniq(name)}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "read-parent");
  const learnerUser = await mkUser("LEARNER", "read-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Read Kid" } as any)
    .returning();
  return { tenantId: t.id, parent, learner, mkUser };
}

async function grantWith(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    grantedBy: string;
    userId: string;
    relationship: string;
    status?: string;
    expiresAt?: Date | null;
    permissions?: { key: string; category?: string | null }[];
  },
) {
  const { learnerAccessGrants, accessGrantPermissions } = await import("@aivo/db");
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      grantedBy: args.grantedBy,
      userId: args.userId,
      relationship: args.relationship,
      invitationSource: "parent_invited",
      status: args.status ?? "ACCEPTED",
      expiresAt: args.expiresAt ?? null,
    } as any)
    .returning();
  for (const p of args.permissions ?? []) {
    await db.insert(accessGrantPermissions).values({
      grantId: grant.id,
      permissionKey: p.key,
      sensitiveCategory: p.category ?? null,
      grantedBy: args.grantedBy,
    } as any);
  }
  return grant;
}

async function get(app: any, path: string, token: string) {
  return app.inject({ method: "GET", url: path, headers: { authorization: `Bearer ${token}` } });
}

test("zero-permission ACCEPTED grant is denied on /engagement", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parent, learner, mkUser } = await setupFamily(db);
  const caregiver = await mkUser("CAREGIVER", "read-cg-zero");
  // ACCEPTED grant, but NO permission rows — exactly the row the old helper let through.
  await grantWith(db, {
    tenantId,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: caregiver.id,
    relationship: "caregiver",
    permissions: [],
  });
  const token = await tokenFor({ sub: caregiver.id, tenantId, role: "CAREGIVER" });
  const res = await get(app, `/api/family/learners/${learner.id}/engagement`, token);
  assert.equal(res.statusCode, 403, "a scope-less grant must not read the dashboard");
});

test("expired grant is denied even with the right permission", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parent, learner, mkUser } = await setupFamily(db);
  const caregiver = await mkUser("CAREGIVER", "read-cg-exp");
  await grantWith(db, {
    tenantId,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: caregiver.id,
    relationship: "caregiver",
    expiresAt: new Date(Date.now() - 60_000),
    permissions: [{ key: "caregiver.progress.view" }, { key: "caregiver.dashboard.view" }],
  });
  const token = await tokenFor({ sub: caregiver.id, tenantId, role: "CAREGIVER" });
  const res = await get(app, `/api/family/learners/${learner.id}/engagement`, token);
  assert.equal(res.statusCode, 403, "an expired grant must not read the dashboard");
});

test("academic grant reads /engagement but is denied clinical /brain", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parent, learner, mkUser } = await setupFamily(db);
  const caregiver = await mkUser("CAREGIVER", "read-cg-acad");
  await grantWith(db, {
    tenantId,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: caregiver.id,
    relationship: "caregiver",
    permissions: [{ key: "caregiver.progress.view" }, { key: "caregiver.dashboard.view" }],
  });
  const token = await tokenFor({ sub: caregiver.id, tenantId, role: "CAREGIVER" });
  const eng = await get(app, `/api/family/learners/${learner.id}/engagement`, token);
  assert.equal(eng.statusCode, 200, "an academic grant reads engagement");
  const brain = await get(app, `/api/family/learners/${learner.id}/brain`, token);
  assert.equal(brain.statusCode, 403, "an academic grant must NOT read the clinical brain profile");
});

test("clinical grant reads /brain", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parent, learner, mkUser } = await setupFamily(db);
  const caregiver = await mkUser("CAREGIVER", "read-cg-clin");
  await grantWith(db, {
    tenantId,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: caregiver.id,
    relationship: "caregiver",
    permissions: [
      { key: "caregiver.progress.view" },
      { key: "caregiver.support_plan.view", category: "clinical" },
    ],
  });
  const token = await tokenFor({ sub: caregiver.id, tenantId, role: "CAREGIVER" });
  const brain = await get(app, `/api/family/learners/${learner.id}/brain`, token);
  assert.equal(brain.statusCode, 200, "a clinical grant reads the brain profile");
});

test("parent-owner reads everything; stranger is denied", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parent, learner, mkUser } = await setupFamily(db);
  const parentToken = await tokenFor({ sub: parent.id, tenantId, role: "PARENT" });
  assert.equal(
    (await get(app, `/api/family/learners/${learner.id}/engagement`, parentToken)).statusCode,
    200,
  );
  assert.equal(
    (await get(app, `/api/family/learners/${learner.id}/brain`, parentToken)).statusCode,
    200,
  );
  const stranger = await mkUser("CAREGIVER", "read-stranger");
  const strangerToken = await tokenFor({ sub: stranger.id, tenantId, role: "CAREGIVER" });
  assert.equal(
    (await get(app, `/api/family/learners/${learner.id}/engagement`, strangerToken)).statusCode,
    403,
    "a stranger with no relationship is denied",
  );
});
