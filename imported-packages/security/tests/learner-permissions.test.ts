/**
 * Unit tests for the learner-scoped permission catalogue. Pure functions —
 * no DB or HTTP needed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LEARNER_PERMISSIONS,
  PRESETS,
  getLearnerPermission,
  isValidLearnerPermission,
  permissionsForPreset,
  defaultPermissionsForRelationship,
  sensitiveCategoriesFor,
} from "../src/learner-permissions.js";

test("every catalogue entry has a non-empty validFor list", () => {
  for (const p of LEARNER_PERMISSIONS) {
    assert.ok(p.validFor.length > 0, `${p.key} has empty validFor`);
  }
});

test("preset expansions only include permissions valid for the preset's relationship", () => {
  for (const preset of PRESETS) {
    const keys = permissionsForPreset(preset.key);
    for (const k of keys) {
      const def = getLearnerPermission(k);
      assert.ok(def, `unknown perm ${k} in preset ${preset.key}`);
      if (preset.relationship !== "any") {
        assert.ok(
          def.validFor.includes(preset.relationship),
          `${k} (in preset ${preset.key}) is not valid for ${preset.relationship}`,
        );
      }
    }
  }
});

test("caregiver.full_support is a superset of caregiver.view_only", () => {
  const full = new Set(permissionsForPreset("caregiver.full_support"));
  const view = permissionsForPreset("caregiver.view_only");
  for (const k of view) assert.ok(full.has(k), `${k} missing from full_support`);
});

test("therapist.observer is a subset of therapist.clinical_full", () => {
  const full = new Set(permissionsForPreset("therapist.clinical_full"));
  for (const k of permissionsForPreset("therapist.observer")) {
    assert.ok(full.has(k), `${k} missing from clinical_full`);
  }
});

test("district-only permissions are not valid for parent-invited therapists", () => {
  for (const k of [
    "district.caseload.manage",
    "district.roster.browse",
    "district.classrooms.view",
  ]) {
    assert.equal(isValidLearnerPermission(k, "parent_invited_therapist"), false);
  }
});

test("parent-invited therapist defaults DO NOT include any clinical-write permissions", () => {
  const defaults = new Set(defaultPermissionsForRelationship("parent_invited_therapist"));
  for (const k of [
    "therapist.goals.write",
    "therapist.notes.write",
    "therapist.sessions.write",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ]) {
    assert.equal(defaults.has(k), false, `${k} must not be granted to PIT by default`);
  }
});

test("district therapist defaults include clinical-write permissions", () => {
  const defaults = new Set(defaultPermissionsForRelationship("district_therapist"));
  assert.ok(defaults.has("therapist.notes.write"));
  assert.ok(defaults.has("therapist.sessions.write"));
  assert.ok(defaults.has("therapist.goals.write"));
});

test("caregiver defaults DO NOT include messaging the team or sensitive views", () => {
  const defaults = new Set(defaultPermissionsForRelationship("caregiver"));
  for (const k of [
    "caregiver.message.teacher",
    "caregiver.message.therapist",
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "caregiver.reports.download",
    "caregiver.documents.upload",
    "caregiver.profile.update",
    "caregiver.schedule.manage",
    "caregiver.meetings.attend",
    "caregiver.acknowledge",
  ]) {
    assert.equal(defaults.has(k), false, `${k} must be deny-by-default for caregivers`);
  }
});

test("sensitiveCategoriesFor returns categories declared on the permission", () => {
  const cats = sensitiveCategoriesFor([
    "therapist.notes.write",
    "therapist.support_plan.view",
    "caregiver.dashboard.view",
  ]);
  assert.deepEqual(cats.sort(), ["clinical"]);
});

test("no permission key references an unknown sensitive category", () => {
  const allowed = new Set([
    "clinical",
    "health",
    "iep_record",
    "education_record",
    "legal_consent",
  ]);
  for (const p of LEARNER_PERMISSIONS) {
    if (p.sensitive) {
      assert.ok(allowed.has(p.sensitive), `${p.key} has unknown sensitive category ${p.sensitive}`);
    }
  }
});

test("no caregiver permission grants billing, identity, delegation, deletion, or transfer", () => {
  const denied = ["billing", "delegate", "consent.legal", "delete_learner", "transfer_ownership"];
  for (const p of LEARNER_PERMISSIONS) {
    if (p.validFor.includes("caregiver")) {
      for (const banned of denied) {
        assert.ok(
          !p.key.includes(banned),
          `caregiver permission ${p.key} matches banned token "${banned}"`,
        );
      }
    }
  }
});
