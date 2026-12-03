/**
 * Care-team ACCESS MODEL — verifyLearnerAccess + acceptable invitations.
 *
 * Covers the P0/P1 fixes end-to-end against a real Postgres:
 *
 *  1. verifyLearnerAccess: a caregiver/teacher/therapist holding an ACCEPTED
 *     relationship (legacy learner_caregivers link OR learner_access_grants
 *     row that CARRIES the read's action — audit A01/C01: the helper now
 *     delegates to the per-action policy, so the grant below is given the
 *     progress permission it needs) can READ learner-scoped data
 *     (engagement); a stranger with a valid JWT is 403'd; parent-owner still
 *     passes.
 *
 *  2. Access invitations are acceptable: the parent-issued invitation is
 *     listed for the signed-in invitee (email match — not just the
 *     pre-resolved user id), the response never leaks the token hash, and a
 *     VERIFIED invitee can accept WITHOUT pasting the raw token. A different
 *     account cannot accept or list it (fail-closed).
 *
 *  3. The policy resolver bridges legacy learner_caregivers links: an
 *     accepted caregiver resolves scope (accessible learners + effective
 *     permissions) even when no learner_access_grants row exists.
 *
 * Skipped without DATABASE_URL (same opt-in pattern as the other DB-gated
 * suites).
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
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerEngagementRoutes(app);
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

async function setupFamily(db: any) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("acc"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string, emailVerified = true) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: `${uniq(name)}@test.local`,
        emailVerified,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "acc-parent");
  const learnerUser = await mkUser("LEARNER", "acc-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Access Kid" } as any)
    .returning();
  // RT-05: the /api/access invitation routes now enforce the per-learner
  // collaboration entitlement, so the fixture learner needs a paid plan to
  // invite caregivers/therapists (Free includes neither role).
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId: "premium",
    planVersion: "test",
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  return { tenantId: t.id, parent, learner, mkUser };
}

test(
  "verifyLearnerAccess: accepted caregiver link reads, stranger is denied",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learnerCaregivers } = await import("@aivo/db");
    const { verifyLearnerAccess } = await import("../src/auth.js");
    const { PROGRESS_READ } = await import("../src/lib/learner-read-access.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);

    const caregiver = await mkUser("CAREGIVER", "acc-cg");
    const stranger = await mkUser("CAREGIVER", "acc-stranger");

    // The WORKING acceptance path writes learner_caregivers (not
    // learner_access_grants) — this is exactly the row that used to be 403'd.
    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId: learner.id,
      caregiverEmail: caregiver.email,
      caregiverUserId: caregiver.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);

    // Direct helper checks.
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: caregiver.id, role: "CAREGIVER" }, learner.id, PROGRESS_READ)).allow,
      true,
      "accepted caregiver link must grant read access",
    );
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: stranger.id, role: "CAREGIVER" }, learner.id, PROGRESS_READ)).allow,
      false,
      "a stranger must NOT gain read access",
    );
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: parent.id, role: "PARENT" }, learner.id, PROGRESS_READ)).allow,
      true,
      "parent-owner keeps read access",
    );

    // Through the real route: engagement read.
    const cgToken = await tokenFor({
      sub: caregiver.id,
      tenantId,
      role: "CAREGIVER",
      email: caregiver.email,
    });
    const strangerToken = await tokenFor({
      sub: stranger.id,
      tenantId,
      role: "CAREGIVER",
      email: stranger.email,
    });

    const okRes = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/engagement`,
      headers: { authorization: `Bearer ${cgToken}` },
    });
    assert.equal(okRes.statusCode, 200, okRes.body);
    assert.equal(okRes.json().learnerId, learner.id);

    const noRes = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/engagement`,
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    assert.equal(noRes.statusCode, 403, noRes.body);
  },
);

test(
  "verifyLearnerAccess: ACCEPTED access-grant row reads, REVOKED does not",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { learnerAccessGrants, accessGrantPermissions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { verifyLearnerAccess } = await import("../src/auth.js");
    const { PROGRESS_READ } = await import("../src/lib/learner-read-access.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const therapist = await mkUser("THERAPIST", "acc-th");

    const [grant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: learner.id,
        grantedBy: parent.id,
        userId: therapist.id,
        relationship: "parent_invited_therapist",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
      } as any)
      .returning();
    // A01/C01: an ACCEPTED row alone is not a read — it must CARRY the action.
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: therapist.id, role: "THERAPIST" }, learner.id, PROGRESS_READ)).allow,
      false,
      "an ACCEPTED grant with no permission keys must fail closed",
    );
    await db.insert(accessGrantPermissions).values({
      grantId: grant.id,
      permissionKey: "therapist.progress.view",
      grantedBy: parent.id,
    } as any);

    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: therapist.id, role: "THERAPIST" }, learner.id, PROGRESS_READ)).allow,
      true,
      "ACCEPTED access grant carrying the progress action must allow reads",
    );

    await db
      .update(learnerAccessGrants)
      .set({ status: "REVOKED", revokedAt: new Date() })
      .where(eq(learnerAccessGrants.id, grant.id));

    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: therapist.id, role: "THERAPIST" }, learner.id, PROGRESS_READ)).allow,
      false,
      "a REVOKED grant must fail closed",
    );
  },
);

test(
  "access invitation is acceptable end-to-end WITHOUT pasting the raw token",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const parentToken = await tokenFor({
      sub: parent.id,
      tenantId,
      role: "PARENT",
      email: parent.email,
      name: "Acc Parent",
    });

    // Invite an address that has NO account yet (recipientUserId stays null).
    const inviteeEmail = `${uniq("acc-invitee")}@test.local`;
    const createRes = await app.inject({
      method: "POST",
      url: `/api/access/learner/${learner.id}/invite/caregiver`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { email: inviteeEmail },
    });
    assert.equal(createRes.statusCode, 201, createRes.body);
    const created = createRes.json() as any;
    // The email dispatch outcome is now part of the contract (dev, comms-svc
    // unset → durable outbox row, status "pending" — never a silent drop).
    assert.ok(created.emailDelivery, "creation response must surface emailDelivery");
    assert.ok(
      ["sent", "pending", "failed"].includes(created.emailDelivery.status),
      `unexpected delivery status ${created.emailDelivery.status}`,
    );

    // A durable email_outbox row exists for the invite (mirrors F-20).
    const { emailOutbox } = await import("@aivo/db");
    const { eq: eqOp } = await import("drizzle-orm");
    const outboxRows = await db
      .select()
      .from(emailOutbox)
      .where(eqOp(emailOutbox.toEmail, inviteeEmail));
    assert.ok(outboxRows.length >= 1, "invite email must be recorded in email_outbox");

    // The invitee signs up afterwards with a VERIFIED email.
    const { users } = await import("@aivo/db");
    const [invitee] = await db
      .insert(users)
      .values({
        tenantId,
        name: "Acc Invitee",
        role: "CAREGIVER",
        email: inviteeEmail,
        emailVerified: true,
      } as any)
      .returning();
    const inviteeToken = await tokenFor({
      sub: invitee.id,
      tenantId,
      role: "CAREGIVER",
      email: inviteeEmail,
    });

    // listMyInvitations matches on the signed-in EMAIL (no recipientUserId was
    // resolvable at creation) and never leaks the token hash.
    const listRes = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me",
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(listRes.statusCode, 200, listRes.body);
    const mine = (listRes.json() as any).invitations;
    const inv = mine.find((i: any) => i.id === created.id);
    assert.ok(inv, "invitee must see the pending invitation");
    assert.equal(inv.tokenHash, undefined, "token hash must never be exposed");

    // A different account (email mismatch) must neither list nor accept it.
    const outsider = await mkUser("CAREGIVER", "acc-outsider");
    const outsiderToken = await tokenFor({
      sub: outsider.id,
      tenantId,
      role: "CAREGIVER",
      email: outsider.email,
    });
    const outsiderList = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me",
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    assert.ok(
      !(outsiderList.json() as any).invitations.some((i: any) => i.id === created.id),
      "outsider must not see someone else's invitation",
    );
    const outsiderAccept = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${created.id}/accept`,
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {},
    });
    assert.equal(outsiderAccept.statusCode, 403, outsiderAccept.body);

    // The invitee accepts WITHOUT the raw token — session email is verified
    // server-side.
    const acceptRes = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${created.id}/accept`,
      headers: { authorization: `Bearer ${inviteeToken}` },
      payload: {},
    });
    assert.equal(acceptRes.statusCode, 201, acceptRes.body);
    const grantId = (acceptRes.json() as any).grantId;
    assert.ok(grantId);

    // The invitation list remains a pending-only feed by default. The
    // explicit all-status opt-in is reserved for lost-success resolution.
    const declinedCreate = await app.inject({
      method: "POST",
      url: `/api/access/learner/${learner.id}/invite/caregiver`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { email: inviteeEmail },
    });
    assert.equal(declinedCreate.statusCode, 201, declinedCreate.body);
    const declinedId = (declinedCreate.json() as any).id;
    const declineRes = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${declinedId}/decline`,
      headers: { authorization: `Bearer ${inviteeToken}` },
      payload: {},
    });
    assert.equal(declineRes.statusCode, 200, declineRes.body);

    const pendingOnlyRes = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me",
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(pendingOnlyRes.statusCode, 200, pendingOnlyRes.body);
    const pendingOnly = (pendingOnlyRes.json() as any).invitations;
    assert.ok(
      pendingOnly.every((invitation: any) => invitation.status === "PENDING"),
      "default invitation list must exclude accepted and declined rows",
    );
    assert.ok(!pendingOnly.some((invitation: any) => invitation.id === created.id));
    assert.ok(!pendingOnly.some((invitation: any) => invitation.id === declinedId));

    const allRes = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me?status=all",
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(allRes.statusCode, 200, allRes.body);
    const allInvitations = (allRes.json() as any).invitations;
    assert.equal(allInvitations.find((invitation: any) => invitation.id === created.id)?.status, "ACCEPTED");
    assert.equal(allInvitations.find((invitation: any) => invitation.id === declinedId)?.status, "DECLINED");

    // Scope resolves: accessible learners + effective permissions + the
    // engagement read the caregiver home needs.
    const learnersRes = await app.inject({
      method: "GET",
      url: "/api/access/learners",
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(learnersRes.statusCode, 200);
    assert.ok(
      (learnersRes.json() as any).learners.some((l: any) => l.learnerId === learner.id),
      "accepted caregiver must resolve the learner in scope",
    );

    const effRes = await app.inject({
      method: "GET",
      url: `/api/access/learner/${learner.id}/effective`,
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(effRes.statusCode, 200);
    const eff = effRes.json() as any;
    const cgGrant = eff.grants.find((g: any) => g.relationship === "caregiver");
    assert.ok(cgGrant, "effective permissions must include the caregiver grant");
    assert.equal(cgGrant.status, "ACCEPTED");
    assert.equal(cgGrant.learnerId, learner.id, "effective grant carries learnerId");
    assert.ok(cgGrant.permissions.length > 0, "grant must carry a permission set");

    const engRes = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/engagement`,
      headers: { authorization: `Bearer ${inviteeToken}` },
    });
    assert.equal(engRes.statusCode, 200, engRes.body);

    // Replay: the invitation is single-use.
    const replay = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${created.id}/accept`,
      headers: { authorization: `Bearer ${inviteeToken}` },
      payload: {},
    });
    assert.equal(replay.statusCode, 409, replay.body);
  },
);

test(
  "token-less accept requires a VERIFIED email (fail closed)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, parent, learner } = await setupFamily(db);
    const parentToken = await tokenFor({
      sub: parent.id,
      tenantId,
      role: "PARENT",
      email: parent.email,
    });

    const inviteeEmail = `${uniq("acc-unverified")}@test.local`;
    const createRes = await app.inject({
      method: "POST",
      url: `/api/access/learner/${learner.id}/invite/caregiver`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { email: inviteeEmail },
    });
    assert.equal(createRes.statusCode, 201, createRes.body);
    const created = createRes.json() as any;

    // Attacker self-registers the invited address WITHOUT verifying it.
    const { users } = await import("@aivo/db");
    const [squatter] = await db
      .insert(users)
      .values({
        tenantId,
        name: "Squatter",
        role: "CAREGIVER",
        email: inviteeEmail,
        emailVerified: false,
      } as any)
      .returning();
    const squatterToken = await tokenFor({
      sub: squatter.id,
      tenantId,
      role: "CAREGIVER",
      email: inviteeEmail,
    });

    const acceptRes = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${created.id}/accept`,
      headers: { authorization: `Bearer ${squatterToken}` },
      payload: {},
    });
    assert.equal(acceptRes.statusCode, 403, acceptRes.body);

    // The emailed raw token still proves inbox control and works.
    const tokenAccept = await app.inject({
      method: "POST",
      url: `/api/access/invitations/${created.id}/accept`,
      headers: { authorization: `Bearer ${squatterToken}` },
      payload: { token: created.token },
    });
    assert.equal(tokenAccept.statusCode, 201, tokenAccept.body);
  },
);

test(
  "policy resolver bridges accepted legacy learner_caregivers links into scope",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { learnerCaregivers } = await import("@aivo/db");
    const { resolveEffectivePermissions, listAccessibleLearners } = await import(
      "../src/lib/policy.js"
    );
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "acc-legacy-cg");

    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId: learner.id,
      caregiverEmail: caregiver.email,
      caregiverUserId: caregiver.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);

    const accessible = await listAccessibleLearners(db, {
      sub: caregiver.id,
      tenantId,
      role: "CAREGIVER",
    });
    assert.ok(
      accessible.some((l) => l.learnerId === learner.id && l.relationship === "caregiver"),
      "legacy caregiver link must appear in accessible learners",
    );

    const eff = await resolveEffectivePermissions(
      db,
      { sub: caregiver.id, tenantId },
      learner.id,
    );
    const grant = eff.grants.find((g) => g.relationship === "caregiver");
    assert.ok(grant, "legacy caregiver link must synthesize an effective grant");
    assert.equal(grant!.status, "ACCEPTED");
    assert.equal(grant!.grantedBy, parent.id);
    assert.ok(
      grant!.permissions.includes("caregiver.progress.view"),
      "synthesized grant carries the catalogue-default caregiver permissions",
    );
  },
);

test(
  "effective permissions: a time-expired ACCEPTED grant is an EXPIRED tombstone (not an ACCEPTED grant) and suppresses its legacy fallback — C01 fix round 5, F2",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learnerAccessGrants, accessGrantPermissions, learnerCaregivers } = await import("@aivo/db");
    const { resolveEffectivePermissions } = await import("../src/lib/policy.js");
    const { authorizeLearnerRead, LEARNER_DETAIL_READ } = await import("../src/lib/learner-read-access.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);

    // (a) A co-parent whose ACCEPTED `guardian` grant lapsed 60s ago, still
    //     carrying a permission key: the per-learner read denies it as
    //     expired, and the effective wire must agree — no ACCEPTED guardian.
    const coParent = await mkUser("PARENT", "acc-coparent-expired");
    const [guardian] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: learner.id,
        grantedBy: parent.id,
        userId: coParent.id,
        relationship: "guardian",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
        expiresAt: new Date(Date.now() - 60_000),
      } as any)
      .returning();
    await db
      .insert(accessGrantPermissions)
      .values({ grantId: guardian.id, permissionKey: "caregiver.dashboard.view", grantedBy: parent.id } as any);
    const coClaims = { sub: coParent.id, tenantId, role: "PARENT" };
    assert.deepEqual(await authorizeLearnerRead(db, coClaims, learner.id, LEARNER_DETAIL_READ), {
      allow: false,
      reason: "policy.denied_status_expired",
    });
    const eff = await resolveEffectivePermissions(db, coClaims, learner.id);
    assert.deepEqual(eff.grants, [], `an expired guardian grant must not be reported: ${JSON.stringify(eff.grants)}`);
    // The mounted wire the web co-parent path (resolveParentLearnerAccess) reads.
    const coToken = await tokenFor({ sub: coParent.id, tenantId, role: "PARENT", email: coParent.email });
    const wire = await app.inject({
      method: "GET",
      url: `/api/access/learner/${learner.id}/effective`,
      headers: { authorization: `Bearer ${coToken}` },
    });
    assert.equal(wire.statusCode, 200, wire.body);
    assert.deepEqual(wire.json().grants, []);
    // A future expiry (or none) is still live — the same row evaluated "before" it lapsed.
    const before = await resolveEffectivePermissions(db, coClaims, learner.id, new Date(Date.now() - 120_000));
    assert.equal(before.grants.length, 1);
    assert.equal(before.grants[0].status, "ACCEPTED");
    assert.deepEqual(before.grants[0].permissions, ["caregiver.dashboard.view"]);

    // (b) A caregiver whose ACCEPTED canonical grant lapsed while an ACCEPTED
    //     legacy learner_caregivers link remains: the lapsed canonical row
    //     tombstones the relationship, so the legacy bridge must NOT
    //     resurrect catalogue-default scope.
    const caregiver = await mkUser("CAREGIVER", "acc-cg-expired");
    const [cgGrant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: learner.id,
        grantedBy: parent.id,
        userId: caregiver.id,
        relationship: "caregiver",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
        expiresAt: new Date(Date.now() - 60_000),
      } as any)
      .returning();
    await db
      .insert(accessGrantPermissions)
      .values({ grantId: cgGrant.id, permissionKey: "caregiver.progress.view", grantedBy: parent.id } as any);
    await db.insert(learnerCaregivers).values({
      tenantId,
      learnerId: learner.id,
      caregiverEmail: caregiver.email,
      caregiverUserId: caregiver.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any);
    const cgEff = await resolveEffectivePermissions(db, { sub: caregiver.id, tenantId }, learner.id);
    assert.deepEqual(
      cgEff.grants.filter((g) => g.relationship === "caregiver"),
      [],
      `a lapsed canonical caregiver grant must tombstone the legacy link: ${JSON.stringify(cgEff.grants)}`,
    );
  },
);

/**
 * Deploy — Staging #1266: both listings returned every invitation ever
 * created, in every status, with no limit. The staging fixture learner's list
 * was 674 rows and about 560 KB per read, and the accept page read the
 * recipient's whole history before it enabled Accept.
 */
