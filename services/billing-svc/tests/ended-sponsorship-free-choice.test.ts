/**
 * h4 (P05 verifier finding): a Free choice for a learner whose only billing
 * record is an ENDED sponsorship (a pilot, coupon or district grant past its
 * `current_period_end`, or stored `expired`). Real Postgres; skipped when
 * DATABASE_URL is unset.
 *
 * THE DEFECT
 * Free activation answered 200 "activated" (and sent the "what Free
 * includes" email) for such a learner, while billing-svc's own access
 * resolver denied that learner every lesson (`enterprise_contract_restriction`),
 * Free included. The DB-backed entitlement runtime could not be aligned
 * with billing-svc (h4 followup patch) without making that lock-out real:
 * a family on an ended pilot would go from paid access after expiry to no
 * learning at all, although its parent had explicitly chosen Free.
 *
 * THE RULE (shared: @aivo/billing-entitlements `tenantRowGrant` and
 * `freeChoiceFor`)
 *   - FAMILY tenant: an ended sponsorship row no longer applies. The child
 *     resolves as having no billing record: Free, $0, no card. This is how
 *     the loader already treats an ended per-learner record, and it keeps
 *     account -> child -> explicit Free choice -> learning intact. Nothing
 *     is written, so a renewed sponsorship (a newer live row) governs again
 *     and no Free record can shadow it.
 *   - District, school and sponsor-org tenants: the sponsor still governs.
 *     Access stays denied, as before (learner-assignments.test.ts pins the
 *     district pilot). Free activation now answers a typed 409
 *     `SPONSORSHIP_ENDED` and writes nothing, instead of a false "activated".
 *   - Across every shape: "activated" <=> the learner is actually served
 *     Free; SUBSCRIPTION_ACTIVE <=> a live paid/sponsored plan is served;
 *     SPONSORSHIP_ENDED <=> access is denied by the ended contract.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const DAY = 86_400_000;

let app: any;
let db: any;

async function token(sub: string, role: string, tenantId: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub,
    role,
    email: `${role.toLowerCase()}-${sub.slice(0, 8)}@ended-sponsorship.test.local`,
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

type TenantType = "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT";

interface Org {
  tenantId: string;
  /** The billing manager who makes the choice (PARENT, or DISTRICT_ADMIN for a roster-less district). */
  actorId: string;
  actorRole: string;
  learnerId: string | null;
}

/**
 * A tenant of `type` with one billing manager and `learners` (0 or 1)
 * learners owned by them. A PARENT in a school tenant is a real shape:
 * billing-svc lets a PARENT manage billing for their own tenant.
 */
