import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSelectedSubjects,
  assignmentStatusFromStripe,
} from "../src/lib/learner-assignments.js";

test("parseSelectedSubjects keeps only selectable subjects, dedupes, caps at 2", () => {
  assert.deepEqual(parseSelectedSubjects("science,coding"), ["science", "coding"]);
  assert.deepEqual(parseSelectedSubjects(["science", "science", "coding"]), ["science", "coding"]);
  // core + premium-only are not selectable, and the cap is 2
  assert.deepEqual(parseSelectedSubjects("math,speech,science,coding,music"), ["science", "coding"]);
  assert.deepEqual(parseSelectedSubjects(null), []);
  assert.deepEqual(parseSelectedSubjects("not-a-subject"), []);
});

test("assignmentStatusFromStripe maps to assignment lifecycle states", () => {
  assert.equal(assignmentStatusFromStripe("trialing"), "trialing");
  assert.equal(assignmentStatusFromStripe("active"), "active");
  assert.equal(assignmentStatusFromStripe("past_due"), "past_due");
  assert.equal(assignmentStatusFromStripe("canceled"), "canceled");
  assert.equal(assignmentStatusFromStripe("unpaid"), "canceled");
  assert.equal(assignmentStatusFromStripe("something_else"), "inactive");
  assert.equal(assignmentStatusFromStripe(null), "inactive");
});

// ── tenant-fallback expiry enforcement (DB-backed) ───────────────────────────
// A pilot/coupon-provisioned subscription has no renewal webhook to flip its
// ACTIVE status, so the read path must expire it once current_period_end
// passes; and the enterprise contract derived from it must expire with it.

const SKIP_DB = !process.env.DATABASE_URL;

// learner_plan_assignments.learner_id is a uuid column — string ids would
// fail the assignment lookup before the tenant fallback is even reached.
const { randomUUID } = await import("node:crypto");
const LEARNER_EXPIRY_ID = randomUUID();
const LEARNER_ACTIVE_ID = randomUUID();

async function seedTenantWithSubscription(periodEndOffsetMs: number) {
  const { createDb, tenants, users } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Expiry Pilot ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      type: "B2B_DISTRICT",
    } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      email: `expiry-actor-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@aivo.dev`,
      name: "Expiry Actor",
      role: "PLATFORM_ADMIN",
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const periodEnd = new Date(Date.now() + periodEndOffsetMs).toISOString();
  await db.execute(sql`
    INSERT INTO subscriptions (tenant_id, user_id, plan, status, current_period_end, metadata)
    VALUES (${tenant.id}, ${user.id}, 'enterprise', 'ACTIVE', ${periodEnd},
            ${JSON.stringify({ couponCode: "EXPIRY-TEST", provisionedBy: "pilot" })})
  `);
  return { db, tenantId: tenant.id as string };
}

test("tenant subscription past current_period_end resolves as expired (no tutor access)", { skip: SKIP_DB }, async () => {
  const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
  const { resolveAccess } = await import("../src/lib/learner-access.js");
  const { closeDb } = await import("@aivo/db");
  const { db, tenantId } = await seedTenantWithSubscription(-24 * 3600 * 1000); // ended yesterday
  try {
    const effective = await loadLearnerEffectivePlan(db, LEARNER_EXPIRY_ID, tenantId);
    // D-24 / J1.5: expired enterprise sponsorship falls back to the universal Free floor.
    assert.equal(effective.source, "none");
    assert.equal(effective.planId, "free");

    const { access } = await resolveAccess(db, {
      learnerId: LEARNER_EXPIRY_ID,
      tenantId,
      tutorKey: "atlas",
      subjectId: "social_studies",
      requestedAt: new Date(),
    });
    assert.equal(access.allowed, false, "expired pilot entitlement must not grant paid-only tutor access");
  } finally {
    await closeDb(db);
  }
});

test("tenant subscription with a future current_period_end stays active", { skip: SKIP_DB }, async () => {
  const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
  const { resolveAccess } = await import("../src/lib/learner-access.js");
  const { closeDb } = await import("@aivo/db");
  const { db, tenantId } = await seedTenantWithSubscription(30 * 24 * 3600 * 1000); // 30 days out
  try {
    const effective = await loadLearnerEffectivePlan(db, LEARNER_ACTIVE_ID, tenantId);
    assert.equal(effective.source, "tenant");
    assert.equal(effective.status, "active");

    const { access } = await resolveAccess(db, {
      learnerId: LEARNER_ACTIVE_ID,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: new Date(),
    });
    assert.equal(access.allowed, true, "active pilot entitlement grants tutor access");
  } finally {
    await closeDb(db);
  }
});

