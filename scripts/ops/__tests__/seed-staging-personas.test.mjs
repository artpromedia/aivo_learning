/**
 * D-02: E2E_PERSONA_FIXTURES_JSON is built from the seeded persona ids, takes
 * session state and staging-generated content only from what it is given, and
 * reports every required value that is still missing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPersonaFixtures,
  buildStagingPersonasManifest,
  missingFixturePaths,
  personaActorEmails,
  validatePersonasManifest,
} from "../seed-staging-personas.mjs";

const manifest = buildStagingPersonasManifest();
const session = { cookies: [{ name: "aivo_session", value: "x", domain: "staging.aivolearning.com", path: "/" }], origins: [] };
const work = { prompt: "p", controls: [{ label: "l", kind: "button" }] };
const content = {
  timedOnboarding: { email: "t@staging.aivo.invalid", password: "pw", emailCode: "000000", actions: [{ by: "button", name: "Next", action: "click" }] },
  p1: {
    signupEmail: "s@staging.aivo.invalid", signupPassword: "pw", emailCode: "000000", discovery: [work], lesson: "L",
    wrongWork: work, revisedWork: work, masteryLessons: [{ name: "M", steps: [work] }], offlineLessons: ["O"],
    explainer: [{ lesson: "E", locale: "es", caption: "c" }], difficultyTitle: "D", placementTitle: "P",
    followUpLesson: "F", approvedLevel: "4", lessonSteps: [{ id: "s1" }],
    learnerId: "content-must-not-win",
  },
  p2: {
    districtInvite: "i", newPassword: "pw", rosterCsv: "csv", emailCode: "000000", badge: "b", goal: "g", meetingId: "m", prescriptionId: "r",
    assignment: { skillCode: "k", standard: "st", subject: "math" },
  },
  p3: { sponsorHome: "/sponsor" },
  p4: { stageLesson: "S", lesson: "L", scanSequence: ["a"] },
};

test("the manifest validates and every persona address is undeliverable", () => {
  assert.deepEqual(validatePersonasManifest(manifest), []);
  const bad = structuredClone(manifest);
  bad.personas.P1.guardian.email = "real.person@example.com";
  assert.ok(validatePersonasManifest(bad).some((e) => e.includes("real.person@example.com")));
});

test("seeded ids fill PersonaData and win over the content file", () => {
  const data = buildPersonaFixtures(manifest, { content, password: "persona-password-1234" });
  const { P1, P2, P3, P5 } = manifest.personas;
  assert.equal(data.p1.learnerId, P1.learner.learnerId);
  assert.equal(data.p2.assignment.classroomId, P2.classRoster.classId);
  assert.equal(data.p2.assignment.skillCode, "k", "content fills what the seed cannot know");
  assert.equal(data.p2.teacherEmail, P2.staff.teacher.email);
  assert.equal(data.p3.voucher, P3.voucherCode);
  assert.deepEqual([data.p5.learnerId, data.p5.siblingId], P5.learners.map((l) => l.learnerId));
});

test("nothing is invented: without content or sessions every such value is reported missing", () => {
  const missing = missingFixturePaths(buildPersonaFixtures(manifest), manifest);
  assert.ok(missing.includes("p1.discovery"));
  assert.ok(missing.includes("p2.rosterCsv"));
  for (const actor of Object.keys(personaActorEmails(manifest))) assert.ok(missing.includes(`actors.${actor}`), actor);
  assert.ok(!missing.includes("p1.learnerId"));
});

test("with content and a signed-in session for every actor, the fixtures are complete", () => {
  const sessions = Object.fromEntries(Object.keys(personaActorEmails(manifest)).map((a) => [a, session]));
  const data = buildPersonaFixtures(manifest, { content, sessions, password: "persona-password-1234" });
  assert.deepEqual(missingFixturePaths(data, manifest), []);
  assert.equal(Object.keys(data.actors).length, 15);
});
