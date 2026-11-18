/**
 * Deliverable 1 — Monitor Agent runtime, shadow disclosure truth, degraded/fallback
 * sweeps, mid-sweep kill switch, per-tenant district_settings overrides, governed
 * learner context + PII scrubbing, and idempotency.
 */
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  adaptiveMasteryEvidence,
  auditEvents,
  brainStates,
  caregiverObservations,
  createDb,
  districtSettings,
  learnerObservedStateCheckpoints,
  learnerParents,
  learnerSettings,
  learnerSkillMastery,
  learners,
  learningSupportCases,
  mainBrainFindings,
  modelScorecards,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { evaluateLearner } from "../services/main-brain-monitor.js";
import {
  MONITOR_AGENT_VERSION,
  __resetMonitorTenantFlagCacheForTests,
  __setMonitorTenantFlagLoaderForTests,
  getMonitorAgentUrl,
  isMonitorAgentKilled,
  resolveMonitorAgentTenantMode,
  runMonitorAgent,
  type MonitorAgentContext,
} from "../services/monitor-agent.js";
import { registerRecommendationRoutes } from "../routes/recommendations.js";

const ENV_KEYS = [
  "AIVO_FEATURE_MONITOR_AGENTIC_MODE",
  "AIVO_MONITOR_AGENT_SHADOW",
  "AIVO_KILL_MONITOR_AGENTIC_MODE",
  "AIVO_MONITOR_AGENT_URL",
  "AIVO_MONITOR_AGENT_TIMEOUT_MS",
] as const;

afterEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  __setMonitorTenantFlagLoaderForTests(null);
  __resetMonitorTenantFlagCacheForTests();
});

function sampleContext(overrides: Partial<MonitorAgentContext> = {}): MonitorAgentContext {
  return {
    learnerId: "00000000-0000-4000-8000-000000000101",
    tenantId: "00000000-0000-4000-8000-000000000201",
    governedProfile: { gradeLevel: "4", gradeBand: "4", deliveryLevel: "3" },
    observedSkillStates: { "math.fractions": { p: 0.35, n: 6, trend: "declining", barrier: 1 } },
    accessPlan: { accommodations: { extraTime: true } },
    activeRelationships: [{ role: "parent" }, { role: "teacher" }],
    openFindings: [
      {
        id: "fnd-1",
        findingType: "sustained_regression",
        subjectKey: "math",
        skillId: "math.fractions",
        confidence: 0.82,
      },
    ],
    previousRecommendations: [],
    observations: [
      {
        role: "caregiver",
        category: "regulation",
        notes: "Contact parent@example.org or 555-234-5678 if fatigue repeats.",
      },
    ],
    allowedEvidenceIds: ["fnd-1", "ev-1"],
    ...overrides,
  };
}

function validProposalFor(ctx: MonitorAgentContext) {
  return {
    findingType: "corroboration",
    learnerId: ctx.learnerId,
    tenantId: ctx.tenantId,
    subjectKey: "math",
    skillId: "math.fractions",
    evidenceIds: [ctx.allowedEvidenceIds[0]],
    currentState: "p=0.35, n=6",
    priorState: "p=0.75",
    trend: "declining",
    confidence: 0.8,
    evidenceSufficiency: "adequate",
    conflicts: [],
    possibleContributingFactors: ["Afternoon fatigue noted alongside declining trend."],
    explanation:
      "Declining math.fractions performance across 6 sessions aligns with recent support signals.",
    proposedAction: "Review scaffold supports with parent and teacher.",
    requiredAudience: ["parent", "teacher"],
    requiredApprovals: ["parent"],
    iepRelevant: false,
    expiresAt: null,
    policyVersion: "monitor-policy-v1",
  };
}

