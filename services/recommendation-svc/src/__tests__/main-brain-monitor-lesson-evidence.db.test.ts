/**
 * D1 — the Main Brain monitor must classify from the evidence production
 * ALWAYS writes (`adaptive_mastery_evidence`, one row per lesson session ×
 * skill), not only from `learner_skill_mastery`.
 *
 * In production the mastery model is off (`AIVO_MASTERY_MODEL_ENABLED`
 * unset), so `learner_skill_mastery` holds only the baseline anchor seeds
 * (`baseline:<subject>`, recentP=[], trend=stable) whose skill ids never
 * join to lesson evidence. Every scenario below seeds exactly that
 * production shape — a baseline anchor plus lesson evidence, NO mastery-
 * model rows — and requires the corresponding finding AND suggestion.
 *
 * Also pinned: a single bad session never yields a regression; supported
 * outcomes never count as independent success (nor as independent
 * failure); and when real mastery-model rows exist for a skill the old
 * mastery-model window is used.
 *
 * Real Postgres; skipped without DATABASE_URL.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  adaptiveMasteryEvidence,
  createDb,
  learnerObservedStateCheckpoints,
  learnerSkillMastery,
  learners,
  learningSupportCases,
  mainBrainFindings,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { evaluateLearner, learnersDueForSweep } from "../services/main-brain-monitor.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

const log = { info: vi.fn(), warn: vi.fn() };

type Outcome =
  | "mastered_independent"
  | "mastered_with_support"
  | "emerging"
  | "prerequisite_gap"
  | "access_barrier";

interface EvidenceSpec {
  outcome: Outcome;
  /** Scaffold rung in force (0..3). Default 1 (the independent ceiling). */
  supportLevel?: number;
  hintsUsed?: number;
  /** Override the session id (to put several rows in ONE session). */
  sessionId?: string;
}

