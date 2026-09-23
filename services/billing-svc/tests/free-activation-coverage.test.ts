/**
 * P05 — explicit Free activation decides coverage PER LEARNER (real Postgres).
 *
 * Evidence: scheduled mobile E2E run 35815707186, Android shard 3 (job
 * 107041748555). Both onboarding-school flows created a NEW learner in the
 * canonical staging family, tapped "Continue with Free" and dead-ended on
 * "Something changed while you were working. Reload and try again." — the
 * mobile rendering of a bare 409. billing-svc answered 409 because the
 * TENANT's newest subscription row was active, although subscriptions are
 * strictly per learner and the new child resolves to Free
 * (`loadLearnerEffectivePlan`: a 2+-learner tenant row covers no one new).
 *
 * These tests mount the REAL plan + learner-billing routes on a migrated
 * database and pin:
 *   1. a fresh learner activates Free at $0 with no card; repeating it is
 *      idempotent (one "what Free includes" email, no subscription row);
 *   2. a sibling's live paid plan does NOT block the new child's Free
 *      choice, and is left exactly as it was (the nightly scenario);
 *   3. a learner who IS covered by a live paid/sponsored plan gets a TYPED
 *      409 `SUBSCRIPTION_ACTIVE` naming the plan — nothing is written, so a
 *      paid plan is never silently downgraded;
 *   4. a lapsed paid plan is floored to Free exactly like the entitlement
 *      resolver does, so choosing Free there is valid;
 *   5. authority: another tenant's learner is 404, a same-tenant non-parent
 *      is 403, a malformed id is 400;
 *   6. the legacy tenant-level call keeps its guard but types it, and a
 *      stored Free row is not a conflict;
 *   7. (h4) the learner-less call takes the SAME per-learner rule: a tenant
 *      row that covers nobody never blocks Free, the only learner's own plan
 *      decides, a family whose learners resolve differently gets a typed 422
 *      LEARNER_REQUIRED (never "activated", never "already covered"), and an
 *      ended tenant row is not coverage.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let app: any;
let db: any;

async function token(sub: string, role: string, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub,
    role,
    email: `${role.toLowerCase()}-${sub.slice(0, 8)}@free-activation.test.local`,
    tenantId,
    name: `${role} user`,
  } as any);
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  const { registerLearnerBillingRoutes } = await import("../src/routes/learner-billing.js");
  db = createDb(process.env.DATABASE_URL!);
  app = Fastify();
  registerPlanRoutes(app, db);
  registerLearnerBillingRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

interface Family {
  tenantId: string;
  parentId: string;
  learnerIds: string[];
}

/** A family tenant with one parent and `n` learners, no billing rows. */
async function family(n: number): Promise<Family> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `free-act-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Free Parent", role: "PARENT", email: `parent-${stamp}@free-activation.test.local`, emailVerified: true } as any)
    .returning();
  const learnerIds: string[] = [];
  for (let i = 0; i < n; i++) {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name: `Kid ${i}`, role: "LEARNER", email: `kid${i}-${stamp}@free-activation.test.local` } as any)
      .returning();
    const [l] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: u.id, parentId: parent.id, name: `Kid ${i}` } as any)
      .returning();
    learnerIds.push(l.id as string);
  }
  return { tenantId: t.id as string, parentId: parent.id as string, learnerIds };
}

async function tenantSubscription(f: Family, plan: string, stripeStatus: string) {
  const { subscriptions } = await import("@aivo/db");
  const [row] = await db
    .insert(subscriptions)
    .values({
      tenantId: f.tenantId,
      userId: f.parentId,
      plan,
      stripeStatus,
      stripeSubscriptionId: `sub_free_act_${Math.random().toString(16).slice(2, 10)}`,
      currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000),
    } as any)
    .returning();
  return row;
}

async function assignment(f: Family, learnerId: string, planId: string, status: string, sponsorshipType = "consumer") {
  const { learnerPlanAssignments } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerPlanAssignments)
    .values({
      learnerId,
      tenantId: f.tenantId,
      accountOwnerId: f.parentId,
      planId,
      planVersion: "test",
      status,
      sponsorshipType,
      currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000),
    } as any)
    .returning();
  return row;
}

async function activate(f: Family, body: Record<string, unknown>, as?: { sub: string; role: string; tenantId?: string }) {
  const who = as ?? { sub: f.parentId, role: "PARENT" };
  return app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: { authorization: `Bearer ${await token(who.sub, who.role, who.tenantId ?? f.tenantId)}` },
    payload: { tenantId: f.tenantId, ...body },
  });
}

async function outboxFor(f: Family) {
  const { billingOutboxEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(billingOutboxEvents).where(eq(billingOutboxEvents.aggregateId, f.tenantId));
}

async function subscriptionsFor(f: Family) {
  const { subscriptions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(subscriptions).where(eq(subscriptions.tenantId, f.tenantId));
}

async function learnerPlan(f: Family, learnerId: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${learnerId}/plan`,
    headers: { authorization: `Bearer ${await token(f.parentId, "PARENT", f.tenantId)}` },
  });
  assert.equal(res.statusCode, 200);
  return res.json() as { planId: string; status: string; source: string };
}

