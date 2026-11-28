import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import {
  learnerPlanAssignments,
  learnerSubjectSelections,
  learnerWeeklyUsage,
  learners,
  provisionTestDatabase,
  subscriptions,
  tenants,
  tutorSubscriptions,
  users,
  type Database,
} from "@aivo/db";
import {
  ALL_TUTOR_KEYS,
  PLAN_CATALOG_VERSION,
  TUTOR_KEY_TO_SKU,
  usageWeekKey,
  type LearnerEntitlementPayload,
  type PlanId,
  type SubjectId,
} from "@aivo/billing-entitlements";
import { initKeys, signJWT } from "@aivo/security";
import { registerAuthHook } from "../src/lib/tenant.js";
import { registerStoreRoutes } from "../src/routes/store.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

describe("learner tutor catalog uses the effective per-learner plan", {
  skip: dbSuiteSkip(), // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
}, () => {
  let db: Database;
  let teardown: () => Promise<void>;

  before(async () => {
    ({ db, teardown } = await provisionTestDatabase());
    await initKeys();
  });
  after(async () => {
    await teardown();
  });

  async function seedFamily(type: "B2C_FAMILY" | "B2B_SCHOOL" = "B2C_FAMILY") {
    const [tenant] = await db.insert(tenants).values({
      name: "Tutor catalog test",
      type,
    }).returning();
    const [parent] = await db.insert(users).values({
      tenantId: tenant.id,
      name: "Parent",
      role: "PARENT",
      email: `catalog-parent-${randomUUID()}@test.local`,
    }).returning();
    const [child] = await db.insert(users).values({
      tenantId: tenant.id,
      name: "Learner",
      role: "LEARNER",
      email: `catalog-learner-${randomUUID()}@test.local`,
    }).returning();
    const [learner] = await db.insert(learners).values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "Learner",
    }).returning();
    return { tenant, parent, child, learner };
  }

  async function tenantPlan(
    family: Awaited<ReturnType<typeof seedFamily>>,
    plan = "premium",
    currentPeriodEnd = new Date(Date.now() + 86_400_000),
  ) {
    await db.insert(subscriptions).values({
      tenantId: family.tenant.id,
      userId: family.parent.id,
      plan,
      status: "ACTIVE",
      stripeStatus: "active",
      cancelAtPeriodEnd: true,
      currentPeriodEnd,
    });
  }

  async function assignPlan(
    family: Awaited<ReturnType<typeof seedFamily>>,
    planId: PlanId,
    selected: SubjectId[],
    status = "active",
  ) {
    await db.insert(learnerPlanAssignments).values({
      learnerId: family.learner.id,
      tenantId: family.tenant.id,
      accountOwnerId: family.parent.id,
      planId,
      planVersion: PLAN_CATALOG_VERSION,
      status,
      sponsorshipType: "consumer",
    });
    if (selected.length) {
      await db.insert(learnerSubjectSelections).values(selected.map((subjectId) => ({
        learnerId: family.learner.id,
        subjectId,
        status: "active",
      })));
    }
  }

  async function catalog(
    learnerId: string,
    family: Awaited<ReturnType<typeof seedFamily>>,
    caller: "parent" | "child" = "parent",
  ) {
    const app = Fastify({ logger: false });
    registerAuthHook(app);
    registerStoreRoutes(app, db);
    const token = await signJWT({
      sub: family[caller].id,
      tenantId: family.tenant.id,
      role: caller === "parent" ? "PARENT" : "LEARNER",
      email: family[caller].email,
    }, "10m");
    try {
      return await app.inject({
        method: "GET",
        url: `/api/tutors/entitlements/${learnerId}`,
        headers: { authorization: `Bearer ${token}` },
      });
    } finally {
      await app.close();
    }
  }

  for (const identifier of ["learner", "child"] as const) {
    it(`Pro Music unlocks Cadence using the ${identifier} ID`, async () => {
      const family = await seedFamily();
      await assignPlan(family, "pro", ["music"]);
      const requestedId = family[identifier].id;
      const res = await catalog(requestedId, family, identifier === "child" ? "child" : "parent");
      assert.equal(res.statusCode, 200, res.body);
      const payload = res.json<LearnerEntitlementPayload>();
      assert.equal(payload.learnerId, requestedId);
      assert.equal(payload.plan, "pro");
      assert.equal(payload.subscriptionStatus, "active");
      assert.deepEqual([...payload.includedTutors].sort(), ["cadence", "nova", "sage"]);
      assert.deepEqual([...payload.effectiveTutors].sort(), ["cadence", "nova", "sage"]);
      assert.equal(payload.lockedTutors.includes("cadence"), false);
      assert.equal(payload.lockedTutors.includes("atlas"), true);
    });
  }

  for (const scenario of [
    { name: "Pro without a selection", plan: "pro", selected: [], status: "active", expectedPlan: "pro" },
    { name: "canceled Pro with stale Music", plan: "pro", selected: ["music"], status: "canceled", expectedPlan: "free" },
    { name: "downgraded Free with stale Music", plan: "free", selected: ["music"], status: "active", expectedPlan: "free" },
  ] satisfies Array<{ name: string; plan: PlanId; selected: SubjectId[]; status: string; expectedPlan: PlanId }>) {
    it(`${scenario.name} keeps Cadence locked and core tutors unlocked`, async () => {
      const family = await seedFamily();
      await assignPlan(family, scenario.plan, scenario.selected, scenario.status);
      const res = await catalog(family.learner.id, family);
      assert.equal(res.statusCode, 200, res.body);
      const payload = res.json<LearnerEntitlementPayload>();
      assert.equal(payload.plan, scenario.expectedPlan);
      assert.deepEqual([...payload.effectiveTutors].sort(), ["nova", "sage"]);
      assert.equal(payload.lockedTutors.includes("cadence"), true);
    });
  }

  it("Premium includes every tutor without subject selections", async () => {
    const family = await seedFamily();
    await assignPlan(family, "premium", []);
    const res = await catalog(family.learner.id, family);
    assert.equal(res.statusCode, 200, res.body);
    const payload = res.json<LearnerEntitlementPayload>();
    assert.equal(payload.plan, "premium");
    assert.deepEqual([...payload.effectiveTutors].sort(), [...ALL_TUTOR_KEYS].sort());
    assert.deepEqual(payload.lockedTutors, []);
  });

  it("one child's Pro Music selection never unlocks an unassigned sibling", async () => {
    const family = await seedFamily();
    await tenantPlan(family);
    await assignPlan(family, "pro", ["music"]);
    const [siblingUser] = await db.insert(users).values({
      tenantId: family.tenant.id,
      name: "Sibling",
      role: "LEARNER",
      email: `catalog-sibling-${randomUUID()}@test.local`,
    }).returning();
    const [sibling] = await db.insert(learners).values({
      tenantId: family.tenant.id,
      userId: siblingUser.id,
      parentId: family.parent.id,
      name: "Sibling",
    }).returning();
    const res = await catalog(sibling.id, family);
    assert.equal(res.statusCode, 200, res.body);
    const payload = res.json<LearnerEntitlementPayload>();
    assert.equal(payload.plan, "free");
    assert.deepEqual([...payload.effectiveTutors].sort(), ["nova", "sage"]);
  });

  it("a learner assignment overrides the tenant's Premium plan and period metadata", async () => {
    const family = await seedFamily();
    await tenantPlan(family);
    await assignPlan(family, "pro", ["music"]);
    const res = await catalog(family.learner.id, family);
    assert.equal(res.statusCode, 200, res.body);
    const payload = res.json<LearnerEntitlementPayload>();
    assert.equal(payload.plan, "pro");
    assert.deepEqual([...payload.effectiveTutors].sort(), ["cadence", "nova", "sage"]);
    assert.equal(payload.currentPeriodEnd, null);
    assert.equal(payload.cancelAtPeriodEnd, false);
  });

  it("a single learner retains grandfathered tenant coverage and period metadata", async () => {
    const family = await seedFamily();
    const periodEnd = new Date(Date.now() + 86_400_000);
    await tenantPlan(family, "family", periodEnd);
    const res = await catalog(family.child.id, family, "child");
    assert.equal(res.statusCode, 200, res.body);
    const payload = res.json<LearnerEntitlementPayload>();
    assert.equal(payload.plan, "premium");
    assert.deepEqual([...payload.effectiveTutors].sort(), [...ALL_TUTOR_KEYS].sort());
    assert.equal(payload.currentPeriodEnd, periodEnd.toISOString());
    assert.equal(payload.cancelAtPeriodEnd, true);
  });

  for (const type of ["B2C_FAMILY", "B2B_SCHOOL"] as const) {
    it(`expired enterprise coverage respects the ${type} floor, even with an add-on`, async () => {
      const family = await seedFamily(type);
      await tenantPlan(family, "enterprise", new Date(Date.now() - 86_400_000));
      await db.insert(tutorSubscriptions).values({
        tenantId: family.tenant.id,
        userId: family.parent.id,
        tutorSku: TUTOR_KEY_TO_SKU.cadence,
        status: "active",
      });
      const res = await catalog(family.learner.id, family);
      assert.equal(res.statusCode, 200, res.body);
      const payload = res.json<LearnerEntitlementPayload>();
      // D-24 / J1.5: universal Free floor applies to every learner when enterprise coverage expires.
      assert.equal(payload.plan, "free");
      assert.deepEqual(
        [...payload.effectiveTutors].sort(),
        ["cadence", "nova", "sage"],
      );
    });
  }

  it("active and grace add-ons remain effective alongside the learner plan", async () => {
    const family = await seedFamily();
    await assignPlan(family, "pro", []);
    await db.insert(tutorSubscriptions).values([
      { tenantId: family.tenant.id, userId: family.parent.id, tutorSku: TUTOR_KEY_TO_SKU.cadence, status: "active" },
      { tenantId: family.tenant.id, userId: family.parent.id, tutorSku: TUTOR_KEY_TO_SKU.atlas, status: "grace_period" },
    ]);
    const res = await catalog(family.learner.id, family);
    assert.equal(res.statusCode, 200, res.body);
    const payload = res.json<LearnerEntitlementPayload>();
    assert.deepEqual(payload.addonTutors, ["cadence"]);
    assert.deepEqual(payload.graceTutors, ["atlas"]);
    assert.deepEqual([...payload.includedTutors].sort(), ["nova", "sage"]);
    assert.deepEqual([...payload.effectiveTutors].sort(), ["atlas", "cadence", "nova", "sage"]);
  });

  it("quota exhaustion does not relock the Free catalog", async () => {
    const family = await seedFamily();
    await db.insert(learnerWeeklyUsage).values({
      learnerId: family.learner.id,
      tenantId: family.tenant.id,
      usageWeek: usageWeekKey(new Date()),
      poolingKey: "__pooled__",
      planId: "free",
      committedSeconds: 3600,
      reservedSeconds: 0,
    });
    const res = await catalog(family.learner.id, family);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json<LearnerEntitlementPayload>().effectiveTutors.sort(), ["nova", "sage"]);
  });

  it("a foreign tenant cannot read a paid learner's catalog", async () => {
    const family = await seedFamily();
    await assignPlan(family, "pro", ["music"]);
    const foreign = await seedFamily();
    for (const id of [family.learner.id, family.child.id]) {
      const res = await catalog(id, foreign);
      assert.equal(res.statusCode, 403, res.body);
    }
  });

  it("an unknown learner remains a 404", async () => {
    const family = await seedFamily();
    const res = await catalog(randomUUID(), family);
    assert.equal(res.statusCode, 404, res.body);
  });
});
