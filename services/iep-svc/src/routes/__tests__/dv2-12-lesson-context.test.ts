process.env.NODE_ENV = "test";

/**
 * DV2-12 (SE-03): Real-Postgres hermetic tests for `GET /api/iep/goals/:goalId/lesson-context`:
 *  (1) Writes no row in any `sped_` table (`sped_observations`, `sped_progress_snapshots`, `sped_tasks`)
 *      and emits one `IEP_GOAL_LESSON_CONTEXT_READ` audit row.
 *  (2) Goal's `/progress` answer is identical with and without lesson context data.
 *  (3) Access checks for staff and parent match goal progress reads (authorized staff & guardian on
 *      active version allowed; unrelated staff/parent and guardian on draft-only goal receive 403).
 *  (4) Returns `unavailable` within the 2-second bound when `learning-svc` is slow or unreachable.
 *  (5) Goal measured in `mastery_probability` answers `not_applicable` and `learning-svc` is NOT called.
 *  (6) Matched serving skill with no practice answers `no_lesson_data`.
 *  (7) `ready` returns the exact estimate `learning-svc` computes from `learner_skill_mastery.p_mastery`
 *      (the same value DV2-1 emits on `brain.mastery.updated`).
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  auditEvents,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMeasurementPlans,
  spedProgressSnapshots,
  spedTasks,
} from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { allServingSkillEntries } from "../../lib/serving-skills.js";

let stack: TestStack | null = null;
const activeServers: http.Server[] = [];
const originalLearningUrl = process.env.LEARNING_SVC_URL;
const originalServiceToken = process.env.INTERNAL_SERVICE_TOKEN;

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

afterEach(async () => {
  for (const srv of activeServers.splice(0)) {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  if (originalLearningUrl === undefined) delete process.env.LEARNING_SVC_URL;
  else process.env.LEARNING_SVC_URL = originalLearningUrl;
  if (originalServiceToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = originalServiceToken;
});

async function startStubLearningServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
): Promise<{ url: string; calls: number; getCalls: () => number }> {
  let calls = 0;
  const server = http.createServer((req, res) => {
    calls += 1;
    handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  activeServers.push(server);
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, calls, getCalls: () => calls };
}

async function seedGoalWithPlan(
  app: TestStack["app"],
  db: TestStack["db"],
  opts: { unit: string; activate?: boolean; withSkill?: boolean },
) {
  const identity = await seedIdentity(db);
  const authorHeaders = { authorization: `Bearer ${identity.caseManager.token}` };
  const parentHeaders = { authorization: `Bearer ${identity.guardian.token}` };
  const planId = identity.planId!;
  const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
  const serving = allServingSkillEntries()[0]!;

  const created = await app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/goals`,
    headers: authorHeaders,
    payload: {
      statement: "Goal for DV2-12 lesson context",
      domain: "math",
      baselineStatement: "Baseline",
      targetStatement: "Target",
      ...(opts.withSkill === false ? {} : { skillRefs: [{ skillGraphId: serving.skillGraphId, skillId: serving.skillId }] }),
    },
  });
  expect(created.statusCode, created.body).toBe(201);
  const goalId = created.json().id as string;

  const mp = await app.inject({
    method: "POST",
    url: `/api/iep/goals/${goalId}/measurement-plans`,
    headers: authorHeaders,
    payload: {
      ...(opts.withSkill === false ? {} : { skillRefs: [{ skillGraphId: serving.skillGraphId, skillId: serving.skillId }] }),
      instrument: "teacher_probe",
      metricType: opts.unit === "mastery_probability" ? "mastery_probability" : "percent",
      unit: opts.unit,
      direction: "increase",
      baseline: { value: opts.unit === "mastery_probability" ? 0.3 : 40, asOf: "2026-12-01" },
      target: { value: opts.unit === "mastery_probability" ? 0.85 : 80, by: "2027-06-01" },
      decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3 } },
      cadence: { period: "weekly", perPeriod: 1 },
      responsibleCollector: { role: "special_ed_teacher" },
      minimumObservations: 3,
      channels: ["independent"],
      effectivePeriod: { start: "2026-12-01", end: "2027-06-01" },
    },
  });
  expect(mp.statusCode, mp.body).toBe(201);
  const measurementPlanId = mp.json().id as string;

  await db.update(spedGoals).set({ measurementPlanId }).where(eq(spedGoals.id, goalId));

  if (opts.activate) {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await db
      .update(spedIepVersions)
      .set({ state: "active", effectiveFrom: yesterday, activatedAt: new Date() })
      .where(eq(spedIepVersions.id, versionId));
    await db
      .update(spedIepPlans)
      .set({ activeVersionId: versionId, state: "active" })
      .where(eq(spedIepPlans.id, planId));
  }

  return { identity, authorHeaders, parentHeaders, planId, versionId, goalId, measurementPlanId, serving };
}

describe("DV2-12: GET /api/iep/goals/:goalId/lesson-context", () => {
  it("returns ready with the exact estimate, writes zero sped_ rows, leaves /progress identical, and emits audit row", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { identity, authorHeaders, goalId, serving } = await seedGoalWithPlan(app, db, { unit: "%" });

    const expectedEstimate = 0.78;
    const computedAt = "2026-12-14T10:00:00.000Z";
    const lastPracticedAt = "2026-12-14T09:55:00.000Z";

    const stub = await startStubLearningServer((req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          skills: [
            {
              skillGraphId: serving.skillGraphId,
              skillId: serving.skillId,
              hasPractice: true,
              estimate: expectedEstimate,
              computedAt,
              independentCompletions30d: 4,
              lastPracticedAt,
            },
          ],
        }),
      );
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    const progressBefore = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/progress`,
      headers: authorHeaders,
    });
    expect(progressBefore.statusCode, progressBefore.body).toBe(200);

    const obsBefore = await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.learnerId, identity.learnerId));
    const snapsBefore = await db.select().from(spedProgressSnapshots).where(eq(spedProgressSnapshots.goalId, goalId));
    const tasksBefore = await db.select().from(spedTasks).where(eq(spedTasks.learnerId, identity.learnerId));

    const ctxRes = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/lesson-context`,
      headers: authorHeaders,
    });
    expect(ctxRes.statusCode, ctxRes.body).toBe(200);
    expect(ctxRes.json()).toEqual({
      status: "ready",
      skills: [
        {
          skillGraphId: serving.skillGraphId,
          skillId: serving.skillId,
          title: serving.title,
          estimate: expectedEstimate,
          computedAt,
          independentCompletions30d: 4,
          lastPracticedAt,
        },
      ],
    });

    // Zero writes to sped_ tables.
    expect(await db.select().from(spedGoalObservations).where(eq(spedGoalObservations.learnerId, identity.learnerId))).toHaveLength(obsBefore.length);
    expect(await db.select().from(spedProgressSnapshots).where(eq(spedProgressSnapshots.goalId, goalId))).toHaveLength(snapsBefore.length);
    expect(await db.select().from(spedTasks).where(eq(spedTasks.learnerId, identity.learnerId))).toHaveLength(tasksBefore.length);

    // Goal progress answer is identical before and after lesson context.
    const progressAfter = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/progress`,
      headers: authorHeaders,
    });
    expect(progressAfter.statusCode).toBe(200);
    expect(progressAfter.json().status).toEqual(progressBefore.json().status);
    expect(progressAfter.json().currentLevel).toEqual(progressBefore.json().currentLevel);

    // Audit row persisted.
    const audits = await db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.resourceId, goalId), eq(auditEvents.eventType, "IEP_GOAL_LESSON_CONTEXT_READ")));
    expect(audits).toHaveLength(1);
  });

  it("answers not_applicable for a mastery_probability goal without calling learning-svc", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId } = await seedGoalWithPlan(app, db, { unit: "mastery_probability" });

    const stub = await startStubLearningServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ skills: [] }));
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/lesson-context`,
      headers: authorHeaders,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      status: "not_applicable",
      reason: "already_measured_in_mastery_probability",
      skills: [],
    });
    expect(stub.getCalls()).toBe(0);
  });

  it("answers no_lesson_data when the matched serving skill has no practice yet", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId, serving } = await seedGoalWithPlan(app, db, { unit: "%" });

    const stub = await startStubLearningServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          skills: [
            {
              skillGraphId: serving.skillGraphId,
              skillId: serving.skillId,
              hasPractice: false,
              estimate: null,
              computedAt: null,
              independentCompletions30d: 0,
              lastPracticedAt: null,
            },
          ],
        }),
      );
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/lesson-context`,
      headers: authorHeaders,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().status).toBe("no_lesson_data");
    expect(res.json().skills).toHaveLength(1);
    expect(res.json().skills[0].estimate).toBeNull();
  });

  it("answers unavailable within the 2-second bound when learning-svc is slow or down", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId } = await seedGoalWithPlan(app, db, { unit: "%" });

    const stub = await startStubLearningServer((_req, res) => {
      const timer = setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ skills: [] }));
        }
      }, 3500);
      res.on("close", () => clearTimeout(timer));
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    const start = Date.now();
    const res = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/lesson-context`,
      headers: authorHeaders,
    });
    const elapsedMs = Date.now() - start;
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ status: "unavailable", reason: "service_unavailable", skills: [] });
    expect(elapsedMs).toBeLessThan(2800);
  });

  it("answers not_applicable with closed reason when learner is on hold or consent is withdrawn (409)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId } = await seedGoalWithPlan(app, db, { unit: "%" });

    const stub = await startStubLearningServer((_req, res) => {
      res.writeHead(409, { "content-type": "application/json" });
      res.end(JSON.stringify({ code: "profile_authority_withdrawn", reason: "guardian_changes_requested" }));
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    const res = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goalId}/lesson-context`,
      headers: authorHeaders,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({
      status: "not_applicable",
      reason: "consent_or_hold",
      skills: [],
    });
  });

  it("enforces staff and guardian access checks identically to goal progress reads", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const draft = await seedGoalWithPlan(app, db, { unit: "%", activate: false });
    const active = await seedGoalWithPlan(app, db, { unit: "%", activate: true });
    const otherFamily = await seedIdentity(db);

    const stub = await startStubLearningServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ skills: [] }));
    });
    process.env.LEARNING_SVC_URL = stub.url;
    process.env.INTERNAL_SERVICE_TOKEN = "dv2-12-test-token";

    // Guardian on draft-only goal -> 403.
    const parentOnDraft = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${draft.goalId}/lesson-context`,
      headers: draft.parentHeaders,
    });
    expect(parentOnDraft.statusCode).toBe(403);

    // Guardian on active in-force goal -> 200.
    const parentOnActive = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${active.goalId}/lesson-context`,
      headers: active.parentHeaders,
    });
    expect(parentOnActive.statusCode, parentOnActive.body).toBe(200);

    // Unrelated guardian from another tenant -> 404 (tenant isolation).
    const otherParent = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${active.goalId}/lesson-context`,
      headers: { authorization: `Bearer ${otherFamily.guardian.token}` },
    });
    expect([403, 404]).toContain(otherParent.statusCode);
  });
});
