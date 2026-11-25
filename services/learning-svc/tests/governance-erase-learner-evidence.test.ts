/**
 * Learner lifecycle coverage for the shared-DB tables the N5 inventory
 * assigns to learning-svc but its lifecycle did not reach: kindergarten step
 * answers and try-at-home acknowledgements (0401), math surface attempts and
 * their ink artifacts (0398), baseline skill evidence (0387), PreK / K
 * observation evidence (0396 / 0400) and educational speech probes with
 * their specialist reviews (0397). On real Postgres through `learningData`,
 * the shared-DB subscriber behind /__governance/export and /__governance/erase:
 *
 *   1. export carries every class with its reviewed projection and never the
 *      idempotency keys, digests, body hashes or the adults' user ids;
 *   2. erase deletes and counts every class (children first: the artifact
 *      review before the step answer it points at, the ink artifact before
 *      its attempt, the probe review before its probe);
 *   3. a sibling learner's rows in the same tenant are untouched.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const SECRET_MARK = "synthetic-secret-" + randomUUID();

async function seedLearner(s: any, db: any, tenantId: string, label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [parent] = await db.insert(s.users).values({ tenantId, name: `${label} Parent`, role: "PARENT", email: `${label}-p-${stamp}@test.local` } as any).returning();
  const [kid] = await db.insert(s.users).values({ tenantId, name: `${label} Kid`, role: "LEARNER", email: `${label}-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: `${label} Kid`, gradeLevel: "K" } as any).returning();
  return { learnerId: learner.id as string, parentId: parent.id as string };
}

/** One row of every newly covered class for this learner. */
async function seedEvidence(s: any, db: any, tenantId: string, learnerId: string, adultId: string) {
  const sessionId = randomUUID();
  const [answer] = await db
    .insert(s.tutorKStepAnswers)
    .values({
      tenantId, learnerId, sessionId, planId: randomUUID(), planVersion: 1, stepId: "seg-1:count", activityId: "count",
      contentPackId: "k-math", contentPackVersion: "1.0.0", skillId: "k.count", phase: "guided_practice",
      interaction: "multiple_choice", attemptNo: 1, result: "correct", response: { choiceId: "three" },
      responseDigest: "d".repeat(64),
    } as any)
    .returning();
  await db.insert(s.tutorKArtifactReviews).values({
    tenantId, learnerId, answerId: answer.id, sessionId, stepId: "seg-1:count", artifactKind: "photo",
    artifactKey: "b".repeat(64), reviewerId: adultId, reviewerRelationship: "guardian", seen: true,
  } as any);
  await db.insert(s.tutorKTryAtHomeAcks).values({
    tenantId, learnerId, taskId: "k-math@1.0.0:transfer", outcome: "tried", acknowledgedByUserId: adultId, acknowledgedByRole: "PARENT",
  } as any);
  const attemptId = randomUUID();
  await db.insert(s.mathSurfaceAttempts).values({
    id: attemptId, tenantId, learnerId, taskId: "fractions.halves", taskVersion: 1, catalogueVersion: "v1",
    instructionalBand: "K", instructionalSource: "enrolled", status: "answered", response: { value: "1/2" }, verdict: "correct",
    answerIdempotencyKey: `${SECRET_MARK}-answer-${learnerId}`, answerBodyHash: "e".repeat(64), createdByUserId: adultId, answeredAt: new Date(),
  } as any);
  await db.insert(s.mathSurfaceArtifacts).values({
    attemptId, tenantId, learnerId, schemaVersion: "ink/1", completion: "complete", payload: { strokes: [] }, byteSize: 12, savedByUserId: adultId,
  } as any);
  await db.insert(s.baselineSkillEvidence).values({
    tenantId, learnerId, sessionId: randomUUID(), subject: "math", graphSkillId: "k.count", itemKey: `item-${randomUUID()}`, outcome: "incorrect",
  } as any);
  await db.insert(s.prekObservationEvidence).values({
    tenantId, learnerId, graphId: "k12w5-prek-math", skillId: "prek.count", subject: "math", level: "prompted",
    observerRole: "PARENT", observerUserId: adultId, source: "adult_observation", note: "Counted to three with a cue.",
    idempotencyKey: `${SECRET_MARK}-obs-${learnerId}`, observedAt: new Date(),
  } as any);
  const [probe] = await db
    .insert(s.speechEducationalProbes)
    .values({
      tenantId, learnerId, probeKey: "receptive.follow_direction.one_step", probeVersion: 1, domain: "receptive",
      taskKind: "follow_direction", outcome: "observed", assistanceLevel: "independent", administeredBy: adultId,
      administeredRole: "PARENT", idempotencyKey: `${SECRET_MARK}-probe-${learnerId}`, requestDigest: "f".repeat(64),
    } as any)
    .returning();
  await db.insert(s.speechProbeReviews).values({
    probeId: probe.id, tenantId, reviewerId: adultId, reviewerRole: "THERAPIST", decision: "acknowledged", note: "Followed the direction.",
  } as any);
  return { answerId: answer.id as string, attemptId, probeId: probe.id as string };
}