test("a fresh learner activates Free at $0 with no card, and repeating it is idempotent", { skip: SKIP }, async () => {
  const f = await family(1);
  const [kid] = f.learnerIds;
  const first = await activate(f, { learnerId: kid });
  assert.equal(first.statusCode, 200, first.body);
  const body = first.json();
  assert.equal(body.status, "activated");
  assert.equal(body.plan, "free");
  assert.equal(body.learnerId, kid);
  assert.equal(body.amountCents, 0, "Free costs $0");
  assert.equal(body.requiresPaymentMethod, false, "Free needs no card");

  const again = await activate(f, { learnerId: kid });
  assert.equal(again.statusCode, 200, "a repeated explicit choice is the same answer, not a conflict");
  assert.equal(again.json().plan, "free");

  const outbox = (await outboxFor(f)).filter((r: any) => r.eventType === "parent.free_activated");
  assert.equal(outbox.length, 1, "the 'what Free includes' email is enqueued exactly once");
  assert.equal((await subscriptionsFor(f)).length, 0, "Free never creates a subscription row");
  assert.equal((await learnerPlan(f, kid)).planId, "free");
});

test("a sibling's live paid plan does not block the NEW child's Free choice — and is left untouched", { skip: SKIP }, async () => {
  // The nightly scenario: an established family (2+ learners) whose tenant
  // row is live and whose first child holds a Pro assignment adds a child.
  const f = await family(2);
  const [sibling, newKid] = f.learnerIds;
  const sub = await tenantSubscription(f, "pro", "active");
  const siblingPlan = await assignment(f, sibling, "pro", "active");
  assert.equal((await learnerPlan(f, newKid)).planId, "free", "precondition: the new child resolves to Free");

  const res = await activate(f, { learnerId: newKid });
  assert.equal(res.statusCode, 200, `the new child is on Free, so Free activates: ${res.body}`);
  assert.equal(res.json().plan, "free");

  // No downgrade of anything paid.
  const subs = await subscriptionsFor(f);
  assert.equal(subs.length, 1);
  assert.equal(subs[0].id, sub.id);
  assert.equal(subs[0].plan, "pro");
  assert.equal(subs[0].stripeStatus, "active");
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [after] = await db.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.id, siblingPlan.id));
  assert.equal(after.planId, "pro");
  assert.equal(after.status, "active");
  assert.equal((await learnerPlan(f, sibling)).planId, "pro", "the sibling keeps Pro");
});