test(
  "invitation listings: open invitations first, then the newest ended ones, up to the limit",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { accessInvitations } = await import("@aivo/db");
    const { INVITATION_LIST_LIMIT } = await import("../src/routes/access-grants.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const recipient = await mkUser("CAREGIVER", "acc-history");
    const someoneElse = await mkUser("CAREGIVER", "acc-history-other");

    const at = (minutesAgo: number) => new Date(Date.UTC(2026, 10, 1, 12, 0, 0) - minutesAgo * 60_000);
    const row = (over: Record<string, unknown>) => ({
      tenantId,
      learnerId: learner.id,
      relationship: "caregiver",
      invitationSource: "parent_invite",
      invitedBy: parent.id,
      recipientEmail: recipient.email,
      ...over,
    });
    const ended = INVITATION_LIST_LIMIT + 20;
    // The one open invitation is the OLDEST row: recency alone would drop it.
    const [open] = await db
      .insert(accessInvitations)
      .values(row({ status: "PENDING", createdAt: at(ended + 10) }) as any)
      .returning();
    await db.insert(accessInvitations).values(
      Array.from({ length: ended }, (_, i) =>
        row({ status: i % 2 === 0 ? "CANCELLED" : "ACCEPTED", createdAt: at(ended - i) }),
      ) as any,
    );
    // Addressed to the same email but pre-bound to another account: never the
    // recipient's to see, and never allowed to use up the recipient's limit.
    await db.insert(accessInvitations).values(
      Array.from({ length: INVITATION_LIST_LIMIT }, (_, i) =>
        row({ status: "CANCELLED", recipientUserId: someoneElse.id, createdAt: at(-1 - i) }),
      ) as any,
    );

    const expectBounded = (rows: any[], label: string) => {
      assert.equal(rows.length, INVITATION_LIST_LIMIT, `${label}: capped at the limit`);
      assert.equal(rows[0].id, open.id, `${label}: the open invitation comes first, however old`);
      const endedRows = rows.slice(1);
      assert.ok(endedRows.every((r) => r.status !== "PENDING"), `${label}: one open invitation only`);
      const created = endedRows.map((r) => Date.parse(r.createdAt));
      assert.deepEqual(created, [...created].sort((a, b) => b - a), `${label}: ended rows are newest first`);
    };

    const parentToken = await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email });
    const forLearner = await app.inject({
      method: "GET",
      url: `/api/access/learner/${learner.id}/invitations`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    assert.equal(forLearner.statusCode, 200, forLearner.body);
    // The learner's own list includes the rows bound to the other account, and
    // those are the newest: the open invitation still leads.
    expectBounded((forLearner.json() as any).invitations, "learner list");

    const recipientToken = await tokenFor({ sub: recipient.id, tenantId, role: "CAREGIVER", email: recipient.email });
    const mineAll = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me?status=all",
      headers: { authorization: `Bearer ${recipientToken}` },
    });
    assert.equal(mineAll.statusCode, 200, mineAll.body);
    const mine = (mineAll.json() as any).invitations as any[];
    expectBounded(mine, "recipient list");
    // The recipient's newest ended row is the newest of THEIR rows: the rows
    // bound to the other account were filtered in the query, not after it.
    assert.equal(Date.parse(mine[1].createdAt), at(1).getTime());

    const minePending = await app.inject({
      method: "GET",
      url: "/api/access/invitations/me",
      headers: { authorization: `Bearer ${recipientToken}` },
    });
    assert.deepEqual(
      ((minePending.json() as any).invitations as any[]).map((r) => r.id),
      [open.id],
      "the default list is still the open invitations only",
    );
  },
);

