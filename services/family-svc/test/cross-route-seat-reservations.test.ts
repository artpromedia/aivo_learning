import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const skip = dbSuiteSkip();
const email = () => randomUUID() + "@example.test";

async function fixture(t: TestContext) {
  const tables = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { countRoleSeats } = await import("../src/lib/collaboration-seats.js");
  const Fastify = (await import("fastify")).default;
  await initKeys();
  const { db, teardown } = await tables.provisionTestDatabase();
  const app = Fastify({ logger: false });
  t.after(async () => { await app.close(); await teardown(); });
  Object.assign(app, { db });
  await registerAccessGrantRoutes(app);
  await registerLearnerTeamRoutes(app);
  await app.ready();

  const [tenant] = await db.insert(tables.tenants).values({ name: randomUUID(), type: "B2C_FAMILY" }).returning();
  const tenantId = tenant.id;
  const [parent, child, caregiver] = await db.insert(tables.users).values(
    (["PARENT", "LEARNER", "CAREGIVER"] as const).map((role) => ({
      tenantId, role, name: role, email: email(), emailVerified: true,
    })),
  ).returning();
  const [learner] = await db.insert(tables.learners).values({
    tenantId, parentId: parent.id, userId: child.id, name: "Child",
  }).returning();
  const learnerId = learner.id;
  await db.insert(tables.learnerPlanAssignments).values({
    tenantId, learnerId, accountOwnerId: parent.id, planId: "pro",
    planVersion: PLAN_CATALOG_VERSION, status: "active", sponsorshipType: "consumer",
  });
  const token = await signJWT({ sub: parent.id, tenantId, role: "PARENT", email: parent.email }, "10m");
  const headers = { authorization: "Bearer " + token };
  const team = "/api/learners/" + learnerId + "/team";
  const invite = (via: "access" | "team") => app.inject({
    method: "POST", headers, payload: { email: email() },
    url: via === "access" ? "/api/access/learner/" + learnerId + "/invite/caregiver" : team + "/caregivers/invite",
  });
  const resend = (via: "access" | "team", id: string) => app.inject({
    method: "POST", headers, url: (via === "access" ? "/api/access" : team) + "/invitations/" + id + "/resend",
  });
  const counts = (now?: Date) => tables.withTenantContext(db, tenantId, (tx) =>
    countRoleSeats(tx, learnerId, "caregiver", null, null, now));
  return { db, tables, caregiver, parent, tenantId, learnerId, invite, resend, counts };
}

test("the team and access APIs compete for the same final Pro seat", { skip }, async (t) => {
  const { invite, counts } = await fixture(t);
  const replies = await Promise.all([invite("team"), invite("access")]);
  assert.deepEqual(replies.map((r) => r.statusCode).sort(), [201, 409]);
  assert.equal((await counts()).pendingReservedCount, 1);
});

for (const via of ["access", "team"] as const) {
  test(via + " resend cannot reclaim an expired seat already reused by the other API", { skip }, async (t) => {
    const { db, tables, invite, resend, counts } = await fixture(t);
    const issued = await invite(via);
    assert.equal(issued.statusCode, 201, issued.body);
    const { id } = issued.json();
    const renewed = await resend(via, id);
    assert.equal(renewed.statusCode, 200, renewed.body);
    const expiresAt = new Date(Date.now() - 60_000);
    const table = via === "access" ? tables.accessInvitations : tables.learnerCaregivers;
    const [before] = await db.update(table).set({ expiresAt }).where(eq(table.id, id))
      .returning({ tokenHash: table.tokenHash });
    const replacement = await invite(via === "access" ? "team" : "access");
    assert.equal(replacement.statusCode, 201, replacement.body);
    const denied = await resend(via, id);
    assert.equal(denied.statusCode, 409, denied.body);
    const [after] = await db.select({ tokenHash: table.tokenHash, expiresAt: table.expiresAt })
      .from(table).where(eq(table.id, id));
    assert.equal(after.tokenHash, before.tokenHash);
    assert.equal(after.expiresAt?.getTime(), expiresAt.getTime());
    assert.equal((await counts()).pendingReservedCount, 1);
  });
}

test("a paused team member with an accepted grant is one person, even with a pending twin", { skip }, async (t) => {
  const { db, tables, caregiver, parent, tenantId, learnerId, counts } = await fixture(t);
  assert.ok(caregiver.email);
  await db.insert(tables.learnerCaregivers).values({
    tenantId, learnerId, caregiverUserId: caregiver.id, caregiverEmail: caregiver.email,
    invitedBy: parent.id, status: "SUSPENDED",
  });
  await db.insert(tables.learnerAccessGrants).values({
    tenantId, learnerId, userId: caregiver.id, grantedBy: parent.id,
    relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED",
  });
  await db.insert(tables.accessInvitations).values({
    tenantId, learnerId, recipientEmail: caregiver.email.toUpperCase(), invitedBy: parent.id,
    relationship: "caregiver", invitationSource: "parent_invited", status: "PENDING",
  });
  assert.deepEqual(await counts(), { activeCount: 1, suspendedCount: 0, pendingReservedCount: 0 });
});

test("a pending reservation ends at the expiry boundary", { skip }, async (t) => {
  const { db, tables, invite, counts } = await fixture(t);
  const issued = await invite("access");
  assert.equal(issued.statusCode, 201, issued.body);
  const expiresAt = new Date("2030-01-01T00:00:00.000Z");
  await db.update(tables.accessInvitations).set({ expiresAt }).where(eq(tables.accessInvitations.id, issued.json().id));
  assert.equal((await counts(new Date(expiresAt.getTime() - 1))).pendingReservedCount, 1);
  assert.equal((await counts(expiresAt)).pendingReservedCount, 0);
});
