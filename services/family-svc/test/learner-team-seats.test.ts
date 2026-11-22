/**
 * Plan-based per-learner care-team seat limits — route-level + concurrency
 * tests for the canonical /api/learners/:learnerId/team/* surface.
 *
 * Covers the spec §24 matrix: Free / Pro / Premium / Enterprise limits, the
 * primary parent occupying the first seat, pending-reserves / cancel-releases /
 * suspend-retains, per-learner independence, source distinction (district does
 * not consume a consumer seat), transactional concurrency (no over-allocation),
 * the Enterprise fail-safe, and core security invariants.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via provisionTestDatabase.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

// Bootstrap ONCE per file (one DB pool) and reuse the app/db across all tests.
// Provisioning a fresh pool per test exhausts Postgres connections when the
// whole suite runs in a single `tsx --test` process; each test already isolates
// its data with unique tenants/learners, so sharing the app is safe.
let _shared: { app: any; db: any; teardown: () => Promise<void> } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  // Per-test teardown is a no-op; the real teardown runs once in `after`.
  _shared = { app, db, teardown: async () => {} };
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

/** Create a tenant + primary parent + learner on the given plan. */
async function setupLearner(
  db: any,
  opts: {
    planId?: "free" | "pro" | "premium" | "enterprise";
    enterpriseContractId?: string | null;
    status?: string;
  } = {},
) {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("fam"), type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Primary Parent",
      role: "PARENT",
      email: `${uniq("parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Kid",
      role: "LEARNER",
      email: `${uniq("kid")}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();

  const planId = opts.planId ?? "free";
  if (planId !== "free") {
    await db
      .insert(learnerPlanAssignments)
      .values({
        learnerId: learner.id,
        tenantId: t.id,
        accountOwnerId: parent.id,
        planId,
        planVersion: PLAN_CATALOG_VERSION,
        status: opts.status ?? "active",
        sponsorshipType: planId === "enterprise" ? "enterprise" : "consumer",
        enterpriseContractId: opts.enterpriseContractId ?? null,
      } as any)
      .returning();
  }

  const token = await tokenFor({
    sub: parent.id,
    tenantId: t.id,
    role: "PARENT",
    email: parent.email,
  });
  return { tenantId: t.id, parentId: parent.id, learnerId: learner.id, token };
}

function invite(app: any, token: string, learnerId: string, role: string, email: string, body: Record<string, unknown> = {}) {
  const plural = role === "caregiver" ? "caregivers" : role === "teacher" ? "teachers" : role === "therapist" ? "therapists" : "parents";
  return app.inject({
    method: "POST",
    url: `/api/learners/${learnerId}/team/${plural}/invite`,
    headers: { authorization: `Bearer ${token}` },
    payload: { email, ...body },
  });
}

// ── Free ─────────────────────────────────────────────────────────────────────

test("Free: 2 parents included (3rd denied); caregiver → Pro; teacher/therapist → Premium", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "free" });
    const cg = await invite(app, token, learnerId, "caregiver", `${uniq("caregiver")}@x.local`);
    assert.equal(cg.statusCode, 409, "caregiver should be denied on Free");
    assert.equal(cg.json().code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
    assert.equal(cg.json().recommendedPlanId, "pro");

    for (const role of ["teacher", "therapist"]) {
      const res = await invite(app, token, learnerId, role, `${uniq(role)}@x.local`);
      assert.equal(res.statusCode, 409, `${role} should be denied on Free`);
      const b = res.json();
      assert.equal(b.code, "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED");
      assert.equal(b.recommendedPlanId, "premium", `${role} recommends Premium`);
    }
    // Primary parent occupies seat 1; 1 co-parent is included on Free (seat 2); a 3rd parent is denied.
    const coParent = await invite(app, token, learnerId, "parent", `${uniq("coparent")}@x.local`);
    assert.equal(coParent.statusCode, 201);
    const thirdParent = await invite(app, token, learnerId, "parent", `${uniq("coparent2")}@x.local`);
    assert.equal(thirdParent.statusCode, 409);
    assert.equal(thirdParent.json().recommendedPlanId, null);
  } finally {
    await teardown();
  }
});

// ── Pro ──────────────────────────────────────────────────────────────────────

