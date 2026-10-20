import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCouponDailySeries, couponSeriesWindowStart, COUPON_SERIES_DAYS } from "../src/lib/coupon-series.js";

const NOW = new Date("2026-10-20T15:30:00Z");

test("coupon series is dense: exactly 30 UTC days ending today, oldest first", () => {
  const series = buildCouponDailySeries([], NOW);
  assert.equal(series.length, COUPON_SERIES_DAYS);
  assert.equal(series[0].day, "2026-09-21");
  assert.equal(series[series.length - 1].day, "2026-10-20");
  for (let i = 1; i < series.length; i++) {
    assert.equal(Date.parse(series[i].day) - Date.parse(series[i - 1].day), 86_400_000);
  }
  // Quiet days are observed zeros, never missing.
  assert.ok(series.every((p) => p.succeeded === 0 && p.failed === 0));
});

test("ledger rows land on their day; sparse days are zero-filled", () => {
  const series = buildCouponDailySeries(
    [
      { day: "2026-09-21", succeeded: 3, failed: "1" },
      { day: "2026-10-05", succeeded: "7", failed: 0 },
      { day: "2026-10-20", succeeded: 1, failed: null },
    ],
    NOW,
  );
  const at = (d: string) => series.find((p) => p.day === d)!;
  assert.deepEqual(at("2026-09-21"), { day: "2026-09-21", succeeded: 3, failed: 1 });
  assert.deepEqual(at("2026-10-05"), { day: "2026-10-05", succeeded: 7, failed: 0 });
  assert.deepEqual(at("2026-10-20"), { day: "2026-10-20", succeeded: 1, failed: 0 });
  assert.deepEqual(at("2026-10-06"), { day: "2026-10-06", succeeded: 0, failed: 0 });
});

test("rows outside the window and junk counts are ignored, never NaN", () => {
  const series = buildCouponDailySeries(
    [
      { day: "2026-09-20", succeeded: 99, failed: 99 },
      { day: "2026-10-01", succeeded: "abc", failed: -4 },
    ],
    NOW,
  );
  assert.equal(series.reduce((s, p) => s + p.succeeded + p.failed, 0), 0);
  assert.ok(series.every((p) => Number.isFinite(p.succeeded) && Number.isFinite(p.failed)));
});

test("window start is 00:00 UTC 29 days before today", () => {
  assert.equal(couponSeriesWindowStart(NOW).toISOString(), "2026-09-21T00:00:00.000Z");
});
