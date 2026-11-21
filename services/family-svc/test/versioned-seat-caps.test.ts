/**
 * Care-team seat caps follow the offer a family BOUGHT.
 *
 *   - under the November 2026 family offer: two parents on every plan (the
 *     primary parent is one), one caregiver on Pro, three caregivers plus one
 *     therapist and one optional teacher on Premium, and no family-invited
 *     professional on Pro;
 *   - a family that bought the baseline offer keeps the seats it bought after
 *     the offer on sale changes;
 *   - a Free learner follows the offer on sale;
 *   - one invitee holds ONE seat. A co-parent invitation writes a row in two
 *     tables; both used to count, so the invitee could never be accepted under
 *     a two-parent cap;
 *   - a lapsed pending invitation stops reserving a seat;
 *   - school-assigned access never consumes a family seat.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  CONSUMER_OFFER_VERSION_ENV,
  FAMILY_OFFER_2026_11_VERSION as NEW,
} from "@aivo/billing-entitlements";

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
  const { registerGuardianAndPinHelpRoutes } = await import("../src/routes/guardian-and-pin-help.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
  await registerGuardianAndPinHelpRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

const savedOffer = process.env[CONSUMER_OFFER_VERSION_ENV];
afterEach(() => {
  if (savedOffer === undefined) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = savedOffer;
});
after(async () => {
  if (_realTeardown) await _realTeardown();
  _shared = null;
  _realTeardown = null;
});

/** Put an offer on sale for the duration of one test. */
function sell(version: string | null) {
  if (version == null) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = version;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function setupLearner(
  db: any,
  opts: { planId?: "free" | "pro" | "premium"; planVersion?: string } = {},
) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const [t] = await db.insert(tenants).values({ name: uniq("vseat"), type: "B2C_FAMILY" } as any).returning();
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
  const planId = opts.planId ?? "free";
  if (planId !== "free") {
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId,
      planVersion: opts.planVersion ?? BASE,
      status: "active",
      sponsorshipType: "consumer",
    } as any);
  }
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenantId: t.id as string, parentId: parent.id as string, learnerId: learner.id as string, token };
}

function invite(app: any, token: string, learnerId: string, role: string, email: string) {
  const plural =
    role === "caregiver" ? "caregivers" : role === "teacher" ? "teachers" : role === "therapist" ? "therapists" : "parents";
  return app.inject({
    method: "POST",
    url: `/api/learners/${learnerId}/team/${plural}/invite`,
    headers: { authorization: `Bearer ${token}` },
    payload: { email },
  });
}

