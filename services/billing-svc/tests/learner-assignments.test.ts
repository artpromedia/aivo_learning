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
    assert.equal(effective.source, "tenant");
    assert.equal(effective.status, "expired");

    const { access } = await resolveAccess(db, {
      learnerId: LEARNER_EXPIRY_ID,
      tenantId,
      tutorKey: "nova",
      subjectId: "math",
      requestedAt: new Date(),
    });
    assert.equal(access.allowed, false, "expired pilot entitlement must not grant tutor access");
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
