/**
 * Parent IEP report entitlement and period math.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  FAMILY_OFFER_2026_11_VERSION as NEW,
  assessParentIepReportEvidence,
  civilDateKey,
  closedParentIepReportPeriodsBetween,
  lastClosedParentIepReportPeriod,
  nextParentIepReportDueAt,
  parentIepReportPeriodContaining,
  resolveParentIepReportEntitlement,
  startOfCivilDay,
} from "../src/index.js";

const d = (iso: string) => new Date(iso);

test("Free family membership alone grants no IEP access under the family offer", () => {
  const e = resolveParentIepReportEntitlement({
    planId: "free",
    storedVersion: BASE,
    acquisitionVersion: NEW,
    sponsorshipType: "free",
  });
  assert.equal(e.access, "unavailable");
  assert.equal(e.allowed, false);
  assert.equal(e.cadence, "none");
  assert.equal(e.denialReason, "plan_excludes_parent_iep_access");
  assert.equal(e.recommendedPlanId, "pro");
});

test("Pro is monthly and Premium is weekly under the family offer", () => {
  const pro = resolveParentIepReportEntitlement({
    planId: "pro",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
  });
  assert.deepEqual([pro.allowed, pro.cadence], [true, "monthly"]);
  const premium = resolveParentIepReportEntitlement({
    planId: "premium",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
  });
  assert.deepEqual([premium.allowed, premium.cadence], [true, "weekly"]);
});

test("active Pro keeps monthly parent IEP reports; a lapsed plan falls back to Free with no IEP access", () => {
  const kept = resolveParentIepReportEntitlement({
    planId: "pro",
    storedVersion: BASE,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: true,
  });
  assert.deepEqual([kept.allowed, kept.cadence, kept.offerVersion], [true, "monthly", BASE]);
  const keptLegacy = resolveParentIepReportEntitlement({
    planId: "pro",
    storedVersion: NEW,
    acquisitionVersion: BASE,
    sponsorshipType: "consumer",
    subscriptionActive: true,
  });
  assert.deepEqual([keptLegacy.allowed, keptLegacy.cadence, keptLegacy.offerVersion], [true, "monthly", NEW]);
  const lapsed = resolveParentIepReportEntitlement({
    planId: "pro",
    storedVersion: NEW,
    acquisitionVersion: NEW,
    sponsorshipType: "consumer",
    subscriptionActive: false,
  });
  assert.deepEqual([lapsed.allowed, lapsed.planId, lapsed.downgradedFromPlanId], [false, "free", "pro"]);
});

test("institutional access is not governed by the family plan", () => {
  const e = resolveParentIepReportEntitlement({
    planId: "enterprise",
    storedVersion: null,
    acquisitionVersion: NEW,
    sponsorshipType: "enterprise",
  });
  assert.deepEqual([e.allowed, e.source], [true, "organization"]);
});

// ── periods ─────────────────────────────────────────────────────────────────

test("a weekly period runs Monday to Sunday and is due the following Monday", () => {
  // Saturday 21 November 2026.
  const p = parentIepReportPeriodContaining("weekly", d("2026-11-21T12:00:00Z"), "UTC");
  assert.equal(p.periodKey, "weekly:2026-11-16");
  assert.equal(p.periodStart, "2026-11-16");
  assert.equal(p.periodEnd, "2026-11-22");
  assert.equal(p.startsAt, "2026-11-16T00:00:00.000Z");
  assert.equal(p.dueAt, "2026-11-23T00:00:00.000Z");
});

test("a monthly period is the calendar month, including month-end and year-end", () => {
  const nov = parentIepReportPeriodContaining("monthly", d("2026-11-30T23:59:59Z"), "UTC");
  assert.deepEqual([nov.periodKey, nov.periodStart, nov.periodEnd], ["monthly:2026-11", "2026-11-01", "2026-11-30"]);
  assert.equal(nov.dueAt, "2026-12-01T00:00:00.000Z");
  const dec = parentIepReportPeriodContaining("monthly", d("2026-12-31T23:59:59Z"), "UTC");
  assert.deepEqual([dec.periodKey, dec.periodEnd, dec.dueAt], ["monthly:2026-12", "2026-12-31", "2027-01-01T00:00:00.000Z"]);
  const feb = parentIepReportPeriodContaining("monthly", d("2028-02-10T00:00:00Z"), "UTC");
  assert.equal(feb.periodEnd, "2028-02-29");
});

test("the same instant falls in different civil periods in different time zones", () => {
  // 03:00 UTC on 1 December is still 30 November in Los Angeles.
  const at = d("2026-12-01T03:00:00Z");
  assert.equal(parentIepReportPeriodContaining("monthly", at, "UTC").periodKey, "monthly:2026-12");
  assert.equal(parentIepReportPeriodContaining("monthly", at, "America/Los_Angeles").periodKey, "monthly:2026-11");
  // …and the Los Angeles month closes at local midnight, 08:00 UTC.
  assert.equal(
    parentIepReportPeriodContaining("monthly", at, "America/Los_Angeles").dueAt,
    "2026-12-01T08:00:00.000Z",
  );
  // Monday 00:30 in Tokyo is still Sunday in UTC.
  const tokyoMonday = d("2026-11-22T15:30:00Z");
  assert.equal(parentIepReportPeriodContaining("weekly", tokyoMonday, "Asia/Tokyo").periodKey, "weekly:2026-11-23");
  assert.equal(parentIepReportPeriodContaining("weekly", tokyoMonday, "UTC").periodKey, "weekly:2026-11-16");
});

test("due instants follow daylight-saving changes", () => {
  // U.S. clocks go back on 1 November 2026: local midnight moves from UTC-7 to UTC-8.
  const before = parentIepReportPeriodContaining("weekly", d("2026-10-28T12:00:00Z"), "America/Los_Angeles");
  assert.equal(before.startsAt, "2026-10-26T07:00:00.000Z");
  assert.equal(before.dueAt, "2026-11-02T08:00:00.000Z");
  assert.equal(startOfCivilDay("2026-03-08", "America/New_York").toISOString(), "2026-03-08T05:00:00.000Z");
  assert.equal(startOfCivilDay("2026-03-09", "America/New_York").toISOString(), "2026-03-09T04:00:00.000Z");
  assert.equal(civilDateKey(d("2026-03-09T03:59:59Z"), "America/New_York"), "2026-03-08");
});

test("an invalid time zone degrades to UTC instead of throwing", () => {
  const p = parentIepReportPeriodContaining("weekly", d("2026-11-21T12:00:00Z"), "Not/AZone");
  assert.equal(p.timeZone, "UTC");
  assert.equal(p.periodKey, "weekly:2026-11-16");
});

test("the last closed period is the one a bundle is due for", () => {
  const at = d("2026-11-23T00:00:00Z"); // the instant the week closes
  assert.equal(lastClosedParentIepReportPeriod("weekly", at, "UTC").periodKey, "weekly:2026-11-16");
  assert.equal(lastClosedParentIepReportPeriod("weekly", d("2026-11-22T23:59:59Z"), "UTC").periodKey, "weekly:2026-11-09");
  assert.equal(lastClosedParentIepReportPeriod("monthly", d("2026-12-01T00:00:00Z"), "UTC").periodKey, "monthly:2026-11");
  assert.equal(nextParentIepReportDueAt("weekly", d("2026-11-21T12:00:00Z"), "UTC"), "2026-11-23T00:00:00.000Z");
  assert.equal(nextParentIepReportDueAt("monthly", d("2026-11-21T12:00:00Z"), "UTC"), "2026-12-01T00:00:00.000Z");
});

test("a five-week span yields five weekly bundles and the months that closed inside it", () => {
  const after = d("2026-11-02T00:00:00Z");
  const until = d("2026-12-07T00:00:00Z");
  const weekly = closedParentIepReportPeriodsBetween("weekly", after, until, "UTC");
  assert.deepEqual(
    weekly.map((p) => p.periodKey),
    ["weekly:2026-11-02", "weekly:2026-11-09", "weekly:2026-11-16", "weekly:2026-11-23", "weekly:2026-11-30"],
  );
  const monthly = closedParentIepReportPeriodsBetween("monthly", after, until, "UTC");
  assert.deepEqual(monthly.map((p) => p.periodKey), ["monthly:2026-11"]);
  // Nothing closed in an empty interval, and a period closing exactly at
  // `after` belongs to the previous run.
  assert.deepEqual(closedParentIepReportPeriodsBetween("weekly", until, until, "UTC"), []);
});

test("a catch-up run after a long outage is bounded", () => {
  const periods = closedParentIepReportPeriodsBetween("weekly", d("2025-01-01T00:00:00Z"), d("2026-12-07T00:00:00Z"), "UTC", 4);
  assert.equal(periods.length, 4);
  assert.equal(periods[3].periodKey, "weekly:2026-11-30");
});

// ── evidence ────────────────────────────────────────────────────────────────

test("a period with no linked goals says so", () => {
  assert.deepEqual(
    assessParentIepReportEvidence({ linkedGoalCount: 0, sessionCount: 9, goalsWithEvidenceCount: 0 }),
    { state: "no_linked_goals", missing: ["linked_goals"] },
  );
});

test("a low-evidence period names what is missing", () => {
  assert.deepEqual(
    assessParentIepReportEvidence({ linkedGoalCount: 3, sessionCount: 1, goalsWithEvidenceCount: 0 }),
    { state: "low_evidence", missing: ["practice_sessions", "goal_observations"] },
  );
  assert.deepEqual(
    assessParentIepReportEvidence({ linkedGoalCount: 3, sessionCount: 5, goalsWithEvidenceCount: 0 }),
    { state: "low_evidence", missing: ["goal_observations"] },
  );
  assert.deepEqual(
    assessParentIepReportEvidence({ linkedGoalCount: 3, sessionCount: 2, goalsWithEvidenceCount: 1 }),
    { state: "sufficient", missing: [] },
  );
});
