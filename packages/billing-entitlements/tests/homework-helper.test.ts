/**
 * Homework Helper allowance policy: who has it, how much, and when it resets.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  FAMILY_OFFER_2026_11_VERSION as NEW,
  addMonthsClamped,
  chargeableHomeworkHelperSeconds,
  resolveHomeworkHelperEntitlement,
  subscriptionMonthWindow,
} from "../src/index.js";

const d = (iso: string) => new Date(iso);
const window = subscriptionMonthWindow(d("2026-11-21T15:00:00Z"), d("2026-12-01T00:00:00Z"));

test("Free under the family offer has no Homework Helper, whatever stamp its row carries", () => {
  for (const storedVersion of [null, BASE, NEW]) {
    const e = resolveHomeworkHelperEntitlement({
      planId: "free",
      storedVersion,
      acquisitionVersion: NEW,
      sponsorshipType: "free",
    });
    assert.equal(e.state, "unavailable");
    assert.equal(e.allowed, false);
    assert.equal(e.denialReason, "plan_excludes_homework_helper");
    assert.equal(e.recommendedPlanId, "pro");
    assert.equal(e.limitSeconds, null);
    assert.equal(e.resetsAt, null);
  }
});

test("Pro under the family offer: 7,200 seconds a month, one minute left at 119", () => {
  const at119 = resolveHomeworkHelperEntitlement({
    planId: "pro",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
    usedSeconds: 119 * 60,
    window,
  });
  assert.equal(at119.state, "limited");
  assert.equal(at119.allowed, true);
  assert.equal(at119.limitSeconds, 7200);
  assert.equal(at119.remainingSeconds, 60);
  assert.equal(at119.resetsAt, window.periodEnd.toISOString());
  assert.equal(at119.drawsOnWeeklyLearningPool, false);
  assert.equal(chargeableHomeworkHelperSeconds(at119, 300), 60);

  const at120 = resolveHomeworkHelperEntitlement({
    planId: "pro",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
    usedSeconds: 120 * 60,
    window,
  });
  assert.equal(at120.allowed, false);
  assert.equal(at120.denialReason, "allowance_exhausted");
  assert.equal(at120.remainingSeconds, 0);
  assert.equal(at120.resetsAt, window.periodEnd.toISOString());
  assert.equal(at120.recommendedPlanId, "premium");
  assert.equal(chargeableHomeworkHelperSeconds(at120, 300), 0);
});

test("Premium runs past 120 minutes with no cap and no overage", () => {
  const e = resolveHomeworkHelperEntitlement({
    planId: "premium",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
    usedSeconds: 400 * 60,
    window,
  });
  assert.equal(e.state, "unlimited");
  assert.equal(e.allowed, true);
  assert.equal(e.limitSeconds, null);
  assert.equal(e.remainingSeconds, null);
  assert.equal(e.resetsAt, null);
  assert.equal(chargeableHomeworkHelperSeconds(e, 300), 300);
});

test("a baseline purchase keeps unmetered homework after the family offer goes on sale", () => {
  for (const planId of ["pro", "premium"] as const) {
    const e = resolveHomeworkHelperEntitlement({
      planId,
      storedVersion: BASE,
      acquisitionVersion: NEW,
      sponsorshipType: "consumer",
      subscriptionActive: true,
      usedSeconds: 10 * 3600,
    });
    assert.equal(e.state, "unlimited");
    assert.equal(e.allowed, true);
    assert.equal(e.offerVersion, BASE);
    assert.equal(e.drawsOnWeeklyLearningPool, true);
  }
});

test("before activation nothing changes for Free", () => {
  const e = resolveHomeworkHelperEntitlement({
    planId: "free",
    storedVersion: null,
    sponsorshipType: "free",
  });
  assert.equal(e.state, "unlimited");
  assert.equal(e.allowed, true);
  assert.equal(e.drawsOnWeeklyLearningPool, true);
});

test("a lapsed paid plan is Free for Homework Helper", () => {
  const e = resolveHomeworkHelperEntitlement({
    planId: "premium",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: false,
  });
  assert.equal(e.planId, "free");
  assert.equal(e.downgradedFromPlanId, "premium");
  assert.equal(e.state, "unavailable");
});

test("school-granted access resolves independently of the family offer", () => {
  for (const planId of ["enterprise", "free"] as const) {
    const e = resolveHomeworkHelperEntitlement({
      planId,
      storedVersion: null,
      acquisitionVersion: NEW,
      sponsorshipType: "enterprise",
    });
    assert.equal(e.source, "organization");
    assert.equal(e.state, "unlimited");
    assert.equal(e.allowed, true);
  }
});

// ── subscription month ──────────────────────────────────────────────────────

test("windows are whole months from the anchor and contain the instant", () => {
  const anchor = d("2026-11-21T15:00:00Z");
  const w0 = subscriptionMonthWindow(anchor, d("2026-11-21T15:00:00Z"));
  assert.equal(w0.periodStart.toISOString(), "2026-11-21T15:00:00.000Z");
  assert.equal(w0.periodEnd.toISOString(), "2026-12-21T15:00:00.000Z");
  assert.equal(w0.periodKey, "2026-11-21T15:00:00.000Z");

  // One millisecond before the reset is still the first month…
  const last = subscriptionMonthWindow(anchor, d("2026-12-21T14:59:59.999Z"));
  assert.equal(last.periodKey, w0.periodKey);
  // …and the reset instant opens the next.
  const next = subscriptionMonthWindow(anchor, d("2026-12-21T15:00:00Z"));
  assert.equal(next.periodStart.toISOString(), "2026-12-21T15:00:00.000Z");
  assert.equal(next.periodEnd.toISOString(), "2027-01-21T15:00:00.000Z");
});

test("a stale anchor still resolves the current month (a renewal webhook has not arrived)", () => {
  const w = subscriptionMonthWindow(d("2026-11-21T15:00:00Z"), d("2027-03-02T00:00:00Z"));
  assert.equal(w.periodStart.toISOString(), "2027-02-21T15:00:00.000Z");
  assert.equal(w.periodEnd.toISOString(), "2027-03-21T15:00:00.000Z");
});

test("an anchor on the 31st clamps to shorter months and returns to the 31st", () => {
  const anchor = d("2026-01-31T08:00:00Z");
  assert.equal(addMonthsClamped(anchor, 1).toISOString(), "2026-02-28T08:00:00.000Z");
  assert.equal(addMonthsClamped(anchor, 2).toISOString(), "2026-03-31T08:00:00.000Z");
  assert.equal(addMonthsClamped(anchor, 13).toISOString(), "2027-02-28T08:00:00.000Z");
  const feb = subscriptionMonthWindow(anchor, d("2026-03-01T00:00:00Z"));
  assert.equal(feb.periodStart.toISOString(), "2026-02-28T08:00:00.000Z");
  assert.equal(feb.periodEnd.toISOString(), "2026-03-31T08:00:00.000Z");
});

test("an instant before the anchor resolves to the preceding month, never a window that excludes it", () => {
  const w = subscriptionMonthWindow(d("2026-11-21T15:00:00Z"), d("2026-11-20T00:00:00Z"));
  assert.ok(w.periodStart.getTime() <= d("2026-11-20T00:00:00Z").getTime());
  assert.ok(w.periodEnd.getTime() > d("2026-11-20T00:00:00Z").getTime());
  assert.equal(w.periodEnd.toISOString(), "2026-11-21T15:00:00.000Z");
});

test("consecutive windows tile time with no gap and no overlap across a year", () => {
  const anchor = d("2026-08-31T23:30:00Z");
  let cursor = anchor;
  for (let i = 0; i < 14; i += 1) {
    const w = subscriptionMonthWindow(anchor, cursor);
    assert.equal(w.periodStart.getTime(), cursor.getTime());
    assert.ok(w.periodEnd.getTime() > w.periodStart.getTime());
    cursor = w.periodEnd;
  }
});
