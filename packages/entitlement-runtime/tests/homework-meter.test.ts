import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HomeworkActiveTimeMeter,
  InMemoryHomeworkMeterStore,
  computeNonOverlappingEngagedSeconds,
} from "../src/homework-meter.js";
import { LEGACY_PLAN_CATALOG_VERSION, PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";

test("overlap deduplication counts concurrent devices once", () => {
  const existing = [{ startMs: 0, endMs: 60_000 }];
  // Device B runs 30s..90s -> 30s overlaps, only 30s newly charged
  const res = computeNonOverlappingEngagedSeconds(existing, 30_000, 90_000);
  assert.equal(res.chargedSeconds, 30);
  assert.equal(res.overlapSeconds, 30);
});

test("Pro homework meter: 119m -> 1m remaining, 120m -> save & pause, 121m -> refused, regular lessons unaffected", async () => {
  const store = new InMemoryHomeworkMeterStore();
  const meter = new HomeworkActiveTimeMeter(store);
  const anchor = new Date("2026-11-01T00:00:00.000Z");
  const policy = {
    learnerId: "learner-pro",
    planId: "pro" as const,
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionAnchor: anchor,
  };

  // Commit 119 active minutes in 2-minute intervals (59 * 120s + 60s = 7140s)
  let t = new Date("2026-11-10T18:00:00.000Z").getTime();
  for (let i = 0; i < 59; i++) {
    const r = await meter.commitInterval({
      ...policy,
      canonicalSessionId: "hw-1",
      deviceId: "ipad-1",
      idempotencyKey: `k-${i}`,
      intervalStart: new Date(t),
      intervalEnd: new Date(t + 120_000),
      engagement: "engaged_practice",
    });
    assert.equal(r.allowed, true);
    t += 120_000;
  }
  const at119 = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "hw-1",
    deviceId: "ipad-1",
    idempotencyKey: "k-119",
    intervalStart: new Date(t),
    intervalEnd: new Date(t + 60_000),
    engagement: "engaged_practice",
  });
  assert.equal(at119.allowed, true);
  assert.equal(at119.balance.remainingSeconds, 60);
  assert.equal(at119.balance.remainingMinutes, 1);

  // Duplicate retry of k-119 does not double-charge
  const dup = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "hw-1",
    deviceId: "ipad-1",
    idempotencyKey: "k-119",
    intervalStart: new Date(t),
    intervalEnd: new Date(t + 60_000),
    engagement: "engaged_practice",
  });
  assert.equal(dup.code, "DUPLICATE_IGNORED");
  assert.equal(dup.chargedSeconds, 0);
  assert.equal(dup.balance.remainingSeconds, 60);

  // Upload/OCR wait & idle intervals charge 0 seconds
  t += 60_000;
  const ocrWait = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "hw-1",
    deviceId: "ipad-1",
    idempotencyKey: "k-ocr",
    intervalStart: new Date(t),
    intervalEnd: new Date(t + 60_000),
    engagement: "upload_ocr_wait",
  });
  assert.equal(ocrWait.code, "NON_ENGAGED_IGNORED");
  assert.equal(ocrWait.balance.remainingSeconds, 60);

  // 120th minute exhausts monthly allowance, preserves unfinished work, leaves regular lessons open
  const at120 = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "hw-1",
    deviceId: "ipad-1",
    idempotencyKey: "k-120",
    intervalStart: new Date(t),
    intervalEnd: new Date(t + 60_000),
    engagement: "engaged_practice",
  });
  assert.equal(at120.allowed, false);
  assert.equal(at120.code, "HOMEWORK_MONTHLY_LIMIT_REACHED");
  assert.equal(at120.balance.remainingSeconds, 0);
  assert.equal(at120.balance.remainingMinutes, 0);
  assert.equal(at120.balance.workPreserved, true);
  assert.equal(at120.balance.regularLessonsAccessible, true);
  assert.equal(at120.recommendedPlanId, "premium");

  // 121st minute lease attempt is refused cleanly
  const lease121 = await meter.startOrRenewLease({
    ...policy,
    canonicalSessionId: "hw-2",
    at: new Date(t + 65_000),
  });
  assert.equal(lease121.allowed, false);
  assert.equal(lease121.code, "HOMEWORK_MONTHLY_LIMIT_REACHED");
});

test("overlapping heartbeats across two devices count overlapping time only once", async () => {
  const store = new InMemoryHomeworkMeterStore();
  const meter = new HomeworkActiveTimeMeter(store);
  const policy = {
    learnerId: "learner-overlap",
    planId: "pro" as const,
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionAnchor: new Date("2026-11-01T00:00:00.000Z"),
  };

  const base = new Date("2026-11-12T17:00:00.000Z").getTime();
  const r1 = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "sess-web",
    deviceId: "web-chrome",
    idempotencyKey: "ov-1",
    intervalStart: new Date(base),
    intervalEnd: new Date(base + 60_000),
    engagement: "engaged_practice",
  });
  assert.equal(r1.chargedSeconds, 60);

  const r2 = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "sess-ios",
    deviceId: "ios-ipad",
    idempotencyKey: "ov-2",
    intervalStart: new Date(base + 20_000),
    intervalEnd: new Date(base + 80_000),
    engagement: "engaged_practice",
  });
  assert.equal(r2.chargedSeconds, 20);
  assert.equal(r2.dedupedOverlapSeconds, 40);
  assert.equal(r2.balance.committedSeconds, 80);
});

test("mid-session renewal splits seconds across periods without penalizing the new month", async () => {
  const store = new InMemoryHomeworkMeterStore();
  const meter = new HomeworkActiveTimeMeter(store);
  const anchor = new Date("2026-01-31T10:00:00.000Z");
  const policy = {
    learnerId: "learner-split",
    planId: "pro" as const,
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionAnchor: anchor,
  };

  // Crosses Feb 28 10:00:00Z boundary (30s before + 30s after)
  const res = await meter.commitInterval({
    ...policy,
    canonicalSessionId: "sess-boundary",
    idempotencyKey: "split-1",
    intervalStart: new Date("2026-02-28T09:59:30.000Z"),
    intervalEnd: new Date("2026-02-28T10:00:30.000Z"),
    engagement: "engaged_practice",
  });
  assert.equal(res.splitAcrossRenewal, true);
  assert.equal(res.chargedSeconds, 60);
  // Balance at 10:00:30Z reflects ONLY the 30s in the new month
  assert.equal(res.balance.committedSeconds, 30);
  assert.equal(res.balance.remainingSeconds, 7170);
});

test("Premium and legacy Pro (2026-08-15.1) continue past 120 minutes with no quota", async () => {
  const store = new InMemoryHomeworkMeterStore();
  const meter = new HomeworkActiveTimeMeter(store);
  for (const [learnerId, planId, planVersion] of [
    ["prem-1", "premium" as const, PLAN_CATALOG_VERSION],
    ["legacy-pro-1", "pro" as const, LEGACY_PLAN_CATALOG_VERSION],
  ]) {
    const start = await meter.startOrRenewLease({
      learnerId,
      planId,
      planVersion,
      canonicalSessionId: `s-${learnerId}`,
      at: new Date("2026-11-20T18:00:00.000Z"),
    });
    assert.equal(start.allowed, true);
    assert.equal(start.balance.usageLimited, false);
    assert.equal(start.balance.remainingSeconds, null);
  }
});
