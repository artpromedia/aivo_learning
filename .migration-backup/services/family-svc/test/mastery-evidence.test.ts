/**
 * GL-F09 part 1 (pure): a mastery read may not turn missing evidence into a
 * deficit.
 *
 * The teacher roster averaged `brain_states.mastery_levels` and returned **0**
 * for an empty map, so a learner nobody had assessed was published at "0%
 * mastery" — indistinguishable from one genuinely measured at zero. That 0
 * then drove `level(0) = "new"` AND the attention rule `pct < 40 →
 * "Mastery below 40%, needs support"`, so the absence of data became an
 * assertion that a specific child was struggling. It also entered the class
 * KPI average, dragging it toward zero for every unassessed learner.
 *
 * Design pack D03 states the rule: "Missing evidence is never a deficit",
 * three statuses (measured / insufficient_evidence / stale), `value: null`
 * when insufficient, and two attention lists that are "never merged".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MASTERY_STALE_DAYS,
  averageMastery,
  insufficientEvidence,
  masteryAttention,
  measureMastery,
} from "../src/lib/mastery.js";

const NOW = new Date("2026-09-15T12:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

test("no brain-state row is INSUFFICIENT EVIDENCE, not 0%", () => {
  const m = insufficientEvidence();
  assert.equal(m.status, "insufficient_evidence");
  assert.equal(m.value, null); // the whole finding: never 0
  assert.equal(m.observationCount, 0);
  assert.equal(m.lastObservedAt, null);
});

test("an EMPTY mastery map is insufficient evidence, not 0%", () => {
  for (const levels of [{}, null, undefined, { math: {} }, { math: { frac: "n/a" } }]) {
    const m = measureMastery(levels, daysAgo(1), NOW);
    assert.equal(m.status, "insufficient_evidence", JSON.stringify(levels));
    assert.equal(m.value, null, JSON.stringify(levels));
    assert.equal(m.observationCount, 0);
  }
});

test("a learner genuinely measured at zero is DISTINGUISHABLE from one unmeasured", () => {
  const real = measureMastery({ math: { fractions: 0 } }, daysAgo(1), NOW);
  assert.equal(real.status, "measured");
  assert.equal(real.value, 0); // a real 0 survives
  assert.equal(real.observationCount, 1);

  const unknown = measureMastery({}, daysAgo(1), NOW);
  assert.equal(unknown.value, null);
  // Same rendered number pre-fix; different facts.
  assert.notEqual(real.status, unknown.status);
});

test("measured mastery averages the leaves across both stored scales", () => {
  // 0..1 floats (brain-svc) and 0..100 pcts (completion rollup) coexist.
  const m = measureMastery({ math: { a: 0.8, b: 0.6 }, ela: 70 }, daysAgo(2), NOW);
  assert.equal(m.status, "measured");
  assert.equal(m.value, 70); // (80 + 60 + 70) / 3
  assert.equal(m.observationCount, 3);
  assert.equal(m.ageDays, 2);
});

test("evidence older than the freshness window is STALE, and keeps its real value and age", () => {
  const fresh = measureMastery({ math: 64 }, daysAgo(MASTERY_STALE_DAYS), NOW);
  assert.equal(fresh.status, "measured", "exactly at the bound is still current");

  const stale = measureMastery({ math: 64 }, daysAgo(MASTERY_STALE_DAYS + 1), NOW);
  assert.equal(stale.status, "stale");
  // D03 renders "64% · stale — 21 days old": the value is real, the age says
  // how much to trust it. Stale is NOT the same as unavailable.
  assert.equal(stale.value, 64);
  assert.equal(stale.ageDays, MASTERY_STALE_DAYS + 1);
});

test("undated evidence is reported as measured with a NULL age, not guessed fresh or stale", () => {
  const m = measureMastery({ math: 55 }, null, NOW);
  assert.equal(m.status, "measured");
  assert.equal(m.value, 55);
  assert.equal(m.ageDays, null); // the undated case stays visible
});

// ── the two attention lists, never merged ────────────────────────────────

test("a CURRENT low measurement is measured_difficulty", () => {
  const m = measureMastery({ math: 38 }, daysAgo(1), NOW);
  assert.equal(masteryAttention(m), "measured_difficulty");
});

test("REGRESSION: no evidence is needs_first_evidence, never measured_difficulty", () => {
  // Pre-fix this learner averaged to 0, scored `0 < 40`, and was flagged
  // "Mastery below 40% — needs support" on the strength of no data at all.
  // D03: "needs a first assessment, not intervention."
  assert.equal(masteryAttention(insufficientEvidence()), "needs_first_evidence");
  assert.equal(masteryAttention(measureMastery({}, daysAgo(1), NOW)), "needs_first_evidence");
});

test("a STALE low measurement is neither list — its age is the story", () => {
  const m = measureMastery({ math: 38 }, daysAgo(MASTERY_STALE_DAYS + 30), NOW);
  assert.equal(m.status, "stale");
  // Two-month-old evidence is not a present difficulty to intervene on; the
  // chip says "re-assess suggested" instead.
  assert.equal(masteryAttention(m), null);
});

test("a healthy current measurement needs no attention", () => {
  assert.equal(masteryAttention(measureMastery({ math: 82 }, daysAgo(0), NOW)), null);
});

// ── group averages ───────────────────────────────────────────────────────

test("REGRESSION: the group average excludes unmeasured learners instead of counting them as 0", () => {
  const measurements = [
    measureMastery({ math: 80 }, daysAgo(1), NOW),
    measureMastery({ math: 60 }, daysAgo(1), NOW),
    insufficientEvidence(),
    insufficientEvidence(),
  ];
  const avg = averageMastery(measurements);
  // Pre-fix: (80 + 60 + 0 + 0) / 4 = 35 — a class reported as struggling
  // because half of it had never been assessed.
  assert.equal(avg.pct, 70);
  assert.equal(avg.measured, 2);
  assert.equal(avg.total, 4);
});

test("an average over NO measurements is null, never 0%", () => {
  const avg = averageMastery([insufficientEvidence(), insufficientEvidence()]);
  assert.equal(avg.pct, null);
  assert.equal(avg.measured, 0);
  assert.equal(avg.total, 2);
});

test("stale measurements still count toward a group average", () => {
  // They are real observations; excluding them would understate coverage.
  const avg = averageMastery([
    measureMastery({ math: 90 }, daysAgo(MASTERY_STALE_DAYS + 5), NOW),
    measureMastery({ math: 70 }, daysAgo(1), NOW),
  ]);
  assert.equal(avg.pct, 80);
  assert.equal(avg.measured, 2);
});
