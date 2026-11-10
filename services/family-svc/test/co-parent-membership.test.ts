/**
 * Co-parent workspace membership — a co-parent homed in their OWN tenant
 * holds a learner_parents seat in the family tenant, so every seat transition
 * must keep an ACTIVE `PARENT` tenant_memberships row in the family tenant in
 * step with the seat (identity-svc lists/switches workspaces from it):
 *
 *   accept-invite (new account)          → membership granted
 *   /team invite of an existing account  → seat auto-ACCEPTED, membership granted
 *   suspend / plan-downgrade suspend     → membership revoked
 *   reactivate                           → membership re-granted
 *   remove                               → membership revoked
 *   home-tenant co-parent                → no membership row (implicit)
 *
 * plus the reconcile helper's guards (foreign role untouched, operator
 * suspension held, idempotent unchanged/noop).
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Fixture pattern mirrors co-parent-invite-lifecycle.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_realTeardown) await _realTeardown();
  _shared = null;
  _realTeardown = null;
});

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function mkTenant(db: any, prefix: string) {
  const { tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq(prefix), type: "B2C_FAMILY" } as any)
    .returning();
  return t.id as string;
}

async function mkParentUser(db: any, tenantId: string, email = `${uniq("adult")}@test.local`) {
  const { users } = await import("@aivo/db");
  const [u] = await db
    .insert(users)
    .values({ tenantId, name: "Guardian", role: "PARENT", email, emailVerified: true } as any)
    .returning();
  const token = await tokenFor({ sub: u.id, tenantId, role: "PARENT", email });
  return { id: u.id as string, email: email as string, token };
}

/** A Premium family (room for a co-parent seat) with its primary parent. */
async function setupFamily(db: any) {
  const { users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const tenantId = await mkTenant(db, "cpm-family");
  const parent = await mkParentUser(db, tenantId);
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  return { tenantId, parent, learnerId: learner.id as string };
}

async function membershipFor(db: any, userId: string, tenantId: string) {
  const { tenantMemberships } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(tenantMemberships)
    .where(and(eq(tenantMemberships.userId, userId), eq(tenantMemberships.tenantId, tenantId)));
  return row ?? null;
}

async function seatFor(db: any, learnerId: string, email: string) {
  const { learnerParents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.parentEmail, email)));
  return row;
}

function inject(app: any, method: string, url: string, token: string, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}` },
    ...(payload !== undefined ? { payload } : {}),
  });
}

test("cross-tenant co-parent: accept grants the family-tenant membership; suspend/downgrade/remove revoke it; reactivate re-grants", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("coparent")}@test.local`.toLowerCase();

  const invited = await inject(app, "POST", `/api/learners/${fam.learnerId}/team/parents/invite`, fam.parent.token, { email });
  assert.equal(invited.statusCode, 201, invited.body);
  assert.equal(invited.json().status, "PENDING");

  // The co-parent signs up into their OWN home tenant, then accepts.
  const homeTenantId = await mkTenant(db, "cpm-home");
  const coParent = await mkParentUser(db, homeTenantId, email);
  assert.equal(await membershipFor(db, coParent.id, fam.tenantId), null, "no membership before accept");

  const accepted = await inject(app, "POST", "/api/family/collaboration/accept-invite", coParent.token, {});
  assert.equal(accepted.statusCode, 200, accepted.body);
  const seat = await seatFor(db, fam.learnerId, email);
  assert.equal(seat.status, "ACCEPTED");
  assert.equal(seat.userId, coParent.id);

  let m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.ok(m, "accept must grant a family-tenant membership");
  assert.equal(m.role, "PARENT");
  assert.equal(m.status, "active");
  assert.equal(m.grantedBy, fam.parent.id, "granted on behalf of the inviting parent");
  assert.equal(await membershipFor(db, coParent.id, homeTenantId), null, "never a row for the home tenant");

  const base = `/api/learners/${fam.learnerId}/team/members/${seat.id}`;
  const suspended = await inject(app, "POST", `${base}/suspend`, fam.parent.token);
  assert.equal(suspended.statusCode, 200, suspended.body);
  m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.equal(m.status, "revoked", "a suspended seat no longer opens the family workspace");

  const reactivated = await inject(app, "POST", `${base}/reactivate`, fam.parent.token);
  assert.equal(reactivated.statusCode, 200, reactivated.body);
  m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.equal(m.status, "active", "reactivation re-grants the membership");

  const downgraded = await inject(app, "POST", `/api/learners/${fam.learnerId}/team/downgrade-selections`, fam.parent.token, { retain: {} });
  assert.equal(downgraded.statusCode, 200, downgraded.body);
  m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.equal(m.status, "revoked", "a plan-downgrade suspension revokes the membership");

  const again = await inject(app, "POST", `${base}/reactivate`, fam.parent.token);
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((await membershipFor(db, coParent.id, fam.tenantId)).status, "active");

  const removed = await inject(app, "DELETE", base, fam.parent.token);
  assert.equal(removed.statusCode, 200, removed.body);
  m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.equal(m.status, "revoked", "removing the last seat revokes the membership");
  assert.equal(m.role, "PARENT");
});

