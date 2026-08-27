import { test } from "node:test";
import assert from "node:assert/strict";
import { canRetryAfterOutcome } from "../lib/reviewCheck.ts";

/**
 * Pure decision logic for the Keep-It-Fresh review verdict (MOBILE-PARITY-01,
 * LEARNER-RETENTION-03) — mirrors web ReviewCheck's inline `onRetry` gate
 * (`phase.outcome.outcome === "restored" && phase.outcome.attempt < 2`).
 */

test("a supported retry is offered when the server restores on the FIRST attempt", () => {
  assert.equal(canRetryAfterOutcome({ outcome: "restored", nextReviewDays: 2, supportBody: "hint", attempt: 1 }), true);
});

test("no retry is offered after a second restored verdict — one supported re-try, never two", () => {
  assert.equal(canRetryAfterOutcome({ outcome: "restored", nextReviewDays: 2, supportBody: "hint", attempt: 2 }), false);
});

test("no retry is ever offered after 'remembered'", () => {
  assert.equal(canRetryAfterOutcome({ outcome: "remembered", nextReviewDays: 7, supportBody: null, attempt: 1 }), false);
});

test("no retry is ever offered after 'almost'", () => {
  assert.equal(canRetryAfterOutcome({ outcome: "almost", nextReviewDays: 7, supportBody: "hint", attempt: 1 }), false);
});
