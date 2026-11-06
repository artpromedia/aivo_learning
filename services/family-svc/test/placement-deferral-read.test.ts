/**
 * Parent-facing placement-deferral read
 * (docs/onboarding/part-b-frontend-requests.md item 3): the dashboard's
 * `placementDeferral` field comes from learning-svc's `placement-deferral/1`
 * marker on `learners.curriculum_alignment`, read-only, parent-safe fields
 * only. A malformed or foreign-version blob reads as null — never a crash,
 * never a guess.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parentPlacementDeferral } from "../src/lib/placement-deferral.js";

const marker = (over: Record<string, unknown> = {}) => ({
  placement_deferral: {
    version: "placement-deferral/1",
    status: "deferred",
    reason: "bank_cannot_measure_grade",
    enrolledGrade: "Grade 7",
    entryLevel: "6-8",
    bank: { bankId: "bank-1", version: "v1" },
    selection: null,
    deferredAt: "2026-11-05T00:00:00.000Z",
    retry: "when_bank_covers_grade",
    ...over,
  },
});

test("a valid deferred marker reads as the parent-safe pair", () => {
  assert.deepEqual(parentPlacementDeferral(marker()), { status: "deferred", enrolledGrade: "Grade 7" });
});

test("baseline_due and resolved pass through; the surface decides what to show", () => {
  assert.deepEqual(parentPlacementDeferral(marker({ status: "baseline_due", coverageFoundAt: "2026-12-01T00:00:00.000Z" })), {
    status: "baseline_due",
    enrolledGrade: "Grade 7",
  });
  assert.deepEqual(parentPlacementDeferral(marker({ status: "resolved", resolvedAt: "2027-01-05T00:00:00.000Z" })), {
    status: "resolved",
    enrolledGrade: "Grade 7",
  });
});

test("no bank internals leak to the parent read", () => {
  const read = parentPlacementDeferral(marker())!;
  assert.deepEqual(Object.keys(read).sort(), ["enrolledGrade", "status"]);
});

test("absent, malformed or foreign-version blobs read as null", () => {
  assert.equal(parentPlacementDeferral(null), null);
  assert.equal(parentPlacementDeferral({}), null);
  assert.equal(parentPlacementDeferral({ placement_deferral: "yes" }), null);
  assert.equal(parentPlacementDeferral(marker({ version: "placement-deferral/2" })), null);
  assert.equal(parentPlacementDeferral(marker({ status: "paused" })), null);
  assert.equal(parentPlacementDeferral(marker({ enrolledGrade: 7 })), null);
});
