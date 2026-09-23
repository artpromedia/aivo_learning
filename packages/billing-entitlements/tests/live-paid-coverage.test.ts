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
  isLivePaidCoverage,
  normalizeSubscriptionStatus,
  resolveLearnerTutorAccess,
} from "../src/index.js";

const NOW = new Date("2026-06-25T12:00:00.000Z");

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
});

test("Pro/Premium coverage agrees with the resolver's consumer floor for every status", () => {
  const statuses = [
    "active", "trialing", "past_due", "unpaid", "canceled", "cancelled",
    "incomplete", "incomplete_expired", "inactive", "grace", "expired", "",
  ];
  for (const planId of ["pro", "premium"] as const) {
    for (const status of statuses) {
      const access = resolveLearnerTutorAccess({
        learnerId: "l-1",
        tutorKey: "nova",
        subjectId: "math",
        requestedAt: NOW,
        storedPlan: planId,
        subscriptionStatus: normalizeSubscriptionStatus(status),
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
