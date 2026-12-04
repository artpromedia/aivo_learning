/**
 * The care-team (contributors) stage of the onboarding projection, through
 * the pure core. No database.
 *
 * Pinned:
 *   - nobody required and nobody invited: the stage is OPTIONAL, not
 *     complete. `every` over an empty list used to report it complete, so the
 *     setup home filed "Care team" under Complete with no way to invite;
 *   - an optional contributor who has not submitted keeps it optional; one
 *     who has submitted completes it; a waived entry is nobody's
 *     contribution and does not;
 *   - a required contributor still gates the stage exactly as before;
 *   - in every "just you" case, canStartBaseline, currentStage and nextAction
 *     are what they were: an optional stage never becomes the current one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateOnboardingProjection, type OnboardingProjectionInputs } from "../src/services/onboarding-projection.js";
import type { BaselineReadinessProjection, ReadinessRequirementEntry } from "../src/services/baseline-readiness.js";

const PARENT_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-04T12:00:00.000Z");

function entry(over: Partial<ReadinessRequirementEntry> = {}): ReadinessRequirementEntry {
  return {
    requirementId: "req-parent",
    evidenceType: "parent_assessment",
    scope: "primary_parent",
    relationshipId: null,
    member: { id: PARENT_ID, displayName: "Parent", role: "parent", discipline: null },
    relationshipStatus: "accepted",
    assessmentStatus: "completed",
    syncStatus: "canonical_complete",
    completionStatus: "completed",
    dueAt: null,
    waiverAllowed: false,
    source: "parent",
    blockingReason: null,
    ...over,
  };
}

function teacher(over: Partial<ReadinessRequirementEntry> = {}): ReadinessRequirementEntry {
  return entry({
    requirementId: "req-teacher",
    evidenceType: "teacher_assessment",
    scope: "member",
    relationshipId: "rel-teacher",
    member: { id: "22222222-2222-4222-8222-222222222222", displayName: "Ms Rivera", role: "teacher", discipline: null },
    assessmentStatus: "invited",
    syncStatus: "none",
    completionStatus: "pending",
    waiverAllowed: true,
    ...over,
  });
}

function readiness(over: Partial<BaselineReadinessProjection>): BaselineReadinessProjection {
  return {
    learnerId: "learner-1",
    requirementSetId: "rs-1",
    requirementSetVersion: 1,
    policyHash: "h",
    canStart: true,
    canFinalize: true,
    status: "ready",
    required: [entry()],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: NOW.toISOString(),
    readinessVersion: "baseline-readiness-2.0",
    ...over,
  };
}

function inputs(r: BaselineReadinessProjection): OnboardingProjectionInputs {
  return {
    learner: { id: "learner-1", gradeLevel: "6", parentId: PARENT_ID },
    readiness: r,
    satisfiedEvidence: [],
    officialRecord: { reviewedEvidenceCount: 0, hasPendingIngestion: false },
    activeBaselineSession: null,
    run: null,
    currentProfileRevision: null,
    brain: null,
    now: NOW,
  };
}

const stage = (p: ReturnType<typeof evaluateOnboardingProjection>, id: string) => p.stages.find((s) => s.id === id)!;

test("just you, nobody invited: the care team is optional, and the baseline is next", () => {
  const p = evaluateOnboardingProjection(inputs(readiness({})));
  assert.equal(stage(p, "parent_assessment").status, "complete");
  assert.equal(stage(p, "contributors").status, "optional");
  assert.deepEqual(stage(p, "contributors").blockers, []);
  assert.deepEqual(p.contributors, []);
  // Unchanged by the stage being optional rather than complete.
  assert.equal(p.canStartBaseline, true);
  assert.equal(p.currentStage, "baseline");
  assert.equal(p.nextAction, "start_baseline");
});

test("an optional contributor who has not submitted keeps the care team optional", () => {
  const p = evaluateOnboardingProjection(inputs(readiness({ optional: [teacher()], status: "ready_optional_pending" })));
  assert.equal(stage(p, "contributors").status, "optional");
  assert.equal(p.contributors.length, 1);
  assert.equal(p.contributors[0].required, false);
  assert.equal(p.currentStage, "baseline");
  assert.equal(p.nextAction, "start_baseline");
});

test("an optional contributor's submitted assessment completes the care team", () => {
  const p = evaluateOnboardingProjection(
    inputs(
      readiness({
        optional: [teacher({ assessmentStatus: "completed", syncStatus: "canonical_complete", completionStatus: "completed" })],
      }),
    ),
  );
  assert.equal(stage(p, "contributors").status, "complete");
  assert.equal(p.currentStage, "baseline");
  assert.equal(p.nextAction, "start_baseline");
});

test("a waived contributor is nobody's contribution: the care team stays optional", () => {
  const p = evaluateOnboardingProjection(
    inputs(readiness({ optional: [teacher({ completionStatus: "waived" })] })),
  );
  assert.equal(stage(p, "contributors").status, "optional");
});

test("a required contributor still gates the care team and becomes the current stage", () => {
  const required = teacher({ blockingReason: "required_invite_pending" });
  const p = evaluateOnboardingProjection(
    inputs(
      readiness({
        canStart: false,
        canFinalize: false,
        status: "waiting_for_required_inputs",
        required: [entry(), required],
        blockers: [{ code: "required_invite_pending", requirementId: "req-teacher", role: "teacher" }],
      }),
    ),
  );
  assert.equal(stage(p, "contributors").status, "blocked");
  assert.deepEqual(stage(p, "contributors").blockers, ["required_invite_pending"]);
  assert.equal(p.currentStage, "contributors");
  assert.equal(p.nextAction, "resolve_required_contributors");
  assert.equal(p.canStartBaseline, false);
});

test("a required contributor who has submitted completes the care team", () => {
  const p = evaluateOnboardingProjection(
    inputs(
      readiness({
        required: [entry(), teacher({ assessmentStatus: "completed", syncStatus: "canonical_complete", completionStatus: "completed" })],
      }),
    ),
  );
  assert.equal(stage(p, "contributors").status, "complete");
  assert.equal(p.currentStage, "baseline");
});

test("before the parent assessment, the empty care team is optional and the parent assessment is current", () => {
  const p = evaluateOnboardingProjection(
    inputs(
      readiness({
        canStart: false,
        canFinalize: false,
        status: "waiting_for_required_inputs",
        required: [entry({ assessmentStatus: "in_progress", syncStatus: "none", completionStatus: "pending" })],
        blockers: [{ code: "required_assessment_incomplete", requirementId: "req-parent", role: "parent" }],
      }),
    ),
  );
  assert.equal(stage(p, "contributors").status, "optional");
  assert.equal(p.currentStage, "parent_assessment");
  assert.equal(p.nextAction, "complete_parent_assessment");
});
