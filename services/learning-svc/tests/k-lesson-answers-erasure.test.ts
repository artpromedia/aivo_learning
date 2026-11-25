/**
 * K2 / K5 — learner erasure reaches the kindergarten lesson tables
 * `tutor_k_step_answers` and `tutor_k_try_at_home_acks` (migration 0401),
 * on real Postgres through learning-svc's governance lifecycle
 * (`learningData`, the shared-DB subscriber behind /__governance/erase and
 * /__governance/export). Neither table has a foreign key to tutor_sessions,
 * so nothing cascades: the lifecycle must name them.
 *
 *   1. export lists the learner's step answers with their `response` (the
 *      learner's own work, artifact references only) and the try-at-home
 *      acknowledgements by the adult's role, never the adult's user id;
 *   2. erase deletes and counts both tables, and the coverage gate does not
 *      refuse the erasure;
 *   3. another learner's rows in the same tenant are untouched.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function seedKinder(s: any, db: any, tenantId: string, label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [parent] = await db.insert(s.users).values({ tenantId, name: `${label} Parent`, role: "PARENT", email: `${label}-p-${stamp}@test.local` } as any).returning();
  const [kid] = await db.insert(s.users).values({ tenantId, name: `${label} Kid`, role: "LEARNER", email: `${label}-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: `${label} Kid`, gradeLevel: "K" } as any).returning();
  return { learnerId: learner.id as string, parentId: parent.id as string };
}

async function seedAnswer(s: any, db: any, tenantId: string, learnerId: string, sessionId: string, overrides: Record<string, unknown> = {}) {
  const id = randomUUID();
  await db.insert(s.tutorKStepAnswers).values({
    id, tenantId, learnerId, sessionId, planId: randomUUID(), planVersion: 1,
    stepId: "seg-1:count-to-five", activityId: "count-to-five", contentPackId: "k-math-synthetic", contentPackVersion: "1.0.0",
    skillId: "k.cc.count", phase: "guided_practice", interaction: "multiple_choice", attemptNo: 1,
    result: "correct", supported: true, response: { choiceId: "five" }, responseDigest: "c".repeat(64),
    ...overrides,
  } as any);
  return id;
}

async function seedAck(s: any, db: any, tenantId: string, learnerId: string, adultId: string) {
  const id = randomUUID();
  await db.insert(s.tutorKTryAtHomeAcks).values({
    id, tenantId, learnerId, taskId: "k-math-synthetic@1.0.0:count-at-home", outcome: "tried",
    acknowledgedByUserId: adultId, acknowledgedByRole: "guardian",
  } as any);
  return id;
}

test("K lesson erasure exports then deletes step answers and try-at-home acks, and leaves another learner's rows", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const [tenant] = await db.insert(s.tenants).values({ name: `k-answers-erase-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const kid = await seedKinder(s, db, tenant.id, "kae");
    const sibling = await seedKinder(s, db, tenant.id, "kas");
    const sessionId = randomUUID();
    await seedAnswer(s, db, tenant.id, kid.learnerId, sessionId);
    // Kept work: an unscored drawing, stored by reference with the learner's own reading of it.
    await seedAnswer(s, db, tenant.id, kid.learnerId, sessionId, {
      stepId: "seg-2:draw-five", activityId: "draw-five", phase: "independent_practice", interaction: "draw",
      result: "skipped", supported: false, responseDigest: "d".repeat(64),
      response: {
        work: {
          contractVersion: "learner-work/v1", attemptKey: `attempt-${randomUUID()}`, responseMode: "draw", scored: false, draftRevision: 0,
          value: { parts: [{ artifactRef: { kind: "ink", scratchPadSessionId: randomUUID(), artifactId: randomUUID(), artifactRevision: 1 }, interpretation: { status: "confirmed", text: "five apples" } }] },
          observation: null,
        },
      },
    });
    await seedAck(s, db, tenant.id, kid.learnerId, kid.parentId);
    const siblingAnswer = await seedAnswer(s, db, tenant.id, sibling.learnerId, randomUUID());
    const siblingAck = await seedAck(s, db, tenant.id, sibling.learnerId, sibling.parentId);

    const exported = await learningData(db, { subjectId: kid.learnerId, tenantId: tenant.id });
    assert.equal(exported.counts.tutor_k_step_answers, 2);
    assert.equal(exported.counts.tutor_k_try_at_home_acks, 1);
    const answers = JSON.stringify(exported.bundle.tutor_k_step_answers);
    assert.match(answers, /five apples/, "the learner's own work is exported");
    assert.match(answers, /"choiceId":"five"/);
    const acks = exported.bundle.tutor_k_try_at_home_acks as Array<Record<string, unknown>>;
    assert.equal(acks[0].acknowledgedByRole, "guardian");
    assert.equal(acks[0].outcome, "tried");
    assert.doesNotMatch(JSON.stringify(acks), new RegExp(kid.parentId), "never the acknowledging adult's user id");
    assert.equal("acknowledgedByUserId" in acks[0], false);
    assert.doesNotMatch(answers + JSON.stringify(acks), new RegExp(sibling.learnerId), "nothing of the sibling's");

    const erased = await learningData(db, { subjectId: kid.learnerId, tenantId: tenant.id }, true);
    assert.equal(erased.counts.tutor_k_step_answers, 2);
    assert.equal(erased.counts.tutor_k_try_at_home_acks, 1);
    assert.equal((await db.select().from(s.tutorKStepAnswers).where(eq(s.tutorKStepAnswers.learnerId, kid.learnerId))).length, 0);
    assert.equal((await db.select().from(s.tutorKTryAtHomeAcks).where(eq(s.tutorKTryAtHomeAcks.learnerId, kid.learnerId))).length, 0);

    assert.equal((await db.select().from(s.tutorKStepAnswers).where(eq(s.tutorKStepAnswers.id, siblingAnswer))).length, 1, "the sibling's answer is untouched");
    assert.equal((await db.select().from(s.tutorKTryAtHomeAcks).where(eq(s.tutorKTryAtHomeAcks.id, siblingAck))).length, 1, "the sibling's acknowledgement is untouched");
  } finally {
    await (db as any).$client?.end?.();
  }
});
