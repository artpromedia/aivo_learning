/**
 * D-08 — an approved difficulty variation changes the lesson /prepare serves.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeAppliedVariation,
  alignmentWithAppliedVariation,
  appliedVariationRecordedAt,
  renderProfileWithAppliedVariation,
} from "../src/services/applied-variations.js";

const now = new Date("2026-11-27T12:00:00Z");
const learner = (entry: Record<string, unknown>) => ({
  delivery_levels: { math: "4" },
  delivery_level_variations: { math: { fromBand: "4", targetBand: "5", recommendationId: "r1", recordedAt: "2026-11-20T00:00:00Z", ...entry } },
});

test("later_start keeps the from band until the date, then serves the target band", () => {
  const waiting = activeAppliedVariation(learner({ kind: "later_start", afterDate: "2026-12-01" }), "math", now, null);
  assert.deepEqual([waiting?.deferred, waiting?.servedBand], [true, "4"]);
  const due = activeAppliedVariation(learner({ kind: "later_start", afterDate: "2026-11-25" }), "math", now, null);
  assert.deepEqual([due?.deferred, due?.servedBand], [false, "5"]);
  const aligned = alignmentWithAppliedVariation({ delivery_levels: { math: "4", ela: "7" } }, due);
  assert.deepEqual(aligned.delivery_levels, { math: "5", ela: "7" });
});

test("later_start by lesson count waits for that many completed lessons", () => {
  const entry = learner({ kind: "later_start", afterLessons: 3 });
  assert.equal(activeAppliedVariation(entry, "math", now, 2)?.servedBand, "4");
  assert.equal(activeAppliedVariation(entry, "math", now, 3)?.servedBand, "5");
  assert.equal(appliedVariationRecordedAt(entry, "math")?.toISOString(), "2026-11-20T00:00:00.000Z");
});

test("smaller_step stays at the from band and serves chunked steps", () => {
  const v = activeAppliedVariation(learner({ kind: "smaller_step", presentationStep: "half_band" }), "math", now, null);
  assert.deepEqual([v?.servedBand, v?.presentationStep, v?.renderFlags], ["4", "half_band", ["chunking"]]);
  assert.deepEqual(renderProfileWithAppliedVariation({ chunking: false, largeText: true }, v), { chunking: true, largeText: true });
});

test("same_level_with_supports keeps the band and turns its supports into render flags", () => {
  const v = activeAppliedVariation(
    learner({ kind: "same_level_with_supports", addedSupports: ["more_visual_support", "slower_pacing"], structuredSupports: ["read_aloud_emphasis"] }),
    "math",
    now,
    null,
  );
  assert.equal(v?.servedBand, "4");
  assert.deepEqual(v?.renderFlags, ["extraWaitTime", "readAloudAuto", "visualsFirst"]);
});

test("narrower_scope reaches only its own subject", () => {
  const entry = learner({ kind: "narrower_scope", subjectKey: "math", skillStrand: "fractions" });
  const v = activeAppliedVariation(entry, "math", now, null);
  assert.deepEqual([v?.servedBand, v?.skillStrand], ["5", "fractions"]);
  assert.equal(activeAppliedVariation(entry, "ela", now, null), null);
  const otherSubject = learner({ kind: "narrower_scope", subjectKey: "science" });
  assert.equal(activeAppliedVariation(otherSubject, "math", now, null), null);
});

test("no or malformed variation leaves the lesson alone", () => {
  assert.equal(activeAppliedVariation({}, "math", now, null), null);
  assert.equal(activeAppliedVariation(learner({ kind: "bigger_step" }), "math", now, null), null);
  const alignment = { delivery_levels: { math: "4" } };
  assert.equal(alignmentWithAppliedVariation(alignment, null), alignment);
});
