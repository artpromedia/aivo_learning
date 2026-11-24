import test from "node:test";
import assert from "node:assert/strict";
import type { Receipt } from "@aivo/prelearner/domain";
import type {
  LoadedBaselineReadiness,
  ReadinessRequirementEntry,
} from "../src/services/baseline-readiness.js";
import { scopePreparationPolicy } from "../src/services/prelearner-policy.js";

const child = "child-1";
function fixture(source: string, type: string, assessorUserId: string | null) {
  const entry: ReadinessRequirementEntry = {
    requirementId: "req",
    evidenceType: type,
    scope: "member_specific",
    relationshipId: null,
    member: null,
    relationshipStatus: null,
    assessmentStatus: "not_invited",
    completionStatus: "pending",
    syncStatus: "none",
    dueAt: null,
    waiverAllowed: false,
    source,
    blockingReason: "missing",
  };
  return {
    learner: { id: child, parentId: "primary" },
    set: {},
    requirements: [
      {
        id: "req",
        source,
        evidenceType: type,
        assessorUserId,
        relationshipRole: "parent",
      },
    ],
    satisfiedEvidence: [],
    readiness: {
      required: [entry],
      blockers: [{ code: "missing", requirementId: "req" }],
      optional: [],
      nextActions: [],
      canStart: false,
      canFinalize: false,
    },
  } as unknown as LoadedBaselineReadiness;
}
const receipt = {
  source: "family",
  role: "primary",
  respondentId: "primary",
  submissionId: "signed-primary",
  respondentName: "Test parent",
} as Receipt;
test("unresolved co-parent request cannot be credited with the primary person's report", () => {
  assert.equal(
    scopePreparationPolicy(
      fixture("parent", "parent_assessment", null),
      [receipt],
      "family",
    ).readiness.canStart,
    false,
  );
});
test("the same learner's family and district lists are independent", () => {
  assert.equal(
    scopePreparationPolicy(
      fixture("parent", "caregiver_assessment", null),
      [],
      "district",
    ).readiness.canStart,
    true,
  );
  assert.equal(
    scopePreparationPolicy(
      fixture("school", "therapist_assessment", null),
      [],
      "family",
    ).readiness.canStart,
    true,
  );
});
test("the default parent policy is superseded by the source-specific verified coordinator manifest", () => {
  assert.equal(
    scopePreparationPolicy(
      fixture("system", "parent_assessment", "primary"),
      [receipt],
      "family",
    ).readiness.canStart,
    true,
  );
});
test("an explicitly named historical adult must appear in the current manifest in the correct role", () => {
  const current = fixture("parent", "caregiver_assessment", "care");
  assert.equal(
    scopePreparationPolicy(current, [receipt], "family").readiness.canStart,
    false,
  );
  assert.equal(
    scopePreparationPolicy(
      current,
      [{ ...receipt, role: "caregiver", respondentId: "care" }],
      "family",
    ).readiness.canStart,
    true,
  );
});
test("a late change to the adult list cannot rewrite a started preparation; unrelated requirements remain effective", () => {
  assert.equal(
    scopePreparationPolicy(
      fixture("school", "therapist_assessment", "late"),
      [],
      "district",
      true,
    ).readiness.canFinalize,
    true,
  );
  const doc = fixture("school", "iep_document", null);
  assert.equal(
    scopePreparationPolicy(doc, [], "district", true).readiness.canFinalize,
    false,
  );
});
test("an independent governance hold is preserved even when all reports are present", () => {
  const f = fixture("system", "parent_assessment", "primary");
  f.readiness.blockers.push({ code: "guardian_consent_required" });
  assert.equal(
    scopePreparationPolicy(f, [receipt], "family").readiness.canStart,
    false,
  );
});