// ── strictly per-learner subscriptions (DB-backed) ───────────────────────────
// One subscription covers exactly ONE learner, never two; a parent may add
// any number of learners, each with its own subscription.

async function seedFamily(learnerCount: number) {
  const { createDb, tenants, users, learners } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Per-Learner Fam ${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `per-learner-parent-${stamp}@aivo.dev`,
      name: "Per-Learner Parent",
      role: "PARENT",
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const learnerIds: string[] = [];
  for (let i = 0; i < learnerCount; i++) {
    const [child] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: `Kid ${i} ${stamp}`, role: "LEARNER" } as any)
      .returning();
    const [row] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: child.id,
        parentId: parent.id,
        name: `Kid ${i} ${stamp}`,
      } as any)
      .returning();
    learnerIds.push(row.id as string);
  }
  // One ACTIVE tenant-level subscription (the legacy shape being fenced off).
  const periodEnd = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  await db.execute(sql`
    INSERT INTO subscriptions (tenant_id, user_id, plan, status, current_period_end, metadata)
    VALUES (${tenant.id}, ${parent.id}, 'premium', 'ACTIVE', ${periodEnd}, '{}')
  `);
  return { db, tenantId: tenant.id as string, parentId: parent.id as string, learnerIds };
}

test(
  "a tenant subscription never covers two learners — multi-learner tenants resolve unassigned learners to Free",
  { skip: SKIP_DB },
  async () => {
    const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
    const { closeDb } = await import("@aivo/db");
    const { db, tenantId, learnerIds } = await seedFamily(2);
    try {
      for (const learnerId of learnerIds) {
        const effective = await loadLearnerEffectivePlan(db, learnerId, tenantId);
        assert.equal(
          effective.source,
          "none",
          "with 2 learners the tenant subscription must not fan out to either of them",
        );
        assert.equal(effective.planId, "free");
      }
    } finally {
      await closeDb(db);
    }
  },
);

test(
  "a single-learner tenant keeps the grandfathered tenant subscription (sharing is impossible)",
  { skip: SKIP_DB },
  async () => {
    const { loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js");
    const { closeDb } = await import("@aivo/db");
    const { db, tenantId, learnerIds } = await seedFamily(1);
    try {
      const effective = await loadLearnerEffectivePlan(db, learnerIds[0], tenantId);
      assert.equal(effective.source, "tenant");
      assert.equal(effective.planId, "premium");
      assert.equal(effective.status, "active");
    } finally {
      await closeDb(db);
    }
  },
);

test(
  "reconcile refuses to attach one subscription item to a second learner",
  { skip: SKIP_DB },
  async () => {
    const { reconcileLearnerAssignment, loadLearnerEffectivePlan } = await import(
      "../src/lib/learner-assignments.js"
    );
    const { closeDb } = await import("@aivo/db");
    const { db, tenantId, parentId, learnerIds } = await seedFamily(2);
    const itemId = `si_test_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const base = {
      tenantId,
      accountOwnerId: parentId,
      plan: "premium",
      stripeStatus: "active",
      subscriptionItemId: itemId,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      cancelAtPeriodEnd: false,
    };
    try {
      const first = await reconcileLearnerAssignment(db, { ...base, learnerId: learnerIds[0] });
      assert.ok(first, "first learner takes the subscription item");

      await assert.rejects(
        () => reconcileLearnerAssignment(db, { ...base, learnerId: learnerIds[1] }),
        /one subscription covers exactly one learner/,
        "the same item must never grant access to a second learner",
      );

      // The paid learner has the plan; the sibling stays Free.
      const paid = await loadLearnerEffectivePlan(db, learnerIds[0], tenantId);
      assert.equal(paid.source, "assignment");
      assert.equal(paid.planId, "premium");
      const sibling = await loadLearnerEffectivePlan(db, learnerIds[1], tenantId);
      assert.equal(sibling.planId, "free");

      // Re-reconciling the SAME learner with the same item stays idempotent.
      const again = await reconcileLearnerAssignment(db, { ...base, learnerId: learnerIds[0] });
      assert.ok(again);
    } finally {
      await closeDb(db);
    }
  },
);
