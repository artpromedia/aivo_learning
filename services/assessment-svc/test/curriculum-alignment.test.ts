/**
 * Pure tests for the baseline → curriculum_alignment placement policy
 * (adaptive-learning E2E Sprint 2). No DB / no Fastify, mirroring the
 * adaptive-baseline-runner pattern.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBaselineAlignmentPatch, buildPrekObservationalAlignmentPatch } from "../src/services/curriculum-alignment.js";
import { learnerIsPrek } from "../src/services/prek-observation-evidence.js";

test("derives grade_band from the learner's gradeLevel when alignment has none", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: { framework: "CCSS", districtId: "d-1" },
    gradeLevel: "5",
    theta: -0.5,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.gradeBand, "5");
  // θ -0.5 ⇒ two bands below grade 5.
  assert.equal(r.patch.deliveryLevel, "3");
  assert.equal(r.patch.alignment.grade_band, "5");
  assert.equal(r.patch.alignment.delivery_level, "3");
  assert.equal(r.patch.alignment.delivery_level_source, "baseline_theta");
  // Existing alignment keys are preserved, not clobbered.
  assert.equal(r.patch.alignment.framework, "CCSS");
  assert.equal(r.patch.alignment.districtId, "d-1");
});

test("prefers an already-set alignment grade_band over the raw gradeLevel column", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "4" },
    gradeLevel: "garbage-value",
    theta: 0.5,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.gradeBand, "4");
  assert.equal(r.patch.deliveryLevel, "4"); // on grade at θ ≥ 0.4
});

test("normalizes messy grade strings", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "Grade 3",
    theta: 0.0,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.gradeBand, "3");
  assert.equal(r.patch.deliveryLevel, "2"); // one band below
});

test("clamps delivery level at K", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "1",
    theta: -2.5,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.deliveryLevel, "K");
});

test("returns a typed failure when the grade band is unresolvable — no defaulting", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: null,
    theta: 0.0,
  });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, "grade_band_unresolvable");
  assert.equal(r.rawGradeLevel, null);
});

test("tolerates a non-object currentAlignment (legacy rows)", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: null,
    gradeLevel: "8",
    theta: 1.0,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.alignment.grade_band, "8");
  assert.equal(r.patch.alignment.delivery_level, "8");
});

test("records the theta and a timestamp for auditability", () => {
  const now = new Date("2026-06-10T12:00:00.000Z");
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "6",
    theta: -0.4,
    now,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.alignment.delivery_level_theta, -0.4);
  assert.equal(r.patch.alignment.delivery_level_updated_at, now.toISOString());
});

// ── Wave C (G1): per-subject placement ─────────────────────────────────────

test("subjectThetas produce canonicalised delivery_levels alongside the global level", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "5",
    theta: -0.5,
    subjectThetas: { math: -1.2, ela: 0.5 },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  // Global placement unchanged in semantics.
  assert.equal(r.patch.alignment.delivery_level, "3");
  // Per-subject: math θ -1.2 ⇒ three bands below; ela 0.5 ⇒ on grade,
  // and the ai-svc "ela" domain canonicalises to "reading".
  assert.deepEqual(r.patch.alignment.delivery_levels, { math: "2", reading: "5" });
  assert.equal(r.patch.alignment.delivery_levels_source, "baseline_theta");
  const thetas = r.patch.alignment.delivery_levels_theta as Record<string, number>;
  assert.equal(thetas.math, -1.2);
  assert.equal(thetas.reading, 0.5);
});

test("a re-baseline merges per-subject bands instead of wiping unmeasured subjects", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {
      grade_band: "5",
      delivery_levels: { reading: "5", science: "4" },
      delivery_levels_theta: { reading: 0.5, science: 0.1 },
    },
    gradeLevel: "5",
    theta: -0.2,
    subjectThetas: { math: -0.5 },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.patch.alignment.delivery_levels, {
    reading: "5",
    science: "4",
    math: "3",
  });
  const thetas = r.patch.alignment.delivery_levels_theta as Record<string, number>;
  assert.equal(thetas.reading, 0.5);
  assert.equal(thetas.math, -0.5);
});

test("empty/absent subjectThetas leave the alignment free of per-subject keys", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "4",
    theta: 0.6,
    subjectThetas: {},
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal("delivery_levels" in r.patch.alignment, false);
});

// ── Four-area Discovery (contract §1.2, critic N-C): SEL / Speech ──────────

test("an SEL or Speech θ never becomes a delivery band; academic bands are stamped with the policy", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "5",
    theta: -0.2,
    subjectThetas: { math: -0.5, sel: 0.9, social: 0.9, "Speech & Language Therapy": 0.9 },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.patch.alignment.delivery_levels, { math: "3" });
  assert.deepEqual(r.patch.alignment.delivery_levels_theta, { math: -0.5 });
  assert.equal(r.patch.alignment.delivery_levels_policy, "delivery-policy/1");
});

test("a LEGACY delivery_levels.social / .speech band is ignored and dropped on the next write (N-C)", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {
      grade_band: "5",
      delivery_levels: { social: "2", speech: "3", science: "4" },
      delivery_levels_theta: { social: -1.2, speech: -0.5, science: 0.1 },
    },
    gradeLevel: "5",
    theta: -0.2,
    subjectThetas: { math: -0.5 },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.patch.alignment.delivery_levels, { science: "4", math: "3" });
  assert.deepEqual(r.patch.alignment.delivery_levels_theta, { science: 0.1, math: -0.5 });
  // Even a write that measures no subject stops carrying the ignored keys.
  const globalOnly = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "5", delivery_levels: { social: "2", reading: "4" } },
    gradeLevel: "5",
    theta: 0.5,
  });
  assert.equal(globalOnly.ok, true);
  if (!globalOnly.ok) return;
  assert.deepEqual(globalOnly.patch.alignment.delivery_levels, { reading: "4" });
});

test("the legacy Discovery chapter producer is labelled, never mistaken for kernel output", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "5",
    theta: -0.2,
    subjectThetas: { math: -0.5 },
    source: "discovery_accuracy_logit",
    estimator: "discovery-accuracy-logit/1",
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  // The GLOBAL source stays `baseline_theta`: identity-svc's grade-change
  // re-projection keeps a measured placement only for that value, so a
  // producer label here would reset a Discovery placement to the enrolled
  // grade. The estimator key names the producer instead.
  assert.equal(r.patch.alignment.delivery_level_source, "baseline_theta");
  assert.equal(r.patch.alignment.delivery_levels_source, "discovery_accuracy_logit");
  assert.equal(r.patch.alignment.delivery_level_estimator, "discovery-accuracy-logit/1");
  assert.equal(r.patch.alignment.delivery_levels_estimator, "discovery-accuracy-logit/1");
  // The default stays the server-scored baseline's label.
  const kernel = buildBaselineAlignmentPatch({ currentAlignment: {}, gradeLevel: "5", theta: 0, subjectThetas: { math: 0 } });
  assert.equal(kernel.ok && kernel.patch.alignment.delivery_levels_source, "baseline_theta");
});

test("the global θ and the per-subject θs carry their OWN estimator labels", () => {
  // The adaptive finalizer serves the global θ with one estimator (which can
  // fall back from the posterior to SGD) and measures subjects with the
  // configured per-subject mode — each band records the estimator behind it.
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {},
    gradeLevel: "5",
    theta: 0.2,
    subjectThetas: { math: -0.5 },
    estimator: "elo-sgd-3pl/1.0.0",
    subjectEstimator: "aivo-posterior/1.0.0",
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.alignment.delivery_level_estimator, "elo-sgd-3pl/1.0.0");
  assert.equal(r.patch.alignment.delivery_levels_estimator, "aivo-posterior/1.0.0");
});

test("a write that names no estimator never inherits the previous writer's label", () => {
  const r = buildBaselineAlignmentPatch({
    currentAlignment: {
      grade_band: "5",
      delivery_level_source: "discovery_accuracy_logit",
      delivery_level_estimator: "discovery-accuracy-logit/1",
      delivery_levels: { math: "4" },
      delivery_levels_source: "discovery_accuracy_logit",
      delivery_levels_estimator: "discovery-accuracy-logit/1",
    },
    gradeLevel: "5",
    theta: 0.2,
    subjectThetas: { reading: 0.1 },
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.patch.alignment.delivery_level_source, "baseline_theta");
  assert.equal(r.patch.alignment.delivery_level_estimator, null);
  assert.equal(r.patch.alignment.delivery_levels_source, "baseline_theta");
  assert.equal(r.patch.alignment.delivery_levels_estimator, null);
});

// ── K1: PreK → grade transition on a school-grade finalize ─────────────────

test("K1: a finalize over the PreK interim moves measured_band_extended to the grade band and records prek_transition", () => {
  const interim = buildPrekObservationalAlignmentPatch({
    currentAlignment: { grade_band: "K", framework: "CCSS" },
    now: new Date("2026-09-01T12:00:00.000Z"),
    prekObservation: { statuses: { math: "observed_independent", reading: "emerging" }, evidenceCount: 5 },
  }).alignment;
  assert.equal(interim.measured_band_extended, "PRE_K");
  assert.equal(learnerIsPrek({ gradeLevel: "K", curriculumAlignment: interim }), true, "the interim reads as PreK");

  const now = new Date("2026-11-08T12:00:00.000Z");
  const r = buildBaselineAlignmentPatch({
    currentAlignment: interim,
    gradeLevel: "K",
    theta: 0.1,
    subjectThetas: { math: 0.2 },
    now,
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const a = r.patch.alignment as Record<string, any>;
  assert.equal(r.patch.gradeBand, "K");
  assert.equal(a.measured_band_extended, "K", "the measured band follows the resolved grade band");
  assert.deepEqual(a.prek_transition, {
    at: now.toISOString(),
    from: "prek_observational_interim",
    prek_observation_statuses: { math: "observed_independent", reading: "emerging" },
  });
  // The PreK observation keys stay as history; the placement is the measured one.
  assert.deepEqual(a.prek_observation_status, { math: "observed_independent", reading: "emerging" });
  assert.equal(a.prek_observation_evidence_count, 5);
  assert.equal(a.delivery_level_source, "baseline_theta");
  assert.equal(a.delivery_levels_source, "baseline_theta");
  assert.equal(a.framework, "CCSS");
  // From here on the learner is not PreK: later PreK observations leave the alignment alone.
  assert.equal(learnerIsPrek({ gradeLevel: "K", curriculumAlignment: a }), false);
  assert.equal(learnerIsPrek({ gradeLevel: "PreK", curriculumAlignment: a }), true, "an enrolled PreK grade still reads PreK");
});

test("K1: a finalize with no PreK interim writes neither measured_band_extended nor prek_transition", () => {
  const r = buildBaselineAlignmentPatch({ currentAlignment: { grade_band: "3" }, gradeLevel: "3", theta: 0.0 });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal("measured_band_extended" in r.patch.alignment, false);
  assert.equal("prek_transition" in r.patch.alignment, false);
  // A learner already transitioned keeps the earlier record (no second transition).
  const again = buildBaselineAlignmentPatch({
    currentAlignment: { grade_band: "1", measured_band_extended: "K", prek_transition: { at: "2026-11-08T12:00:00.000Z", from: "prek_observational_interim", prek_observation_statuses: {} } },
    gradeLevel: "1",
    theta: 0.0,
    now: new Date("2027-01-01T00:00:00.000Z"),
  });
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.equal(again.patch.alignment.measured_band_extended, "K", "an earlier transition's record is history, not rewritten");
  assert.equal((again.patch.alignment.prek_transition as any).at, "2026-11-08T12:00:00.000Z");
});
