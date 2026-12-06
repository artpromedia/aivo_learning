/**
 * E2 — the rebuilt "Lower delivery level" proposal end to end against REAL
 * Postgres, through the production path:
 *
 *   recorded lesson evidence (adaptive_mastery_evidence, the rows
 *   learning-svc writes at lesson completion)
 *     -> Main Brain evaluation (evaluateLearner — the same entry the
 *        /candidates route awaits after every lesson's mastery signals)
 *     -> ONE PENDING delivery_level_change, parent-only, with a durable
 *        care-team notification task
 *     -> parent accepts through the real decision route
 *     -> the SUBJECT's delivery band drops one band; the curriculum target
 *        (grade_band, enrolled grade, governed targetCurriculumGrade) is
 *        unchanged; no learner-facing "level up" is emitted
 *     -> the 14-day cooldown stops a repeat proposal.
 *
 * Requires DATABASE_URL; skipped otherwise.
 */
import { randomUUID } from "node:crypto";
import { recordBrainEffectVerdict } from "../services/brain-command-delivery.js";
import { desc, eq, inArray } from "drizzle-orm";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  adaptiveMasteryEvidence,
  brainStates,
  createDb,
  learnerAdaptiveProfiles,
  learnerObservedStateCheckpoints,
  learnerSkillMastery,
  learners,
  learningSupportCases,
  mainBrainFindings,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  resolveLearnerAccess,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { evaluateLearner } from "../services/main-brain-monitor.js";
import { registerRecommendationRoutes } from "../routes/recommendations.js";
import { DOWNWARD_DELIVERY_POLICY_VERSION } from "../services/progression-candidates.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const log = { info: vi.fn(), warn: vi.fn() };