const CLASSES = [
  "tutor_k_step_answers",
  "tutor_k_artifact_reviews",
  "tutor_k_try_at_home_acks",
  "math_surface_attempts",
  "math_surface_artifacts",
  "baseline_skill_evidence",
  "prek_observation_evidence",
  "speech_educational_probes",
  "speech_probe_reviews",
] as const;

test("N5 export and erase reach kindergarten answers, math surface work and assessment evidence; a sibling is untouched", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const [tenant] = await db.insert(s.tenants).values({ name: `n5-evidence-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const kid = await seedLearner(s, db, tenant.id, "n5e");
    const sibling = await seedLearner(s, db, tenant.id, "n5s");
    const kidRows = await seedEvidence(s, db, tenant.id, kid.learnerId, kid.parentId);
    const siblingRows = await seedEvidence(s, db, tenant.id, sibling.learnerId, sibling.parentId);

    const subject = { subjectId: kid.learnerId, tenantId: tenant.id };
    const exported = await learningData(db, subject);
    for (const name of CLASSES) assert.equal(exported.counts[name], 1, `${name} is exported`);
    const bundle = JSON.stringify(Object.fromEntries(CLASSES.map((n) => [n, exported.bundle[n]])));
    assert.doesNotMatch(bundle, new RegExp(SECRET_MARK), "no idempotency key leaves the database");
    assert.doesNotMatch(bundle, new RegExp(kid.parentId), "no adult user id is exported");
    assert.doesNotMatch(bundle, /responseDigest|requestDigest|answerBodyHash|idempotencyKey|IdempotencyKey/, "no digest or key column is projected");
    assert.doesNotMatch(bundle, new RegExp(sibling.learnerId), "the sibling's rows are not exported");
    assert.deepEqual((exported.bundle.tutor_k_step_answers[0] as any).response, { choiceId: "three" }, "the learner's own answer is exported");
    assert.equal((exported.bundle.math_surface_artifacts[0] as any).attemptId, kidRows.attemptId);
    assert.match(bundle, /Counted to three with a cue\./);
    assert.match(bundle, /Followed the direction\./);

    const erased = await learningData(db, subject, true);
    for (const name of CLASSES) assert.equal(erased.counts[name], 1, `${name} is erased`);
    const remaining = async (table: any, learnerId: string) =>
      (await db.select().from(table).where(eq(table.learnerId, learnerId))).length;
    for (const table of [
      s.tutorKStepAnswers,
      s.tutorKArtifactReviews,
      s.tutorKTryAtHomeAcks,
      s.mathSurfaceAttempts,
      s.mathSurfaceArtifacts,
      s.baselineSkillEvidence,
      s.prekObservationEvidence,
      s.speechEducationalProbes,
    ]) {
      assert.equal(await remaining(table, kid.learnerId), 0);
      assert.equal(await remaining(table, sibling.learnerId), 1, "the sibling's row is untouched");
    }
    assert.equal((await db.select().from(s.speechProbeReviews).where(eq(s.speechProbeReviews.probeId, kidRows.probeId))).length, 0);
    assert.equal((await db.select().from(s.speechProbeReviews).where(eq(s.speechProbeReviews.probeId, siblingRows.probeId))).length, 1);
    assert.equal((await db.select().from(s.tutorKStepAnswers).where(eq(s.tutorKStepAnswers.id, siblingRows.answerId))).length, 1);

    const again = await learningData(db, subject, true);
    for (const name of CLASSES) assert.equal(again.counts[name], 0, `${name} erase is idempotent`);
  } finally {
    await (db as any).$client?.end?.();
  }
});

test("N5 a newly classified review-required class (0430 verified parent membership) blocks the learning receipt instead of being skipped", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const [tenant] = await db.insert(s.tenants).values({ name: `n5-review-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const kid = await seedLearner(s, db, tenant.id, "n5r");
    const rows = await seedEvidence(s, db, tenant.id, kid.learnerId, kid.parentId);
    await db.insert(s.verifiedParentMemberships).values({
      tenantId: tenant.id, learnerId: kid.learnerId, userId: kid.parentId, source: "family", authorityBasis: "family_onboarding",
    } as any);
    const subject = { subjectId: kid.learnerId, tenantId: tenant.id };
    await assert.rejects(learningData(db, subject, true), /owner_review_required:verified_parent_memberships/);
    assert.equal(
      (await db.select().from(s.tutorKStepAnswers).where(eq(s.tutorKStepAnswers.id, rows.answerId))).length,
      1,
      "nothing is erased while a class is pending review",
    );
    await db.delete(s.verifiedParentMemberships).where(eq(s.verifiedParentMemberships.learnerId, kid.learnerId));
    assert.equal((await learningData(db, subject, true)).counts.tutor_k_step_answers, 1);
  } finally {
    await (db as any).$client?.end?.();
  }
});