async function org(type: TenantType, learnerCount: 0 | 1, actorRole = "PARENT"): Promise<Org> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ended-sponsor-${stamp}`, type } as any).returning();
  const [actor] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Billing Manager", role: actorRole, email: `mgr-${stamp}@ended-sponsorship.test.local`, emailVerified: true } as any)
    .returning();
  let learnerId: string | null = null;
  if (learnerCount === 1) {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Sponsored Kid", role: "LEARNER", email: `kid-${stamp}@ended-sponsorship.test.local` } as any)
      .returning();
    const [l] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: u.id, parentId: actor.id, name: "Sponsored Kid" } as any)
      .returning();
    learnerId = l.id as string;
  }
  return { tenantId: t.id as string, actorId: actor.id as string, actorRole, learnerId };
}

/** A tenant subscription row the way the coupon/pilot provisioner writes it. */
async function tenantRow(o: Org, plan: string, status: string, periodEndOffsetMs: number | null, updatedAt = new Date()) {
  const { subscriptions } = await import("@aivo/db");
  const [row] = await db
    .insert(subscriptions)
    .values({
      tenantId: o.tenantId,
      userId: o.actorId,
      plan,
      stripeStatus: status,
      stripeSubscriptionId: `sub_ended_sponsor_${Math.random().toString(16).slice(2, 10)}`,
      currentPeriodEnd: periodEndOffsetMs === null ? null : new Date(Date.now() + periodEndOffsetMs),
      metadata: { couponCode: "ENDED-SPONSOR-TEST", provisionedBy: "pilot" },
      updatedAt,
    } as any)
    .returning();
  return row;
}

async function activate(o: Org, named: boolean) {
  return app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: { authorization: `Bearer ${await token(o.actorId, o.actorRole, o.tenantId)}` },
    payload: { tenantId: o.tenantId, ...(named && o.learnerId ? { learnerId: o.learnerId } : {}) },
  });
}

async function freeRecords(o: Org) {
  const { billingOutboxEvents, auditEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const outbox = (await db.select().from(billingOutboxEvents).where(eq(billingOutboxEvents.aggregateId, o.tenantId))).filter(
    (r: any) => r.eventType === "parent.free_activated",
  );
  const audit = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.tenantId, o.tenantId), eq(auditEvents.eventType, "billing.free.activated")));
  return { emails: outbox.length, audits: audit.length };
}

/** What the learner is served for Mathematics with Nova: a plan id, or "denied". */
async function served(o: Org, learnerId: string) {
  const { resolveAccess } = await import("../src/lib/learner-access.js");
  const { access } = await resolveAccess(db, {
    learnerId,
    tenantId: o.tenantId,
    tutorKey: "nova",
    subjectId: "math",
    requestedAt: new Date(),
  });
  return { served: access.allowed ? access.planId : "denied", denialReason: access.denialReason };
}

async function planRead(o: Org, learnerId: string) {
  const res = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${learnerId}/plan`,
    headers: { authorization: `Bearer ${await token(o.actorId, o.actorRole, o.tenantId)}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as { planId: string; status: string; source: string };
}

test("family on an ENDED pilot/coupon sponsorship: the explicit Free choice activates AND the child is served Free", { skip: SKIP }, async () => {
  for (const [plan, status, endOffset] of [
    ["enterprise", "ACTIVE", -2 * DAY],
    ["district", "active", -60_000],
    // Stored as ended by the sponsor's own lifecycle, still inside its period.
    ["enterprise", "expired", 20 * DAY],
  ] as const) {
    const label = `${plan}/${status}/${Math.round(endOffset / 60_000)}min`;
    const f = await org("B2C_FAMILY", 1);
    await tenantRow(f, plan, status, endOffset);
    const kid = f.learnerId!;

    const before = await served(f, kid);
    assert.equal(before.served, "free", `${label}: an ended sponsorship no longer governs a family's child (was ${before.denialReason})`);
    assert.equal((await planRead(f, kid)).planId, "free", `${label}: the plan read agrees`);

    const res = await activate(f, true);
    assert.equal(res.statusCode, 200, `${label}: ${res.body}`);
    assert.equal(res.json().status, "activated");
    assert.equal(res.json().plan, "free");
    assert.equal(res.json().amountCents, 0, "Free costs $0");
    assert.equal(res.json().requiresPaymentMethod, false, "Free needs no card");
    assert.equal((await served(f, kid)).served, "free", `${label}: "activated" is true: the child learns on Free`);
    assert.equal((await freeRecords(f)).emails, 1);
  }
});

test("a RENEWED sponsorship governs again after a Free choice: nothing the choice wrote shadows it", { skip: SKIP }, async () => {
  const f = await org("B2C_FAMILY", 1);
  await tenantRow(f, "enterprise", "ACTIVE", -2 * DAY, new Date(Date.now() - 60_000));
  const kid = f.learnerId!;
  const chose = await activate(f, true);
  assert.equal(chose.statusCode, 200, chose.body);

  // The sponsor renews: the provisioner writes a new live row.
  await tenantRow(f, "enterprise", "ACTIVE", 30 * DAY);
  const now = await served(f, kid);
  assert.equal(now.served, "enterprise", "the renewal is served, not a remembered Free choice");
  assert.equal((await planRead(f, kid)).planId, "enterprise");
  const again = await activate(f, true);
  assert.equal(again.statusCode, 409, again.body);
  assert.equal(again.json().code, "SUBSCRIPTION_ACTIVE", "a live sponsorship is coverage again");
  assert.equal(again.json().plan, "enterprise");
});