describeDb("downward delivery proposal (Postgres)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let app: ReturnType<typeof Fastify>;
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const learnerIds: string[] = [];

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    await db.insert(tenants).values({ id: tenantId, name: "e2-downward", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Downward Parent",
      role: "PARENT",
      email: `down-${tenantId}@test.local`,
    });
    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      const actorRole = req.headers["x-actor-role"];
      const actorId = req.headers["x-actor-id"];
      if (typeof actorRole === "string" && typeof actorId === "string") {
        req.enterpriseContext = {
          requestId: "e2-down",
          actorId,
          actorRole,
          tenant: { tenantId, role: actorRole },
        } as never;
      }
    });
    registerRecommendationRoutes(app, {
      store,
      db,
      resolveAccess: (input) => resolveLearnerAccess(db, input),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    if (learnerIds.length > 0) {
      for (const table of [
        adaptiveEventOutbox,
        notificationTasks,
        learningSupportCases,
        mainBrainFindings,
        learnerObservedStateCheckpoints,
        profileRecommendationSnapshots,
        profileRecommendationsV2,
        adaptiveMasteryEvidence,
        learnerSkillMastery,
        learnerAdaptiveProfiles,
        brainStates,
      ] as const) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await db.delete(table as any).where(inArray((table as any).learnerId, learnerIds));
      }
      await db.delete(learners).where(inArray(learners.id, learnerIds));
    }
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
    await (db as unknown as { $client?: { end?: () => Promise<void> } }).$client?.end?.();
  });

  async function grade4LearnerAtMathBand3(): Promise<string> {
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Downward Learner",
      gradeLevel: "4",
      curriculumAlignment: {
        grade_band: "4",
        delivery_level: "3",
        delivery_levels: { math: "3", ela: "4" },
      },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
      masteryLevels: { math: 0.4 },
    });
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
    });
    return learnerId;
  }

  /** One lesson session = two skills x 5 independent responses (10 total). */
  async function seedSession(
    learnerId: string,
    hoursAgo: number,
    correctPerSkill: number,
    opts: { supportLevel?: number; barrier?: boolean } = {},
  ): Promise<void> {
    const sessionId = randomUUID();
    const at = new Date(Date.now() - hoursAgo * 3_600_000);
    for (const skillId of ["ccss-math.3.oa.a.1", "ccss-math.3.oa.a.2"]) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        lessonSessionId: sessionId,
        subjectKey: "math",
        skillId,
        standardCode: "3.OA.A.1",
        targetGrade: "4",
        supportLevel: opts.supportLevel ?? 1,
        attempted: 5,
        correct: correctPerSkill,
        hintsUsed: 0,
        outcome: correctPerSkill >= 4 ? "mastered_independent" : "emerging",
        sourceSurface: "web_lesson_shell",
        sourceService: "learning-svc",
        createdAt: at,
      });
    }
    if (opts.barrier) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        lessonSessionId: sessionId,
        subjectKey: "math",
        skillId: "ccss-math.3.oa.a.3",
        supportLevel: 1,
        attempted: 3,
        correct: 0,
        outcome: "access_barrier",
        sourceService: "learning-svc",
        createdAt: at,
      });
    }
  }

  async function deliveryRecs(learnerId: string) {
    return (await store.listByLearner(learnerId)).filter(
      (r) => r.type === "delivery_level_change",
    );
  }

  it("sustained low independent success -> one parent-approved proposal that lowers ONLY the delivery band", async () => {
    const learnerId = await grade4LearnerAtMathBand3();
    // One bad session first: nothing.
    await seedSession(learnerId, 30, 2);
    await evaluateLearner(db, store, log, learnerId);
    expect(await deliveryRecs(learnerId)).toHaveLength(0);

    // Two more: 12 of 30 independent answers right across the last three
    // (4 of 10 in each session).
    await seedSession(learnerId, 20, 2);
    await seedSession(learnerId, 10, 2);
    await evaluateLearner(db, store, log, learnerId);
    const [rec, ...rest] = await deliveryRecs(learnerId);
    expect(rest).toHaveLength(0);
    expect(rec.status).toBe("PENDING");
    expect(rec.proposedValue).toMatchObject({
      subjectKey: "math",
      from: "3",
      to: "2",
      direction: "lower",
    });
    expect(rec.policyVersion).toBe(DOWNWARD_DELIVERY_POLICY_VERSION);
    expect(rec.parentSummary).toMatch(/12 of 30/);
    expect(rec.baseObservedStateVersion).toBeGreaterThanOrEqual(1);

    // Same notification path as every other proposal: a durable task for
    // the parent.
    const tasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, rec.id));
    expect(tasks.some((t) => t.audienceUserId === parentId)).toBe(true);

    // Re-evaluation does not duplicate.
    await evaluateLearner(db, store, log, learnerId);
    expect(await deliveryRecs(learnerId)).toHaveLength(1);

    // A learner-scoped caller never reads it.
    const asLearner = await app.inject({
      method: "GET",
      url: `/api/recommendations/${rec.id}`,
      headers: { "x-actor-id": learnerId, "x-actor-role": "learner" },
    });
    expect(asLearner.statusCode).toBeGreaterThanOrEqual(400);

    // Parent approves through the real route.
    const accepted = await app.inject({
      method: "POST",
      url: `/api/recommendations/${rec.id}/accept`,
      headers: { "x-actor-id": parentId, "x-actor-role": "parent" },
      payload: {},
    });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json().recommendation.status).toBe("APPLYING");
    expect(await recordBrainEffectVerdict(db, rec.id, {
      status: "applied",
      commandKey: `brain-cmd:recommendation-effect:${rec.id}`,
    })).toMatchObject({ status: "APPLIED" });

    // ONLY the math delivery band moved, one band down.
    const [learnerRow] = await db.select().from(learners).where(eq(learners.id, learnerId));
    const alignment = learnerRow.curriculumAlignment as Record<string, unknown>;
    expect(alignment.delivery_levels).toEqual({ math: "2", ela: "4" });
    // The curriculum TARGET is unchanged.
    expect(alignment.grade_band).toBe("4");
    expect(alignment.delivery_level).toBe("3");
    expect(learnerRow.gradeLevel).toBe("4");
    const [profile] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(profile.profileVersion).toBe(2);
    expect(profile.targetCurriculumGrade).toBe("4");
    expect(profile.enrolledGrade).toBe("4");

    // A LOWERED level is not a level-up: no learner.level_up / caught_up
    // event and no "Moved up a level" notification.
    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    expect(outbox.some((o) => o.eventType === "recommendation.applied")).toBe(true);
    expect(
      outbox.filter((o) => o.eventType === "learner.level_up" || o.eventType === "learner.caught_up"),
    ).toEqual([]);
    const levelTasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, rec.id));
    expect(levelTasks.filter((t) => t.kind === "level_up" || t.kind === "caught_up")).toEqual([]);

    // Cooldown: still-low evidence right after the change proposes nothing.
    await seedSession(learnerId, 1, 2);
    await evaluateLearner(db, store, log, learnerId);
    expect(await deliveryRecs(learnerId)).toHaveLength(1);
  });

  it("supported-only struggle and access-barrier sessions never produce the proposal", async () => {
    const supported = await grade4LearnerAtMathBand3();
    for (const h of [30, 20, 10]) await seedSession(supported, h, 1, { supportLevel: 2 });
    await evaluateLearner(db, store, log, supported);
    expect(await deliveryRecs(supported)).toHaveLength(0);

    const barrier = await grade4LearnerAtMathBand3();
    await seedSession(barrier, 30, 2);
    await seedSession(barrier, 20, 2, { barrier: true });
    await seedSession(barrier, 10, 2);
    await evaluateLearner(db, store, log, barrier);
    expect(await deliveryRecs(barrier)).toHaveLength(0);
  });
});
