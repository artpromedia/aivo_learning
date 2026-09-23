/**
 * `isLivePaidCoverage` is the ONE answer to "is this child already on a paid
 * plan?" for billing-svc's Free activation and the onboarding plan station
 * (P05). It must agree with the resolver's consumer floor, or the plan
 * station would claim "your plan is active" for a child the resolver serves
 * as Free (or refuse Free to a child who has nothing paid to give up).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isEnterpriseSponsorshipExpired,
  isLivePaidCoverage,
  normalizeSubscriptionStatus,
  resolveLearnerTutorAccess,
  type SubscriptionStatus,
} from "../src/index.js";

const NOW = new Date("2026-06-25T12:00:00.000Z");

/**
 * What each RAW stored status means in the resolver's vocabulary — written
 * out here, independently of `normalizeSubscriptionStatus`, which is under
 * test (h4, P05 review: the cross-check below used to feed the resolver
 * `normalizeSubscriptionStatus(status)`, so a drift in the normalizer moved
 * both sides of the comparison together and could never be caught).
 */
const RAW_MEANS: ReadonlyArray<readonly [string, SubscriptionStatus]> = [
  ["active", "active"],
  ["trialing", "trialing"],
  ["past_due", "past_due"],
  ["unpaid", "unpaid"],
  ["canceled", "canceled"],
  ["cancelled", "canceled"],
  ["incomplete", "incomplete"],
  ["incomplete_expired", "incomplete_expired"],
  ["inactive", "inactive"],
  ["ACTIVE", "active"],
  [" trialing ", "trialing"],
  ["Cancelled", "canceled"],
  ["PAST_DUE\n", "past_due"],
  // Not in the vocabulary: never assumed live.
  ["grace", "inactive"],
  ["expired", "inactive"],
  ["paused", "inactive"],
  ["", "inactive"],
];

test("normalizeSubscriptionStatus never assumes an unknown status is live", () => {
  assert.equal(normalizeSubscriptionStatus("ACTIVE"), "active");
  assert.equal(normalizeSubscriptionStatus("cancelled"), "canceled");
  assert.equal(normalizeSubscriptionStatus("grace"), "inactive");
  assert.equal(normalizeSubscriptionStatus(""), "inactive");
  assert.equal(normalizeSubscriptionStatus(null), "inactive");
});

test("Free is never paid coverage, whatever its status", () => {
  for (const status of ["active", "trialing", "past_due", "", null]) {
    assert.equal(isLivePaidCoverage("free", status), false);
  }
});

test("enterprise sponsorship covers until it expires", () => {
  assert.equal(isLivePaidCoverage("enterprise", "active"), true);
  assert.equal(isLivePaidCoverage("enterprise", "expired"), false);
  // An ended sponsorship is ended however the row spells it.
  for (const s of ["EXPIRED", " expired", "Expired\t"]) {
    assert.equal(isEnterpriseSponsorshipExpired(s), true, JSON.stringify(s));
    assert.equal(isLivePaidCoverage("enterprise", s), false, JSON.stringify(s));
  }
});

test("normalizeSubscriptionStatus reads every raw status as the vocabulary means it", () => {
  for (const [raw, means] of RAW_MEANS) {
    assert.equal(normalizeSubscriptionStatus(raw), means, `raw ${JSON.stringify(raw)}`);
  }
});

test("Pro/Premium coverage agrees with the resolver's consumer floor for every status", () => {
  for (const planId of ["pro", "premium"] as const) {
    for (const [status, means] of RAW_MEANS) {
      const access = resolveLearnerTutorAccess({
        learnerId: "l-1",
        tutorKey: "nova",
        subjectId: "math",
        requestedAt: NOW,
        storedPlan: planId,
        // The INDEPENDENT reading of the raw status, not the normalizer's.
        subscriptionStatus: means,
        selectedSubjects: [],
        usage: { committedSeconds: 0, reservedSeconds: 0 },
      } as any);
      const resolverKeepsPaid = access.planId === planId;
      assert.equal(
        isLivePaidCoverage(planId, status),
        resolverKeepsPaid,
        `${planId}/${status || "(empty)"}: coverage must match the resolver (resolved ${access.planId})`,
      );
    }
  }
});
