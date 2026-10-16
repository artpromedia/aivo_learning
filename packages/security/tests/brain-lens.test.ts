import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BRAIN_LENS_FIELDS,
  assertLensPermissionKeys,
  projectBrainLens,
  lensFieldCapability,
  type EffectiveGrant,
} from "../src/brain-lens.js";

const DOMAINS = ["math", "music"];
const ctx = (over: Partial<Parameters<typeof projectBrainLens>[1]> = {}) => ({
  educationContext: "in_school",
  relationship: "caregiver" as const,
  domains: DOMAINS,
  ...over,
});
const eff = (grants: EffectiveGrant[]) => ({ grants });
const grant = (relationship: string, permissions: string[]): EffectiveGrant =>
  ({ id: `g-${relationship}`, relationship: relationship as EffectiveGrant["relationship"], status: "ACCEPTED", permissions });

test("every registry permission key exists in LEARNER_PERMISSIONS", () => {
  assert.doesNotThrow(() => assertLensPermissionKeys());
});

// §18 row: Parent/guardian sees all fields; revision approve is theirs alone.
test("guardian sees every field; approve + curriculum.pin + export are visible", () => {
  const p = projectBrainLens(eff([]), ctx({ isGuardian: true, relationship: "guardian" }));
  const byId = new Map(p.scope.fields.map((f) => [f.id, f.capability]));
  assert.equal(byId.get("domains.math.estimate"), "edit");
  assert.equal(byId.get("profile.revision.approve"), "edit");
  assert.equal(byId.get("exports.download"), "view");
  assert.equal(byId.get("corrections.submit"), "request");
  assert.equal(p.hiddenCount, 0);
});

// §18 row: Family authority (homeschool) edits curriculum.pin; district view only.
test("family_authority edits curriculum.pin only when homeschool + authority", () => {
  const hs = projectBrainLens(eff([]), ctx({ isGuardian: true, relationship: "guardian", educationContext: "homeschool", familyCurriculumAuthority: true }));
  assert.equal(lensFieldCapability(hs, "curriculum.pin"), "edit");
  const district = projectBrainLens(eff([]), ctx({ isGuardian: true, relationship: "guardian", educationContext: "in_school", familyCurriculumAuthority: false }));
  assert.equal(lensFieldCapability(district, "curriculum.pin"), "view");
});

// §18 row: caregiver gets only shared fields — keys drive the capability.
test("view_only caregiver sees domains but cannot request corrections", () => {
  const p = projectBrainLens(
    eff([grant("caregiver", ["caregiver.progress.view", "caregiver.profile.view"])]),
    ctx({ relationship: "caregiver" }),
  );
  const byId = new Map(p.scope.fields.map((f) => [f.id, f.capability]));
  assert.equal(byId.get("domains.math.estimate"), "view");
  assert.equal(byId.get("corrections.submit"), undefined, "view-only keys never reach request (§18: edits are in-scope, not default)");
  assert.equal(byId.get("clinical.speech"), undefined, "hidden fields are not in scope.fields");
  assert.equal(byId.get("profile.revision.approve"), undefined, "approve stays hidden");
  assert.ok(p.hiddenCount >= 4, "hidden fields are counted");
});

// §18 row: therapist sees therapy + access fields, writes notes/goals.
test("district therapist views therapy scope, edits notes + goals, no approve", () => {
  const p = projectBrainLens(
    eff([grant("district_therapist", ["therapist.profile.view", "therapist.progress.view", "therapist.accommodations.view", "therapist.notes.write", "therapist.goals.view", "therapist.goals.write", "therapist.reports.view"])]),
    ctx({ relationship: "district_therapist" }),
  );
  const byId = new Map(p.scope.fields.map((f) => [f.id, f.capability]));
  assert.equal(byId.get("clinical.speech"), "view");
  assert.equal(byId.get("clinical.therapy_notes"), "edit");
  assert.equal(byId.get("iep.goals"), "edit");
  assert.equal(byId.get("accommodations"), "view");
  assert.equal(byId.get("profile.revision.approve"), undefined, "approve stays hidden for therapists");
  assert.equal(byId.get("exports.download"), "view");
});

// §18 row: therapist without the notes key can still request? No — hidden.
test("therapist missing notes.write cannot submit corrections", () => {
  const p = projectBrainLens(
    eff([grant("district_therapist", ["therapist.profile.view"])]),
    ctx({ relationship: "district_therapist" }),
  );
  assert.equal(lensFieldCapability(p, "corrections.submit"), "hidden");
});

// §18 row: "Edit measured scores" is never edit for anyone — no registry row.
test("no field id names a measured-score edit", () => {
  for (const def of BRAIN_LENS_FIELDS) {
    assert.ok(!/measured|score|mastery/i.test(def.id), `registry must not carry a measured-score field (${def.id})`);
  }
});

// hiddenCount counts, never names.
test("hidden fields are dropped from scope for non-guardians", () => {
  const p = projectBrainLens(
    eff([grant("caregiver", ["caregiver.progress.view"])]),
    ctx({ relationship: "caregiver" }),
  );
  assert.ok(!p.scope.fields.some((f) => f.capability === "hidden"));
  assert.ok(p.hiddenCount > 0);
});
