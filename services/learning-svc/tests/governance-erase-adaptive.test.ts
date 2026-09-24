/**
 * GL-A2-5 — the erasure surface covers the adaptive plane and explainer rows.
 *
 * Before this, /__governance/erase deleted lesson/tutor tables but left
 * adaptive_lesson_plans, adaptive_mastery_evidence,
 * adaptive_explainability_events, adaptive_next_action_decisions,
 * access_barrier_events, lesson_explainer_events,
 * lesson_explainer_serve_receipts, and lesson_session_explainers behind — a
 * learner-record deletion that silently kept learner rows. Seed one row per
 * table, erase, and assert both the reported counts and the actual absence.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

test("erase removes adaptive-plane and explainer rows and reports counts", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const dbmod = await import("@aivo/db");
  const { registerGovernanceRoutes } = await import("../src/routes/governance.js");
  const { eq } = await import("drizzle-orm");
  const { randomUUID } = await import("node:crypto");
  const { db, teardown } = await dbmod.provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerGovernanceRoutes(app as any, db);
  await app.ready();

  const sessionId = randomUUID();
  const assetId = randomUUID();
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  // lesson_sessions FK-references tenants/learners — seed the real chain.
  const [tenant] = await db
    .insert(dbmod.tenants)
    .values({ name: `erase-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const tenantId = tenant.id;
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId, name: "Erase Parent", role: "PARENT", email: `erase-p-${stamp}@test.local` } as any)
    .returning();
  const [kid] = await db
    .insert(dbmod.users)
    .values({ tenantId, name: "Erase Kid", role: "LEARNER", email: `erase-k-${stamp}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId, userId: kid.id, parentId: parent.id, name: "Erase Kid" } as any)
    .returning();
  const learnerId = learner.id;

  try {
    await db.insert(dbmod.lessonExplainerAssets).values({
      id: assetId,
      lessonContentHash: "sha256:" + "e".repeat(64),
      profileFingerprint: "f".repeat(64),
      cacheKey: randomUUID().replace(/-/g, "") + "e".repeat(32),
      lessonTemplateId: "tmpl-x",
      lessonVersion: 1,
      tutorSlug: "nova",
      skillCode: "3.NF.d",
      locale: "en",
      storyboard: { scenes: [] },
      durationMs: 1000,
      composerVersion: "explainer-composer/1",
      profileClass: "P0",
    } as any);
    await db.insert(dbmod.adaptiveLessonPlans).values({
      tenantId, learnerId, lessonSessionId: sessionId, subjectId: "math", tutorKey: "nova",
      plannerVersion: "adaptive-planner/1", targetStandard: {}, accessPlan: {}, scaffoldStart: 0,
    } as any);
    await db.insert(dbmod.adaptiveMasteryEvidence).values({
      tenantId, learnerId, lessonSessionId: sessionId, subjectKey: "math", skillId: "sk1",
      supportLevel: 0, attempted: 1, correct: 1, outcome: "mastered_independent",
    } as any);
    await db.insert(dbmod.adaptiveExplainabilityEvents).values({
      tenantId, learnerId, lessonSessionId: sessionId, decision: "d", reason: "r",
    } as any);
    await db.insert(dbmod.adaptiveNextActionDecisions).values({
      tenantId, learnerId, lessonSessionId: sessionId, subjectId: "math", tutorKey: "nova",
      sequencerVersion: "skill-sequencer/2", plannerVersion: "adaptive-planner/1",
      deliveryLevel: "2", gradeTarget: "4",
    } as any);
    await db.insert(dbmod.accessBarrierEvents).values({
      tenantId, learnerId, sessionId, sourceContext: "baseline_run",
      barrierKind: "device-failure", occurredAt: new Date(),
    } as any);
    await db.insert(dbmod.lessonSessionExplainers).values({
      lessonSessionId: sessionId, tenantId, assetId,
      lessonContentHash: "sha256:" + "e".repeat(64), playbackState: "not_started",
    } as any);
    await db.insert(dbmod.lessonExplainerEvents).values({
      lessonSessionId: sessionId, tenantId, learnerId, assetId,
      eventType: "explainer_played", payload: {},
    } as any);
    await db.insert(dbmod.lessonExplainerServeReceipts).values({
      tenantId, learnerId, lessonSessionId: sessionId, assetId,
      strategy: "profile_cell", outcome: "ready", cacheHit: false,
    } as any);
    // The learner's lesson session (source of the assignment's session id).
    await db.insert(dbmod.lessonSessions).values({
      id: sessionId, tenantId, learnerId, tutorSku: "nova", subject: "math",
      status: "COMPLETED", contentType: "LESSON",
    } as any);

    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key" },
      payload: { subjectId: learnerId, tenantId },
    });
    assert.equal(res.statusCode, 200, res.body);
    const counts = res.json().counts;
    assert.equal(counts.adaptive_lesson_plans, 1);
    assert.equal(counts.adaptive_mastery_evidence, 1);
    assert.equal(counts.adaptive_explainability_events, 1);
    assert.equal(counts.adaptive_next_action_decisions, 1);
    assert.equal(counts.access_barrier_events, 1);
    assert.equal(counts.lesson_explainer_events, 1);
    assert.equal(counts.lesson_explainer_serve_receipts, 1);
    assert.equal(counts.lesson_session_explainers, 1);

    for (const [table, col] of [
      [dbmod.adaptiveLessonPlans, dbmod.adaptiveLessonPlans.learnerId],
      [dbmod.adaptiveMasteryEvidence, dbmod.adaptiveMasteryEvidence.learnerId],
      [dbmod.adaptiveNextActionDecisions, dbmod.adaptiveNextActionDecisions.learnerId],
      [dbmod.accessBarrierEvents, dbmod.accessBarrierEvents.learnerId],
      [dbmod.lessonExplainerEvents, dbmod.lessonExplainerEvents.learnerId],
      [dbmod.lessonExplainerServeReceipts, dbmod.lessonExplainerServeReceipts.learnerId],
    ] as const) {
      const rows = await db.select().from(table as any).where(eq(col as any, learnerId));
      assert.equal(rows.length, 0, "no learner rows may survive erasure");
    }
    const assignments = await db
      .select()
      .from(dbmod.lessonSessionExplainers)
      .where(eq(dbmod.lessonSessionExplainers.lessonSessionId, sessionId));
    assert.equal(assignments.length, 0, "session assignments do not orphan");
    // The cross-learner ASSET stays: it contains no learner identity by
    // construction and other sessions may share it.
    const assets = await db
      .select()
      .from(dbmod.lessonExplainerAssets)
      .where(eq(dbmod.lessonExplainerAssets.id, assetId));
    assert.equal(assets.length, 1, "PII-free shared assets are not learner records");
  } finally {
    await app.close();
    await teardown();
  }
});
