/**
 * D-02: E2E_PERSONA_FIXTURES_JSON is built from the seeded persona ids, takes
 * session state and staging-generated content only from what it is given, and
 * reports every required value that is still missing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LJ_PERSONA_IDS,
  LJ_REQUIRED_FIXTURE_PATHS,
  allPersonaActorEmails,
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

// LJ wave, Persona 1 (docs/redteam-learner-journeys-2026-11-28/README.md 6.6).
test("LJ Persona 1 is a grade-7 learner at grade-5 math in the Spanish-speaking P1 family", () => {
  const p1 = manifest.ljPersonas.p1LjMathAtGrade5;
  assert.equal(p1.learner.learnerId, LJ_PERSONA_IDS.p1LjMathAtGrade5.learnerId);
  assert.equal(p1.learner.enrolledGrade, "grade_7");
  assert.deepEqual(p1.learner.subjectLevels, { math: "grade_5", ela: "grade_7" });
  assert.deepEqual(p1.learner.iep, { active: true, accommodations: ["read_aloud", "extended_time"] });
  assert.deepEqual(p1.learner.interests, ["soccer"]);
  assert.equal(p1.tenantId, manifest.personas.P1.tenantId);
  assert.equal(p1.guardianUserId, manifest.personas.P1.guardian.userId);
  assert.equal(manifest.personas.P1.guardian.locale, "es");
  assert.deepEqual(p1.expectedFirstMathLesson, { targetGrade: "7", deliveryLevel: "5", readabilityCeilingFk: 6.5 });
  assert.match(p1.learner.email, /@staging\.aivo\.invalid$/);
});

test("LJ Persona 1 validation catches a wrong level, a missing support and a reused id", () => {
  const wrongMath = structuredClone(manifest);
  wrongMath.ljPersonas.p1LjMathAtGrade5.learner.subjectLevels.math = "grade_4";
  assert.ok(validatePersonasManifest(wrongMath).some((e) => e.includes("grade_5 math")));
  const noReadAloud = structuredClone(manifest);
  noReadAloud.ljPersonas.p1LjMathAtGrade5.learner.iep.accommodations = ["extended_time"];
  assert.ok(validatePersonasManifest(noReadAloud).some((e) => e.includes("read_aloud")));
  const reused = structuredClone(manifest);
  reused.ljPersonas.p1LjMathAtGrade5.learner.learnerId = manifest.personas.P1.learner.learnerId;
  assert.ok(validatePersonasManifest(reused).some((e) => e.includes("already used by P1-P5")));
  const missing = structuredClone(manifest);
  delete missing.ljPersonas;
  assert.ok(validatePersonasManifest(missing).includes("missing LJ persona p1LjMathAtGrade5"));
});

test("LJ Persona 1 fixtures: the seed fills the learner id and the actor signs in, but only --lj requires them", () => {
  assert.equal(allPersonaActorEmails(manifest).p1LjLearner, manifest.ljPersonas.p1LjMathAtGrade5.learner.email);
  assert.equal(personaActorEmails(manifest).p1LjLearner, undefined, "the S1-S16 actor set is unchanged");
  const data = buildPersonaFixtures(manifest, { content: { p1Lj: { learnerId: "content-must-not-win" } } });
  assert.equal(data.p1Lj.learnerId, manifest.ljPersonas.p1LjMathAtGrade5.learner.learnerId);
  assert.equal(data.p1Lj.expected.deliveryLevel, "5");
  const plain = missingFixturePaths(data, manifest);
  assert.ok(!plain.some((p) => p.startsWith("p1Lj.") || p === "actors.p1LjLearner"));
  const lj = missingFixturePaths(data, manifest, { lj: true });
  assert.deepEqual(lj.filter((p) => p.startsWith("p1Lj.") || p === "actors.p1LjLearner"), [
    "p1Lj.discovery", "p1Lj.mathLesson", "p1Lj.mathLoadBand", "actors.p1LjLearner",
  ]);
  const complete = buildPersonaFixtures(manifest, {
    content: { p1Lj: { discovery: [work], mathLesson: "M5", mathLoadBand: { deliveryLevel: "5", maxOperand: 100 } } },
    sessions: { p1LjLearner: session },
  });
  assert.deepEqual(missingFixturePaths(complete, manifest, { lj: true }).filter((p) => LJ_REQUIRED_FIXTURE_PATHS.includes(p)), []);
});