test("inviting an existing cross-tenant account auto-accepts the seat and grants the membership in the same write", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const homeTenantId = await mkTenant(db, "cpm-home");
  const coParent = await mkParentUser(db, homeTenantId, `${uniq("existing")}@test.local`.toLowerCase());

  const invited = await inject(app, "POST", `/api/learners/${fam.learnerId}/team/parents/invite`, fam.parent.token, { email: coParent.email });
  assert.equal(invited.statusCode, 201, invited.body);
  assert.equal(invited.json().status, "ACCEPTED", "an existing account is seated immediately");

  const m = await membershipFor(db, coParent.id, fam.tenantId);
  assert.ok(m, "auto-accept must grant the family-tenant membership");
  assert.equal(m.status, "active");
  assert.equal(m.role, "PARENT");
  assert.equal(m.grantedBy, fam.parent.id);
});

test("a co-parent homed in the family tenant gets no membership row (implicit home membership)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await setupFamily(db);
  const email = `${uniq("homecop")}@test.local`.toLowerCase();
  const invited = await inject(app, "POST", `/api/learners/${fam.learnerId}/team/parents/invite`, fam.parent.token, { email });
  assert.equal(invited.statusCode, 201, invited.body);
  const coParent = await mkParentUser(db, fam.tenantId, email);
  const accepted = await inject(app, "POST", "/api/family/collaboration/accept-invite", coParent.token, {});
  assert.equal(accepted.statusCode, 200, accepted.body);
  assert.equal((await seatFor(db, fam.learnerId, email)).status, "ACCEPTED");
  assert.equal(await membershipFor(db, coParent.id, fam.tenantId), null);
});

test("reconcileCoParentMembership guards: foreign role untouched, operator suspension held, idempotent", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { learnerParents, tenantMemberships } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { reconcileCoParentMembership } = await import("../src/lib/co-parent-membership.js");
  const fam = await setupFamily(db);
  const seatFamily = async (userId: string) => {
    const [seat] = await db
      .insert(learnerParents)
      .values({
        tenantId: fam.tenantId,
        learnerId: fam.learnerId,
        userId,
        isPrimary: false,
        source: "family_invitation",
        status: "ACCEPTED",
        acceptedAt: new Date(),
        invitedBy: fam.parent.id,
      } as any)
      .returning();
    return seat.id as string;
  };
  const reconcile = (userId: string | null) =>
    db.transaction((tx: any) =>
      reconcileCoParentMembership(tx, { userId, tenantId: fam.tenantId, actorId: fam.parent.id }),
    );

  assert.equal(await reconcile(null), "noop");

  // No seat and no membership → nothing to do.
  const stranger = await mkParentUser(db, await mkTenant(db, "cpm-home"));
  assert.equal(await reconcile(stranger.id), "noop");
  assert.equal(await membershipFor(db, stranger.id, fam.tenantId), null);

  // Grant, then a second pass is a no-write.
  const coParent = await mkParentUser(db, await mkTenant(db, "cpm-home"));
  const seatId = await seatFamily(coParent.id);
  assert.equal(await reconcile(coParent.id), "granted");
  const granted = await membershipFor(db, coParent.id, fam.tenantId);
  assert.equal(await reconcile(coParent.id), "unchanged");
  assert.deepEqual(
    (await membershipFor(db, coParent.id, fam.tenantId)).updatedAt,
    granted.updatedAt,
    "unchanged writes nothing",
  );

  // An operator's suspension is never lifted by a live seat…
  await db.update(tenantMemberships).set({ status: "suspended" }).where(eq(tenantMemberships.id, granted.id));
  assert.equal(await reconcile(coParent.id), "held_suspended");
  assert.equal((await membershipFor(db, coParent.id, fam.tenantId)).status, "suspended");
  // …but once the last live seat goes, the membership is revoked.
  await db.update(learnerParents).set({ status: "REVOKED", revokedAt: new Date() } as any).where(eq(learnerParents.id, seatId));
  assert.equal(await reconcile(coParent.id), "revoked");
  assert.equal(await reconcile(coParent.id), "noop", "already revoked");

  // A membership holding another role (e.g. a district-admin grant) is never touched.
  const admin = await mkParentUser(db, await mkTenant(db, "cpm-home"));
  await db.insert(tenantMemberships).values({
    userId: admin.id,
    tenantId: fam.tenantId,
    role: "DISTRICT_ADMIN",
    status: "active",
  } as any);
  assert.equal(await reconcile(admin.id), "skipped_foreign_role");
  await seatFamily(admin.id);
  assert.equal(await reconcile(admin.id), "skipped_foreign_role");
  const adminRow = await membershipFor(db, admin.id, fam.tenantId);
  assert.equal(adminRow.role, "DISTRICT_ADMIN");
  assert.equal(adminRow.status, "active");

  // The home tenant is an implicit membership — no row is created.
  const homeCoParent = await mkParentUser(db, fam.tenantId);
  await seatFamily(homeCoParent.id);
  assert.equal(await reconcile(homeCoParent.id), "skipped_home_tenant");
  assert.equal(await membershipFor(db, homeCoParent.id, fam.tenantId), null);
});
