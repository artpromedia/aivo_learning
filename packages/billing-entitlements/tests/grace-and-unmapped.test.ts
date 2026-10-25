/**
 * B15 guardrails in the shared entitlement package:
 *   - G-049: a tutor add-on in `grace_period` grants only until its
 *     `graceEndsAt`, and `expired` (written by the daily expiry job) never
 *     grants;
 *   - G-050: the `unmapped` stored plan (an unrecognized provider price)
 *     normalizes to the Free floor, never the unknown→premium fallback.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UNMAPPED_STORED_PLAN,
  computeEffectiveTutorSkus,
  evaluateTutorEntitlement,
  getTutorSkuForTutorKey,
  isLivePaidCoverage,
  isTutorAddonGranting,
  normalizeStoredPlan,
} from "../src/index.js";

const NOW = new Date("2026-10-25T12:00:00Z");
const ATLAS = getTutorSkuForTutorKey("atlas");
const PRO_ACTIVE = { plan: "pro" as const, status: "active" as const };

test("unmapped stored plan normalizes to Free, not premium", () => {
  assert.deepEqual(normalizeStoredPlan(UNMAPPED_STORED_PLAN), {
    planId: "free",
    grandfathered: false,
    sponsorshipType: "free",
  });
  assert.equal(isLivePaidCoverage(normalizeStoredPlan("unmapped").planId, "active"), false);
  // The legacy unknown→premium fallback is unchanged for genuinely unknown values.
  assert.equal(normalizeStoredPlan("bogus").planId, "premium");
});

test("isTutorAddonGranting honors graceEndsAt", () => {
  const past = new Date(NOW.getTime() - 1000);
  const future = new Date(NOW.getTime() + 60_000);
  assert.equal(isTutorAddonGranting({ status: "active" }, NOW), true);
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: future }, NOW), true);
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: past }, NOW), false);
  assert.equal(
    isTutorAddonGranting({ status: "grace_period", graceEndsAt: past.toISOString() }, NOW),
    false,
  );
  assert.equal(isTutorAddonGranting({ status: "expired" }, NOW), false);
  assert.equal(isTutorAddonGranting({ status: "canceled" }, NOW), false);
});

test("evaluateTutorEntitlement: a grace add-on past graceEndsAt is not entitled", () => {
  const live = evaluateTutorEntitlement({
    subscription: PRO_ACTIVE,
    tutorSubscriptions: [
      { tutorSku: ATLAS, status: "grace_period", graceEndsAt: new Date(NOW.getTime() + 3600_000) },
    ],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.equal(live.entitled, true);
  assert.equal(live.reason, "grace_period");

  const lapsed = evaluateTutorEntitlement({
    subscription: PRO_ACTIVE,
    tutorSubscriptions: [
      { tutorSku: ATLAS, status: "grace_period", graceEndsAt: new Date(NOW.getTime() - 3600_000) },
    ],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.equal(lapsed.entitled, false);
  assert.equal(lapsed.reason, "not_entitled");

  const expired = evaluateTutorEntitlement({
    subscription: null,
    tutorSubscriptions: [{ tutorSku: ATLAS, status: "expired" }],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.equal(expired.entitled, false);
});

test("computeEffectiveTutorSkus drops an add-on whose grace ended", () => {
  const ended = computeEffectiveTutorSkus({
    subscription: PRO_ACTIVE,
    tutorSubscriptions: [
      { tutorSku: ATLAS, status: "grace_period", graceEndsAt: new Date(NOW.getTime() - 1) },
    ],
    now: NOW,
  });
  assert.equal(ended.includes(ATLAS), false);
  const live = computeEffectiveTutorSkus({
    subscription: null,
    tutorSubscriptions: [
      { tutorSku: ATLAS, status: "grace_period", graceEndsAt: new Date(NOW.getTime() + 1) },
    ],
    now: NOW,
  });
  assert.equal(live.includes(ATLAS), true);
});
