/**
 * IEP-09 (instruction half): on a cut-over tenant, an individualized lesson
 * may bind only a goal of the school version IN FORCE, and the binding
 * records that version. Legacy-plane tenants keep the existing behavior.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { GovernedIepSupports } from "@aivo/db";
import { reconcileHeldIepGoalBinding, resolveApprovedIepGoalObjective, type SessionIepGoalBinding } from "../src/lib/teaching-contract.js";

const lookup = {
  status: "approved",
  revision: { id: "rev-1", profileVersion: 3 },
  requiredAccommodations: ["reduced_motion"],
} as any;

const supportsFor = (versionId: string, goals: GovernedIepSupports["goals"]): GovernedIepSupports => ({
  source: {
    planId: "plan-1",
    versionId,
    versionNumber: versionId === "v2" ? 2 : 1,
    contentHash: `hash-${versionId}`,
    effectiveStart: "2026-09-01",
    effectiveEnd: "2027-08-31",
    activatedAt: "2026-09-01T00:00:00.000Z",
    status: "in_force",
    asOf: "2026-11-21",
  },
  scheduledVersionId: null,
  scheduledEffectiveStart: null,
  accommodations: [],
  goals,
});

const V1_GOAL = "aaaaaaaa-0000-4000-8000-000000000001";
const V2_GOAL = "aaaaaaaa-0000-4000-8000-000000000002";

test("canonical tenant: a goal of the version in force binds, with version provenance and lineage", async () => {
  const result = await resolveApprovedIepGoalObjective({}, {
    tenantId: "t-1",
    learnerId: "l-1",
    iepGoalId: V2_GOAL,
    lookup,
    readIepPlane: async () => "canonical",
    loadCanonicalIepSupports: async () =>
      supportsFor("v2", [{ goalId: V2_GOAL, domain: "math", standardRefs: [], skillRefs: [], continuesGoalId: V1_GOAL }]),
  });
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.equal(result.objective.targetObjectiveId, `iep-goal:${V2_GOAL}`);
  assert.equal(result.binding.iepSourceVersionId, "v2");
  assert.equal(result.binding.iepSourceContentHash, "hash-v2");
  assert.equal(result.binding.continuesGoalId, V1_GOAL);
  // No raw goal text travels in the binding.
  assert.equal(result.binding.baseline, null);
  assert.equal(result.binding.targetCriteria, null);
});

test("canonical tenant: a goal from a superseded version is refused after the amendment", async () => {
  const result = await resolveApprovedIepGoalObjective({}, {
    tenantId: "t-1",
    learnerId: "l-1",
    iepGoalId: V1_GOAL,
    lookup,
    readIepPlane: async () => "canonical",
    loadCanonicalIepSupports: async () =>
      supportsFor("v2", [{ goalId: V2_GOAL, domain: "math", standardRefs: [], skillRefs: [], continuesGoalId: V1_GOAL }]),
  });
  assert.equal(result.status, "refused");
  if (result.status !== "refused") return;
  assert.equal(result.code, "iep_goal_not_found_or_inactive");
  assert.equal(result.reason, "iep_goal_not_in_version_in_force");
});

test("canonical tenant: a retired legacy goal never binds, even if the legacy row is active", async () => {
  const result = await resolveApprovedIepGoalObjective({}, {
    tenantId: "t-1",
    learnerId: "l-1",
    iepGoalId: V1_GOAL,
    lookup,
    readIepPlane: async () => "canonical",
    loadIepGoal: async () => ({ id: V1_GOAL, learnerId: "l-1", iepProfileId: "p", goalText: "x", domain: "math", baseline: null, targetCriteria: null, status: "active" }),
    loadCanonicalIepSupports: async () => ({ ...supportsFor("v1", []), source: null }),
  });
  assert.equal(result.status, "refused");
  if (result.status !== "refused") return;
  assert.equal(result.reason, "no_iep_version_in_force");
});

test("an unreadable plane refuses retryably instead of guessing", async () => {
  const result = await resolveApprovedIepGoalObjective({}, {
    tenantId: "t-1",
    learnerId: "l-1",
    iepGoalId: V1_GOAL,
    lookup,
    readIepPlane: async () => null,
  });
  assert.equal(result.status, "refused");
  if (result.status !== "refused") return;
  assert.equal(result.code, "profile_temporarily_unavailable");
  assert.equal(result.retryable, true);
});

test("legacy tenant: the existing iep_goals binding is unchanged", async () => {
  const result = await resolveApprovedIepGoalObjective({}, {
    tenantId: "t-1",
    learnerId: "l-1",
    iepGoalId: V1_GOAL,
    lookup,
    readIepPlane: async () => "legacy",
    loadIepGoal: async () => ({ id: V1_GOAL, learnerId: "l-1", iepProfileId: "p", goalText: "x", domain: "math", baseline: "b", targetCriteria: "t", status: "active" }),
  });
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.equal(result.binding.iepProfileId, "p");
  assert.equal(result.binding.iepSourceVersionId, undefined);
});

const heldV1: SessionIepGoalBinding = {
  goalId: V1_GOAL,
  iepProfileId: null,
  domain: "math",
  baseline: null,
  targetCriteria: null,
  planRevisionId: "rev-1",
  profileVersion: 3,
  permittedSupports: [],
  iepSourceVersionId: "v1",
  iepSourceContentHash: "hash-v1",
  continuesGoalId: null,
};

test("held binding: unchanged school version keeps the binding", () => {
  const verdict = reconcileHeldIepGoalBinding(heldV1, supportsFor("v1", [{ goalId: V1_GOAL, domain: "math", standardRefs: [], skillRefs: [], continuesGoalId: null }]));
  assert.deepEqual(verdict, { action: "keep" });
});

test("held binding: after an amendment the successor goal is rebound through lineage", () => {
  const verdict = reconcileHeldIepGoalBinding(heldV1, supportsFor("v2", [{ goalId: V2_GOAL, domain: "math", standardRefs: [], skillRefs: [], continuesGoalId: V1_GOAL }]));
  assert.deepEqual(verdict, { action: "rebind", goalId: V2_GOAL });
});

test("held binding: a goal the amendment did not carry forward stops governing", () => {
  const verdict = reconcileHeldIepGoalBinding(heldV1, supportsFor("v2", [{ goalId: V2_GOAL, domain: "reading", standardRefs: [], skillRefs: [], continuesGoalId: null }]));
  assert.deepEqual(verdict, { action: "refuse", reason: "iep_goal_removed_by_amendment" });
});

test("held binding: nothing in force refuses; legacy bindings are untouched", () => {
  assert.deepEqual(reconcileHeldIepGoalBinding(heldV1, { ...supportsFor("v1", []), source: null }), { action: "refuse", reason: "no_iep_version_in_force" });
  assert.deepEqual(reconcileHeldIepGoalBinding({ ...heldV1, iepSourceVersionId: undefined }, { ...supportsFor("v1", []), source: null }), { action: "keep" });
});