test("a learner already covered by a live paid plan gets a TYPED 409 naming it — nothing is written", { skip: SKIP }, async () => {
  const f = await family(2);
  const [covered] = f.learnerIds;
  const row = await assignment(f, covered, "premium", "trialing");
  const res = await activate(f, { learnerId: covered });
  assert.equal(res.statusCode, 409);
  const body = res.json();
  assert.equal(body.code, "SUBSCRIPTION_ACTIVE");
  assert.equal(body.plan, "premium");
  assert.equal(body.status, "trialing");
  assert.equal(body.learnerId, covered);
  assert.equal(body.source, "assignment");

  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [after] = await db.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.id, row.id));
  assert.equal(after.planId, "premium", "no silent downgrade");
  assert.equal(after.status, "trialing");
  const outbox = (await outboxFor(f)).filter((r: any) => r.eventType === "parent.free_activated");
  assert.equal(outbox.length, 0, "a refused Free choice sends no 'welcome to Free' email");
});

test("a grandfathered single-learner tenant subscription covers its learner (typed, normalized plan)", { skip: SKIP }, async () => {
  const f = await family(1);
  await tenantSubscription(f, "family", "active"); // legacy plan id → premium-equivalent
  const res = await activate(f, { learnerId: f.learnerIds[0] });
  assert.equal(res.statusCode, 409);
  const body = res.json();
  assert.equal(body.code, "SUBSCRIPTION_ACTIVE");
  assert.equal(body.plan, "premium", "the plan is the canonical id the client can name, not the legacy row value");
  assert.equal(body.source, "tenant");
});

test("an enterprise-sponsored learner is covered; the sponsorship is not given up for Free", { skip: SKIP }, async () => {
  const f = await family(2);
  await assignment(f, f.learnerIds[0], "enterprise", "active", "enterprise");
  const res = await activate(f, { learnerId: f.learnerIds[0] });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().plan, "enterprise");
  assert.equal(res.json().sponsorshipType, "enterprise");
});

test("a LAPSED paid plan is floored to Free exactly like the entitlement resolver, so Free activates", { skip: SKIP }, async () => {
  const f = await family(1);
  await tenantSubscription(f, "pro", "canceled");
  const res = await activate(f, { learnerId: f.learnerIds[0] });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().plan, "free");
});

test("authority: other tenant's learner 404, same-tenant non-parent 403, malformed id 400", { skip: SKIP }, async () => {
  const f = await family(1);
  const other = await family(1);
  const foreign = await activate(f, { learnerId: other.learnerIds[0] });
  assert.equal(foreign.statusCode, 404, "never confirms another family's child");
  assert.equal(foreign.json().error, "learner_not_found");

  const { users } = await import("@aivo/db");
  const [coParent] = await db
    .insert(users)
    .values({ tenantId: f.tenantId, name: "Other Adult", role: "PARENT", email: `adult-${Date.now()}@free-activation.test.local` } as any)
    .returning();
  const notTheirs = await activate(f, { learnerId: f.learnerIds[0] }, { sub: coParent.id, role: "PARENT" });
  assert.equal(notTheirs.statusCode, 403);

  // A district/school admin in the family's tenant does not choose the
  // family's plan either (no authority widened by the learner path).
  for (const role of ["DISTRICT_ADMIN", "SCHOOL_ADMIN"]) {
    const admin = await activate(f, { learnerId: f.learnerIds[0] }, { sub: coParent.id, role });
    assert.equal(admin.statusCode, 403, `${role} must not record a family's plan choice`);
  }

  const malformed = await activate(f, { learnerId: "not-a-uuid" });
  assert.equal(malformed.statusCode, 400);

  const learnerSelf = await activate(f, { learnerId: f.learnerIds[0] }, { sub: f.parentId, role: "LEARNER" });
  assert.equal(learnerSelf.statusCode, 403, "a learner never makes the billing choice");
});

test("legacy tenant-level call: live paid row is a TYPED 409; a stored Free row is not a conflict", { skip: SKIP }, async () => {
  const paid = await family(0);
  await tenantSubscription(paid, "pro", "trialing");
  const conflict = await activate(paid, {});
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.json().code, "SUBSCRIPTION_ACTIVE");
  assert.equal(conflict.json().plan, "pro");

  const freeRow = await family(0);
  await tenantSubscription(freeRow, "free", "active");
  const ok = await activate(freeRow, {});
  assert.equal(ok.statusCode, 200, `already on Free is a continuation, not a conflict: ${ok.body}`);
  assert.equal(ok.json().plan, "free");
});

