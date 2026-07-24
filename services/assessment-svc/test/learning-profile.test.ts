/**
 * Unit tests for the pure `deriveLearningProfile` helper. No DB / no
 * Fastify wiring — runs regardless of DATABASE_URL (mirrors the
 * iep-packet test pattern).
 *
 * ADR 0009 §4: the subject→modality rollup and the accuracy-as-frustration
 * proxy are RETIRED. These tests pin the honest semantics: no modality claim
 * without modality telemetry, no behavioral claim without explicit signals,
 * and `frustrationSignalExplicit` distinguishing observations from defaults.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveLearningProfile } from "../src/services/learning-profile.js";

test("returns a zero-θ profile for empty input", () => {
  const p = deriveLearningProfile([]);
  assert.equal(p.thetaPlacement, 0);
  assert.equal(p.itemsAdministered, 0);
  assert.deepEqual(p.modalityFit, []);
  // Neutral default, explicitly flagged as NOT an observation.
  assert.equal(p.frustrationTolerance, "moderate");
  assert.equal(p.frustrationSignalExplicit, false);
});

test("never infers modality fit from subject domains (retired inference)", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 9, total: 10, avgLatencyMs: 1200 },
    { domain: "ela", correct: 3, total: 10, avgLatencyMs: 4000 },
    { domain: "speech", correct: 7, total: 10, avgLatencyMs: 2000 },
    { domain: "science", correct: 5, total: 10, avgLatencyMs: 1800 },
  ]);
  // A math chapter says nothing about visual processing: no telemetry → no claim.
  assert.deepEqual(p.modalityFit, []);
  assert.equal(p.itemsAdministered, 40);
});

test("uses per-item latencies (median) when supplied", () => {
  const p = deriveLearningProfile(
    [{ domain: "math", correct: 5, total: 5, avgLatencyMs: 9999 }],
    [800, 900, 1000, 1100, 1200],
  );
  assert.equal(p.processingSpeedMs, 1000);
});

test("falls back to chapter avgLatencyMs when per-item latencies absent", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 5, total: 5, avgLatencyMs: 1500 },
    { domain: "ela", correct: 3, total: 5, avgLatencyMs: 4500 },
  ]);
  // Median of [1500, 4500] is rounded mean = 3000.
  assert.equal(p.processingSpeedMs, 3000);
});

test("low accuracy alone NEVER counts as frustration (retired proxy)", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 1, total: 10 }, // hard content ≠ frustration
    { domain: "ela", correct: 1, total: 10 },
    { domain: "science", correct: 9, total: 10 },
    { domain: "speech", correct: 9, total: 10 },
    { domain: "sel", correct: 9, total: 10 },
  ]);
  assert.equal(p.frustrationRate, 0);
  assert.equal(p.frustrationTolerance, "moderate");
  assert.equal(p.frustrationSignalExplicit, false);
  // Without an explicit signal, run length stays the full chapter count.
  assert.equal(p.attentionRunLength, 5);
});

test("neutral default (not 'high tolerance') when no signals were captured", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 9, total: 10 },
    { domain: "ela", correct: 8, total: 10 },
  ]);
  assert.equal(p.frustrationRate, 0);
  // Absence of evidence is not evidence of high tolerance.
  assert.equal(p.frustrationTolerance, "moderate");
  assert.equal(p.frustrationSignalExplicit, false);
  assert.equal(p.attentionRunLength, 2);
});

test("explicit chapter frustrationRate signals ARE honored", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 9, total: 10, frustrationRate: 0.8 },
    { domain: "ela", correct: 9, total: 10, frustrationRate: 0.7 },
  ]);
  assert.equal(p.frustrationRate, 1);
  assert.equal(p.frustrationTolerance, "low");
  assert.equal(p.frustrationSignalExplicit, true);
});

test("explicit low rates classify high tolerance (observed, not defaulted)", () => {
  const p = deriveLearningProfile([
    { domain: "math", correct: 9, total: 10, frustrationRate: 0 },
    { domain: "ela", correct: 8, total: 10, frustrationRate: 0.1 },
  ]);
  assert.equal(p.frustrationRate, 0);
  assert.equal(p.frustrationTolerance, "high");
  assert.equal(p.frustrationSignalExplicit, true);
});

test("clamps θ to ±2.5", () => {
  const allWrong = deriveLearningProfile([{ domain: "math", correct: 0, total: 10 }]);
  const allRight = deriveLearningProfile([{ domain: "math", correct: 10, total: 10 }]);
  assert.equal(allWrong.thetaPlacement, -2.5);
  assert.equal(allRight.thetaPlacement, 2.5);
});
