/**
 * C4: the learning-profile grade helper (apps/web/src/components/parent/
 * learning-profile/grade-label.ts, read by the native LearningProfile screen
 * through `@/`) must word every grade the way the shared roster formatter
 * (`formatGradeBand`, presentation.ts) does. It differs only where the profile
 * needs it to: the "unspecified" sentinel is absence, and "PK" is Pre-K.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatGradeBand } from "../presentation.ts";
import { profileGradeLabel } from "../../../web/src/components/parent/learning-profile/grade-label.ts";

const SHARED = [
  "4", "Grade 4", "Grade Grade 4", "Grades 3–5", "3-5", "3 - 5", "g35", "g912", "5th", "12",
  "K", "k", "K-2", "k2", "PreK", "pre-k", "Transition", "Kindergarten", "123", 4, null, undefined, "", "   ",
  // The bands the web parent roster cards carry (learner-dto gradeBand, the
  // family-svc detail's gradeBandLabel): worded the same way on web and native.
  "6-8", "9-12", "Grade 12", "Pre-K",
];

test("profileGradeLabel agrees with formatGradeBand on the shared vocabulary", () => {
  for (const raw of SHARED) {
    assert.deepEqual(profileGradeLabel(raw), formatGradeBand(raw), `input ${JSON.stringify(raw)}`);
  }
});

test("the profile-only rules: the sentinel is absence and PK is Pre-K", () => {
  assert.equal(profileGradeLabel("unspecified"), null);
  assert.equal(profileGradeLabel("Unknown"), null);
  assert.deepEqual(formatGradeBand("unspecified"), { key: "asIs", text: "unspecified" });
  assert.deepEqual(profileGradeLabel("PK"), { key: "preK" });
  for (const raw of ["PRE_K", "Pre K", "Pre-Kindergarten", "preschool"]) {
    assert.deepEqual(profileGradeLabel(raw), { key: "preK" }, `input ${raw}`);
  }
});
