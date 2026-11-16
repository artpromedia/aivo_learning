/**
 * Homework upload gate — canonical per-learner plan, not the legacy add-on table.
 *
 * The upload route used to gate on `tutor_subscriptions` (standalone per-SKU
 * add-ons): any family without such a row — including entitled Free and
 * Pro/Premium plans — got 403 "Subscription required" before the assignment
 * was ever created, while session START already used the canonical
 * per-learner gate. These lock the fix in both directions:
 *
 *   1. (DB-backed) a learner on an ACTIVE pro assignment with ZERO
 *      tutor_subscriptions rows is ALLOWED through the exact gate call the
 *      upload route now makes for MATH homework;
 *   2. (source contract) the upload handler references the canonical gate
 *      and the legacy table/helper are gone from the route file.
 *
 * DB tests skip when DATABASE_URL is unset (same convention as
 * free-plan-gate.test.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function ctx() {
  const { createDb } = await import("@aivo/db");
  const lib = await import("../src/lib/entitlements.js");
  const db = createDb(process.env.DATABASE_URL!);
  return { db, ...lib };
}

async function teardown(db: any) {
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

async function seedProLearner(db: any): Promise<{ tenantId: string; learnerId: string }> {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `hw-gate-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Pro Parent", role: "PARENT", email: `hw-gate-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Pro Learner", role: "LEARNER", email: `hw-gate-l-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Pro Learner" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: l.id,
    accountOwnerId: parent.id,
    tenantId: t.id,
    planId: "pro",
    planVersion: "2026-06-25.1",
    status: "active",
    sponsorshipType: "consumer",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  return { tenantId: t.id as string, learnerId: l.id as string };
}

test(
  "pro-assigned learner with NO tutor_subscriptions rows passes the upload gate for MATH homework",
  { skip: SKIP },
  async () => {
    const { db, checkLearnerSessionAccess } = await ctx();
    try {
      const { getTutorKeyForTutorSku } = await import("@aivo/billing-entitlements");
      const { tenantId, learnerId } = await seedProLearner(db);

      // The exact gate call the upload route makes for detectedSubject MATH.
      const gate = await checkLearnerSessionAccess({
        db,
        learnerId,
        tenantId,
        tutorKey: getTutorKeyForTutorSku("ADDON_TUTOR_MATH"),
      });
      assert.ok(gate, "gating active (AIVO_ALLOW_UNGATED_TUTORS unset)");
      assert.equal(gate!.access.allowed, true, "pro learner gets math homework help without a legacy add-on row");
      assert.equal(gate!.access.planId, "pro");
      // Pro is not usage-pooled — the legacy gate's 403 was the ONLY thing
      // standing between this learner and their entitled homework help.
      assert.equal(gate!.access.usageLimited, false);
    } finally {
      await teardown(db);
    }
  },
);

test("upload route gates on the canonical per-learner plan, not the legacy add-on table", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../src/routes/homework.ts", import.meta.url)),
    "utf8",
  ).replace(/\r\n/g, "\n");

  const upload = src.slice(src.indexOf('"/api/tutors/homework/upload"'), src.indexOf('"/api/tutors/homework/learner/'));
  assert.ok(upload.includes("checkLearnerSessionAccess("), "upload handler must call the canonical gate");
  assert.ok(upload.includes("sessionDenialPayload(gate.access)"), "denial must be the standard payload");
  // Client compatibility: web/mobile key the locked state on these fields.
  assert.ok(upload.includes("locked: true"), "denial keeps the locked flag");
  assert.ok(upload.includes("detectedSubject,"), "denial keeps detectedSubject");

  // The legacy per-SKU path is gone from this route file entirely.
  assert.ok(!src.includes("checkSubscription"), "legacy checkSubscription must not exist");
  assert.ok(!src.includes("tutorSubscriptions"), "route must not read tutor_subscriptions");
});
