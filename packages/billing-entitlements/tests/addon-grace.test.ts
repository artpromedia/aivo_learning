/**
 * G-049 / B15: a tutor add-on in `grace_period` grants only until its
 * `graceEndsAt`. `expired` (written by billing-svc's daily
 * `billing.addon-grace-expiry` job) never grants. A legacy grace row with no
 * end date keeps granting; an unreadable end date fails closed. The clock is
 * injected everywhere so the boundary is exact.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeEffectiveTutorSkus,
  evaluateTutorEntitlement,
  getTutorSkuForTutorKey,
  isTutorAddonGranting,
  normalizeTutorSubscriptionStatus,
} from "../src/index.js";

const NOW = new Date("2026-11-14T12:00:00.000Z");
const BEFORE = new Date(NOW.getTime() - 1);
const AFTER = new Date(NOW.getTime() + 1);
// Atlas is not in the Free/Pro core, so only an add-on can grant it.
const ATLAS = getTutorSkuForTutorKey("atlas");
const SAGE = getTutorSkuForTutorKey("sage");
const PRO_ACTIVE = { plan: "pro" as const, status: "active" as const };
const PRO_CANCELED = { plan: "pro" as const, status: "canceled" as const };

test("isTutorAddonGranting: grace grants strictly before graceEndsAt", () => {
  // End is 1 ms after now: still in grace.
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: AFTER }, NOW), true);
  // End is exactly now: grace is over.
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: NOW }, NOW), false);
  // End passed 1 ms ago.
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: BEFORE }, NOW), false);
  // ISO strings (wire / JSON rows) read the same way.
  assert.equal(
    isTutorAddonGranting({ status: "grace_period", graceEndsAt: AFTER.toISOString() }, NOW),
    true,
  );
  assert.equal(
    isTutorAddonGranting({ status: "grace_period", graceEndsAt: NOW.toISOString() }, NOW),
    false,
  );
});

test("isTutorAddonGranting: null end is a legacy grace row and keeps granting", () => {
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: null }, NOW), true);
  assert.equal(isTutorAddonGranting({ status: "grace_period" }, NOW), true);
});

test("isTutorAddonGranting: an unreadable end fails closed", () => {
  assert.equal(
    isTutorAddonGranting({ status: "grace_period", graceEndsAt: "not-a-date" }, NOW),
    false,
  );
  assert.equal(isTutorAddonGranting({ status: "grace_period", graceEndsAt: "" }, NOW), false);
  assert.equal(
    isTutorAddonGranting({ status: "grace_period", graceEndsAt: new Date(Number.NaN) }, NOW),
    false,
  );
});

test("isTutorAddonGranting: active always grants; terminal states never do", () => {
  assert.equal(isTutorAddonGranting({ status: "active" }, NOW), true);
  // A stale end on an active row (never written today) does not revoke it.
  assert.equal(isTutorAddonGranting({ status: "active", graceEndsAt: BEFORE }, NOW), true);
  for (const status of ["expired", "canceled", "inactive"] as const) {
    assert.equal(isTutorAddonGranting({ status }, NOW), false, status);
    assert.equal(isTutorAddonGranting({ status, graceEndsAt: AFTER }, NOW), false, status);
  }
});

test("normalizeTutorSubscriptionStatus reads expired and never assumes unknown is live", () => {
  assert.equal(normalizeTutorSubscriptionStatus("expired"), "expired");
  assert.equal(normalizeTutorSubscriptionStatus(" EXPIRED "), "expired");
  assert.equal(normalizeTutorSubscriptionStatus("grace_period"), "grace_period");
  assert.equal(normalizeTutorSubscriptionStatus("Active"), "active");
  assert.equal(normalizeTutorSubscriptionStatus("cancelled"), "canceled");
  assert.equal(normalizeTutorSubscriptionStatus("revoked"), "inactive");
  assert.equal(normalizeTutorSubscriptionStatus(null), "inactive");
  assert.equal(normalizeTutorSubscriptionStatus(undefined), "inactive");
});

test("evaluateTutorEntitlement: active plan, grace add-on before / at / after the end", () => {
  const at = (graceEndsAt: Date | null) =>
    evaluateTutorEntitlement({
      subscription: PRO_ACTIVE,
      tutorSubscriptions: [{ tutorSku: ATLAS, status: "grace_period", graceEndsAt }],
      tutorSku: ATLAS,
      now: NOW,
    });
  assert.deepEqual(
    [at(AFTER).entitled, at(AFTER).reason],
    [true, "grace_period"],
  );
  assert.deepEqual([at(NOW).entitled, at(NOW).reason], [false, "not_entitled"]);
  assert.deepEqual([at(BEFORE).entitled, at(BEFORE).reason], [false, "not_entitled"]);
  assert.deepEqual([at(null).entitled, at(null).reason], [true, "grace_period"]);
});

test("evaluateTutorEntitlement: lapsed consumer plan, grace add-on ends at graceEndsAt", () => {
  const live = evaluateTutorEntitlement({
    subscription: PRO_CANCELED,
    tutorSubscriptions: [{ tutorSku: ATLAS, status: "grace_period", graceEndsAt: AFTER }],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.deepEqual([live.entitled, live.reason], [true, "grace_period"]);
  const ended = evaluateTutorEntitlement({
    subscription: PRO_CANCELED,
    tutorSubscriptions: [{ tutorSku: ATLAS, status: "grace_period", graceEndsAt: NOW }],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.deepEqual([ended.entitled, ended.reason], [false, "subscription_inactive"]);
  // The Free floor (core tutors) is unaffected by add-on expiry.
  const core = evaluateTutorEntitlement({
    subscription: PRO_CANCELED,
    tutorSubscriptions: [{ tutorSku: SAGE, status: "expired" }],
    tutorSku: SAGE,
    now: NOW,
  });
  assert.deepEqual([core.entitled, core.reason], [true, "included"]);
});

test("evaluateTutorEntitlement: expired never grants; active and an expired sibling row", () => {
  const expired = evaluateTutorEntitlement({
    subscription: null,
    tutorSubscriptions: [{ tutorSku: ATLAS, status: "expired" }],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.equal(expired.entitled, false);
  // A re-purchased active row beside an older expired row still grants.
  const repurchased = evaluateTutorEntitlement({
    subscription: PRO_ACTIVE,
    tutorSubscriptions: [
      { tutorSku: ATLAS, status: "expired", graceEndsAt: BEFORE },
      { tutorSku: ATLAS, status: "active" },
    ],
    tutorSku: ATLAS,
    now: NOW,
  });
  assert.deepEqual([repurchased.entitled, repurchased.reason], [true, "purchased"]);
});

test("computeEffectiveTutorSkus drops an add-on at its grace end, keeps it before", () => {
  const skus = (subscription: typeof PRO_ACTIVE | typeof PRO_CANCELED | null, end: Date | null) =>
    computeEffectiveTutorSkus({
      subscription,
      tutorSubscriptions: [{ tutorSku: ATLAS, status: "grace_period", graceEndsAt: end }],
      now: NOW,
    });
  for (const sub of [PRO_ACTIVE, PRO_CANCELED, null]) {
    assert.equal(skus(sub, AFTER).includes(ATLAS), true);
    assert.equal(skus(sub, NOW).includes(ATLAS), false);
    assert.equal(skus(sub, BEFORE).includes(ATLAS), false);
    assert.equal(skus(sub, null).includes(ATLAS), true);
    // The plan's own tutors stay either way.
    assert.equal(skus(sub, BEFORE).includes(SAGE), true);
  }
});
