/**
 * Unit tests for baseline decision provenance. Pins that a finalized baseline
 * produces an auditable record (decision, evidence, rule version, confidence,
 * effective date) and never diagnostic language.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildBaselineDecisionRecord,
  frustrationToleranceFromRate,
  confidenceFromItems,
} from "../src/services/baseline-decision-provenance.js";

const BASE = {
  learnerId: "lrn-1",
  tenantId: "t-1",
  theta: 0.42,
  itemsAdministered: 9,
  frustrationRate: 0.1,
  modalityFit: [
    { modality: "visual", accuracy: 0.9, n: 5 },
    { modality: "reading", accuracy: 0.5, n: 4 },
  ],
  ruleVersion: "adaptive-baseline-1.0.0",
  effectiveAt: "2026-06-25T00:00:00.000Z",
};

test("frustration tolerance thresholds match the engine", () => {
  assert.equal(frustrationToleranceFromRate(0.5), "low");
  assert.equal(frustrationToleranceFromRate(0.3), "moderate");
  assert.equal(frustrationToleranceFromRate(0.1), "high");
});

test("confidence rises with items administered and is capped", () => {
  assert.ok(confidenceFromItems(12) > confidenceFromItems(6));
  assert.ok(confidenceFromItems(100) <= 0.95);
  assert.ok(confidenceFromItems(0) >= 0.1);
});

test("record captures decision, evidence, rule version, confidence, effective date", () => {
  const rec = buildBaselineDecisionRecord({ ...BASE, deliveryLevel: "on_grade", gradeBand: "3" });
  assert.equal(rec.source, "baseline_theta");
  assert.equal(rec.kind, "structural");
  assert.equal(rec.requiresAck, false);
  assert.ok(rec.fields.includes("curriculum_alignment.delivery_level"));
  assert.equal(rec.evidence.bestModality, "visual");
  assert.equal(rec.evidence.frustrationTolerance, "high");
  assert.equal(rec.evidence.deliveryLevel, "on_grade");
  assert.equal(rec.ruleVersion, "adaptive-baseline-1.0.0");
  assert.equal(rec.effectiveAt, "2026-06-25T00:00:00.000Z");
  assert.ok(rec.confidence > 0 && rec.confidence <= 0.95);
});

test("summary is human-readable, includes the evidence, and is non-diagnostic", () => {
  const rec = buildBaselineDecisionRecord({
    ...BASE,
    deliveryLevel: "on_grade",
    subjectThetas: { math: 0.8, reading: -0.3 },
  });
  assert.match(rec.summary, /θ=0\.42/);
  assert.match(rec.summary, /delivery_level=on_grade/);
  assert.match(rec.summary, /best modality visual/);
  assert.match(rec.summary, /math:0\.8/);
  assert.match(rec.summary, /not a diagnosis/i);
  // No diagnostic CLAIM language (the disclaimer's "not a diagnosis" is fine).
  assert.doesNotMatch(rec.summary, /\b(has|diagnosed with|presents with)\s+(autism|adhd|a disorder|a disabilit)/i);
});

test("record is deterministic for identical input", () => {
  const a = buildBaselineDecisionRecord({ ...BASE, deliveryLevel: "below_grade" });
  const b = buildBaselineDecisionRecord({ ...BASE, deliveryLevel: "below_grade" });
  assert.deepEqual(a, b);
});
