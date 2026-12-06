/**
 * IX02 — the learning-loop lane's confirmed defect, pinned at the route.
 *
 *   A skill's durable evidence must seed its NEXT session. Before the fix
 *   every lesson started from the brain's subject aggregate (masteryBySkill
 *   carries only that one number), so 13 all-correct Sage completions in the
 *   lane plateaued at "subject mean + the 15-point session cap" and never
 *   crossed the upward rule's 65 floor. Now the served skill's latest
 *   masteryAfter (keyed by its primary graph id) is the session's start.
 *
 *   The mastery fold is PERCENT in / percent out while MasteryMovement and
 *   the policy-outcome reward are 0–1: the completion path mixed the two (a
 *   0–1 "before" folded as a percent; a percent emitted as a 0–1 value, a
 *   reward clamped to 1.0). The outbox signal and the reward are pinned to
 *   one scale here.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(grade = "3", levels: Record<string, string> = { math: grade }) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = {
    grade_band: grade,
    delivery_level: grade,
    delivery_levels: levels,
    delivery_levels_status: Object.fromEntries(Object.keys(levels).map((k) => [k, "placed"])),
  };
  const [t] = await db.insert(tenants).values({ name: `ix02-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "IX02 Parent", email: `ix02-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "IX02 Learner", email: `ix02-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "IX02 Learner", gradeLevel: grade, curriculumAlignment: alignment } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { learner, token };
}

/** The REAL math graph node the nova fractions template binds (bx03 pins it). */
const OBJECTIVE = "ccss-math.3.NF.A.1";

async function prepare(learnerId: string, token: string): Promise<any> {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true, objectiveGraphSkillId: OBJECTIVE },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 300));
  return body;
}

async function sessionRow(id: string): Promise<any> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, id));
  return row;
}

const shellOf = (row: any) => (row.sessionData as any).lessonShell;