async function entitlements(app: any, token: string, learnerId: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/learners/${learnerId}/team/entitlements`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}

const mail = (p: string) => `${uniq(p)}@test.local`.toLowerCase();

// ── the family offer's caps ─────────────────────────────────────────────────

test("new Free family: a second parent can be invited, no one else", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "free" });

  const e = await entitlements(app, token, learnerId);
  assert.equal(e.offerVersion, NEW);
  assert.equal(e.roles.parent.limit, 2);
  assert.equal(e.roles.parent.availableCount, 1);
  assert.equal(e.roles.parent.offerVersionBasis, "acquisition");

  assert.equal((await invite(app, token, learnerId, "parent", mail("p2"))).statusCode, 201);
  const third = await invite(app, token, learnerId, "parent", mail("p3"));
  assert.equal(third.statusCode, 409, third.body);
  assert.equal(third.json().code, "LEARNER_RELATIONSHIP_LIMIT_REACHED");
  assert.equal(third.json().recommendedPlanId, null, "no consumer plan admits a third parent");

  const caregiver = await invite(app, token, learnerId, "caregiver", mail("cg"));
  assert.notEqual(caregiver.statusCode, 201);
  assert.equal(caregiver.json().code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
  assert.equal(caregiver.json().recommendedPlanId, "pro");
  for (const role of ["therapist", "teacher"]) {
    const r = await invite(app, token, learnerId, role, mail(role));
    assert.equal(r.json().code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
    assert.equal(r.json().recommendedPlanId, "premium", `${role} is a Premium seat under the family offer`);
  }
});

test("new Pro family: two parents and one caregiver; no family-invited teacher or therapist", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "pro", planVersion: NEW });

  assert.equal((await invite(app, token, learnerId, "parent", mail("p2"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "parent", mail("p3"))).statusCode, 409);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("c1"))).statusCode, 201);
  const c2 = await invite(app, token, learnerId, "caregiver", mail("c2"));
  assert.equal(c2.statusCode, 409);
  assert.equal(c2.json().recommendedPlanId, "premium");
  for (const role of ["therapist", "teacher"]) {
    const r = await invite(app, token, learnerId, role, mail(role));
    assert.notEqual(r.statusCode, 201, `${role} must not be invitable on new Pro`);
    assert.equal(r.json().code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
    assert.equal(r.json().limit, 0);
    assert.equal(r.json().recommendedPlanId, "premium");
  }
});

test("new Premium family: two parents, three caregivers, one therapist, one optional teacher", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "premium", planVersion: NEW });

  assert.equal((await invite(app, token, learnerId, "parent", mail("p2"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "parent", mail("p3"))).statusCode, 409);
  for (let i = 1; i <= 3; i += 1) {
    assert.equal((await invite(app, token, learnerId, "caregiver", mail(`c${i}`))).statusCode, 201);
  }
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("c4"))).statusCode, 409);
  assert.equal((await invite(app, token, learnerId, "therapist", mail("t1"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "therapist", mail("t2"))).statusCode, 409);

  // The teacher is optional: every other seat is usable without one.
  const before = await entitlements(app, token, learnerId);
  assert.equal(before.roles.teacher.limit, 1);
  assert.equal(before.roles.teacher.availableCount, 1);
  assert.equal(before.roles.caregiver.availableCount, 0);
  assert.equal((await invite(app, token, learnerId, "teacher", mail("teach1"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "teacher", mail("teach2"))).statusCode, 409);
});

// ── purchased rights survive the offer change ───────────────────────────────

test("a grandfathered Pro family keeps its teacher and therapist seats and its one-parent cap", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "pro", planVersion: BASE });

  const e = await entitlements(app, token, learnerId);
  assert.equal(e.offerVersion, BASE);
  assert.deepEqual(
    [e.roles.parent.limit, e.roles.caregiver.limit, e.roles.therapist.limit, e.roles.teacher.limit],
    [1, 1, 1, 1],
  );
  assert.equal((await invite(app, token, learnerId, "teacher", mail("teach"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "therapist", mail("ther"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("cg"))).statusCode, 201);
  const p2 = await invite(app, token, learnerId, "parent", mail("p2"));
  assert.equal(p2.statusCode, 409);
  // Pointed at the next tier up, never told to "upgrade to Pro" again.
  assert.equal(p2.json().recommendedPlanId, "premium");
});

test("a grandfathered Premium family keeps two of each professional role", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "premium", planVersion: BASE });
  for (const role of ["therapist", "teacher", "caregiver"]) {
    assert.equal((await invite(app, token, learnerId, role, mail(`${role}1`))).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, role, mail(`${role}2`))).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, role, mail(`${role}3`))).statusCode, 409);
  }
});

test("an unregistered stamp is read as baseline, never as the offer on sale", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "pro", planVersion: "2026-06-25.1" });
  const e = await entitlements(app, token, learnerId);
  assert.equal(e.offerVersion, BASE);
  assert.equal(e.roles.teacher.offerVersionBasis, "baseline_default");
  assert.equal(e.roles.teacher.limit, 1);
  assert.equal(e.roles.parent.limit, 1);
});

test("siblings on different offers resolve independently", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const older = await setupLearner(db, { planId: "pro", planVersion: BASE });
  const younger = await setupLearner(db, { planId: "pro", planVersion: NEW });
  const a = await entitlements(app, older.token, older.learnerId);
  const b = await entitlements(app, younger.token, younger.learnerId);
  assert.deepEqual([a.offerVersion, a.roles.parent.limit, a.roles.teacher.limit], [BASE, 1, 1]);
  assert.deepEqual([b.offerVersion, b.roles.parent.limit, b.roles.teacher.limit], [NEW, 2, 0]);
});

test("before the offer is activated every family behaves exactly as before", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(null);
  const free = await setupLearner(db, { planId: "free" });
  const denied = await invite(app, free.token, free.learnerId, "parent", mail("p2"));
  assert.equal(denied.statusCode, 409);
  assert.equal(denied.json().recommendedPlanId, "premium");
});

test("rolling the offer on sale back keeps a family-offer purchase's seats", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "premium", planVersion: NEW });
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("c1"))).statusCode, 201);
  sell(null); // rollback: new sales return to the baseline offer
  const e = await entitlements(app, token, learnerId);
  assert.equal(e.offerVersion, NEW);
  assert.equal(e.roles.caregiver.limit, 3);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("c2"))).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("c3"))).statusCode, 201);
});

// ── one person, one seat ────────────────────────────────────────────────────

test("competing invitations for the last parent seat reserve exactly one", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "free" });
  const [r1, r2] = await Promise.all([
    invite(app, token, learnerId, "parent", mail("race1")),
    invite(app, token, learnerId, "parent", mail("race2")),
  ]);
  assert.deepEqual([r1.statusCode, r2.statusCode].sort(), [201, 409]);
  const e = await entitlements(app, token, learnerId);
  assert.equal(e.roles.parent.pendingReservedCount, 1);
  assert.equal(e.roles.parent.availableCount, 0);
});

test("a co-parent invitation reserves ONE seat and the invitee can accept it", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerParents, accessInvitations, learnerAccessGrants, users } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const fam = await setupLearner(db, { planId: "free" });
  const email = mail("second-parent");

  const created = await app.inject({
    method: "POST",
    url: "/api/family/invite-guardian",
    headers: { authorization: `Bearer ${fam.token}` },
    payload: { email, role: "co-parent" },
  });
  assert.equal(created.statusCode, 201, created.body);

  // The invitation is written twice (a parent seat row and an access
  // invitation). It is one person and must hold one seat.
  const seatRows = await db
    .select()
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, fam.learnerId), eq(learnerParents.parentEmail, email)));
  const inviteRows = await db
    .select()
    .from(accessInvitations)
    .where(and(eq(accessInvitations.learnerId, fam.learnerId), eq(accessInvitations.recipientEmail, email)));
  assert.equal(seatRows.length, 1);
  assert.equal(inviteRows.length, 1);
  const pending = await entitlements(app, fam.token, fam.learnerId);
  assert.equal(pending.roles.parent.activeCount, 1);
  assert.equal(pending.roles.parent.pendingReservedCount, 1, "one invitee, one reservation");
  assert.equal(pending.roles.parent.availableCount, 0);

  // The invitee signs up with the invited address and accepts.
  const [invitee] = await db
    .insert(users)
    .values({ tenantId: fam.tenantId, name: "Second Parent", role: "PARENT", email, emailVerified: true } as any)
    .returning();
  const inviteeToken = await tokenFor({ sub: invitee.id, tenantId: fam.tenantId, role: "PARENT", email });
  const accepted = await app.inject({
    method: "POST",
    url: "/api/family/collaboration/accept-invite",
    headers: { authorization: `Bearer ${inviteeToken}` },
    payload: {},
  });
  assert.equal(accepted.statusCode, 200, accepted.body);

  const [seat] = await db
    .select()
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, fam.learnerId), eq(learnerParents.parentEmail, email)));
  assert.equal(seat.status, "ACCEPTED");
  assert.equal(seat.userId, invitee.id);
  // The access invitation is consumed and its grant exists: before the fix
  // the seat check refused this half and the refusal was skipped silently.
  const [inv] = await db.select().from(accessInvitations).where(eq(accessInvitations.id, inviteRows[0].id));
  assert.equal(inv.status, "ACCEPTED");
  const grants = await db
    .select()
    .from(learnerAccessGrants)
    .where(and(eq(learnerAccessGrants.learnerId, fam.learnerId), eq(learnerAccessGrants.userId, invitee.id)));
  assert.equal(grants.length, 1);

  const after = await entitlements(app, fam.token, fam.learnerId);
  assert.equal(after.roles.parent.activeCount, 2, "primary parent + the second parent");
  assert.equal(after.roles.parent.pendingReservedCount, 0);
  assert.equal(after.roles.parent.availableCount, 0);
  assert.equal((await invite(app, fam.token, fam.learnerId, "parent", mail("p3"))).statusCode, 409);
});

test("a lapsed pending invitation stops reserving the seat", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerCaregivers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { learnerId, token } = await setupLearner(db, { planId: "pro", planVersion: NEW });
  const email = mail("lapsed");
  assert.equal((await invite(app, token, learnerId, "caregiver", email)).statusCode, 201);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("blocked"))).statusCode, 409);

  await db
    .update(learnerCaregivers)
    .set({ expiresAt: new Date(Date.now() - 60_000) } as any)
    .where(and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.caregiverEmail, email)));
  const e = await entitlements(app, token, learnerId);
  assert.equal(e.roles.caregiver.pendingReservedCount, 0);
  assert.equal(e.roles.caregiver.availableCount, 1);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("now-fits"))).statusCode, 201);
});

test("revoking a member frees the seat for a replacement", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerCaregivers } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { learnerId, token } = await setupLearner(db, { planId: "pro", planVersion: NEW });
  const email = mail("to-revoke");
  assert.equal((await invite(app, token, learnerId, "caregiver", email)).statusCode, 201);
  const [row] = await db
    .select()
    .from(learnerCaregivers)
    .where(and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.caregiverEmail, email)));
  const removed = await app.inject({
    method: "DELETE",
    url: `/api/learners/${learnerId}/team/members/${row.id}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.ok(removed.statusCode < 300, removed.body);
  assert.equal((await invite(app, token, learnerId, "caregiver", mail("replacement"))).statusCode, 201);
});