test("Pro: 2 parents + 1 caregiver allowed; 2nd caregiver and teacher/therapist denied → Premium", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });
    const firstCg = await invite(app, token, learnerId, "caregiver", `${uniq("cg1")}@x.local`);
    assert.equal(firstCg.statusCode, 201, "first caregiver allowed");
    const secondCg = await invite(app, token, learnerId, "caregiver", `${uniq("cg2")}@x.local`);
    assert.equal(secondCg.statusCode, 409, "second caregiver denied");
    assert.equal(secondCg.json().recommendedPlanId, "premium");

    for (const role of ["teacher", "therapist"]) {
      const denied = await invite(app, token, learnerId, role, `${uniq(role + "1")}@x.local`);
      assert.equal(denied.statusCode, 409, `${role} denied on Pro`);
      assert.equal(denied.json().recommendedPlanId, "premium");
    }
    // 1 co-parent allowed (seat 2); 3rd parent denied.
    assert.equal((await invite(app, token, learnerId, "parent", `${uniq("coparent")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "parent", `${uniq("coparent2")}@x.local`)).statusCode, 409);
  } finally {
    await teardown();
  }
});

// ── Premium ──────────────────────────────────────────────────────────────────

test("Premium: 3 caregivers, 1 therapist, 1 teacher, and 1 co-parent allowed; next of each denied", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "premium" });
    assert.equal((await invite(app, token, learnerId, "caregiver", `${uniq("c1")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "caregiver", `${uniq("c2")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "caregiver", `${uniq("c3")}@x.local`)).statusCode, 201);
    const fourth = await invite(app, token, learnerId, "caregiver", `${uniq("c4")}@x.local`);
    assert.equal(fourth.statusCode, 409);
    assert.equal(fourth.json().recommendedPlanId, null); // no consumer plan above Premium

    assert.equal((await invite(app, token, learnerId, "therapist", `${uniq("th1")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "therapist", `${uniq("th2")}@x.local`)).statusCode, 409);
    assert.equal((await invite(app, token, learnerId, "teacher", `${uniq("t1")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "teacher", `${uniq("t2")}@x.local`)).statusCode, 409);

    // Primary occupies parent seat 1; one co-parent allowed (seat 2); a second denied.
    assert.equal((await invite(app, token, learnerId, "parent", `${uniq("cop1")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, token, learnerId, "parent", `${uniq("cop2")}@x.local`)).statusCode, 409);
  } finally {
    await teardown();
  }
});

// ── pending / cancel / suspend / reactivate ──────────────────────────────────

