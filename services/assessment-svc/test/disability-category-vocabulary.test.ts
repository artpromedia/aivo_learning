/**
 * EC1 (special-needs DV16): assessment-svc spells IDEA categories as
 * iep-svc's federal baseline does, reads the older spelling as the canonical
 * one, and allows developmental delay from age 3 through 9 only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalDisabilityCategory, developmentalDelayAgeAllowed } from "../src/routes/iep-evaluations.js";
// As spelled in services/iep-svc/src/domain/compliance/packs/federal-baseline.ts.
const FEDERAL_BASELINE_CATEGORIES = [
  "autism", "deaf_blindness", "deafness", "emotional_disturbance", "hearing_impairment",
  "intellectual_disability", "multiple_disabilities", "orthopedic_impairment", "other_health_impairment",
  "specific_learning_disability", "speech_or_language_impairment", "traumatic_brain_injury",
  "visual_impairment", "developmental_delay",
];

test("the older speech category spelling reads as the federal-baseline name", () => {
  assert.equal(canonicalDisabilityCategory("speech_language_impairment"), "speech_or_language_impairment");
  assert.equal(canonicalDisabilityCategory("Speech_Or_Language_Impairment"), "speech_or_language_impairment");
  assert.equal(canonicalDisabilityCategory(42), null);
});

test("every federal-baseline category is spelled the same way here", () => {
  for (const category of FEDERAL_BASELINE_CATEGORIES) {
    assert.equal(canonicalDisabilityCategory(category), category);
  }
});

test("developmental delay applies from age 3 through 9", () => {
  const asOf = new Date("2026-12-05T00:00:00Z");
  assert.equal(developmentalDelayAgeAllowed("2024-01-01", asOf), false);
  assert.equal(developmentalDelayAgeAllowed("2023-12-05", asOf), true);
  assert.equal(developmentalDelayAgeAllowed("2017-01-01", asOf), true);
  assert.equal(developmentalDelayAgeAllowed("2016-12-05", asOf), false);
  assert.equal(developmentalDelayAgeAllowed(null, asOf), true);
});