describe("Monitor Agent unit gates (dynamic URL, kill switch, timeout, malformed fallback)", () => {
  const log = { info: vi.fn(), warn: vi.fn() };
  const fakeScorecardPassedDb = {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: () => ({
            limit: async () => [{ passed: true }],
          }),
        }),
      }),
    }),
  } as unknown as Database;

  it("reads AIVO_MONITOR_AGENT_URL dynamically per invocation instead of freezing at module load", async () => {
    delete process.env.AIVO_MONITOR_AGENT_URL;
    process.env.AIVO_FEATURE_MONITOR_AGENTIC_MODE = "true";
    process.env.AIVO_MONITOR_AGENT_SHADOW = "true";

    const ctx = sampleContext();
    const first = await runMonitorAgent(fakeScorecardPassedDb, log, ctx);
    expect(first.mode).toBe("unavailable");

    const seenUrls: string[] = [];
    process.env.AIVO_MONITOR_AGENT_URL = "http://ai-svc.internal/internal/monitor/evaluate";
    expect(getMonitorAgentUrl()).toBe("http://ai-svc.internal/internal/monitor/evaluate");

    const fetchMock: typeof fetch = async (input) => {
      seenUrls.push(String(input));
      return new Response(JSON.stringify({ proposals: [validProposalFor(ctx)] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const second = await runMonitorAgent(fakeScorecardPassedDb, log, ctx, { fetchImpl: fetchMock });
    expect(second.mode).toBe("shadow");
    expect(second.shadowEvaluated).toBe(true);
    expect(second.proposals).toEqual([]);
    expect(seenUrls).toEqual(["http://ai-svc.internal/internal/monitor/evaluate"]);
  });

  it("honors AIVO_KILL_MONITOR_AGENTIC_MODE immediately, including mid-sweep while HTTP is in flight", async () => {
    const env: Record<string, string | undefined> = {
      AIVO_FEATURE_MONITOR_AGENTIC_MODE: "true",
      AIVO_MONITOR_AGENT_URL: "http://ai-svc.internal/internal/monitor/evaluate",
    };
    const ctx = sampleContext();

    const midFlightKillFetch: typeof fetch = async () => {
      env.AIVO_KILL_MONITOR_AGENTIC_MODE = "true";
      expect(isMonitorAgentKilled(env)).toBe(true);
      return new Response(JSON.stringify({ proposals: [validProposalFor(ctx)] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const res = await runMonitorAgent(fakeScorecardPassedDb, log, ctx, {
      env,
      fetchImpl: midFlightKillFetch,
    });
    expect(res.mode).toBe("off");
    expect(res.killedMidSweep).toBe(true);
    expect(res.proposals).toEqual([]);
  });

  it("degrades cleanly on timeout and malformed schema responses without throwing", async () => {
    const env: Record<string, string | undefined> = {
      AIVO_FEATURE_MONITOR_AGENTIC_MODE: "true",
      AIVO_MONITOR_AGENT_URL: "http://ai-svc.internal/internal/monitor/evaluate",
      AIVO_MONITOR_AGENT_TIMEOUT_MS: "60",
    };
    const ctx = sampleContext();

    const hangingFetch: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });

    const timedOut = await runMonitorAgent(fakeScorecardPassedDb, log, ctx, {
      env,
      fetchImpl: hangingFetch,
    });
    expect(timedOut.mode).toBe("unavailable");
    expect(timedOut.proposals).toEqual([]);

    const malformedFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ proposals: [{ findingType: "invalid_action" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const malformed = await runMonitorAgent(fakeScorecardPassedDb, log, ctx, {
      env,
      fetchImpl: malformedFetch,
    });
    expect(malformed.mode).toBe("invalid");
    expect(malformed.proposals).toEqual([]);
    expect(malformed.rejectionReasons?.length).toBeGreaterThan(0);
  });

  it("scrubs PII from observations before sending to the monitor endpoint", async () => {
    const env: Record<string, string | undefined> = {
      AIVO_FEATURE_MONITOR_AGENTIC_MODE: "true",
      AIVO_MONITOR_AGENT_SHADOW: "true",
      AIVO_MONITOR_AGENT_URL: "http://ai-svc.internal/internal/monitor/evaluate",
    };
    const ctx = sampleContext();
    let capturedBody = "";
    const fetchMock: typeof fetch = async (_url, init) => {
      capturedBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ proposals: [validProposalFor(ctx)] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    await runMonitorAgent(fakeScorecardPassedDb, log, ctx, { env, fetchImpl: fetchMock });
    expect(capturedBody).not.toContain("parent@example.org");
    expect(capturedBody).not.toContain("555-234-5678");
    expect(capturedBody).toContain("[redacted-email]");
    expect(capturedBody).toContain("[redacted-phone]");
  });
});

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

describeDb("Monitor Agent E2E with Postgres & /api/findings/learner/:learnerId disclosure", () => {
  let db: Database;
  let store: DrizzleRecommendationStore;
  let app: FastifyInstance;
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentA = randomUUID();
  const parentB = randomUUID();
  const learnerIds: string[] = [];
  const scorecardMarker = `ws2-mon-${randomUUID().slice(0, 8)}`;
  const log = { info: vi.fn(), warn: vi.fn() };
  let activeCallerTenant = tenantA;
  let activeCallerId = parentA;

  const digest = (ch: string) => `sha256:${ch.repeat(64)}`;

  beforeAll(async () => {
    db = createDb(DATABASE_URL!, { max: 2 });
    store = new DrizzleRecommendationStore(db);

    await db.insert(tenants).values([
      { id: tenantA, name: "WS2 Tenant A (Enabled)", type: "B2C_FAMILY" },
      { id: tenantB, name: "WS2 Tenant B (Disabled)", type: "B2C_FAMILY" },
    ]);
    await db.insert(districtSettings).values([
      { tenantId: tenantA, featureOverrides: { monitorAgenticMode: true } },
      { tenantId: tenantB, featureOverrides: { monitorAgenticMode: false } },
    ]);
    await db.insert(users).values([
      {
        id: parentA,
        tenantId: tenantA,
        name: "Parent A",
        role: "PARENT",
        email: `pa-${tenantA}@test.local`,
      },
      {
        id: parentB,
        tenantId: tenantB,
        name: "Parent B",
        role: "PARENT",
        email: `pb-${tenantB}@test.local`,
      },
    ]);

    app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      req.enterpriseContext = {
        requestId: randomUUID(),
        actorId: activeCallerId,
        actorRole: "parent",
        tenantId: activeCallerTenant,
        tenant: { tenantId: activeCallerTenant, role: "parent" },
      } as never;
    });
    registerRecommendationRoutes(app, {
      db,
      store,
      resolveAccess: async () => ({
        allow: true,
        relationship: "guardian",
        relationships: ["guardian"],
      } as never),
    });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db
      .delete(modelScorecards)
      .where(sql`${modelScorecards.scorecardId} LIKE ${scorecardMarker + "%"}`);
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
        caregiverObservations,
        learnerSettings,
        brainStates,
        learnerParents,
      ] as const) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await db.delete(table as any).where(inArray((table as any).learnerId, learnerIds));
      }
      await db.delete(learners).where(inArray(learners.id, learnerIds));
    }
    await db
      .delete(districtSettings)
      .where(inArray(districtSettings.tenantId, [tenantA, tenantB]));
    await db.delete(users).where(inArray(users.id, [parentA, parentB]));
    try {
      await db.delete(tenants).where(inArray(tenants.id, [tenantA, tenantB]));
    } catch {
      // Append-only audit_events rows retain tenant_id references by design.
    }
    await (db as unknown as { $client?: { end?: () => Promise<void> } }).$client?.end?.();
  });

  async function seedRegressingLearner(tenantId: string, parentId: string): Promise<string> {
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    const now = new Date();
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Secret Child Name",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
    });
    await db.insert(learnerParents).values({
      tenantId,
      learnerId,
      userId: parentId,
      relationship: "GUARDIAN",
    });
    await db.insert(learnerSettings).values({
      learnerId,
      accommodations: { readAloud: true },
      tutorPreferences: { pacing: "calm" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: ["extended_time"],
      sensoryProfile: { lowDistraction: true },
    });
    await db.insert(caregiverObservations).values({
      tenantId,
      learnerId,
      submittedBy: parentId,
      category: "Fatigue",
      notes: "Email guardian-secret@example.com or call 415-555-0199 after school.",
    });
    // Seed 6 sessions moving from mastered_independent (3) to prerequisite_gap (3) => sustained_regression
    const outcomes = [
      "mastered_independent",
      "mastered_independent",
      "mastered_independent",
      "prerequisite_gap",
      "prerequisite_gap",
      "prerequisite_gap",
    ] as const;
    for (let i = 0; i < outcomes.length; i += 1) {
      await db.insert(adaptiveMasteryEvidence).values({
        tenantId,
        learnerId,
        subjectKey: "math",
        skillId: "math.nf.1",
        lessonSessionId: randomUUID(),
        outcome: outcomes[i],
        supportLevel: 0,
        hintsUsed: 0,
        attempted: 4,
        correct: i < 3 ? 4 : 0,
        createdAt: new Date(now.getTime() - (outcomes.length - i) * 3_600_000),
      });
    }
    return learnerId;
  }

  async function seedVerifiedRealScorecard(): Promise<void> {
    await db.insert(modelScorecards).values({
      modelId: "monitor-agent",
      modelVersion: MONITOR_AGENT_VERSION,
      stage: "production",
      metrics: { precision: 0.94 },
      thresholds: { precision: 0.85 },
      passed: true,
      evaluatedAt: new Date("2026-10-01T00:00:00Z"),
      artifactDigest: digest("1"),
      verificationState: "verified",
      dataOrigin: "real",
      scorecardId: `${scorecardMarker}-real`,
      scorecardDigest: digest("2"),
      datasetManifestDigests: [digest("3")],
      evalSuiteVersion: "edu-eval/1.0.0",
      evalSuiteDigest: digest("4"),
      receiptDigest: digest("5"),
      codeSha: "a".repeat(40),
      runtimeImageDigest: digest("6"),
      verifiedAt: new Date("2026-10-02T00:00:00Z"),
      verifiedBy: "model-serving-svc:binding-registration",
    });
  }

  it("resolves tenant A ON vs tenant B OFF from district_settings.feature_overrides", async () => {
    const env = { AIVO_FEATURE_MONITOR_AGENTIC_MODE: "false" };
    __resetMonitorTenantFlagCacheForTests(db);
    expect(await resolveMonitorAgentTenantMode(db, tenantA, env)).toBe("active");
    expect(await resolveMonitorAgentTenantMode(db, tenantB, env)).toBe("off");
  });

  it("reports monitoring: deterministic in shadow mode (with shadowEvaluated internal telemetry and sanitized audit)", async () => {
    const learnerId = await seedRegressingLearner(tenantA, parentA);
    process.env.AIVO_FEATURE_MONITOR_AGENTIC_MODE = "true";
    process.env.AIVO_MONITOR_AGENT_SHADOW = "true";
    process.env.AIVO_MONITOR_AGENT_URL = "http://ai-svc.internal/internal/monitor/evaluate";

    let capturedPayload: Record<string, unknown> | null = null;
    const shadowFetch: typeof fetch = async (_url, init) => {
      capturedPayload = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      const allowedIds = (capturedPayload.allowedEvidenceIds as string[]) ?? [];
      return new Response(
        JSON.stringify({
          proposals: [
            {
              findingType: "corroboration",
              learnerId,
              tenantId: tenantA,
              subjectKey: "math",
              skillId: "math.nf.1",
              evidenceIds: [allowedIds[0]],
              currentState: "p=0.5",
              priorState: "p=1.0",
              trend: "declining",
              confidence: 0.85,
              evidenceSufficiency: "adequate",
              conflicts: [],
              possibleContributingFactors: ["Afternoon fatigue"],
              explanation: "Declining trend observed across 6 sessions.",
              proposedAction: "Review supports with guardian.",
              requiredAudience: ["parent", "teacher"],
              requiredApprovals: ["parent"],
              iepRelevant: false,
              expiresAt: null,
              policyVersion: "monitor-policy-v1",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const evalRes = await evaluateLearner(db, store, log, learnerId, new Date(), {
      env: process.env,
      fetchImpl: shadowFetch,
    });
    expect(evalRes.created).toBeGreaterThan(0);
    expect(evalRes.shadowEvaluated).toBe(true);
    expect(evalRes.agentAnnotationsAttached).toBe(0);

    // Governed context was loaded and PII scrubbed before reaching monitor endpoint
    expect(capturedPayload?.shadow).toBe(true);
    const serialized = JSON.stringify(capturedPayload);
    expect(serialized).not.toContain("Secret Child Name");
    expect(serialized).not.toContain("guardian-secret@example.com");
    expect(serialized).not.toContain("415-555-0199");

    // GET /api/findings/learner/:learnerId truthfully reports deterministic in shadow mode
    activeCallerTenant = tenantA;
    activeCallerId = parentA;
    const routeRes = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerId}`,
    });
    expect(routeRes.statusCode).toBe(200);
    const body = routeRes.json() as {
      monitoring: string;
      findings: Array<{ agentAnnotation?: unknown }>;
    };
    expect(body.monitoring).toBe("deterministic");
    expect(body.findings.length).toBeGreaterThan(0);
    expect(body.findings.every((f) => f.agentAnnotation === undefined)).toBe(true);

    // Sanitized shadow audit event was written
    const audits = await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.tenantId, tenantA),
          eq(auditEvents.resourceId, learnerId),
          eq(auditEvents.eventType, "MONITOR_AGENT_SHADOW_EVALUATED"),
        ),
      )
      .orderBy(desc(auditEvents.createdAt));
    expect(audits.length).toBe(1);
    expect((audits[0].details as Record<string, unknown>).shadowEvaluated).toBe(true);
    expect(JSON.stringify(audits[0].details)).not.toContain("guardian-secret@example.com");
  });

  it("projects sanitized agentAnnotation and monitoring: model in active mode for Tenant A, stays deterministic for Tenant B, and is idempotent", async () => {
    await seedVerifiedRealScorecard();
    __resetMonitorTenantFlagCacheForTests(db);

    const learnerA = await seedRegressingLearner(tenantA, parentA);
    const learnerB = await seedRegressingLearner(tenantB, parentB);

    process.env.AIVO_FEATURE_MONITOR_AGENTIC_MODE = "false"; // Global default OFF; Tenant A overrides ON, Tenant B overrides OFF
    delete process.env.AIVO_MONITOR_AGENT_SHADOW;
    process.env.AIVO_MONITOR_AGENT_URL = "http://ai-svc.internal/internal/monitor/evaluate";

    let agentCallCount = 0;
    const activeFetch: typeof fetch = async (_url, init) => {
      agentCallCount += 1;
      const payload = JSON.parse(String(init?.body ?? "{}")) as {
        learnerId: string;
        tenantId: string;
        allowedEvidenceIds: string[];
      };
      return new Response(
        JSON.stringify({
          proposals: [
            {
              findingType: "corroboration",
              learnerId: payload.learnerId,
              tenantId: payload.tenantId,
              subjectKey: "math",
              skillId: "math.nf.1",
              evidenceIds: [payload.allowedEvidenceIds[0]],
              currentState: "p=0.5",
              priorState: "p=1.0",
              trend: "declining",
              confidence: 0.88,
              evidenceSufficiency: "adequate",
              conflicts: [],
              possibleContributingFactors: ["Check scaffold supports (contact bob@example.com)"],
              explanation:
                "Declining performance across 6 sessions aligns with recorded observations.",
              proposedAction: "Review scaffold supports with care team.",
              requiredAudience: ["parent", "teacher"],
              requiredApprovals: ["parent"],
              iepRelevant: false,
              expiresAt: null,
              policyVersion: "monitor-policy-v1",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const resA1 = await evaluateLearner(db, store, log, learnerA, new Date(), {
      env: process.env,
      fetchImpl: activeFetch,
    });
    expect(resA1.agentMode).toBe("active");
    expect(resA1.shadowEvaluated).toBe(false);
    expect(resA1.agentAnnotationsAttached).toBe(1);
    expect(agentCallCount).toBe(1);

    // Tenant B has monitorAgenticMode: false in district_settings -> agent never called!
    const resB = await evaluateLearner(db, store, log, learnerB, new Date(), {
      env: process.env,
      fetchImpl: activeFetch,
    });
    expect(resB.agentMode).toBe("off");
    expect(resB.agentAnnotationsAttached).toBe(0);
    expect(agentCallCount).toBe(1);

    // Idempotency: re-running evaluateLearner on Tenant A with same evidence neither re-calls nor duplicates
    const resA2 = await evaluateLearner(db, store, log, learnerA, new Date(), {
      env: process.env,
      fetchImpl: activeFetch,
    });
    expect(resA2.created).toBe(0);
    expect(resA2.recommendationsCreated).toBe(0);
    expect(resA2.agentAnnotationsAttached).toBe(0);
    expect(agentCallCount).toBe(1);

    // Route check for Tenant A -> monitoring: "model" + sanitized agentAnnotation
    activeCallerTenant = tenantA;
    activeCallerId = parentA;
    const findingsA = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerA}`,
    });
    expect(findingsA.statusCode).toBe(200);
    const bodyA = findingsA.json() as {
      monitoring: string;
      findings: Array<{ agentAnnotation?: { possibleContributingFactors: string[] } }>;
    };
    expect(bodyA.monitoring).toBe("model");
    const annotated = bodyA.findings.find((f) => f.agentAnnotation);
    expect(annotated).toBeDefined();
    expect(annotated?.agentAnnotation?.possibleContributingFactors[0]).toContain("[redacted-email]");

    // Route check for Tenant B -> monitoring: "deterministic", no agentAnnotation
    activeCallerTenant = tenantB;
    activeCallerId = parentB;
    const findingsB = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerB}`,
    });
    expect(findingsB.statusCode).toBe(200);
    const bodyB = findingsB.json() as {
      monitoring: string;
      findings: Array<{ agentAnnotation?: unknown }>;
    };
    expect(bodyB.monitoring).toBe("deterministic");
    expect(bodyB.findings.every((f) => f.agentAnnotation === undefined)).toBe(true);

    // Flipping break-glass kill switch immediately degrades Tenant A route disclosure to deterministic
    process.env.AIVO_KILL_MONITOR_AGENTIC_MODE = "true";
    activeCallerTenant = tenantA;
    activeCallerId = parentA;
    const findingsAKilled = await app.inject({
      method: "GET",
      url: `/api/findings/learner/${learnerA}`,
    });
    const bodyAKilled = findingsAKilled.json() as {
      monitoring: string;
      findings: Array<{ agentAnnotation?: unknown }>;
    };
    expect(bodyAKilled.monitoring).toBe("deterministic");
    expect(bodyAKilled.findings.every((f) => f.agentAnnotation === undefined)).toBe(true);
  });
});
