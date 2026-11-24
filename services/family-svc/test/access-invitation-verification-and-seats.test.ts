/**
 * Red-team remediation regressions (audit 2026-10-23) — real Postgres.
 *
 * RT-04 — a tokenless acceptance must prove CURRENT inbox control:
 *   pre-binding an invitation to a user id at creation time is an identity
 *   hint, not verification. An unverified pre-bound account must not reach
 *   grant creation without the emailed secret (Probe B), and an account
 *   whose email changed after pre-binding no longer controls the invited
 *   address. The emailed single-use token remains sufficient proof.
 *
 * RT-05 — the /api/access invitation surface routes through the SAME
 *   per-learner collaboration entitlement (withSeatReservation) as the
 *   collaboration/learner-team routes, and its invitations/grants are
 *   COUNTED by that policy, so no endpoint admits relationships past the
 *   plan limit and no two surfaces disagree on seat occupancy.
 *
 * RT-06 — district-sourced therapist invitations require organizational
 *   authority over the target learner, not just a role claim.
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without
 * DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1 without one.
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
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessGrantRoutes(app);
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

async function setupFamily(db: any, planId: "free" | "pro" | "premium" = "premium") {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("rt"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string, emailVerified = true, email?: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: email ?? `${uniq(name)}@test.local`,
        emailVerified,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "rt-parent");
  const learnerUser = await mkUser("LEARNER", "rt-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "RT Kid" } as any)
    .returning();
  if (planId !== "free") {
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId,
      planVersion: "test",
      status: "active",
      sponsorshipType: "consumer",
    } as any);
  }
  const parentJwt = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenantId: t.id, parent, parentJwt, learner, mkUser };
}

async function issueCaregiverInvite(app: any, parentJwt: string, learnerId: string, email: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/access/learner/${learnerId}/invite/caregiver`,
    headers: { authorization: `Bearer ${parentJwt}` },
    payload: { email },
  });
  return res;
}

function accept(app: any, id: string, jwt: string, token?: string) {
  return app.inject({
    method: "POST",
    url: `/api/access/invitations/${id}/accept`,
    headers: { authorization: `Bearer ${jwt}` },
    payload: token ? { token } : {},
  });
}

async function grantsFor(db: any, learnerId: string, userId: string) {
  const { learnerAccessGrants } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(learnerAccessGrants)
    .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.userId, userId)));
}

// ── RT-04 ────────────────────────────────────────────────────────────────────

test("RT-04 (Probe B): an UNVERIFIED pre-bound account cannot accept tokenlessly — no grant is created", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  // The invitee's account exists BEFORE the invite, with the invited email
  // but an UNVERIFIED address — so the invitation pre-binds to the user id.
  const email = `${uniq("prebound-unverified")}@test.local`;
  const invitee = await mkUser("CAREGIVER", "rt-prebound", false, email);
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, email);
  assert.equal(created.statusCode, 201, created.body);
  const inviteId = (created.json() as any).id;

  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email });
  const res = await accept(app, inviteId, inviteeJwt); // no token
  assert.equal(res.statusCode, 403, res.body);
  assert.equal((res.json() as any).code, "policy.denied_email_unverified");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0, "the grant helper must not be reached");
  // The invitation is untouched and still claimable through the token flow.
  const withToken = await accept(app, inviteId, inviteeJwt, (created.json() as any).token);
  assert.equal(withToken.statusCode, 201, withToken.body);
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 1);
});

test("RT-04: a VERIFIED pre-bound account accepts tokenlessly", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const email = `${uniq("prebound-verified")}@test.local`;
  const invitee = await mkUser("CAREGIVER", "rt-prebound-ok", true, email);
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, email);
  assert.equal(created.statusCode, 201, created.body);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email });
  const res = await accept(app, (created.json() as any).id, inviteeJwt);
  assert.equal(res.statusCode, 201, res.body);
});

test("RT-04: a pre-bound account whose email CHANGED after binding is refused tokenlessly", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db);
  const email = `${uniq("prebound-moved")}@test.local`;
  const invitee = await mkUser("CAREGIVER", "rt-prebound-moved", true, email);
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, email);
  assert.equal(created.statusCode, 201, created.body);
  // The account's email changes after the invitation pre-bound to it.
  await db
    .update(users)
    .set({ email: `${uniq("elsewhere")}@test.local` })
    .where(eq(users.id, invitee.id));
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email });
  const res = await accept(app, (created.json() as any).id, inviteeJwt);
  assert.equal(res.statusCode, 403, res.body);
  assert.equal((res.json() as any).code, "policy.denied_recipient_mismatch");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
});

// ── RT-05 ────────────────────────────────────────────────────────────────────

test("RT-05: a Free learner's caregiver invitation is denied with the entitlement envelope", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { parentJwt, learner } = await setupFamily(db, "free");
  const res = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("free-cg")}@test.local`);
  assert.equal(res.statusCode, 409, res.body);
  const body = res.json() as any;
  assert.equal(body.code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
  assert.equal(body.planId, "free");
  assert.equal(body.role, "caregiver");
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(accessInvitations).where(eq(accessInvitations.learnerId, learner.id));
  assert.equal(rows.length, 0, "the denied invitation must not be persisted");
});

test("RT-05: pending /api/access invitations reserve seats — Premium's 3 caregiver seats refuse a 4th invitation", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { parentJwt, learner } = await setupFamily(db, "premium");
  const a = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-a")}@test.local`);
  const b = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-b")}@test.local`);
  const c = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-c")}@test.local`);
  assert.equal(a.statusCode, 201, a.body);
  assert.equal(b.statusCode, 201, b.body);
  assert.equal(c.statusCode, 201, c.body);
  const d = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-d")}@test.local`);
  assert.equal(d.statusCode, 409, d.body);
  assert.equal((d.json() as any).code, "LEARNER_RELATIONSHIP_LIMIT_REACHED");
  assert.equal((d.json() as any).pendingReservedCount, 3);
});

test("RT-05: the shared entitlement counting SEES /api/access reservations (no divergent team counts)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { withTenantContext } = await import("@aivo/db");
  const { resolveEntitlementForLearner } = await import("../src/lib/collaboration-seats.js");
  const { tenantId, parentJwt, learner } = await setupFamily(db, "premium");
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, `${uniq("cg-count")}@test.local`);
  assert.equal(created.statusCode, 201, created.body);
  const { entitlement } = await withTenantContext(db, tenantId, (tx: any) =>
    resolveEntitlementForLearner(tx, learner.id, { role: "caregiver" }),
  );
  assert.equal(entitlement.pendingReservedCount, 1, "the access-invitation reservation must be visible to the shared policy");
});

test("RT-05 (B5): a plan downgrade between issue and accept denies acceptance and keeps the invitation PENDING", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerPlanAssignments, accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { tenantId, parentJwt, learner, mkUser } = await setupFamily(db, "premium");
  const email = `${uniq("cg-downgrade")}@test.local`;
  const created = await issueCaregiverInvite(app, parentJwt, learner.id, email);
  assert.equal(created.statusCode, 201, created.body);
  // Downgrade to Free (caregiver limit 0) after issuance.
  await db
    .update(learnerPlanAssignments)
    .set({ planId: "free", sponsorshipType: "free" })
    .where(eq(learnerPlanAssignments.learnerId, learner.id));
  const invitee = await mkUser("CAREGIVER", "rt-downgraded", true, email);
  const inviteeJwt = await tokenFor({ sub: invitee.id, tenantId, role: "CAREGIVER", email });
  const res = await accept(app, (created.json() as any).id, inviteeJwt, (created.json() as any).token);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal((res.json() as any).code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
  assert.equal((await grantsFor(db, learner.id, invitee.id)).length, 0);
  const [inv] = await db
    .select()
    .from(accessInvitations)
    .where(eq(accessInvitations.id, (created.json() as any).id));
  assert.equal(inv.status, "PENDING", "the denied acceptance must not consume the invitation");
});

// ── RT-06 ────────────────────────────────────────────────────────────────────

test("RT-06: a district admin cannot issue a district therapist invitation for another tenant's learner", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users } = await import("@aivo/db");
  const { learner } = await setupFamily(db, "premium");
  // An admin of a DIFFERENT district.
  const [otherDistrict] = await db
    .insert(tenants)
    .values({ name: uniq("other-district"), type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: otherDistrict.id,
      name: "rt-foreign-admin",
      role: "DISTRICT_ADMIN",
      email: `${uniq("admin")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const adminJwt = await tokenFor({ sub: admin.id, tenantId: otherDistrict.id, role: "district_admin", email: admin.email });
  const res = await app.inject({
    method: "POST",
    url: `/api/access/learner/${learner.id}/invite/therapist`,
    headers: { authorization: `Bearer ${adminJwt}` },
    payload: { email: `${uniq("ther")}@test.local`, source: "district" },
  });
  assert.equal(res.statusCode, 403, res.body);
  assert.equal((res.json() as any).code, "school_support_teacher_required");
});

test("RT-06: a school admin without an assignment to the learner's school is refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { tenantId, learner } = await setupFamily(db, "premium");
  const [schoolAdmin] = await db
    .insert(users)
    .values({
      tenantId,
      name: "rt-school-admin",
      role: "SCHOOL_ADMIN",
      email: `${uniq("sadmin")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const jwt = await tokenFor({ sub: schoolAdmin.id, tenantId, role: "school_admin", email: schoolAdmin.email });
  const res = await app.inject({
    method: "POST",
    url: `/api/access/learner/${learner.id}/invite/therapist`,
    headers: { authorization: `Bearer ${jwt}` },
    payload: { email: `${uniq("ther")}@test.local`, source: "district" },
  });
  assert.equal(res.statusCode, 403, res.body);
  assert.equal((res.json() as any).code, "school_support_teacher_required");
});

test("RT-06: caseload assignment validates learner tenant and organization", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { tenants, users } = await import("@aivo/db");
  const { learner } = await setupFamily(db, "premium");
  const [otherDistrict] = await db
    .insert(tenants)
    .values({ name: uniq("case-district"), type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: otherDistrict.id,
      name: "rt-case-admin",
      role: "DISTRICT_ADMIN",
      email: `${uniq("cadmin")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [therapist] = await db
    .insert(users)
    .values({
      tenantId: otherDistrict.id,
      name: "rt-case-ther",
      role: "THERAPIST",
      email: `${uniq("cther")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const adminJwt = await tokenFor({ sub: admin.id, tenantId: otherDistrict.id, role: "district_admin", email: admin.email });
  // Another tenant's learner is indistinguishable from a missing one.
  const res = await app.inject({
    method: "POST",
    url: "/api/access/caseload",
    headers: { authorization: `Bearer ${adminJwt}` },
    payload: { therapistUserId: therapist.id, learnerId: learner.id, organizationId: otherDistrict.id },
  });
  assert.equal(res.statusCode, 404, res.body);
});