describeDb("Main Brain monitor from lesson evidence (Postgres, no mastery model)", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let tenantId: string;
  let parentId: string;
  const learnerIds: string[] = [];
  const now = new Date();

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    store = new DrizzleRecommendationStore(db);
    tenantId = randomUUID();
    parentId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "d1-lesson-evidence", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "D1 Parent",
      role: "PARENT",
      email: `d1-${tenantId}@test.local`,
    });
  });

  afterAll(async () => {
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

  /** A learner in the production shape: baseline anchor seed only. */
  async function productionShapedLearner(): Promise<string> {
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "D1 Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
    });
    // Exactly what baseline-finalizer writes (services/assessment-svc
    // baseline-finalizer.ts "mastery_seed"): an anchor row whose skill id
    // never joins to lesson evidence, recentP=[], trend=stable.
    await db.insert(learnerSkillMastery).values({
      learnerId,
      tenantId,
      skillId: "baseline:math",
      subject: "math",
      pMastery: 0.55,
      theta: 0.2,
      pInit: 0.55,
      nObs: 12,
      modelVersion: "baseline-v2",
    });
    return learnerId;
  }

  /** Insert evidence rows for one skill, one session per spec (unless the
   *  spec pins a session), spaced one hour apart and ending one hour ago. */
  async function seedEvidence(
    learnerId: string,
    skillId: string,
    specs: EvidenceSpec[],
  ): Promise<void> {
    const start = now.getTime() - (specs.length + 1) * 3_600_000;
    for (const [i, spec] of specs.entries()) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        lessonSessionId: spec.sessionId ?? randomUUID(),
        subjectKey: "math",
        skillId,
        standardCode: "4.NBT.B.4",
        supportLevel: spec.supportLevel ?? 1,
        attempted: 5,
        correct:
          spec.outcome === "mastered_independent" || spec.outcome === "mastered_with_support"
            ? 5
            : spec.outcome === "emerging"
              ? 2
              : 1,
        hintsUsed: spec.hintsUsed ?? 0,
        outcome: spec.outcome,
        sourceSurface: "web_lesson_shell",
        sourceService: "learning-svc",
        observedStateVersion: 1,
        createdAt: new Date(start + i * 3_600_000),
      });
    }
  }

  async function openFindings(learnerId: string, skillId: string) {
    return db
      .select()
      .from(mainBrainFindings)
      .where(
        and(
          eq(mainBrainFindings.learnerId, learnerId),
          eq(mainBrainFindings.skillId, skillId),
          eq(mainBrainFindings.status, "open"),
        ),
      );
  }

  async function pendingRecTypes(learnerId: string): Promise<string[]> {
    const recs = await store.listByLearner(learnerId);
    return recs.filter((r) => r.status === "PENDING").map((r) => r.type);
  }

  async function latestSkillState(learnerId: string, skillId: string) {
    const [cp] = await db
      .select()
      .from(learnerObservedStateCheckpoints)
      .where(eq(learnerObservedStateCheckpoints.learnerId, learnerId))
      .orderBy(desc(learnerObservedStateCheckpoints.version))
      .limit(1);
    return (cp?.skillStates as Record<string, Record<string, unknown>> | undefined)?.[skillId];
  }

  const SKILL = "ccss-math.4.nbt.b.4";

  it("(a) a dominant access barrier → access_barrier finding + ACCESS suggestion, never regression", async () => {
    const learnerId = await productionShapedLearner();
    await seedEvidence(learnerId, SKILL, [
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "access_barrier" },
      { outcome: "access_barrier" },
      { outcome: "access_barrier" },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const findings = await openFindings(learnerId, SKILL);
    expect(findings.map((f) => f.findingType)).toEqual(["access_barrier"]);
    const f = findings[0];
    expect((f.currentState as { evidenceSource?: string }).evidenceSource).toBe("lesson_evidence");
    expect(f.policyVersion).toBe("monitor-policy-v1");
    expect((f.evidenceIds as string[]).length).toBe(6);

    const types = await pendingRecTypes(learnerId);
    expect(types).toContain("accommodation_add");
    expect(types).not.toContain("mastery_adjustment");
    // The barrier sessions never lowered the independent estimate.
    const state = await latestSkillState(learnerId, SKILL);
    expect(state?.p).toBe(1);
    expect(state?.barrier).toBe(3);
  });

  it("(b) a plateau → plateau finding + strategy-refresh suggestion (supported successes do not move it)", async () => {
    const learnerId = await productionShapedLearner();
    // Independent attempts stay flat at "not yet"; interleaved SUPPORTED
    // successes (scaffold rung 2, or hints) must not count as independent
    // success — if they did, the series would move and this would read as
    // progress.
    await seedEvidence(learnerId, SKILL, [
      { outcome: "emerging" },
      { outcome: "mastered_with_support", supportLevel: 2 },
      { outcome: "emerging" },
      { outcome: "mastered_with_support", supportLevel: 3 },
      { outcome: "emerging" },
      { outcome: "emerging", hintsUsed: 2 }, // hinted ⇒ supported, not independent
      { outcome: "emerging" },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const findings = await openFindings(learnerId, SKILL);
    expect(findings.map((f) => f.findingType)).toEqual(["plateau"]);
    const f = findings[0];
    expect((f.currentState as Record<string, unknown>).independentObs).toBe(4);
    expect((f.currentState as Record<string, unknown>).supportedObs).toBe(3);
    expect((f.trend as { series: number[] }).series).toEqual([0, 0, 0, 0]);
    expect(await pendingRecTypes(learnerId)).toContain("tutor_strategy_change");
  });

  it("(c) a prerequisite gap → prerequisite_gap finding + teacher-review suggestion", async () => {
    const learnerId = await productionShapedLearner();
    await seedEvidence(learnerId, SKILL, [
      { outcome: "emerging" },
      { outcome: "prerequisite_gap" },
      { outcome: "emerging" },
      { outcome: "prerequisite_gap" },
      { outcome: "prerequisite_gap" },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const findings = await openFindings(learnerId, SKILL);
    expect(findings.map((f) => f.findingType)).toEqual(["prerequisite_gap"]);
    expect(await pendingRecTypes(learnerId)).toContain("teacher_review_request");
  });

  it("(d) a regression across ≥ minSessions sessions → ONE sustained_regression finding + mastery suggestion; idempotent", async () => {
    const learnerId = await productionShapedLearner();
    await seedEvidence(learnerId, SKILL, [
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "emerging" },
      { outcome: "emerging" },
      { outcome: "emerging" },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const findings = await openFindings(learnerId, SKILL);
    expect(findings.map((f) => f.findingType)).toEqual(["sustained_regression"]);
    const f = findings[0];
    expect((f.trend as { distinctSessions: number }).distinctSessions).toBe(6);
    expect((f.trend as { evidenceSource?: string }).evidenceSource).toBe("lesson_evidence");
    expect(String((f.explanation as { parent: string }).parent)).toContain("not just one");
    const regressionRecs = (await store.listByLearner(learnerId)).filter(
      (r) => r.type === "mastery_adjustment" && r.status === "PENDING",
    );
    expect(regressionRecs.length).toBe(1);
    expect(regressionRecs[0].findingId).toBe(f.id);

    // Re-evaluation duplicates nothing (open-state dedup).
    await evaluateLearner(db, store, log, learnerId, now);
    expect((await openFindings(learnerId, SKILL)).length).toBe(1);
    expect(
      (await store.listByLearner(learnerId)).filter(
        (r) => r.type === "mastery_adjustment" && r.status === "PENDING",
      ).length,
    ).toBe(1);
  });

  it("a single bad session (even with several rows) never produces a regression", async () => {
    const learnerId = await productionShapedLearner();
    const badSession = randomUUID();
    await seedEvidence(learnerId, SKILL, [
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "emerging", sessionId: badSession },
      { outcome: "emerging", sessionId: badSession },
      { outcome: "emerging", sessionId: badSession },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const findings = await openFindings(learnerId, SKILL);
    expect(findings.some((f) => f.findingType === "sustained_regression")).toBe(false);
    expect(await pendingRecTypes(learnerId)).not.toContain("mastery_adjustment");
  });

  it("supported outcomes count neither as independent success nor as independent failure", async () => {
    // Supported struggles after independent successes are NOT a decline of
    // the independent estimate…
    const declineLearner = await productionShapedLearner();
    await seedEvidence(declineLearner, SKILL, [
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "emerging", supportLevel: 2 },
      { outcome: "emerging", supportLevel: 3 },
      { outcome: "prerequisite_gap", hintsUsed: 3 },
    ]);
    await evaluateLearner(db, store, log, declineLearner, now);
    const declineFindings = await openFindings(declineLearner, SKILL);
    expect(declineFindings.some((f) => f.findingType === "sustained_regression")).toBe(false);
    const declineState = await latestSkillState(declineLearner, SKILL);
    expect(declineState?.p).toBe(1);
    expect(declineState?.independent).toBe(3);
    expect(declineState?.supported).toBe(3);

    // …and supported successes are never independent mastery.
    const supportedLearner = await productionShapedLearner();
    await seedEvidence(supportedLearner, SKILL, [
      { outcome: "mastered_with_support", supportLevel: 2 },
      { outcome: "mastered_with_support", supportLevel: 2 },
      { outcome: "mastered_with_support", supportLevel: 3 },
      { outcome: "mastered_with_support", supportLevel: 2 },
      { outcome: "mastered_with_support", supportLevel: 2 },
    ]);
    await evaluateLearner(db, store, log, supportedLearner, now);
    const supportedFindings = await openFindings(supportedLearner, SKILL);
    expect(supportedFindings.some((f) => f.findingType === "mastered_independent")).toBe(false);
    const supportedState = await latestSkillState(supportedLearner, SKILL);
    expect(supportedState?.independent).toBe(0);
    expect(supportedState?.supported).toBe(5);
    // No independent evidence ⇒ no independent estimate: honest null,
    // never a fabricated zero (support/barriers are not low ability).
    expect(supportedState?.p).toBeNull();
  });

  it("the scheduled sweep picks up a learner whose only recent activity is lesson evidence", async () => {
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "D1 Sweep Learner",
      gradeLevel: "4",
    });
    // No learner_skill_mastery row at all — only lesson evidence (the sweep
    // used to enumerate learner_skill_mastery alone).
    await seedEvidence(learnerId, SKILL, [{ outcome: "emerging" }]);
    const due = await learnersDueForSweep(db, 100_000, now);
    expect(due).toContain(learnerId);
  });

  it("with real learner_skill_mastery rows for a skill, the mastery-model window is used for that skill", async () => {
    const learnerId = await productionShapedLearner();
    // Mastery model on (e.g. staging): a declining posterior series.
    await db.insert(learnerSkillMastery).values({
      learnerId,
      tenantId,
      skillId: SKILL,
      subject: "math",
      pMastery: 0.38,
      theta: -0.5,
      pInit: 0.4,
      nObs: 8,
      independentObs: 8,
      supportedObs: 0,
      lastTrend: "declining",
      recentP: [0.78, 0.72, 0.63, 0.52, 0.38],
      uncertainty: 0.12,
      modelVersion: "bkt-v1",
    });
    // Lesson evidence for the SAME skill that, read on its own, would say
    // independent mastery — it must not override the model's window.
    await seedEvidence(learnerId, SKILL, [
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
      { outcome: "mastered_independent" },
    ]);
    // A different skill with lesson evidence only → evidence-derived.
    const OTHER = "ccss-math.4.nbt.b.5";
    await seedEvidence(learnerId, OTHER, [
      { outcome: "emerging" },
      { outcome: "emerging" },
      { outcome: "emerging" },
      { outcome: "emerging" },
      { outcome: "emerging" },
    ]);
    await evaluateLearner(db, store, log, learnerId, now);

    const modelFindings = await openFindings(learnerId, SKILL);
    expect(modelFindings.map((f) => f.findingType)).toEqual(["sustained_regression"]);
    expect((modelFindings[0].currentState as { evidenceSource?: string }).evidenceSource).toBe(
      "mastery_model",
    );
    expect((modelFindings[0].trend as { series: number[] }).series).toEqual([
      0.78, 0.72, 0.63, 0.52, 0.38,
    ]);

    const otherFindings = await openFindings(learnerId, OTHER);
    expect(otherFindings.map((f) => f.findingType)).toEqual(["plateau"]);
    expect((otherFindings[0].currentState as { evidenceSource?: string }).evidenceSource).toBe(
      "lesson_evidence",
    );
  });
});