/**
 * PR 538 review: the bounded listings must not hide the ONE invitation a
 * caller names. The staging fixture controller binds an active grant to the
 * invitation that produced it, and the adult workspace opens the invitation a
 * link names; both found it by searching the listing, and an older ended row
 * falls outside the newest-first window. Each listing takes an exact filter,
 * applied before the limit and inside the same scope.
 */
test(
  "invitation listings: ?grantId=, ?id= and ?learnerId= reach beyond the limit, inside the caller's scope",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { accessInvitations, learnerAccessGrants } = await import("@aivo/db");
    const { INVITATION_LIST_LIMIT } = await import("../src/routes/access-grants.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const recipient = await mkUser("CAREGIVER", "acc-exact");
    const stranger = await mkUser("CAREGIVER", "acc-exact-stranger");

    const at = (minutesAgo: number) => new Date(Date.UTC(2026, 10, 1, 12, 0, 0) - minutesAgo * 60_000);
    const row = (over: Record<string, unknown>) => ({
      tenantId,
      learnerId: learner.id,
      relationship: "caregiver",
      invitationSource: "parent_invite",
      invitedBy: parent.id,
      recipientEmail: recipient.email,
      ...over,
    });
    const [grant] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: learner.id,
        grantedBy: parent.id,
        userId: recipient.id,
        relationship: "caregiver",
        invitationSource: "parent_invite",
        status: "ACCEPTED",
      } as any)
      .returning();
    // The invitation that produced the still-active grant is the OLDEST row.
    const newer = INVITATION_LIST_LIMIT + 20;
    const [target] = await db
      .insert(accessInvitations)
      .values(row({ status: "ACCEPTED", grantId: grant.id, createdAt: at(newer + 10) }) as any)
      .returning();
    await db
      .insert(accessInvitations)
      .values(Array.from({ length: newer }, (_, i) => row({ status: "CANCELLED", createdAt: at(newer - i) })) as any);

    const parentToken = await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email });
    const asParent = (url: string) => app.inject({ method: "GET", url, headers: { authorization: `Bearer ${parentToken}` } });
    const listed = await asParent(`/api/access/learner/${learner.id}/invitations`);
    assert.equal(listed.statusCode, 200, listed.body);
    assert.ok(
      !((listed.json() as any).invitations as any[]).some((r) => r.id === target.id),
      "precondition: the producing invitation is outside the bounded window",
    );
    const byGrant = await asParent(`/api/access/learner/${learner.id}/invitations?grantId=${grant.id}`);
    assert.equal(byGrant.statusCode, 200, byGrant.body);
    assert.deepEqual(
      ((byGrant.json() as any).invitations as any[]).map((r) => [r.id, r.grantId, r.status]),
      [[target.id, grant.id, "ACCEPTED"]],
      "?grantId= returns exactly the invitation that produced the grant",
    );
    // Learner-scoped: the same grant id read through another learner of the
    // same parent finds nothing.
    const { learners } = await import("@aivo/db");
    const otherUser = await mkUser("LEARNER", "acc-exact-sibling");
    const [sibling] = await db
      .insert(learners)
      .values({ tenantId, userId: otherUser.id, parentId: parent.id, name: "Sibling" } as any)
      .returning();
    const crossLearner = await asParent(`/api/access/learner/${sibling.id}/invitations?grantId=${grant.id}`);
    assert.equal(crossLearner.statusCode, 200, crossLearner.body);
    assert.deepEqual((crossLearner.json() as any).invitations, [], "the filter never leaves the learner named in the path");
    const malformedGrant = await asParent(`/api/access/learner/${learner.id}/invitations?grantId=not-a-uuid`);
    assert.equal(malformedGrant.statusCode, 200, malformedGrant.body);
    assert.deepEqual((malformedGrant.json() as any).invitations, [], "a value that is not a grant id matches nothing");

    const recipientToken = await tokenFor({ sub: recipient.id, tenantId, role: "CAREGIVER", email: recipient.email });
    const asRecipient = (url: string) => app.inject({ method: "GET", url, headers: { authorization: `Bearer ${recipientToken}` } });
    const mineAll = await asRecipient("/api/access/invitations/me?status=all");
    assert.ok(
      !((mineAll.json() as any).invitations as any[]).some((r) => r.id === target.id),
      "precondition: the recipient's bounded history does not reach the invitation either",
    );
    const mineById = await asRecipient(`/api/access/invitations/me?status=all&id=${target.id}`);
    assert.equal(mineById.statusCode, 200, mineById.body);
    assert.deepEqual(
      ((mineById.json() as any).invitations as any[]).map((r) => r.id),
      [target.id],
      "?id= returns the named invitation however long the history is",
    );
    // Without status=all only open invitations are listed; the filter narrows, never widens.
    const openById = await asRecipient(`/api/access/invitations/me?id=${target.id}`);
    assert.deepEqual((openById.json() as any).invitations, [], "?id= keeps the default open-only scope");
    // Recipient-scoped: someone else naming the id learns nothing.
    const strangerToken = await tokenFor({ sub: stranger.id, tenantId, role: "CAREGIVER", email: stranger.email });
    const theirs = await app.inject({
      method: "GET",
      url: `/api/access/invitations/me?status=all&id=${target.id}`,
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    assert.equal(theirs.statusCode, 200, theirs.body);
    assert.deepEqual((theirs.json() as any).invitations, [], "another account cannot read the invitation by id");
    const malformedId = await asRecipient("/api/access/invitations/me?status=all&id=not-a-uuid");
    assert.equal(malformedId.statusCode, 200, malformedId.body);
    assert.deepEqual((malformedId.json() as any).invitations, [], "a value that is not an invitation id matches nothing");

    // ?learnerId= (a legacy link's canonical twin shares only recipient and
    // learner): the recipient's older invitation on the sibling learner is
    // crowded out of the bounded history by the newer rows on the first one.
    const [twin] = await db
      .insert(accessInvitations)
      .values(row({ learnerId: sibling.id, status: "ACCEPTED", createdAt: at(newer + 20) }) as any)
      .returning();
    const mineAllAgain = await asRecipient("/api/access/invitations/me?status=all");
    assert.ok(
      !((mineAllAgain.json() as any).invitations as any[]).some((r) => r.id === twin.id),
      "precondition: the sibling learner's invitation is outside the recipient's bounded history",
    );
    const mineByLearner = await asRecipient(`/api/access/invitations/me?status=all&learnerId=${sibling.id}`);
    assert.equal(mineByLearner.statusCode, 200, mineByLearner.body);
    assert.deepEqual(
      ((mineByLearner.json() as any).invitations as any[]).map((r) => [r.id, r.learnerId]),
      [[twin.id, sibling.id]],
      "?learnerId= narrows to that learner before the limit",
    );
    const openByLearner = await asRecipient(`/api/access/invitations/me?learnerId=${sibling.id}`);
    assert.deepEqual((openByLearner.json() as any).invitations, [], "?learnerId= keeps the default open-only scope");
    const theirsByLearner = await app.inject({
      method: "GET",
      url: `/api/access/invitations/me?status=all&learnerId=${sibling.id}`,
      headers: { authorization: `Bearer ${strangerToken}` },
    });
    assert.deepEqual((theirsByLearner.json() as any).invitations, [], "another account sees none of the recipient's invitations");
    const malformedLearner = await asRecipient("/api/access/invitations/me?status=all&learnerId=not-a-uuid");
    assert.equal(malformedLearner.statusCode, 200, malformedLearner.body);
    assert.deepEqual((malformedLearner.json() as any).invitations, [], "a value that is not a learner id matches nothing");
  },
);
