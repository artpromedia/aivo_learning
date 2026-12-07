/**
 * Main Brain closed-loop scenarios (Phase 16) against REAL Postgres.
 *
 * Proves the product promise end to end through the canonical stores:
 *
 *   A. PROGRESS — grade-4 learner at delivery level 2; sustained on-grade
 *      evidence → upward recommendation → durable care-team task → parent
 *      approval → new governed profile version + alignment write the next
 *      lesson reads + outbox events + applied receipt.
 *   B. REGRESSION — one bad session produces NOTHING; sustained multi-
 *      session decline produces ONE deduplicated sustained_regression
 *      finding + one recommendation; re-evaluation does not duplicate;
 *      recovery resolves the finding.
 *   C. ACCESS BARRIER — barrier-dominant misses classify as access_barrier
 *      (never regression), mastery is not downgraded, and the proposal is
 *      an ACCESS adjustment.
 *
 * Requires DATABASE_URL (CI Postgres job); skipped otherwise.
 */
import { randomUUID } from "node:crypto";
import { recordBrainEffectVerdict } from "../services/brain-command-delivery.js";
import { and, desc, eq } from "drizzle-orm";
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
  lessonSessions,
  learningSupportCases,
  mainBrainFindings,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import Fastify from "fastify";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { evaluateLearner } from "../services/main-brain-monitor.js";
import { registerRecommendationRoutes } from "../routes/recommendations.js";
import { registerCandidateRoutes } from "../routes/candidates.js";
import { resolveServiceIdentity } from "@aivo/security";
import { resolveLearnerAccess } from "@aivo/db";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const log = { info: vi.fn(), warn: vi.fn() };

