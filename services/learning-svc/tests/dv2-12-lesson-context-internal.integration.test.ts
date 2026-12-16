/**
 * DV2-12 (SE-03): Real-Postgres hermetic tests for `GET /api/learning/internal/lesson-context`.
 *
 * Verifies:
 *  - service-token + caller allowlist (`x-internal-service: iep-svc`);
 *  - tenant isolation (cross-tenant learner -> 404);
 *  - withdrawn guardian consent / profile hold -> 409 `profile_authority_withdrawn`;
 *  - exact `learner_skill_mastery.p_mastery` estimate (same value DV2-1 emits on
 *    `brain.mastery.updated`), computation time, independent 30-day completion count
 *    (excluding supported completions, access barriers, and completions older than 30 days),
 *    and last practiced timestamp;
 *  - matched skill with no mastery/practice returns `hasPractice: false` and null estimate.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "dv2-12-internal-test-token";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import Fastify from "fastify";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { registerLessonContextInternalRoutes, LESSON_CONTEXT_INTERNAL_PATH } from "../src/routes/lesson-context-internal.js";
import { classifyMasteryOutcome } from "../src/services/adaptive-lesson-planner.js";
import { SERVING_GRAPHS } from "@aivo/skill-graphs";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const SERVICE_HEADERS = {
  "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!,
  "x-internal-service": "iep-svc",
};

const MATH_GRAPH = SERVING_GRAPHS.find((g) => g.subject === "math" && g.skills.length >= 2) ?? SERVING_GRAPHS[0]!;
const SKILL_GRAPH_ID = MATH_GRAPH.id;
const SKILL_SUBJECT = MATH_GRAPH.subject;
const SKILL_PRACTICED = MATH_GRAPH.skills[0]!.id;
const SKILL_UNPRACTICED = MATH_GRAPH.skills[1]!.id;

let db: any;
let closeDbFn: any;
let app: any;
let tenantId: string;
let otherTenantId: string;
let learnerId: string;
let withdrawnLearnerId: string;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const {
    tenants,
    users,
    learners,
    learnerAdaptiveProfiles,
    learnerSkillMastery,
    adaptiveMasteryEvidence,
  } = dbmod as any;

  const [tenant] = await db.insert(tenants).values({ name: `DV212 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [otherTenant] = await db.insert(tenants).values({ name: `DV212 other ${RUN}`, type: "B2C_FAMILY" }).returning();
  tenantId = tenant.id;
  otherTenantId = otherTenant.id;

  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "DV212 Parent", role: "PARENT", email: `dv212-p-${RUN}@test.local` })
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId, name: "DV212 Learner", role: "LEARNER", email: `dv212-l-${RUN}@test.local` })
    .returning();
  const [childW] = await db
    .insert(users)
    .values({ tenantId, name: "DV212 Withdrawn", role: "LEARNER", email: `dv212-w-${RUN}@test.local` })
    .returning();

  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: child.id, parentId: parent.id, name: "DV212 Learner", gradeLevel: "4" })
    .returning();
  const [withdrawnLearner] = await db
    .insert(learners)
    .values({ tenantId, userId: childW.id, parentId: parent.id, name: "DV212 Withdrawn", gradeLevel: "4" })
    .returning();
  learnerId = learner.id;
  withdrawnLearnerId = withdrawnLearner.id;

  // Approved Discovery profile for primary learner; guardian-hold profile for second learner.
  await db.insert(learnerAdaptiveProfiles).values([
    {
      tenantId,
      learnerId,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
      guardianReviewStatus: "approved",
      effectiveAt: new Date(),
    },
    {
      tenantId,
      learnerId: withdrawnLearnerId,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
      guardianReviewStatus: "changes_requested",
      effectiveAt: new Date(),
    },
  ]);

  const now = new Date();
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 3600 * 1000);
  const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 3600 * 1000);
  const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 3600 * 1000);

  await db.insert(learnerSkillMastery).values({
    tenantId,
    learnerId,
    skillId: SKILL_PRACTICED,
    subject: SKILL_SUBJECT,
    pMastery: 0.8125,
    nObs: 4,
    independentObs: 2,
    lastEvidenceAt: twoDaysAgo,
    updatedAt: twoDaysAgo,
  });

  // Seed outcomes produced by persistMasteryEvidence / classifyMasteryOutcome:
  // - 1 independent completion at rung 1 (where lessons start; MUST count)
  // - 1 independent completion at rung 0 (MUST count)
  // - 1 mastered_with_support at rung 1 (excluded)
  // - 1 emerging at rung 0 (excluded — previously false-positive!)
  // - 1 prerequisite_gap at rung 0 (excluded — previously false-positive!)
  // - 1 access_barrier at rung 0 (excluded)
  // - 1 not_assessed at rung 0 (excluded)
  // - 1 mastered_independent older than 30d (excluded)
  await db.insert(adaptiveMasteryEvidence).values([
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 1,
      attempted: 5,
      correct: 4,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 4,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 1,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 0,
      attempted: 5,
      correct: 5,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 5,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 0,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: fiveDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 1,
      attempted: 5,
      correct: 4,
      hintsUsed: 1,
      outcome: classifyMasteryOutcome({
        correct: 4,
        attempted: 5,
        supports: 0,
        hints: 1,
        scaffoldRung: 1,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 0,
      attempted: 5,
      correct: 3,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 3,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 0,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 0,
      attempted: 5,
      correct: 1,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 1,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 0,
        isBridgeSkill: true,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 0,
      attempted: 5,
      correct: 1,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 1,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 0,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 2,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 0,
      attempted: 0,
      correct: 0,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 0,
        attempted: 0,
        supports: 0,
        hints: 0,
        scaffoldRung: 0,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: twoDaysAgo,
    },
    {
      tenantId,
      learnerId,
      lessonSessionId: randomUUID(),
      subjectKey: SKILL_SUBJECT,
      skillId: SKILL_PRACTICED,
      supportLevel: 1,
      attempted: 5,
      correct: 5,
      hintsUsed: 0,
      outcome: classifyMasteryOutcome({
        correct: 5,
        attempted: 5,
        supports: 0,
        hints: 0,
        scaffoldRung: 1,
        isBridgeSkill: false,
        accessibilityFallbackEvents: 0,
      }),
      createdAt: fortyDaysAgo,
    },
  ]);

  app = Fastify({ logger: false });
  registerLessonContextInternalRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (app) await app.close();
  if (closeDbFn) await closeDbFn();
});

test("rejects missing token or non-iep-svc internal caller", { skip: SKIP }, async () => {
  const refs = encodeURIComponent(`${SKILL_GRAPH_ID}::${SKILL_PRACTICED}`);
  const url = `${LESSON_CONTEXT_INTERNAL_PATH}?tenantId=${tenantId}&learnerId=${learnerId}&refs=${refs}`;

  const noToken = await app.inject({ method: "GET", url });
  assert.equal(noToken.statusCode, 403);

  const wrongCaller = await app.inject({
    method: "GET",
    url,
    headers: { "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!, "x-internal-service": "other-svc" },
  });
  assert.equal(wrongCaller.statusCode, 403);
});

test("returns 404 for cross-tenant learner and 409 for withdrawn guardian consent", { skip: SKIP }, async () => {
  const refs = encodeURIComponent(`${SKILL_GRAPH_ID}::${SKILL_PRACTICED}`);

  const wrongTenant = await app.inject({
    method: "GET",
    url: `${LESSON_CONTEXT_INTERNAL_PATH}?tenantId=${otherTenantId}&learnerId=${learnerId}&refs=${refs}`,
    headers: SERVICE_HEADERS,
  });
  assert.equal(wrongTenant.statusCode, 404);

  const withdrawn = await app.inject({
    method: "GET",
    url: `${LESSON_CONTEXT_INTERNAL_PATH}?tenantId=${tenantId}&learnerId=${withdrawnLearnerId}&refs=${refs}`,
    headers: SERVICE_HEADERS,
  });
  assert.equal(withdrawn.statusCode, 409);
  assert.equal(withdrawn.json().code, "profile_authority_withdrawn");
});

test("returns exact p_mastery estimate, 30d independent completion count, and no-practice entry", { skip: SKIP }, async () => {
  const refs = encodeURIComponent(`${SKILL_GRAPH_ID}::${SKILL_PRACTICED},${SKILL_GRAPH_ID}::${SKILL_UNPRACTICED}`);

  const res = await app.inject({
    method: "GET",
    url: `${LESSON_CONTEXT_INTERNAL_PATH}?tenantId=${tenantId}&learnerId=${learnerId}&refs=${refs}`,
    headers: SERVICE_HEADERS,
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.skills.length, 2);

  const practiced = body.skills[0];
  assert.equal(practiced.skillId, SKILL_PRACTICED);
  assert.equal(practiced.hasPractice, true);
  assert.equal(practiced.estimate, 0.8125);
  assert.ok(practiced.computedAt);
  assert.equal(practiced.independentCompletions30d, 2);
  assert.ok(practiced.lastPracticedAt);

  const unpracticed = body.skills[1];
  assert.equal(unpracticed.skillId, SKILL_UNPRACTICED);
  assert.equal(unpracticed.hasPractice, false);
  assert.equal(unpracticed.estimate, null);
  assert.equal(unpracticed.independentCompletions30d, 0);
  assert.equal(unpracticed.lastPracticedAt, null);
});
