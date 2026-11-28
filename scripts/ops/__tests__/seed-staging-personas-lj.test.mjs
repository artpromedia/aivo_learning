/**
 * LJ wave staging personas (docs/redteam-learner-journeys-2026-11-28, README 6.6):
 * Persona 2 (`p2LjMotorAccess`) is in the manifest, validates, is a synthetic
 * tenant, and its fixtures carry seeded ids and only real sessions.
 * Persona 1 (`p1LjMathAtGrade5`) is seeded on the WS1 branch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStagingPersonasManifest, validatePersonasManifest } from "../seed-staging-personas.mjs";
import {
  LJ_P2_IDS,
  LJ_PERSONA_KEYS,
  buildLjFixtures,
  ljPersonaActorEmails,
  missingLjFixturePaths,
  validateP2LjMotorAccess,
} from "../seed-staging-personas-lj.mjs";

const manifest = buildStagingPersonasManifest();
const p2 = manifest.learnerJourneyPersonas[LJ_PERSONA_KEYS.persona2];
const session = { cookies: [{ name: "aivo_session", value: "x", domain: "staging.aivolearning.com", path: "/" }], origins: [] };

test("the manifest carries Persona 2 under its LJ key, and Persona 1's key is reserved for WS1", () => {
  assert.equal(LJ_PERSONA_KEYS.persona2, "p2LjMotorAccess");
  assert.equal(LJ_PERSONA_KEYS.persona1, "p1LjMathAtGrade5");
  assert.ok(p2, "p2LjMotorAccess is in learnerJourneyPersonas");
  assert.deepEqual(validatePersonasManifest(manifest), []);
});

test("Persona 2 reads on grade 4 and answers through a partner, but is STANDARD and verbal (B-01)", () => {
  assert.equal(p2.learner.enrolledGrade, "grade_4");
  assert.deepEqual(p2.learner.subjectLevels, { ela: "grade_4", math: "grade_4" });
  assert.equal(p2.learner.functioningLevel, "STANDARD");
  assert.equal(p2.learner.communicationMode, "verbal");
  assert.equal(p2.learner.accessIntake.deviceInteraction, "partner_assisted");
  assert.deepEqual(p2.learner.responseModes, ["partner"]);
  assert.deepEqual(p2.learner.iep, { active: true, accommodations: ["scribe", "extended_time"] });
});

test("Persona 2 has a non-parent caregiver (B-13) and a speech-language pathologist (B-02)", () => {
  assert.equal(p2.caregiver.role, "CAREGIVER");
  assert.equal(p2.caregiver.relationship, "grandparent");
  assert.equal(p2.speechTherapist.role, "THERAPIST");
  assert.equal(p2.speechTherapist.specialty, "speech");
  const ids = [p2.guardian.userId, p2.caregiver.userId, p2.speechTherapist.userId, p2.learner.userId];
  assert.equal(new Set(ids).size, ids.length, "four distinct accounts");
});

test("Persona 2's tenant is synthetic and bridge-enabled, and its ids collide with no P1–P5 id", () => {
  assert.ok(manifest.syntheticTenants.includes(LJ_P2_IDS.tenant));
  assert.ok(manifest.testBridgeTenants.includes(LJ_P2_IDS.tenant));
  // The P1–P5 personas alone (the tenant lists name the LJ tenant on purpose).
  const baseJson = JSON.stringify(manifest.personas);
  for (const id of Object.values(LJ_P2_IDS)) assert.ok(!baseJson.includes(id), `${id} is unique to Persona 2`);
});

test("validation refuses a Persona 2 that would not prove B-01, B-02 or B-13", () => {
  const bad = structuredClone(manifest);
  bad.learnerJourneyPersonas.p2LjMotorAccess.learner.functioningLevel = "PRE_SYMBOLIC";
  assert.ok(validatePersonasManifest(bad).some((e) => e.includes("STANDARD and verbal")));
  const parent = structuredClone(p2);
  parent.caregiver.relationship = "parent";
  assert.ok(validateP2LjMotorAccess(parent).some((e) => e.includes("non-parent")));
  const noSlp = structuredClone(p2);
  noSlp.speechTherapist.specialty = "occupational";
  assert.ok(validateP2LjMotorAccess(noSlp).some((e) => e.includes("speech-language")));
  const realEmail = structuredClone(manifest);
  realEmail.learnerJourneyPersonas.p2LjMotorAccess.caregiver.email = "grandma@example.com";
  assert.ok(validatePersonasManifest(realEmail).some((e) => e.includes("grandma@example.com")));
  const notSynthetic = structuredClone(manifest);
  notSynthetic.syntheticTenants = notSynthetic.syntheticTenants.filter((t) => t !== LJ_P2_IDS.tenant);
  assert.ok(validatePersonasManifest(notSynthetic).some((e) => e.includes("syntheticTenants")));
});

test("LJ fixtures: seeded ids always, sessions only from a sign-in, and every missing actor reported", () => {
  const actors = Object.keys(ljPersonaActorEmails(manifest)).sort();
  assert.deepEqual(actors, ["p2LjCaregiver", "p2LjGuardian", "p2LjLearner", "p2LjSlp"]);
  const empty = buildLjFixtures(manifest);
  assert.deepEqual(empty.actors, {});
  assert.equal(empty.p2LjMotorAccess.learnerId, LJ_P2_IDS.learner);
  assert.equal(empty.p2LjMotorAccess.caregiverUserId, LJ_P2_IDS.caregiver);
  assert.deepEqual(missingLjFixturePaths(empty, manifest).sort(), actors.map((a) => `actors.${a}`));
  const full = buildLjFixtures(manifest, { sessions: Object.fromEntries(actors.map((a) => [a, session])) });
  assert.deepEqual(missingLjFixturePaths(full, manifest), []);
});
