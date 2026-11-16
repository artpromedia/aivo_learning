/**
 * An invitee whose account email is not verified may not view, accept or
 * decline invitations on the collaboration routes. The refusal has to say
 * WHY in a form a client can branch on: these routes answered a bare 403,
 * which the web reads as a revoked invitation, so someone who only had to
 * click the link in their verification email was told "This invitation is no
 * longer available for your account".
 *
 * The code is the one the access-invitation accept already sends for the
 * same condition (`policy.denied_email_unverified`), which web and native
 * both map to their "Verify your email first" state.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase.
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
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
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

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT(claims, "10m")}` };
}

/** A Premium family, one pending caregiver invitation, and the invitee's account. */
async function invitedCaregiver(db: any, app: any, emailVerified: boolean) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db.insert(tenants).values({ name: uniq("unverified"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Primary Parent", role: "PARENT", email: `${uniq("parent")}@test.local`, emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  const parentAuth = await bearer({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });

  const email = `${uniq("aunt")}@test.local`;
  // The account exists before the invitation, unverified, so the invite
  // stays a pending invitation instead of seating the account at once.
  const [invitee] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Aunt", role: "CAREGIVER", email, emailVerified } as any)
    .returning();
  const invite = await app.inject({
    method: "POST",
    url: `/api/learners/${learner.id}/team/caregivers/invite`,
    headers: parentAuth,
    payload: { email },
  });
  assert.equal(invite.statusCode, 201, invite.body);
  assert.equal(invite.json().status, "PENDING");
  const auth = await bearer({ sub: invitee.id, tenantId: t.id, role: "CAREGIVER", email });
  return { learnerId: learner.id as string, inviteId: invite.json().id as string, inviteeId: invitee.id as string, auth };
}

async function inviteStatus(db: any, id: string): Promise<string> {
  const { learnerCaregivers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select({ status: learnerCaregivers.status }).from(learnerCaregivers).where(eq(learnerCaregivers.id, id));
  return row.status;
}

const UNVERIFIED = "policy.denied_email_unverified";

test("accept by an unverified invitee is refused with the email-unverified code, and the invitation stays pending", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const it = await invitedCaregiver(db, app, false);

  const refused = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: it.auth,
    payload: { role: "caregiver", learnerId: it.learnerId },
  });
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal(refused.json().code, UNVERIFIED);
  assert.equal(refused.json().error, "Verify your email address before accepting invitations.");
  assert.equal(await inviteStatus(db, it.inviteId), "PENDING", "the invitation is still there once the email is verified");

  // Verifying the address is all it takes: the same request then accepts.
  await db.update(users).set({ emailVerified: true }).where(eq(users.id, it.inviteeId));
  const accepted = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: it.auth,
    payload: { role: "caregiver", learnerId: it.learnerId },
  });
  assert.equal(accepted.statusCode, 200, accepted.body);
  assert.equal(accepted.json().count, 1);
  assert.equal(await inviteStatus(db, it.inviteId), "ACCEPTED");
});

test("decline and the pending list refuse an unverified invitee with the same code", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const it = await invitedCaregiver(db, app, false);

  const decline = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/decline-invite",
    headers: it.auth,
    payload: { role: "caregiver", learnerId: it.learnerId },
  });
  assert.equal(decline.statusCode, 403, decline.body);
  assert.equal(decline.json().code, UNVERIFIED);

  const pending = await app.inject({
    method: "GET",
    url: "/api/family/collaboration/pending-invites",
    headers: it.auth,
  });
  assert.equal(pending.statusCode, 403, pending.body);
  assert.equal(pending.json().code, UNVERIFIED);
  assert.equal(pending.json().invites, undefined, "no invitation is disclosed to an unverified caller");

  assert.equal(await inviteStatus(db, it.inviteId), "PENDING");
});
