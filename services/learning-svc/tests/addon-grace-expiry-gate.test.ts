/**
 * G-049 / B15: learning-svc's tenant-level session gate
 * (`checkLearnerTutorAccess`, used by POST /sessions for non-learner callers)
 * stops granting a tutor add-on in `grace_period` at its `grace_ends_at`,
 * through the shared `isTutorAddonGranting` predicate, without waiting for
 * billing-svc's daily expiry job to flip the row to `expired`.
 *
 * Clock injected; before / at / after the boundary; a legacy NULL end keeps
 * granting; `expired` never grants; two tenants holding the same SKU decide
 * independently. Real migrated Postgres; skipped when DATABASE_URL is unset,
 * and a FAILURE without one under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const HOUR = 3_600_000;

let db: any;
let schema: any;
let checkLearnerTutorAccess: typeof import("../src/lib/entitlements.js").checkLearnerTutorAccess;

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  ({ checkLearnerTutorAccess } = await import("../src/lib/entitlements.js"));
});

after(async () => {
  if (SKIP || !db) return;
  await schema.closeDb(db);
});

async function seedTenant(label: string, status: string, graceEndsAt: Date | null) {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `g049-learning-${label}-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "Grace Parent",
      email: `g049-learning-${label}-${suffix}@grace.test.local`,
      role: "PARENT",
    } as any)
    .returning();
  await db.insert(schema.tutorSubscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    tutorSku: "ADDON_TUTOR_CODING",
    status,
    graceEndsAt,
  });
  return tenant.id as string;
}

test("grace add-on: granted before its end, refused at and after it, per tenant", { skip: SKIP }, async () => {
  const end = new Date(Math.floor((Date.now() + HOUR) / 1000) * 1000);
  const ending = await seedTenant("ending", "grace_period", end);
  const live = await seedTenant("live", "grace_period", new Date(end.getTime() + 24 * HOUR));
  const legacy = await seedTenant("legacy", "grace_period", null);
  const expired = await seedTenant("expired", "expired", new Date(end.getTime() - HOUR));

  const at = (tenantId: string, now: Date) =>
    checkLearnerTutorAccess(db, tenantId, "ADDON_TUTOR_CODING", now);

  const beforeEnd = await at(ending, new Date(end.getTime() - 1));
  assert.deepEqual([beforeEnd.entitled, beforeEnd.reason], [true, "grace_period"]);

  for (const now of [end, new Date(end.getTime() + 1)]) {
    const ended = await at(ending, now);
    assert.deepEqual([ended.entitled, ended.reason], [false, "not_entitled"]);
    // Another tenant's later grace on the same SKU is its own decision.
    const other = await at(live, now);
    assert.deepEqual([other.entitled, other.reason], [true, "grace_period"]);
  }

  // A legacy grace row without an end date keeps granting.
  const legacyRow = await at(legacy, new Date(end.getTime() + 1));
  assert.deepEqual([legacyRow.entitled, legacyRow.reason], [true, "grace_period"]);

  // The job's terminal state never grants, whatever the clock.
  const expiredRow = await at(expired, new Date(end.getTime() - 2 * HOUR));
  assert.equal(expiredRow.entitled, false);
});

test("the default clock is now: an add-on whose grace already ended is refused", { skip: SKIP }, async () => {
  const ended = await seedTenant("ended-now", "grace_period", new Date(Date.now() - 60_000));
  const result = await checkLearnerTutorAccess(db, ended, "ADDON_TUTOR_CODING");
  assert.equal(result.entitled, false);
});
