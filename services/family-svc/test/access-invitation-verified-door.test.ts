/**
 * Verified-invitation door on the direct accept
 * (POST /api/access/invitations/:id/accept). Real Postgres.
 *
 * Decision D5 (staging run 1282 follow-up). The direct accept is still called
 * by the web accept screen, the shared API client and the mobile apps with a
 * password session, so it is not refused wholesale. It is refused only where
 * the invitation's tenant has moved its sign-in door to `clerk`, and only for
 * a session that did not come through the verified sign-in.
 *
 * Pinned here:
 *   1. the decision itself, for every door value
 *   2. a default (`legacy`) tenant still accepts with a password session
 *   3. a `dual` tenant still accepts with a password session
 *   4. a `clerk` tenant refuses a password session with 403
 *      `verified_invitation_required`; no grant is written and the invitation
 *      stays PENDING
 *   5. the same invitation is then accepted by a verified sign-in session
 *   6. dead invitations answer before the door: a replay and a cancelled
 *      invitation read 409 to a password session on a `clerk` tenant
 *
 * Skipped without DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1
 * without one.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  requiresVerifiedInvitation,
  VERIFIED_INVITATION_REQUIRED_CODE,
} from "../src/lib/verified-invitation-door.js";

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

type Door = "legacy" | "dual" | "clerk";

/** A premium family on a tenant whose door is `door` (omitted = column default). */
async function setupFamily(db: any, door?: Door) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("door"), type: "B2C_FAMILY", ...(door ? { authProvider: door } : {}) } as any)
    .returning();
  const mkUser = async (role: string, name: string, email?: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: email ?? `${uniq(name)}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "door-parent");
  const learnerUser = await mkUser("LEARNER", "door-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Door Kid" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: "test",
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  // The parent's own session is a verified sign-in where the door requires it.
  const parentJwt = await tokenFor({
    sub: parent.id,
    tenantId: t.id,
    role: "PARENT",
    email: parent.email,
    ...(door === "clerk" ? { amr: ["clerk"] } : {}),
  });
  return { tenantId: t.id as string, tenantDoor: t.authProvider as string, parentJwt, learner, mkUser };
}

/** A pending caregiver invitation plus the invitee's two kinds of session. */
async function pendingInvite(app: any, db: any, door?: Door) {
  const family = await setupFamily(db, door);
  const email = `${uniq("door-invitee")}@test.local`;
  const invitee = await family.mkUser("CAREGIVER", "door-invitee", email);
  const created = await app.inject({
    method: "POST",
    url: `/api/access/learner/${family.learner.id}/invite/caregiver`,
    headers: { authorization: `Bearer ${family.parentJwt}` },
    payload: { email },
  });
  assert.equal(created.statusCode, 201, created.body);
  const base = { sub: invitee.id, tenantId: family.tenantId, role: "CAREGIVER", email };
  return {
    ...family,
    invitee,
    inviteId: (created.json() as any).id as string,
    passwordJwt: await tokenFor({ ...base, amr: ["pwd"] }),
    verifiedJwt: await tokenFor({ ...base, amr: ["clerk"] }),
  };
}

function accept(app: any, id: string, jwt: string) {
  return app.inject({
    method: "POST",
    url: `/api/access/invitations/${id}/accept`,
    headers: { authorization: `Bearer ${jwt}` },
    payload: {},
  });
}

async function grantCount(db: any, learnerId: string, userId: string) {
  const { learnerAccessGrants } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(learnerAccessGrants)
    .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.userId, userId)));
  return rows.length;
}

async function inviteStatus(db: any, id: string) {
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(accessInvitations).where(eq(accessInvitations.id, id)).limit(1);
  return row.status as string;
}

test("1. the door decision: only a `clerk` tenant refuses, and only a session without the verified sign-in", () => {
  for (const door of ["legacy", "dual", undefined, null, "unknown"]) {
    assert.equal(requiresVerifiedInvitation(door, undefined), false, `door=${door}, no amr`);
    assert.equal(requiresVerifiedInvitation(door, ["pwd"]), false, `door=${door}, password`);
    assert.equal(requiresVerifiedInvitation(door, ["clerk"]), false, `door=${door}, verified`);
  }
  assert.equal(requiresVerifiedInvitation("clerk", undefined), true);
  assert.equal(requiresVerifiedInvitation("clerk", null), true);
  assert.equal(requiresVerifiedInvitation("clerk", []), true);
  assert.equal(requiresVerifiedInvitation("clerk", ["pwd"]), true);
  assert.equal(requiresVerifiedInvitation("clerk", ["pwd", "mfa"]), true);
  assert.equal(requiresVerifiedInvitation("clerk", ["clerk"]), false);
  assert.equal(requiresVerifiedInvitation("clerk", ["clerk", "mfa"]), false);
  assert.equal(VERIFIED_INVITATION_REQUIRED_CODE, "verified_invitation_required");
});

test("2. a tenant on the default door still accepts with a password session", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inv = await pendingInvite(app, db);
  assert.equal(inv.tenantDoor, "legacy", "the column default is the legacy door");
  const res = await accept(app, inv.inviteId, inv.passwordJwt);
  assert.equal(res.statusCode, 201, res.body);
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 1);
});

test("3. a `dual` tenant still accepts with a password session", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inv = await pendingInvite(app, db, "dual");
  const res = await accept(app, inv.inviteId, inv.passwordJwt);
  assert.equal(res.statusCode, 201, res.body);
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 1);
});

test("4+5. a `clerk` tenant refuses a password session by name, writes nothing, then accepts the verified sign-in", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inv = await pendingInvite(app, db, "clerk");

  const refused = await accept(app, inv.inviteId, inv.passwordJwt);
  assert.equal(refused.statusCode, 403, refused.body);
  assert.equal((refused.json() as any).code, "verified_invitation_required");
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 0, "a refused accept writes no grant");
  assert.equal(await inviteStatus(db, inv.inviteId), "PENDING", "a refused accept leaves the invitation claimable");

  const accepted = await accept(app, inv.inviteId, inv.verifiedJwt);
  assert.equal(accepted.statusCode, 201, accepted.body);
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 1);
});

test("6a. a replay on a `clerk` tenant answers 409 to a password session, ahead of the door", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inv = await pendingInvite(app, db, "clerk");
  const first = await accept(app, inv.inviteId, inv.verifiedJwt);
  assert.equal(first.statusCode, 201, first.body);

  const replay = await accept(app, inv.inviteId, inv.passwordJwt);
  assert.equal(replay.statusCode, 409, replay.body);
  assert.equal((replay.json() as any).code, "policy.denied_already_consumed");
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 1);
});

test("6b. a cancelled invitation on a `clerk` tenant answers 409 to a password session, ahead of the door", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const inv = await pendingInvite(app, db, "clerk");
  const { accessInvitations } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(accessInvitations)
    .set({ status: "CANCELLED", cancelledAt: new Date(), tokenHash: null, updatedAt: new Date() })
    .where(eq(accessInvitations.id, inv.inviteId));

  const res = await accept(app, inv.inviteId, inv.passwordJwt);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal((res.json() as any).code, "policy.denied_already_consumed");
  assert.equal(await grantCount(db, inv.learner.id, inv.invitee.id), 0);
});
