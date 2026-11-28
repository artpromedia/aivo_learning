/**
 * D-07 and D-18 unit checks: the studio locale is a BCP-47 code, readability
 * that cannot run fails closed when required, AAC/switch selections are
 * counted apart from production, and a rule with nothing to weigh never passes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Lesson } from "@aivo/lesson-shell";
import { participationGateCheck, studioParticipationCheck } from "../src/services/participation-gate.js";
import { projectLessonShellToEnvelope, runUnifiedEnvelopeGates } from "../src/services/envelope-gate-runner.js";
import { studioLocaleCode } from "../src/services/lesson-studio-plan.js";

const mcq = (id: string, stage: string) => ({
  id, stage, kind: "mcq", prompt: "Pick one", hints: [],
  choices: [{ t: "a", correct: true }, { t: "b" }, { t: "c" }],
});
const order = (id: string, stage: string) => ({
  id, stage, kind: "order", prompt: "Put them in order", hints: [], items: [{ t: "one" }, { t: "two" }, { t: "three" }], answer: [0, 1, 2],
});

test("D-07: the studio locale is a BCP-47 code, never a language name", () => {
  assert.equal(studioLocaleCode("English"), "en");
  assert.equal(studioLocaleCode("Spanish"), "es");
  assert.equal(studioLocaleCode("es"), "es");
  assert.equal(studioLocaleCode(undefined), "en");
  assert.equal(studioLocaleCode("pt_BR"), "pt-br");
});

test("D-18: AAC/switch selections are counted apart and only for an AAC learner", () => {
  const mixed = { steps: [mcq("g", "guided"), mcq("p1", "practice"), order("p2", "practice"), mcq("c", "show")] } as never;
  const standard = participationGateCheck(mixed);
  assert.equal(standard.status, "failed");
  assert.match(standard.note!, /production steps 1\/4/);
  const aac = participationGateCheck(mixed, { aacFirst: true });
  assert.equal(aac.status, "passed", aac.note);
});

test("D-18: a lesson with no assessed step fails closed; it is never served as passed", () => {
  const passiveOnly = { steps: [{ id: "w", stage: "ready", kind: "welcome", prompt: "Hi", hints: [] }, { id: "t", stage: "learn", kind: "teach", prompt: "Look.", hints: [] }] } as never;
  const check = participationGateCheck(passiveOnly);
  assert.equal(check.status, "failed");
  assert.match(check.note!, /participation not run, failing closed/);
});

test("D-18: a studio lesson's mark selections count only for an AAC learner", () => {
  const lesson = { steps: [{ tool: "mark" }, { tool: "mark" }, { tool: "order" }] } as never;
  assert.equal(studioParticipationCheck(lesson).outcome, "failed");
  const aac = studioParticipationCheck(lesson, { aacFirst: true });
  assert.equal(aac.outcome, "passed");
  assert.equal(aac.code, "aac_selections_counted");
  assert.equal(studioParticipationCheck({ steps: [{ tool: "compose" }] } as never).outcome, "not_run");
});

const lesson = {
  title: "Unit Rates",
  objective: "Find the cost of one item",
  why: "Compare prices.",
  already: [],
  byEnd: "You can find the price for one item.",
  skillCode: "CCSS.MATH.7.RP.A.2",
  nextUp: "Compare rates",
  homeworkTie: null,
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "Let us find the cost of one shirt." },
    { id: "s2", stage: "practice", kind: "mcq", prompt: "Two shirts cost 16 dollars. What is 16 / 2?", hints: [], choices: [{ t: "6" }, { t: "8", correct: true }, { t: "10" }] },
    { id: "s3", stage: "practice", kind: "order", prompt: "Put the steps in order.", hints: [], items: [{ t: "Divide" }, { t: "Find the total" }, { t: "Write 8" }], answer: [1, 0, 2] },
  ],
} as unknown as Lesson;

async function readabilityAt(deliveryLevel: string, locale: string) {
  const envelope = projectLessonShellToEnvelope({
    envelopeId: "d07-unit", lesson, targetGrade: "7", deliveryLevel, learnerContextDigest: "a".repeat(64), standardCode: lesson.skillCode,
  });
  const result = await runUnifiedEnvelopeGates({ envelope, requiredAccommodations: [], locale, requireReadability: true });
  return result.envelope.gateReceipts.checks.find((check) => check.gateId === "readability-heuristic");
}

test("D-07: readability that cannot run (a descriptive level or a language name) fails closed when required", async () => {
  const descriptive = await readabilityAt("Grade 4 reading level; Grade 7 objective", "en");
  assert.equal(descriptive?.status, "failed");
  assert.match(descriptive!.note!, /failing closed/);
  const named = await readabilityAt("4", "German");
  assert.equal(named?.status, "failed");
});

test("D-07: a parseable grade and a BCP-47 locale run readability for real", async () => {
  const ran = await readabilityAt("4", "en");
  assert.ok(ran);
  assert.notEqual(ran!.status, "not_run");
  assert.doesNotMatch(ran!.note ?? "", /failing closed/);
});