test("IX02: the served skill's durable masteryAfter seeds its next session; fold, signal and reward share one scale", { skip: SKIP }, async () => {
  const { learner, token } = await seedLearner("3");
  const headers = { authorization: `Bearer ${token}` };

  const first = await prepare(learner.id, token);
  const shell1 = shellOf(await sessionRow(first.sessionId));
  const start1: number = shell1.state.masteryStart;
  const key1: string | undefined = shell1.graphSkillIds?.[0];
  assert.ok(key1, "the served template declares a primary graph skill");
  assert.ok(Number.isFinite(start1) && start1 >= 0 && start1 <= 100, `masteryStart is a percent: ${start1}`);

  // Every step correct — the strongest honest evidence one session can carry.
  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  for (const step of shell1.lesson.steps) {
    const r = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${first.sessionId}/answer`,
      headers,
      payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `ix02-${first.sessionId}-${step.id}` },
    });
    assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
  }
  const done = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${first.sessionId}/complete`, headers, payload: {} });
  assert.equal(done.statusCode, 200, done.body);

  const completed = await sessionRow(first.sessionId);
  const masteryAfter = (completed.masteryAfter ?? {}) as Record<string, number>;
  assert.ok(key1 in masteryAfter, `masteryAfter is keyed by the served primary graph id: ${JSON.stringify(masteryAfter)}`);
  const after1 = masteryAfter[key1]!;
  assert.ok(after1 > start1, `an all-correct session raises the durable estimate (${start1} → ${after1})`);
  assert.ok(after1 <= start1 + 15.5, `one session gains at most the 15-point cap (${start1} → ${after1})`);

  // Outbox mastery signal for the served skill: 0–1 on BOTH sides, before =
  // the session's own start, after above it, value = after.
  const { adaptiveEventOutbox, adaptiveMasteryEvidence, adaptivePolicyOutcomes } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const outbox = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.learnerId, learner.id), eq(adaptiveEventOutbox.eventType, "learning.mastery_signals")));
  assert.equal(outbox.length, 1, "one mastery-signals batch per completion");
  const signals = ((outbox[0].payload as any).signals as any[]).filter((s) => s.metric === "mastery_signal");
  const mine = signals.find((s) => s.metadata?.skillId === key1);
  assert.ok(mine, `a movement for the served skill among ${JSON.stringify(signals.map((s) => s.metadata?.skillId))}`);
  const { before: b, after: a } = mine.metadata as { before: number; after: number };
  assert.ok(b >= 0 && b <= 1 && a >= 0 && a <= 1, `0–1 on both sides: ${JSON.stringify(mine.metadata)}`);
  assert.ok(Math.abs(b - start1 / 100) < 1e-9, `before is the session's start (${b} vs ${start1 / 100})`);
  assert.ok(a > b, `all-correct moves the signal up (${b} → ${a})`);
  assert.equal(mine.value, a);
  const [durableEvidence] = await db.select().from(adaptiveMasteryEvidence).where(and(
    eq(adaptiveMasteryEvidence.tenantId, learner.tenantId),
    eq(adaptiveMasteryEvidence.learnerId, learner.id),
    eq(adaptiveMasteryEvidence.lessonSessionId, first.sessionId),
    eq(adaptiveMasteryEvidence.skillId, key1),
    eq(adaptiveMasteryEvidence.subjectKey, "math"),
  ));
  assert.ok(durableEvidence && durableEvidence.correct > 0 && durableEvidence.hintsUsed === 0);
  assert.equal(mine.metadata.confidence, durableEvidence.confidence, "the Shell outbox uses the confidence of this session's durable evidence");

  // Policy-outcome reward: after − before on ONE scale. The scale mix made
  // this (percent − fraction) clamp to exactly 1.0 for every completion.
  const outcomes = await db.select().from(adaptivePolicyOutcomes).where(eq(adaptivePolicyOutcomes.lessonSessionId, first.sessionId));
  assert.equal(outcomes.length, 1);
  const reward = (outcomes[0].rewardSignals as any[]).find((r) => r.kind === "mastery-gain");
  assert.ok(reward, JSON.stringify(outcomes[0].rewardSignals));
  assert.ok(reward.value > 0 && reward.value < 1, `a bounded fraction, never the clamp: ${reward.value}`);

  // The carry-over itself: the next session on the SAME skill starts from
  // that skill's durable evidence, not from the subject aggregate.
  const second = await prepare(learner.id, token);
  assert.notEqual(second.sessionId, first.sessionId);
  const shell2 = shellOf(await sessionRow(second.sessionId));
  assert.equal(shell2.graphSkillIds?.[0], key1, "the explicit objective serves the same skill");
  assert.equal(shell2.state.masteryStart, after1, `the second session starts from the skill's own evidence (${after1}), not the aggregate (${start1})`);
});

test("IX02: the hub's readiness band is the planner's band — an umbrella subject serves at its LOWER measured constituent", { skip: SKIP }, async () => {
  // Grade 7, reading 4 / writing 3 / math 5 — the lane's run of 2026-10-25:
  // the hub said Sage 4 (delivery_levels.reading alone) while the plan bound
  // "Reading & Writing" at 3 (pedagogy resolveGradeTargets, BX02 item 8).
  // The readiness route now binds with the planner's resolver; the lane
  // (e2e/tests/learning-loop.e2e.spec.ts steps 3 + 4) pins that the served
  // plan's operational band equals this projection.
  const { learner, token } = await seedLearner("7", { reading: "4", writing: "3", math: "5" });
  const tutors = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/tutors?learnerId=${learner.id}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(tutors.statusCode, 200, tutors.body);
  const readiness = tutors.json().readiness as Record<string, { deliveryBand: string | null }>;
  assert.equal(readiness.sage!.deliveryBand, "3", "Reading & Writing is served at the LOWER of reading 4 / writing 3");
  assert.equal(readiness.nova!.deliveryBand, "5", "a single-subject tutor keeps its own band");
  assert.equal(readiness.compass!.deliveryBand, "7", "an umbrella with NO measured constituent falls back to the enrolled grade");
});
