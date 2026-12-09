import { test } from "node:test";
import assert from "node:assert/strict";
import { BASELINE_CORE_V2_GRADE_LADDER } from "@aivo/scoring";
import {
  buildBaselineAlignmentPatch,
  derivePlacementStatusAndReason,
} from "../src/services/curriculum-alignment.js";

const approved = "parent_approved_placement_v2";
const prior = {
  grade_band: "7",
  delivery_levels: { math: "4", reading: "7", science: "5" },
  delivery_levels_status: { math: "sufficient", reading: "sufficient", science: "provisional" },
  delivery_levels_source_by_subject: Object.freeze({
    math: approved, reading: approved, science: "placement_probe",
  }),
};

function repeat(subjectThetas: Record<string, number>, source: "baseline_theta" | "discovery_accuracy_logit" = "baseline_theta") {
  const result = buildBaselineAlignmentPatch({
    currentAlignment: prior,
    gradeLevel: "7",
    theta: 0,
    subjectThetas,
    source,
    ladder: BASELINE_CORE_V2_GRADE_LADDER,
    env: { AIVO_DELIVERY_POLICY: "2" },
    holdPolicyV2ForConsent: true,
    placement: { bankSubjectItemCounts: { math: 8, science: 8, reading: 8 }, placementFloor: 4 },
  });
  assert.ok(result.ok);
  return result.patch.alignment;
}

test("a prior approval does not count toward the next round's held subjects", () => {
  const next = repeat({ Mathematics: 0, reading: 1.65 });
  assert.equal(next.delivery_levels_v2_pending_consent, true);
  assert.deepEqual(next.delivery_levels_shadow, { math: "4", reading: "7" });
  assert.deepEqual(next.delivery_levels_source_by_subject, {
    math: "baseline_theta", reading: "baseline_theta", science: "placement_probe",
  });
  assert.equal(prior.delivery_levels_source_by_subject.reading, approved);
});

test("a remeasured subject no longer reports an earlier provisional probe", () => {
  const next = repeat({ science: 0 });
  assert.deepEqual(derivePlacementStatusAndReason({
    subjectKey: "science", nonAcademic: false, alignment: next,
  }), { status: "sufficient", reason: null });
});

test("a one-subject rewrite names its actual producer and preserves other subjects", () => {
  const next = repeat({ math: 0 }, "discovery_accuracy_logit");
  assert.deepEqual(next.delivery_levels_source_by_subject, {
    math: "discovery_accuracy_logit", reading: approved, science: "placement_probe",
  });
  assert.equal((next.delivery_levels as Record<string, string>).reading, "7");
});

test("observation-only results never replace academic sources", () => {
  const next = repeat({ sel: 1, speech: 0 });
  assert.deepEqual(next.delivery_levels_source_by_subject, prior.delivery_levels_source_by_subject);
});
