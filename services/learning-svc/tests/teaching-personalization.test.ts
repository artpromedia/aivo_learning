/**
 * teaching-program/v1 — prepare-time realization for one learner (B7/I7).
 * Pure: the tutor-svc constraint engine is injected.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { clearTeachingCompileCache, getTemplateById, projectLessonForClient } from "@aivo/lesson-shell";
import {
  realizeTeachingForLearner,
  setTeachingInterestResolverForTests,
} from "../src/services/teaching-personalization.js";

const template = getTemplateById("nova.unit-fractions.v1")!;
const base = { template, tenantId: "t-synthetic", tutorSlug: "nova", enrolledGrade: "3" };

afterEach(() => {
  setTeachingInterestResolverForTests(null);
  clearTeachingCompileCache();
});

test("the registered unit-fractions template is a teaching-program template", () => {
  assert.ok(template, "nova.unit-fractions.v1 is registered");
  assert.deepEqual(template.teaching, { programId: "nova.unit-fractions", programVersion: 1 });
});

test("two matched learners with different permitted interests get different realizations of the same objective", async () => {
  setTeachingInterestResolverForTests(async ({ learnerId, candidateSlugs }) => {
    assert.deepEqual(candidateSlugs, ["apples", "fruit", "oranges", "trains"]);
    return learnerId === "learner-trains" ? { slug: "trains", source: "profile" } : { slug: "oranges", source: "profile" };
  });
  // Concurrently, then swapped.
  const [t1, o1] = await Promise.all([
    realizeTeachingForLearner({ ...base, learnerId: "learner-trains" }),
    realizeTeachingForLearner({ ...base, learnerId: "learner-oranges" }),
  ]);
  const [o2, t2] = await Promise.all([
    realizeTeachingForLearner({ ...base, learnerId: "learner-oranges" }),
    realizeTeachingForLearner({ ...base, learnerId: "learner-trains" }),
  ]);
  assert.equal(t1!.receipt.contextId, "trains.cargo-panel");
  assert.equal(o1!.receipt.contextId, "oranges.sectors");
  assert.deepEqual(t1!.template.lesson, t2!.template.lesson);
  assert.deepEqual(o1!.template.lesson, o2!.template.lesson);
  assert.notDeepEqual(t1!.template.lesson.steps, o1!.template.lesson.steps);
  assert.equal(t1!.template.lesson.teaching!.targetSkillId, o1!.template.lesson.teaching!.targetSkillId);
  assert.equal(t1!.receipt.reason, "interest_match");
  // The receipt and the wire carry no learner identity.
  const persisted = JSON.stringify(t1!.receipt);
  assert.ok(!persisted.includes("learner-trains"));
  assert.ok(!JSON.stringify(projectLessonForClient(t1!.template.lesson)).includes("learner-trains"));
});

test("an unreachable constraint engine serves the qualified neutral realization, honestly", async () => {
  setTeachingInterestResolverForTests(async () => null);
  const r = await realizeTeachingForLearner({ ...base, learnerId: "learner-x" });
  assert.equal(r!.receipt.contextId, "neutral.bar");
  assert.equal(r!.receipt.decisionStatus, "unavailable");
  assert.equal(r!.receipt.reason, "no_interest");
  // Complete teaching is still served: explanation, worked model, guided, independent.
  const ids = r!.template.lesson.steps.map((s) => s.id);
  for (const id of ["uf-explain", "uf-model", "uf-guided-1", "uf-show"]) assert.ok(ids.includes(id), id);
});

test("a throwing engine never blocks the lesson", async () => {
  setTeachingInterestResolverForTests(async () => {
    throw new Error("boom");
  });
  const r = await realizeTeachingForLearner({ ...base, learnerId: "learner-x" });
  assert.equal(r!.receipt.contextId, "neutral.bar");
});

test("an older learner with a train interest gets the age-respectful rail realization; a sound-sensitive child gets quiet trains", async () => {
  setTeachingInterestResolverForTests(async () => ({ slug: "trains", source: "profile" }));
  const teen = await realizeTeachingForLearner({ ...base, learnerId: "l", enrolledGrade: "7" });
  assert.equal(teen!.receipt.contextId, "trains.rail-logistics");
  assert.equal(teen!.receipt.register, "teen");
  setTeachingInterestResolverForTests(async () => ({ slug: "trains", source: "profile", needsQuiet: true }));
  const quiet = await realizeTeachingForLearner({ ...base, learnerId: "l" });
  assert.equal(quiet!.receipt.quiet, true);
  assert.ok(quiet!.receipt.contextId.startsWith("trains."));
});

test("legacy templates are untouched", async () => {
  const legacy = getTemplateById("nova.comparing-fractions.v1")!;
  assert.equal(await realizeTeachingForLearner({ ...base, template: legacy, learnerId: "l" }), null);
});

test("a teen on foundational content gets the teen train art, including neutral fallback and cache replay", async () => {
  const dateOfBirth = new Date(Date.UTC(new Date().getUTCFullYear() - 15, 0, 1));
  const input = { ...base, learnerId: "learner-older", dateOfBirth };
  setTeachingInterestResolverForTests(async (request) => {
    assert.equal("dateOfBirth" in request, false);
    return { slug: "trains", source: "profile" };
  });
  const teen = await realizeTeachingForLearner(input);
  const child = await realizeTeachingForLearner({ ...input, dateOfBirth: new Date(Date.UTC(new Date().getUTCFullYear() - 10, 0, 1)) });
  const replay = await realizeTeachingForLearner(input);
  assert.equal(teen!.receipt.register, "teen");
  assert.equal(teen!.receipt.contextId, "trains.rail-logistics");
  assert.equal(child!.receipt.contextId, "trains.cargo-panel");
  assert.notEqual(teen!.receipt.cacheKey, child!.receipt.cacheKey);
  assert.deepEqual(replay!.template.lesson, teen!.template.lesson);
  assert.equal(JSON.stringify(teen!.receipt).includes(dateOfBirth.toISOString()), false);
  setTeachingInterestResolverForTests(async () => null);
  const neutral = await realizeTeachingForLearner(input);
  assert.equal(neutral!.receipt.register, "teen");
  assert.equal(neutral!.receipt.contextId, "neutral.bar");
  assert.equal(neutral!.template.lesson.teaching!.targetSkillId, teen!.template.lesson.teaching!.targetSkillId);
});