test("Pending reserves the seat; cancel releases it; suspend retains it", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });
    const first = await invite(app, token, learnerId, "caregiver", `${uniq("p1")}@x.local`);
    assert.equal(first.statusCode, 201);
    const firstId = first.json().id;

    // Seat reserved by the PENDING invite → a second is denied.
    const second = await invite(app, token, learnerId, "caregiver", `${uniq("p2")}@x.local`);
    assert.equal(second.statusCode, 409);

    // Cancel releases the seat.
    const cancel = await app.inject({
      method: "POST",
      url: `/api/learners/${learnerId}/team/invitations/${firstId}/cancel`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(cancel.statusCode, 200);
    const third = await invite(app, token, learnerId, "caregiver", `${uniq("p3")}@x.local`);
    assert.equal(third.statusCode, 201, "seat freed after cancel");
    const thirdId = third.json().id;

    // Suspend RETAINS the seat → another caregiver is still denied.
    const suspend = await app.inject({
      method: "POST",
      url: `/api/learners/${learnerId}/team/members/${thirdId}/suspend`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(suspend.statusCode, 200);
    const fourth = await invite(app, token, learnerId, "caregiver", `${uniq("p4")}@x.local`);
    assert.equal(fourth.statusCode, 409, "suspended member still holds the seat");

    // Reactivate works (capacity excludes the row being reactivated).
    const react = await app.inject({
      method: "POST",
      url: `/api/learners/${learnerId}/team/members/${thirdId}/reactivate`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(react.statusCode, 200);
  } finally {
    await teardown();
  }
});

// ── per-learner scope + source distinction ───────────────────────────────────

test("Limits are per learner; a district teacher does not consume a consumer seat", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const a = await setupLearner(db, { planId: "pro" });
    const b = await setupLearner(db, { planId: "pro" });
    // Learner A fills its single caregiver seat; Learner B is unaffected.
    assert.equal((await invite(app, a.token, a.learnerId, "caregiver", `${uniq("sa")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, a.token, a.learnerId, "caregiver", `${uniq("sa2")}@x.local`)).statusCode, 409);
    assert.equal((await invite(app, b.token, b.learnerId, "caregiver", `${uniq("sb")}@x.local`)).statusCode, 201);

    // On Premium (1 optional parent-invited teacher seat), a district-rostered
    // teacher row does NOT consume the parent-invited seat.
    const prem = await setupLearner(db, { planId: "premium" });
    const { learnerTeachers } = await import("@aivo/db");
    await db.insert(learnerTeachers).values({
      tenantId: prem.tenantId,
      learnerId: prem.learnerId,
      teacherEmail: `${uniq("dist")}@school.local`,
      invitedBy: prem.parentId,
      status: "ACCEPTED",
      source: "district",
      countsTowardPlan: false,
    } as any);
    // The single parent-invited teacher seat is still fully available.
    const parentTeacher = await invite(app, prem.token, prem.learnerId, "teacher", `${uniq("pt")}@x.local`);
    assert.equal(parentTeacher.statusCode, 201, "district teacher must not consume the consumer seat");
  } finally {
    await teardown();
  }
});

// ── transactional concurrency ────────────────────────────────────────────────

test("Concurrent caregiver invites cannot over-allocate the single Pro seat", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });
    const [r1, r2] = await Promise.all([
      invite(app, token, learnerId, "caregiver", `${uniq("race1")}@x.local`),
      invite(app, token, learnerId, "caregiver", `${uniq("race2")}@x.local`),
    ]);
    const codes = [r1.statusCode, r2.statusCode].sort();
    assert.deepEqual(codes, [201, 409], `exactly one invite should win; got ${codes}`);
  } finally {
    await teardown();
  }
});

// ── Enterprise ───────────────────────────────────────────────────────────────

test("Enterprise: provisioned limits enforced; missing limits fail safe (deny)", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { enterpriseContracts } = await import("@aivo/db");

    // Provisioned contract: 2 caregiver seats, caregiver invites allowed.
    const provisioned = await setupLearner(db, { planId: "enterprise" });
    const [contract] = await db
      .insert(enterpriseContracts)
      .values({
        tenantId: provisioned.tenantId,
        organizationName: "Provisioned ISD",
        status: "active",
        collaborationLimitsProvisioned: true,
        caregiversPerLearner: 2,
        allowCaregiverInvitations: true,
      } as any)
      .returning();
    // Re-point the learner's assignment at the contract.
    const { learnerPlanAssignments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db
      .update(learnerPlanAssignments)
      .set({ enterpriseContractId: contract.id } as any)
      .where(eq(learnerPlanAssignments.learnerId, provisioned.learnerId));

    assert.equal((await invite(app, provisioned.token, provisioned.learnerId, "caregiver", `${uniq("e1")}@x.local`)).statusCode, 201);
    assert.equal((await invite(app, provisioned.token, provisioned.learnerId, "caregiver", `${uniq("e2")}@x.local`)).statusCode, 201);
    const third = await invite(app, provisioned.token, provisioned.learnerId, "caregiver", `${uniq("e3")}@x.local`);
    assert.equal(third.statusCode, 422, "contract limit reached routes to org admin");
    assert.equal(third.json().code, "LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED");
    assert.equal(third.json().recommendedPlanId, null, "never offer consumer checkout to Enterprise");

    // Unprovisioned contract: caregiver invite must FAIL SAFE (deny).
    const unprovisioned = await setupLearner(db, { planId: "enterprise" });
    const denied = await invite(app, unprovisioned.token, unprovisioned.learnerId, "caregiver", `${uniq("u1")}@x.local`);
    assert.equal(denied.statusCode, 422);
    assert.equal(denied.json().code, "LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED");
  } finally {
    await teardown();
  }
});

// ── entitlements + members snapshots ─────────────────────────────────────────

test("Entitlements + members endpoints expose per-role seat usage", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });
    await invite(app, token, learnerId, "caregiver", `${uniq("m1")}@x.local`);

    const ent = await app.inject({
      method: "GET",
      url: `/api/learners/${learnerId}/team/entitlements`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(ent.statusCode, 200);
    const eb = ent.json();
    assert.equal(eb.planId, "pro");
    assert.equal(eb.roles.caregiver.limit, 1);
    assert.equal(eb.roles.caregiver.activeCount + eb.roles.caregiver.pendingReservedCount, 1);
    assert.equal(eb.roles.caregiver.availableCount, 0);
    assert.equal(eb.roles.parent.activeCount, 1, "primary parent counted");

    const members = await app.inject({
      method: "GET",
      url: `/api/learners/${learnerId}/team/members`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(members.statusCode, 200);
    const mb = members.json();
    assert.ok(mb.members.some((m: any) => m.role === "caregiver"));
    assert.ok(mb.members.some((m: any) => m.role === "parent" && m.isPrimary));
    assert.equal(mb.seats.caregiver.limit, 1);
  } finally {
    await teardown();
  }
});

// ── security ─────────────────────────────────────────────────────────────────

test("Security: non-parent cannot manage the team; primary parent cannot be removed", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { learnerId, parentId, tenantId, token } = await setupLearner(db, { planId: "premium" });

    // A stranger (different user, same tenant) is not the parent-owner → 403.
    const { users } = await import("@aivo/db");
    const [stranger] = await db
      .insert(users)
      .values({ tenantId, name: "Stranger", role: "PARENT", email: `${uniq("stranger")}@x.local` } as any)
      .returning();
    const strangerToken = await tokenFor({ sub: stranger.id, tenantId, role: "PARENT", email: stranger.email });
    const denied = await invite(app, strangerToken, learnerId, "caregiver", `${uniq("s")}@x.local`);
    assert.equal(denied.statusCode, 403);

    // The primary parent's own seat cannot be removed via team management.
    const { learnerParents } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    // Materialize the primary seat by hitting entitlements first.
    await app.inject({
      method: "GET",
      url: `/api/learners/${learnerId}/team/entitlements`,
      headers: { authorization: `Bearer ${token}` },
    });
    const [primary] = await db
      .select()
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.isPrimary, true)))
      .limit(1);
    assert.ok(primary, "primary parent seat materialized");
    const remove = await app.inject({
      method: "DELETE",
      url: `/api/learners/${learnerId}/team/members/${primary.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(remove.statusCode, 403, "primary parent cannot be removed");
  } finally {
    await teardown();
  }
});

// ── revocation fan-out ───────────────────────────────────────────────────────

test("Removing a member publishes a revocation event to the realtime bus", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const { getRealtimeBus } = await import("../src/realtime/bus.js");
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });

    const invited = await invite(app, token, learnerId, "caregiver", `${uniq("fanout")}@x.local`);
    assert.equal(invited.statusCode, 201);
    const memberId = invited.json().id;

    const bus = await getRealtimeBus();
    const events: any[] = [];
    const unsub = await bus.subscribe("learner_relationship.revoked", (p) => events.push(p));

    const removed = await app.inject({
      method: "DELETE",
      url: `/api/learners/${learnerId}/team/members/${memberId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(removed.statusCode, 200);

    // The publish is fire-and-forget; poll briefly for the in-process event.
    for (let i = 0; i < 20 && events.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 25));
    }
    await unsub();

    assert.equal(events.length >= 1, true, "a revocation event should be published");
    const ev = events.find((e) => e.memberId === memberId);
    assert.ok(ev, "the published event targets the removed member");
    assert.equal(ev.kind, "revoked");
    assert.equal(ev.role, "caregiver");
    assert.equal(ev.learnerId, learnerId);
  } finally {
    await teardown();
  }
});

// ── end-to-end lifecycle journey ─────────────────────────────────────────────

async function setPlan(db: any, learnerId: string, planId: string) {
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(learnerPlanAssignments)
    .set({ planId } as any)
    .where(eq(learnerPlanAssignments.learnerId, learnerId));
}

test("Journey: Free→denied → Pro→1 → Premium→2 → downgrade suspends → upgrade reactivates", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  try {
    const auth = (t: string) => ({ authorization: `Bearer ${t}` });
    // Seed an assignment row (Pro) we can move across plans via setPlan.
    const { learnerId, token } = await setupLearner(db, { planId: "pro" });

    // On Free, a caregiver invite is denied and recommends Pro...
    await setPlan(db, learnerId, "free");
    const freeAttempt = await invite(app, token, learnerId, "caregiver", `${uniq("j0")}@x.local`);
    assert.equal(freeAttempt.statusCode, 409);
    assert.equal(freeAttempt.json().recommendedPlanId, "pro");

    // ...and the denial opens a durable upgrade request.
    const { learnerUpgradeRequests } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const reqs = await db
      .select()
      .from(learnerUpgradeRequests)
      .where(eq(learnerUpgradeRequests.learnerId, learnerId));
    assert.ok(reqs.some((r: any) => r.requestedRole === "caregiver"), "upgrade request recorded");

    // Pro: one caregiver allowed; a second denied → Premium.
    await setPlan(db, learnerId, "pro");
    const c1 = await invite(app, token, learnerId, "caregiver", `${uniq("j1")}@x.local`);
    assert.equal(c1.statusCode, 201);
    const c1Id = c1.json().id;
    const c2 = await invite(app, token, learnerId, "caregiver", `${uniq("j2")}@x.local`);
    assert.equal(c2.statusCode, 409);
    assert.equal(c2.json().recommendedPlanId, "premium");

    // Premium: the second caregiver now fits.
    await setPlan(db, learnerId, "premium");
    const c2b = await invite(app, token, learnerId, "caregiver", `${uniq("j3")}@x.local`);
    assert.equal(c2b.statusCode, 201);
    const c2bId = c2b.json().id;

    // Downgrade preview to Pro: caregiver limit 1, 2 occupying → 1 overflow.
    const impact = await app.inject({
      method: "GET",
      url: `/api/learners/${learnerId}/team/downgrade-impact?targetPlan=pro`,
      headers: auth(token),
    });
    assert.equal(impact.statusCode, 200);
    assert.equal(impact.json().impact.caregiver.limit, 1);
    assert.equal(impact.json().impact.caregiver.mustChoose, true);

    // Apply selections: retain c1, suspend the rest (c2b) — never delete.
    const applied = await app.inject({
      method: "POST",
      url: `/api/learners/${learnerId}/team/downgrade-selections`,
      headers: auth(token),
      payload: { retain: { caregiver: [c1Id] } },
    });
    assert.equal(applied.statusCode, 200);
    assert.equal(applied.json().suspendedCount, 1);
    assert.ok(applied.json().suspendedIds.includes(c2bId));

    // Effective downgrade to Pro: the suspended seat still counts (1 active +
    // 1 suspended = 2 > limit 1), so a new caregiver is denied.
    await setPlan(db, learnerId, "pro");
    const denyAfterDowngrade = await invite(app, token, learnerId, "caregiver", `${uniq("j4")}@x.local`);
    assert.equal(denyAfterDowngrade.statusCode, 409);

    // Upgrade back to Premium and reactivate the suspended caregiver.
    await setPlan(db, learnerId, "premium");
    const react = await app.inject({
      method: "POST",
      url: `/api/learners/${learnerId}/team/members/${c2bId}/reactivate`,
      headers: auth(token),
    });
    assert.equal(react.statusCode, 200);

    // Final: two active caregivers, history preserved (rows suspended, not deleted).
    const members = await app.inject({
      method: "GET",
      url: `/api/learners/${learnerId}/team/members`,
      headers: auth(token),
    });
    const caregivers = members.json().members.filter((m: any) => m.role === "caregiver");
    const occupying = caregivers.filter((m: any) =>
      ["PENDING", "ACCEPTED", "ACTIVE"].includes(m.status),
    );
    const stillSuspended = caregivers.filter((m: any) => m.status === "SUSPENDED");
    // Both caregivers occupy seats again and none remain suspended; the
    // suspended row was restored (not recreated) — history preserved.
    assert.equal(occupying.length, 2, "both caregivers occupy seats after reactivation");
    assert.equal(stillSuspended.length, 0, "no caregiver left suspended");
  } finally {
    await teardown();
  }
});