test("a school-assigned teacher never consumes a family seat", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerTeachers, users } = await import("@aivo/db");
  const { learnerId, tenantId, parentId, token } = await setupLearner(db, { planId: "premium", planVersion: NEW });
  const [teacher] = await db
    .insert(users)
    .values({ tenantId, name: "School Teacher", role: "TEACHER", email: mail("school-teacher"), emailVerified: true } as any)
    .returning();
  await db.insert(learnerTeachers).values({
    tenantId,
    learnerId,
    teacherUserId: teacher.id,
    teacherEmail: teacher.email,
    invitedBy: parentId,
    status: "ACCEPTED",
    source: "district",
    countsTowardPlan: false,
  } as any);
  const e = await entitlements(app, token, learnerId);
  assert.equal(e.roles.teacher.activeCount, 0);
  assert.equal(e.roles.teacher.availableCount, 1);
  // The family's one optional teacher seat is still free.
  assert.equal((await invite(app, token, learnerId, "teacher", mail("family-teacher"))).statusCode, 201);
});

test("the downgrade preview reads the target plan from the offer on sale", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerId, token } = await setupLearner(db, { planId: "premium", planVersion: BASE });
  const res = await app.inject({
    method: "GET",
    url: `/api/learners/${learnerId}/team/downgrade-impact?targetPlan=pro`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.targetOfferVersion, NEW);
  assert.equal(body.impact.parent.limit, 2);
  assert.equal(body.impact.caregiver.limit, 1);
  assert.equal(body.impact.teacher.limit, 0);
  assert.equal(body.impact.therapist.limit, 0);
});
