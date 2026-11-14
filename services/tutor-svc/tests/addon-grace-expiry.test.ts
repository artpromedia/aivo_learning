/**
 * G-049 / B15: tutor-svc's add-on readers stop granting a `grace_period`
 * add-on at its `grace_ends_at`, through the shared `isTutorAddonGranting`
 * predicate, without waiting for billing-svc's daily expiry job.
 *
 *   - `projectLearnerEntitlements` (GET /api/tutors/entitlements/:learnerId):
 *     before / at / after the boundary with an injected clock, a NULL end
 *     (legacy row, still granting) and `expired`;
 *   - `checkTutorAccess` (tenant-level session gate): real migrated Postgres,
 *     two tenants, so one tenant's add-on rows never decide the other's.
 *     Skipped when DATABASE_URL is unset.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SubscriptionRecord, TutorSubscriptionRecord } from "@aivo/billing-entitlements";
import { projectLearnerEntitlements } from "../src/lib/learner-entitlements.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";
const NOW = new Date("2026-11-14T12:00:00.000Z");
const PRO: SubscriptionRecord = {
  plan: "pro",
  status: "active",
  cancelAtPeriodEnd: false,
  currentPeriodEnd: null,
};

function project(rows: TutorSubscriptionRecord[], now: Date = NOW) {
  return projectLearnerEntitlements({
    learnerId: LEARNER,
    tenantId: TENANT,
    subscription: PRO,
    tutorSubscriptions: rows,
    now,
  });
}

describe("projectLearnerEntitlements honours grace_ends_at", () => {
  it("lists a grace add-on strictly before its end, not at or after it", () => {
    const grace = (graceEndsAt: Date | null): TutorSubscriptionRecord => ({
      tutorSku: "ADDON_TUTOR_CODING",
      status: "grace_period",
      graceEndsAt,
    });
    const before = project([grace(new Date(NOW.getTime() + 1))]);
    assert.deepEqual(before.graceTutors, ["pixel"]);
    assert.ok(before.effectiveTutors.includes("pixel"));

    for (const end of [NOW, new Date(NOW.getTime() - 1)]) {
      const ended = project([grace(end)]);
      assert.deepEqual(ended.graceTutors, []);
      assert.equal(ended.effectiveTutors.includes("pixel"), false);
      assert.ok(ended.lockedTutors.includes("pixel"));
    }

    // NULL end: a legacy grace row keeps its pre-expiry reading (granting).
    const legacy = project([grace(null)]);
    assert.deepEqual(legacy.graceTutors, ["pixel"]);
    assert.ok(legacy.effectiveTutors.includes("pixel"));
  });

  it("never lists an expired add-on; active add-ons are unaffected", () => {
    const payload = project([
      { tutorSku: "ADDON_TUTOR_CODING", status: "expired", graceEndsAt: new Date(NOW.getTime() - 1) },
      { tutorSku: "ADDON_TUTOR_SCIENCE", status: "active" },
    ]);
    assert.equal(payload.effectiveTutors.includes("pixel"), false);
    assert.deepEqual(payload.addonTutors.length, 1);
    assert.deepEqual(payload.graceTutors, []);
  });
});

const SKIP = !process.env.DATABASE_URL;

describe("checkTutorAccess honours grace_ends_at per tenant (Postgres)", { skip: SKIP }, () => {
  let db: any;
  let schema: any;
  let checkTutorAccess: typeof import("../src/lib/entitlements.js").checkTutorAccess;

  before(async () => {
    schema = await import("@aivo/db");
    db = schema.createDb(process.env.DATABASE_URL!);
    ({ checkTutorAccess } = await import("../src/lib/entitlements.js"));
  });

  after(async () => {
    if (db) await schema.closeDb(db);
  });

  async function seedTenant(label: string, graceEndsAt: Date | null) {
    const suffix = randomUUID().slice(0, 8);
    const [tenant] = await db
      .insert(schema.tenants)
      .values({ name: `g049-tutor-${label}-${suffix}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(schema.users)
      .values({
        tenantId: tenant.id,
        name: "Grace Parent",
        email: `g049-tutor-${label}-${suffix}@grace.test.local`,
        role: "PARENT",
      } as any)
      .returning();
    await db.insert(schema.tutorSubscriptions).values({
      tenantId: tenant.id,
      userId: parent.id,
      tutorSku: "ADDON_TUTOR_CODING",
      status: "grace_period",
      graceEndsAt,
    });
    return tenant.id as string;
  }

  it("stops at the end for one tenant while another tenant's live grace still grants", async () => {
    const end = new Date(Math.floor((Date.now() + 60 * 60_000) / 1000) * 1000);
    const ending = await seedTenant("ending", end);
    const live = await seedTenant("live", new Date(end.getTime() + 24 * 60 * 60_000));
    const legacy = await seedTenant("legacy", null);
    const empty = (
      await db
        .insert(schema.tenants)
        .values({ name: `g049-tutor-empty-${randomUUID().slice(0, 8)}`, type: "B2C_FAMILY" } as any)
        .returning()
    )[0].id as string;

    const at = (tenantId: string, now: Date) =>
      checkTutorAccess({ db, tenantId, tutorSku: "ADDON_TUTOR_CODING", now });

    const beforeEnd = await at(ending, new Date(end.getTime() - 1));
    assert.deepEqual([beforeEnd.entitled, beforeEnd.reason], [true, "grace_period"]);
    for (const now of [end, new Date(end.getTime() + 1)]) {
      const ended = await at(ending, now);
      assert.deepEqual([ended.entitled, ended.reason], [false, "not_entitled"]);
      // The other tenant's grace (same SKU, later end) still grants at the
      // same instant, and neither tenant's rows leak into the empty tenant.
      const other = await at(live, now);
      assert.deepEqual([other.entitled, other.reason], [true, "grace_period"]);
      const none = await at(empty, now);
      assert.equal(none.entitled, false);
    }
    const legacyRow = await at(legacy, new Date(end.getTime() + 1));
    assert.deepEqual([legacyRow.entitled, legacyRow.reason], [true, "grace_period"]);
  });
});