/*
 * h4 (P05 review) — the learner-less call takes the SAME per-learner rule.
 * Builds that predate P05 never send learnerId; the legacy branch used to
 * answer 409 whenever the tenant's newest row was live and paid, although
 * with 2+ learners that row covers nobody — so a field build adding a child
 * kept dead-ending at the plan station after billing-svc shipped.
 */
async function freeEmails(f: Family) {
  return (await outboxFor(f)).filter((r: any) => r.eventType === "parent.free_activated");
}

test("legacy call, 2+ learners, live tenant row that covers nobody: Free activates — no false 'already covered'", { skip: SKIP }, async () => {
  const f = await family(2);
  const sub = await tenantSubscription(f, "pro", "active");
  for (const id of f.learnerIds) assert.equal((await learnerPlan(f, id)).planId, "free", "precondition: every child resolves to Free");
  const res = await activate(f, {});
  assert.equal(res.statusCode, 200, `the tenant row covers no child, so Free is not a downgrade: ${res.body}`);
  assert.equal(res.json().plan, "free");
  assert.equal(res.json().amountCents, 0);
  const subs = await subscriptionsFor(f);
  assert.equal(subs.length, 1);
  assert.equal(subs[0].id, sub.id);
  assert.equal(subs[0].stripeStatus, "active", "nothing paid is touched");
});

test("legacy call, 2+ learners, one child covered: AMBIGUOUS — a typed 422 asking for the learner, nothing written", { skip: SKIP }, async () => {
  // The nightly family, from a build that does not send learnerId: the
  // server cannot know whether Free is being chosen for the Pro child or the
  // new one, so it neither activates nor claims coverage.
  const f = await family(2);
  const [sibling] = f.learnerIds;
  await tenantSubscription(f, "pro", "active");
  const siblingPlan = await assignment(f, sibling, "pro", "active");
  const res = await activate(f, {});
  assert.equal(res.statusCode, 422, res.body);
  assert.equal(res.json().code, "LEARNER_REQUIRED");
  assert.notEqual(res.json().code, "SUBSCRIPTION_ACTIVE", "an ambiguous answer is never 'your plan is active'");
  assert.equal((await freeEmails(f)).length, 0, "nothing recorded");
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [after] = await db.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.id, siblingPlan.id));
  assert.equal(after.planId, "pro");
  assert.equal(after.status, "active");

  // Naming the learner resolves it: the new child activates Free.
  const named = await activate(f, { learnerId: f.learnerIds[1] });
  assert.equal(named.statusCode, 200, named.body);
});

test("legacy call, the ONLY learner is covered by a per-learner plan: typed 409 naming it (not 'activated')", { skip: SKIP }, async () => {
  const f = await family(1);
  await assignment(f, f.learnerIds[0], "premium", "active");
  const res = await activate(f, {});
  assert.equal(res.statusCode, 409, `the request can only mean this child, who is covered: ${res.body}`);
  assert.equal(res.json().code, "SUBSCRIPTION_ACTIVE");
  assert.equal(res.json().plan, "premium");
  assert.equal(res.json().source, "assignment");
  assert.equal((await freeEmails(f)).length, 0);
});

test("legacy call, no learners yet: a tenant row PAST its period end is not coverage (same read-time expiry as the resolver)", { skip: SKIP }, async () => {
  const f = await family(0);
  const { subscriptions } = await import("@aivo/db");
  await db.insert(subscriptions).values({
    tenantId: f.tenantId,
    userId: f.parentId,
    plan: "pro",
    stripeStatus: "active",
    stripeSubscriptionId: `sub_free_act_${Math.random().toString(16).slice(2, 10)}`,
    currentPeriodEnd: new Date(Date.now() - 2 * 86_400_000),
  } as any);
  const res = await activate(f, {});
  assert.equal(res.statusCode, 200, `an ended pilot/coupon row covers nobody: ${res.body}`);
  assert.equal(res.json().plan, "free");
});