describeDb("Main Brain closed loop (Postgres)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;
  let app: ReturnType<typeof Fastify>;

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "e2e-loop", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Loop Parent",
      role: "PARENT",
      email: `loop-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Loop Learner",
      gradeLevel: "4",
      curriculumAlignment: {
        grade_band: "4",
        delivery_level: "2",
        delivery_levels: { math: "2" },
      },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      curriculumAlignment: { grade_band: "4", delivery_level: "2" },
      masteryLevels: { math: 0.6 },
    });
    // Approved governed profile version 1.
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
    });

    // Real routes with the real auth semantics: services present the dev
    // service secret; the parent presents a stamped verified context; the
    // canonical learner-access resolver runs against the real DB.
    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req, reply) => {
      const svc = resolveServiceIdentity(req.headers as Record<string, unknown>, {
        audience: "recommendation-svc",
      });
      if (svc.kind === "invalid") return reply.code(401).send({ error: "bad service token" });
      if (svc.kind === "service") {
        req.enterpriseContext = {
          requestId: "e2e",
          actorId: svc.identity.actorId,
          actorRole: "service",
          serviceName: svc.identity.serviceName,
          tenant: svc.identity.tenantId
            ? { tenantId: svc.identity.tenantId, role: "service" }
            : undefined,
        } as never;
        return;
      }
      const actorRole = req.headers["x-actor-role"];
      const actorId = req.headers["x-actor-id"];
      if (typeof actorRole === "string" && typeof actorId === "string") {
        req.enterpriseContext = {
          requestId: "e2e",
          actorId,
          actorRole,
          tenant: { tenantId: String(req.headers["x-tenant-id"] ?? tenantId), role: actorRole },
        } as never;
      }
    });
    registerRecommendationRoutes(app, {
      store,
      db,
      resolveAccess: (input) => resolveLearnerAccess(db, input),
    });
    registerCandidateRoutes(app, {
      store,
      db,
      evaluateLearner: (lid) => evaluateLearner(db, store, log, lid),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    for (const table of [
      adaptiveEventOutbox,
      notificationTasks,
      learningSupportCases, // F5: actionable findings raise case signals for this learner
      mainBrainFindings,
      learnerObservedStateCheckpoints,
      profileRecommendationSnapshots,
      profileRecommendationsV2,
      adaptiveMasteryEvidence,
      lessonSessions,
      learnerSkillMastery,
      learnerAdaptiveProfiles,
      brainStates,
    ] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await db.delete(table as any).where(eq((table as any).learnerId, learnerId));
    }
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  const serviceHeaders = {
    "x-service-token": "aivo-internal-dev-token",
    "x-internal-service": "learning-svc",
    "x-aivo-audience": "recommendation-svc",
  } as const;
  const parentHeaders = () => ({
    "x-actor-id": parentId,
    "x-actor-role": "parent",
    "x-tenant-id": tenantId,
  });

  it("A. sustained progress → upward recommendation → parent approval → new profile version + changed lesson context", async () => {
    // Three distinct grade-4 target skills demonstrated at on-grade level
    // while delivery sits at 2 — the upward rule's qualifying evidence.
    const signals = ["nf.a.1", "nf.a.2", "nf.b.3"].map((skill, i) => ({
      source: "lesson",
      metric: "mastery_signal",
      value: 0.75 + i * 0.02,
      summary: `Mastery moved on ccss-math.4.${skill}`,
      metadata: {
        skillId: `ccss-math.4.${skill}`,
        subjectId: "math",
        subjectKey: "math",
        before: 0.55,
        after: 0.75 + i * 0.02,
        levelBefore: "approaching",
        levelAfter: "on_grade_level",
        confidence: 0.8,
      },
    }));
    const sessions = [randomUUID(), randomUUID()];
    await db.insert(lessonSessions).values(sessions.map((id, index) => ({
      id, tenantId, learnerId, tutorSku: "synthetic-math", subject: "math",
      status: index === 0 ? "COMPLETED" as const : "STARTED" as const,
      completedAt: index === 0 ? new Date() : null,
    })));
    await db.insert(adaptiveMasteryEvidence).values(signals.map((signal, index) => ({
      tenantId, learnerId, lessonSessionId: sessions[index % 2]!, subjectKey: "math",
      skillId: signal.metadata.skillId, supportLevel: 0, attempted: 4, correct: 4,
      outcome: "mastered_independent",
    })));
    const generate = () => app.inject({
      method: "POST",
      url: "/api/recommendations/candidates",
      headers: { ...serviceHeaders, "x-tenant-id": tenantId },
      payload: {
        learnerId,
        signals,
        currentProfile: { gradeBand: "4", deliveryLevels: { math: "2" }, deliveryLevel: "2" },
      },
    });
    const beforeSecondCompletion = await generate();
    expect(beforeSecondCompletion.statusCode).toBe(200);
    expect(beforeSecondCompletion.json().recommendations).toEqual([]);
    await db.update(lessonSessions).set({ status: "COMPLETED", completedAt: new Date() })
      .where(eq(lessonSessions.id, sessions[1]!));
    const gen = await generate();
    expect(gen.statusCode).toBe(200);
    const upward = (gen.json() as { recommendations: Array<Record<string, unknown>> })
      .recommendations.find((r) => r.type === "delivery_level_change");
    expect(upward, "upward delivery recommendation must be generated").toBeDefined();
    const recId = upward!.id as string;

    // The store populated authoritative scope; the care-team task is durable.
    const [row] = await db
      .select()
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.id, recId));
    expect(row.tenantId).toBe(tenantId);
    const tasks = await db
      .select()
      .from(notificationTasks)
      .where(eq(notificationTasks.recommendationId, recId));
    expect(tasks.length).toBeGreaterThanOrEqual(1);
    expect(tasks.some((t) => t.audienceUserId === parentId)).toBe(true);

    // Parent approves through the real route (verified context, relationship
    // resolved against the real learner row).
    const accepted = await app.inject({
      method: "POST",
      url: `/api/recommendations/${recId}/accept`,
      headers: parentHeaders(),
      payload: {},
    });
    expect(accepted.statusCode).toBe(200);
    const decided = (accepted.json() as { recommendation: { status: string; appliedReceipt: unknown } })
      .recommendation;
    expect(decided.status).toBe("APPLYING");
    expect(decided.appliedReceipt).toBeTruthy();
    expect(await recordBrainEffectVerdict(db, recId, {
      status: "applied",
      commandKey: `brain-cmd:recommendation-effect:${recId}`,
    })).toMatchObject({ status: "APPLIED" });

    // Durable consequences: subject band raised, governed profile v2, outbox.
    const [learnerRow] = await db.select().from(learners).where(eq(learners.id, learnerId));
    const alignment = learnerRow.curriculumAlignment as {
      delivery_levels?: Record<string, string>;
    };
    expect(alignment.delivery_levels?.math).toBe("3");
    const [profile] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    expect(profile.profileVersion).toBe(2);
    expect(profile.revisionReason).toBe("recommendation_effect");
    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.learnerId, learnerId));
    expect(outbox.some((o) => o.eventType === "recommendation.applied")).toBe(true);
    expect(outbox.some((o) => o.eventType === "profile.version.created")).toBe(true);
  });

  it("B. one bad session creates nothing; sustained decline creates ONE finding + ONE recommendation; recovery resolves it", async () => {
    // One weak session: few observations, one session — must classify as
    // insufficient evidence, never regression.
    await db.insert(learnerSkillMastery).values({
      learnerId,
      tenantId,
      skillId: "ccss-math.4.nbt.b.4",
      subject: "math",
      pMastery: 0.55,
      theta: 0.2,
      pInit: 0.4,
      nObs: 2,
      independentObs: 2,
      supportedObs: 0,
      lastTrend: "declining",
      recentP: [0.7, 0.55],
      uncertainty: 0.2,
    });
    const sessionA = randomUUID();
    await db.insert(adaptiveMasteryEvidence).values({
      tenantId,
      learnerId,
      lessonSessionId: sessionA,
      subjectKey: "math",
      skillId: "ccss-math.4.nbt.b.4",
      supportLevel: 1,
      attempted: 4,
      correct: 1,
      outcome: "emerging",
    });
    await evaluateLearner(db, store, log, learnerId);
    let findings = await db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.findingType, "sustained_regression"),
        ),
      );
    expect(findings.length, "a single bad session must never fire regression").toBe(0);

    // Sustained decline: enough observations across enough DISTINCT
    // sessions, declining beyond uncertainty, no barrier explanation.
    await db
      .update(learnerSkillMastery)
      .set({
        pMastery: 0.38,
        nObs: 8,
        independentObs: 8,
        recentP: [0.78, 0.72, 0.63, 0.52, 0.38],
        lastTrend: "declining",
        uncertainty: 0.12,
      })
      .where(
        and(
          eq(learnerSkillMastery.learnerId, learnerId),
          eq(learnerSkillMastery.skillId, "ccss-math.4.nbt.b.4"),
        ),
      );
    for (let i = 0; i < 3; i += 1) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        lessonSessionId: randomUUID(),
        subjectKey: "math",
        skillId: "ccss-math.4.nbt.b.4",
        supportLevel: 1,
        attempted: 4,
        correct: 1,
        outcome: "emerging",
      });
    }
    await evaluateLearner(db, store, log, learnerId);
    findings = await db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.findingType, "sustained_regression"),
          eq(mainBrainFindings.status, "open"),
        ),
      );
    expect(findings.length).toBe(1);
    const finding = findings[0];
    // The COMPLETE trend series is preserved and the explanation never
    // presents correlation as causation.
    expect((finding.trend as { series: number[] }).series.length).toBeGreaterThanOrEqual(5);
    const parentExplanation = (finding.explanation as { parent: string }).parent;
    expect(parentExplanation).toContain("not just one");
    expect(parentExplanation.toLowerCase()).not.toContain("caused");

    const recs = await store.listByLearner(learnerId);
    const regressionRecs = recs.filter(
      (r) => r.type === "mastery_adjustment" && r.status === "PENDING",
    );
    expect(regressionRecs.length).toBe(1);
    expect(regressionRecs[0].findingId).toBeTruthy();
    expect(regressionRecs[0].baseObservedStateVersion).toBeGreaterThanOrEqual(1);

    // Idempotency: re-evaluation duplicates nothing.
    await evaluateLearner(db, store, log, learnerId);
    const findingsAgain = await db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.findingType, "sustained_regression"),
          eq(mainBrainFindings.status, "open"),
        ),
      );
    expect(findingsAgain.length).toBe(1);
    const recsAgain = (await store.listByLearner(learnerId)).filter(
      (r) => r.type === "mastery_adjustment" && r.status === "PENDING",
    );
    expect(recsAgain.length).toBe(1);

    // Recovery: rising evidence auto-resolves the finding.
    await db
      .update(learnerSkillMastery)
      .set({
        pMastery: 0.7,
        nObs: 11,
        recentP: [0.52, 0.38, 0.5, 0.62, 0.7],
        lastTrend: "rising",
      })
      .where(
        and(
          eq(learnerSkillMastery.learnerId, learnerId),
          eq(learnerSkillMastery.skillId, "ccss-math.4.nbt.b.4"),
        ),
      );
    await evaluateLearner(db, store, log, learnerId);
    const resolved = await db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.findingType, "sustained_regression"),
        ),
      );
    expect(resolved.every((f) => f.status === "resolved")).toBe(true);
  });

  it("C. an access barrier classifies as access_barrier (never regression), keeps mastery, and proposes an ACCESS adjustment", async () => {
    await db.insert(learnerSkillMastery).values({
      learnerId,
      tenantId,
      skillId: "ccss-math.4.md.a.2",
      subject: "math",
      pMastery: 0.45,
      theta: 0,
      pInit: 0.4,
      nObs: 6,
      independentObs: 2,
      supportedObs: 1,
      accessBarrierCount: 5,
      lastTrend: "declining",
      recentP: [0.6, 0.55, 0.5, 0.45],
      uncertainty: 0.1,
    });
    for (let i = 0; i < 3; i += 1) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        lessonSessionId: randomUUID(),
        subjectKey: "math",
        skillId: "ccss-math.4.md.a.2",
        supportLevel: 1,
        attempted: 3,
        correct: 0,
        outcome: "access_barrier",
      });
    }
    const pBefore = 0.45;
    await evaluateLearner(db, store, log, learnerId);

    const barrierFindings = await db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.skillId, "ccss-math.4.md.a.2"),
          eq(mainBrainFindings.status, "open"),
        ),
      );
    expect(barrierFindings.length).toBe(1);
    expect(barrierFindings[0].findingType).toBe("access_barrier");

    // Mastery untouched — a barrier is never an ability downgrade.
    const [skill] = await db
      .select()
      .from(learnerSkillMastery)
      .where(
        and(
          eq(learnerSkillMastery.learnerId, learnerId),
          eq(learnerSkillMastery.skillId, "ccss-math.4.md.a.2"),
        ),
      );
    expect(skill.pMastery).toBeCloseTo(pBefore, 5);

    // The proposal is an ACCESS adjustment — not an ability regression.
    const recs = await store.listByLearner(learnerId);
    const accessRec = recs.find(
      (r) => r.type === "accommodation_add" && r.status === "PENDING",
    );
    expect(accessRec, "access-barrier finding must propose an access adjustment").toBeDefined();
    const abilityRecsForSkill = recs.filter(
      (r) =>
        r.type === "mastery_adjustment" &&
        r.status === "PENDING" &&
        JSON.stringify(r.evidence).includes("md.a.2"),
    );
    expect(abilityRecsForSkill.length).toBe(0);
  });

  it("BD-01: findings read is relationship-scoped and audience-projected", async () => {
    // Parent (guardian) read: parent-projected explanation + full trend.
    const asParent = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerId}?status=all`,
      headers: parentHeaders(),
    });
    expect(asParent.statusCode).toBe(200);
    const parentBody = asParent.json() as {
      findings: Array<Record<string, unknown>>;
      monitoring?: string;
    };
    const parentFindings = parentBody.findings;
    // ATM-08 discriminator: with a DB the deterministic monitor runs (the
    // agent flag is unset in tests), and the UI can tell "monitoring off"
    // from "monitoring found nothing".
    expect(parentBody.monitoring).toBe("deterministic");
    expect(parentFindings.length).toBeGreaterThanOrEqual(2);
    const regression = parentFindings.find(
      (f) => f.findingType === "sustained_regression",
    )!;
    expect(regression).toBeDefined();
    expect(typeof regression.explanation).toBe("string");
    expect(String(regression.explanation)).toContain("not just one");
    expect(regression.trend).toBeDefined();
    expect(regression.modelVersion).toBeTruthy();

    // A same-tenant stranger is denied the findings read too.
    const strangerId = randomUUID();
    await db.insert(users).values({
      id: strangerId,
      tenantId,
      name: "Findings Stranger",
      role: "PARENT",
      email: `fstranger-${strangerId}@test.local`,
    });
    const asStranger = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerId}`,
      headers: { "x-actor-id": strangerId, "x-actor-role": "parent", "x-tenant-id": tenantId },
    });
    expect(asStranger.statusCode).toBe(403);
    await db.delete(users).where(eq(users.id, strangerId));
  });

  it("cross-tenant and unrelated same-tenant actors are denied", async () => {
    const recs = await store.listByLearner(learnerId);
    const anyRec = recs[0];
    expect(anyRec).toBeDefined();

    // A parent from ANOTHER family in the same tenant: no relationship.
    const strangerId = randomUUID();
    await db.insert(users).values({
      id: strangerId,
      tenantId,
      name: "Stranger",
      role: "PARENT",
      email: `stranger-${strangerId}@test.local`,
    });
    const sameTenant = await app.inject({
      method: "GET",
      url: `/api/recommendations/${anyRec.id}`,
      headers: { "x-actor-id": strangerId, "x-actor-role": "parent", "x-tenant-id": tenantId },
    });
    expect(sameTenant.statusCode).toBe(403);

    // Cross-tenant actor: denied before relationships are considered.
    const crossTenant = await app.inject({
      method: "GET",
      url: `/api/recommendations/learner/${learnerId}`,
      headers: { "x-actor-id": parentId, "x-actor-role": "parent", "x-tenant-id": randomUUID() },
    });
    expect(crossTenant.statusCode).toBe(403);
    await db.delete(users).where(eq(users.id, strangerId));
  });
});