test("school tenant, ended sponsorship: typed 409 SPONSORSHIP_ENDED (never 'activated'), nothing written, access unchanged", { skip: SKIP }, async () => {
  const s = await org("B2B_SCHOOL", 1);
  const row = await tenantRow(s, "enterprise", "ACTIVE", -2 * DAY);
  const kid = s.learnerId!;
  const before = await served(s, kid);
  assert.equal(before.served, "denied", "the school's ended contract still governs its learner");
  assert.equal(before.denialReason, "enterprise_contract_restriction");

  for (const named of [true, false]) {
    const res = await activate(s, named);
    assert.equal(res.statusCode, 409, `${named ? "named" : "legacy"}: ${res.body}`);
    const body = res.json();
    assert.equal(body.code, "SPONSORSHIP_ENDED");
    assert.notEqual(body.status, "activated");
    assert.equal(body.plan, "enterprise");
    assert.equal(body.sponsorshipType, "enterprise");
    if (named) assert.equal(body.learnerId, kid);
  }
  assert.deepEqual(await freeRecords(s), { emails: 0, audits: 0 }, "a refused Free choice records nothing and sends no email");
  const { subscriptions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [after] = await db.select().from(subscriptions).where(eq(subscriptions.id, row.id));
  assert.equal(after.plan, "enterprise");
  assert.equal(after.stripeStatus, "ACTIVE", "the sponsor's row is not touched");
  assert.equal((await served(s, kid)).served, "denied");
});

test("roster-less district, ended pilot: the district admin's learner-less Free call is SPONSORSHIP_ENDED, not 'activated'", { skip: SKIP }, async () => {
  const d = await org("B2B_DISTRICT", 0, "DISTRICT_ADMIN");
  await tenantRow(d, "district", "ACTIVE", -DAY);
  const res = await activate(d, false);
  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().code, "SPONSORSHIP_ENDED");
  assert.deepEqual(await freeRecords(d), { emails: 0, audits: 0 });
});

/*
 * The invariant, swept across tenant shapes and rows: the Free-activation
 * answer never contradicts what the learner is actually served.
 */
const SWEEP: ReadonlyArray<{ plan: string; status: string; end: number | null }> = [
  { plan: "enterprise", status: "ACTIVE", end: -2 * DAY },
  { plan: "district", status: "active", end: -60_000 },
  { plan: "enterprise", status: "active", end: 20 * DAY },
  { plan: "district", status: "ACTIVE", end: null },
  { plan: "pro", status: "active", end: -2 * DAY },
  { plan: "pro", status: "canceled", end: 20 * DAY },
  { plan: "pro", status: " active", end: 20 * DAY },
  { plan: "premium", status: "trialing", end: 20 * DAY },
  { plan: "free", status: "active", end: null },
];

test("sweep: 'activated' <=> served Free, SUBSCRIPTION_ACTIVE <=> served paid, SPONSORSHIP_ENDED <=> denied", { skip: SKIP }, async () => {
  for (const type of ["B2C_FAMILY", "B2B_SCHOOL"] as const) {
    for (const row of SWEEP) {
      const label = `${type} ${row.plan}/${JSON.stringify(row.status)}/${row.end === null ? "no end" : `${Math.round(row.end / 60_000)}min`}`;
      const o = await org(type, 1);
      await tenantRow(o, row.plan, row.status, row.end);
      const kid = o.learnerId!;
      const { served: servedPlan } = await served(o, kid);
      const res = await activate(o, true);
      const body = res.json();
      if (res.statusCode === 200) {
        assert.equal(servedPlan, "free", `${label}: "activated" while the learner is served ${servedPlan}`);
      } else if (res.statusCode === 409 && body.code === "SUBSCRIPTION_ACTIVE") {
        assert.ok(["pro", "premium", "enterprise"].includes(servedPlan), `${label}: "already covered" while served ${servedPlan}`);
        assert.equal(body.plan, servedPlan, `${label}: the named plan is the one served`);
      } else if (res.statusCode === 409 && body.code === "SPONSORSHIP_ENDED") {
        assert.equal(servedPlan, "denied", `${label}: "sponsorship ended" while served ${servedPlan}`);
        assert.notEqual(type, "B2C_FAMILY", `${label}: a family's child is never refused Free`);
      } else {
        assert.fail(`${label}: unexpected answer ${res.statusCode} ${res.body}`);
      }
    }
  }
});
