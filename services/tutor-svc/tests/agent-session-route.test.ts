/**
 * Wave E (S9) — route-level tests for the agent session endpoints,
 * exercising the real Fastify handlers against a table-aware fake drizzle
 * db and a scripted ai-svc. Proves the wire contract the web BFF depends
 * on: open mints an `agent_lesson` session with initial agent state, turn
 * returns a decision AND persists state + trace, close stamps completion.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  learners,
  tutorSessions,
  tutorDecisionTraces,
  tutorSessionEvidence,
  tutorAgentLifecycle,
  tutorAgentOutcomes,
  tutorLearningPlans,
  tutorOutcomeRecords,
  auditEvents,
} from "@aivo/db";
import { registerAgentSessionRoutes } from "../src/routes/agentSession.js";
import { _resetAgenticGateForTest } from "../src/agent/eval-gate.js";
import {
  rolloutAdmits,
  _resetTutorLifecycleCacheForTest,
} from "../src/agent/tutor-lifecycle.js";
import type { AiTurnResult } from "../src/agent/orchestrator.js";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan } from "../src/agent/planner.js";
import { novaPedagogyPack } from "../src/agent/pedagogy/nova.pedagogy.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import { getStarterContentPack } from "../src/content-packs/index.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The open route is evidence-gated (PR3-P1-05): satisfy the gate for these
// wire-contract tests with a freshly minted valid scorecard bound to the
// REAL shipped corpus.
const CORPUS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "agent-eval/corpus.ts");
const ORCHESTRATOR_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/agent/orchestrator.ts",
);
const TEST_BUILD_SHA = "a".repeat(40);

function enableAgenticForTest(): void {
  const corpusSha256 = createHash("sha256").update(fs.readFileSync(CORPUS_PATH)).digest("hex");
  const orchestratorSha256 = createHash("sha256")
    .update(fs.readFileSync(ORCHESTRATOR_PATH))
    .digest("hex");
  const body = {
    schema: "aivo.agent-eval-scorecard.v3",
    harness: "live-model(real ai-svc, real AgentOrchestrator)",
    model: "test-live-model",
    provider: "ai-svc",
    modelVersion: "test-live-model-v1",
    imageDigest: null,
    modelEndpointOrigin: "https://ai.example.test",
    codeSha: TEST_BUILD_SHA,
    corpusSha256,
    orchestratorSha256,
    rawEvidenceSha256: createHash("sha256")
      .update("route-contract-live-model-evidence")
      .digest("hex"),
    rawEvidencePath: "services/tutor-svc/eval/evidence/" + TEST_BUILD_SHA + ".json",
    strata: {
      functioningLevels: ["STANDARD"],
      scenarios: 1,
      liveModelSessions: 1,
      liveModelRequests: 1,
    },
    results: { tests: 1, passed: 1, failed: 0, unacceptableActions: 0 },
    thresholds: { maxUnacceptableActions: 0, minPassRate: 1 },
    verdict: "pass",
    generatedAt: new Date().toISOString(),
  };
  const sha256 = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agent-gate-")), "scorecard.json");
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256 }));
  // Operator rollout layer (manifest flag) — the open route requires it in
  // ADDITION to the evidence gate below.
  process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "1";
  process.env.TUTOR_AGENTIC_ENABLED = "1";
  process.env.AGENT_BUILD_SHA = TEST_BUILD_SHA;
  process.env.AGENT_EVAL_SCORECARD_PATH = p;
  _resetAgenticGateForTest();
}

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const SESSION = "22222222-2222-4222-8222-222222222222";

interface Captured {
  sessionInserts: Record<string, unknown>[];
  sessionUpdates: Record<string, unknown>[];
  traceInserts: Record<string, unknown>[];
  planInserts: Record<string, unknown>[];
  agentOutcomeInserts: Record<string, unknown>[];
  outcomeRecordInserts: Record<string, unknown>[];
  planStatusUpdates: Record<string, unknown>[];
  auditInserts: Record<string, unknown>[];
}

function makeCaptured(): Captured {
  return {
    sessionInserts: [],
    sessionUpdates: [],
    traceInserts: [],
    planInserts: [],
    agentOutcomeInserts: [],
    outcomeRecordInserts: [],
    planStatusUpdates: [],
    auditInserts: [],
  };
}

/** Chainable, thenable rows so drizzle-shaped `.where().orderBy().limit()`
 *  (and bare awaits at any link) all resolve to the same scripted rows. */
function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

/** Table-identity-routed drizzle fake: serves learner lookups, session
 *  reads, plan/outcome reads, trace/outcome writes, plus `transaction`
 *  (same handle — writes tagged for the atomicity assertions) and the
 *  `execute` the audit hash chain uses. */
function makeFakeDb(opts: {
  sessionRow: Record<string, unknown> | null;
  captured: Captured;
  traceRows?: Record<string, unknown>[];
  evidenceRows?: Record<string, unknown>[];
  /** Spec 5: persisted lifecycle rows consumed at open (stage + rollout). */
  lifecycleRows?: Record<string, unknown>[];
  planRows?: Record<string, unknown>[];
  outcomeRecordRows?: Record<string, unknown>[];
  /** F05 test hook: fail the next N tutorAgentOutcomes inserts. */
  failAgentOutcomeInserts?: { remaining: number };
  /** F05 test hook: the claim UPDATE returns no row (concurrent close won). */
  claimRejects?: boolean;
  /** Migration-0280 test hook: the outcome-record insert loses the unique
   *  partial-index arbitration to a concurrent POST /outcome commit. */
  outcomeInsertConflicts?: boolean;
}) {
  const db: any = {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          // The lifecycle loader selects the whole table (no .where()).
          if (table === tutorAgentLifecycle) {
            return rowChain(() => opts.lifecycleRows ?? []);
          }
          if (table === learners) return rowChain(() => [{ tenantId: TENANT }]);
          if (table === tutorSessions) {
            return rowChain(() => (opts.sessionRow ? [opts.sessionRow] : []));
          }
          if (table === tutorDecisionTraces) return rowChain(() => opts.traceRows ?? []);
          if (table === tutorSessionEvidence) return rowChain(() => opts.evidenceRows ?? []);
          if (table === tutorLearningPlans) return rowChain(() => opts.planRows ?? []);
          if (table === tutorOutcomeRecords) return rowChain(() => opts.outcomeRecordRows ?? []);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === tutorSessions) {
            opts.captured.sessionInserts.push(v);
            return {
              returning: () => Promise.resolve([{ id: SESSION, ...v }]),
            };
          }
          if (table === tutorDecisionTraces) {
            opts.captured.traceInserts.push(v);
            return Promise.resolve(undefined) as unknown as { returning: () => Promise<unknown[]> };
          }
          if (table === tutorAgentOutcomes) {
            if (opts.failAgentOutcomeInserts && opts.failAgentOutcomeInserts.remaining > 0) {
              opts.failAgentOutcomeInserts.remaining -= 1;
              throw new Error("synthetic outcome-ledger failure");
            }
            opts.captured.agentOutcomeInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "agent-outcome-1", ...v }]) };
          }
          if (table === tutorOutcomeRecords) {
            // The close inserts through the unique-index arbiter
            // (onConflictDoNothing on tutor_outcome_records_session_uq).
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (opts.outcomeInsertConflicts) {
                    return Promise.resolve([]); // a concurrent POST /outcome won
                  }
                  opts.captured.outcomeRecordInserts.push(v);
                  return Promise.resolve([{ id: "outcome-record-1", ...v }]);
                },
              }),
            };
          }
          if (table === tutorLearningPlans) {
            opts.captured.planInserts.push(v);
            return { returning: () => Promise.resolve([{ id: "plan-row-1", ...v }]) };
          }
          if (table === auditEvents) {
            opts.captured.auditInserts.push(v);
            return {
              returning: () => Promise.resolve([{ id: "audit-1", ...v }]),
            };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          if (table === tutorSessions) opts.captured.sessionUpdates.push(values);
          if (table === tutorLearningPlans) opts.captured.planStatusUpdates.push(values);
          return {
            where: () => ({
              returning: () =>
                Promise.resolve(
                  table === tutorSessions &&
                    opts.sessionRow &&
                    !opts.sessionRow.completedAt &&
                    !opts.claimRejects
                    ? [{ id: SESSION }]
                    : [],
                ),
              then: <R>(res: (v: unknown) => R, rej?: (e: unknown) => R) =>
                Promise.resolve(undefined).then(res, rej),
            }),
          };
        },
      };
    },
    // The close claim and the audit hash chain both run inside
    // db.transaction; the fake reuses the same handle.
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: async () => [],
  };
  return db;
}

function makeApp(opts: {
  sessionRow: Record<string, unknown> | null;
  captured: Captured;
  aiScript: Array<AiTurnResult | Error>;
  traceRows?: Record<string, unknown>[];
  evidenceRows?: Record<string, unknown>[];
  lifecycleRows?: Record<string, unknown>[];
  planRows?: Record<string, unknown>[];
  outcomeRecordRows?: Record<string, unknown>[];
  failAgentOutcomeInserts?: { remaining: number };
  claimRejects?: boolean;
  outcomeInsertConflicts?: boolean;
  brainContext?: Record<string, unknown>;
  fetchBrainContextDetailed?: (learnerId: string) => Promise<{
    state: "usable" | "stale" | "not_assessed" | "unauthorized" | "unavailable";
    context: Record<string, unknown>;
  }>;
  composeParentNote?: (payload: Record<string, unknown>) => Promise<string | null>;
}): FastifyInstance {
  const app = Fastify({ logger: false });
  // Stub auth: tutor-svc's scope helpers gate on req.auth. The integration
  // test simulates a trusted service-token caller (BFF/sibling service)
  // carrying the required delegation context (named service + tenant scope
  // covering the learner) so the orchestrator's downstream learner-mismatch
  // check remains the assertion under test.
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
  });
  const script = [...opts.aiScript];
  registerAgentSessionRoutes(
    app,
    makeFakeDb(opts),
    {
      async callAiTurn() {
        const next = script.shift();
        if (!next) throw new Error("ai script exhausted");
        if (next instanceof Error) throw next;
        return next;
      },
      async fetchBrainContext() {
        return (
          opts.brainContext ?? {
            functioning_level_profile: { level: "STANDARD" },
            grade_band: "3",
          }
        );
      },
      ...(opts.fetchBrainContextDetailed
        ? { fetchBrainContextDetailed: opts.fetchBrainContextDetailed }
        : {}),
      async getCurriculumFocus() {
        return null;
      },
    },
    { composeParentNote: opts.composeParentNote ?? (async () => null) },
  );
  return app;
}

const OBSERVATION = {
  beatIndex: 4,
  totalBeats: 7,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "check", "celebrate"],
  prompt: "What is 3 + 4?",
  learnerResponse: "6",
  isCorrect: false,
  recentMissStreak: 1,
};

describe("POST /api/tutor/agent/session/open", () => {
  let captured: Captured;
  beforeEach(() => {
    captured = makeCaptured();
    enableAgenticForTest();
  });

  it("refuses to open when the evidence gate is not satisfied (flag alone is not enough)", async () => {
    delete process.env.AGENT_EVAL_SCORECARD_PATH;
    process.env.AGENT_EVAL_SCORECARD_PATH = "/nonexistent/scorecard.json";
    _resetAgenticGateForTest();
    const app = makeApp({ sessionRow: null, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "nova", lessonRunId: "run-1", gradeBand: "3" },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "AGENTIC_DISABLED");
    enableAgenticForTest();
  });

  it("mints an agent_lesson session with initial agent state", async () => {
    const app = makeApp({ sessionRow: null, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "nova", lessonRunId: "run-1", gradeBand: "3" },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.sessionId, SESSION);
    assert.equal(body.tutorKey, "nova");
    assert.equal(body.negotiatedLevel, "STANDARD");
    assert.equal(body.rung, "full");

    assert.equal(captured.sessionInserts.length, 1);
    const inserted = captured.sessionInserts[0] as {
      sessionType: string;
      tutorSku: string;
      tutorName: string;
      agentState: {
        seq: number;
        tutorKey: string;
        envelope: { limit: number };
        ladder: { rung: string };
        lessonRunId: string;
        deliveryLevel: string;
      };
    };
    assert.equal(inserted.sessionType, "agent_lesson");
    assert.equal(inserted.tutorSku, "ADDON_TUTOR_MATH");
    assert.equal(inserted.tutorName, "Nova");
    assert.equal(inserted.agentState.seq, 0);
    assert.equal(inserted.agentState.tutorKey, "nova");
    assert.equal(inserted.agentState.envelope.limit, 8000);
    assert.equal(inserted.agentState.ladder.rung, "full");
    assert.equal(inserted.agentState.lessonRunId, "run-1");
    assert.equal(inserted.agentState.deliveryLevel, "3");
  });

  it("404s for an unknown tutor and 400s without a learner", async () => {
    const app = makeApp({ sessionRow: null, captured, aiScript: [] });
    const unknown = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "zorp" },
    });
    assert.equal(unknown.statusCode, 404);
    const missing = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { tutorKey: "nova" },
    });
    assert.equal(missing.statusCode, 400);
  });

  const openPayload = (extra: Record<string, unknown> = {}) => ({
    learnerId: LEARNER,
    tutorKey: "nova",
    lessonRunId: "run-1",
    ...extra,
  });
  const openedAudit = (c: Captured) =>
    c.auditInserts.find((a) => a.eventType === "TUTOR_AGENT_SESSION_OPENED") as
      | { details: Record<string, unknown> }
      | undefined;

  // ── F06b: delivery level derives from the profile, with audited source ──
  it("derives the delivery level from functioning_level_profile.deliveryLevels[subject]", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: {
        functioning_level_profile: { level: "STANDARD", deliveryLevels: { math: "5" } },
      },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload(), // no gradeBand, no deliveryLevel from the client
    });
    assert.equal(res.statusCode, 200);
    const inserted = captured.sessionInserts[0] as { agentState: { deliveryLevel: string } };
    assert.equal(inserted.agentState.deliveryLevel, "5");
    const audit = openedAudit(captured);
    assert.ok(audit, "TUTOR_AGENT_SESSION_OPENED audit row written");
    assert.equal(audit!.details.deliveryLevelSource, "brain_flp");
    assert.equal(audit!.details.deliveryLevel, "5");
    // D1 adapter contract: the same provenance the audit records rides the
    // open response wire so clients can diagnose a defaulted level.
    const body = res.json() as { deliveryLevel: string; deliveryLevelSource: string };
    assert.equal(body.deliveryLevel, "5");
    assert.equal(body.deliveryLevelSource, "brain_flp");
  });

  it("the open response carries the learner's approved profile revision only when usable", async () => {
    const usable = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { version: 3, functioning_level_profile: { level: "STANDARD" } },
    });
    const okRes = await usable.inject({ method: "POST", url: "/api/tutor/agent/session/open", payload: openPayload() });
    assert.equal(okRes.statusCode, 200);
    const okBody = okRes.json() as { profileState: string; profileRevision: number | null };
    assert.equal(okBody.profileState, "usable");
    assert.equal(okBody.profileRevision, 3);

    const degraded = makeApp({
      sessionRow: null,
      captured: makeCaptured(),
      aiScript: [],
      fetchBrainContextDetailed: async () => ({ state: "not_assessed", context: {} }),
    });
    const degRes = await degraded.inject({ method: "POST", url: "/api/tutor/agent/session/open", payload: openPayload() });
    assert.equal(degRes.statusCode, 200);
    const degBody = degRes.json() as { profileRevision: number | null };
    assert.equal(degBody.profileRevision, null);
  });

  it("a body deliveryLevel from a trusted caller beats the brain profile", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: {
        functioning_level_profile: { level: "STANDARD", deliveryLevels: { math: "5" } },
      },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ deliveryLevel: "6" }),
    });
    assert.equal(res.statusCode, 200);
    const inserted = captured.sessionInserts[0] as { agentState: { deliveryLevel: string } };
    assert.equal(inserted.agentState.deliveryLevel, "6");
    assert.equal(openedAudit(captured)!.details.deliveryLevelSource, "body");
  });

  it("empty brain + empty body falls back to '3' and the audit SAYS it defaulted", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      fetchBrainContextDetailed: async () => ({ state: "not_assessed", context: {} }),
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload(),
    });
    assert.equal(res.statusCode, 200);
    const inserted = captured.sessionInserts[0] as { agentState: { deliveryLevel: string } };
    assert.equal(inserted.agentState.deliveryLevel, "3");
    const audit = openedAudit(captured)!;
    assert.equal(audit.details.deliveryLevelSource, "default");
  });

  // ── F06a: the profile state is surfaced in the response + audit row ─────
  it("surfaces the brain profile state (usable) in the open response and audit", async () => {
    const app = makeApp({ sessionRow: null, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "3" }),
    });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { profileState: string }).profileState, "usable");
    assert.equal(openedAudit(captured)!.details.profileState, "usable");
  });

  it("surfaces every degraded profile state distinctly — never a silent {}", async () => {
    for (const state of ["stale", "not_assessed", "unauthorized", "unavailable"] as const) {
      const localCaptured = makeCaptured();
      const app = makeApp({
        sessionRow: null,
        captured: localCaptured,
        aiScript: [],
        fetchBrainContextDetailed: async () => ({ state, context: {} }),
      });
      const res = await app.inject({
        method: "POST",
        url: "/api/tutor/agent/session/open",
        payload: openPayload({ gradeBand: "3" }),
      });
      assert.equal(res.statusCode, 200, `state ${state} still opens (deterministic degradation)`);
      assert.equal((res.json() as { profileState: string }).profileState, state);
      assert.equal(openedAudit(localCaptured)!.details.profileState, state);
    }
  });

  // ── F06c: the pre-session plan binds at open, server-side ───────────────
  it("open composes and persists plan v1 when a reviewed pack matches (plan-at-open)", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K" }),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 1, "plan v1 inserted at open");
    const planRow = captured.planInserts[0] as {
      sessionId: string;
      planVersion: number;
      status: string;
      document: { segments: unknown[] };
    };
    assert.equal(planRow.sessionId, SESSION);
    assert.equal(planRow.planVersion, 1);
    assert.equal(planRow.status, "active");
    assert.ok(planRow.document.segments.length > 0);
    assert.ok(
      captured.auditInserts.some((a) => a.eventType === "TUTOR_LEARNING_PLAN_CREATED"),
      "plan creation audited",
    );
  });

  it("open still serves when no reviewed pack matches the pinned band (no plan, no refusal)", async () => {
    const app = makeApp({ sessionRow: null, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      // band 42 matches no pack: plan-at-open must not inherit the 409
      payload: openPayload({ gradeBand: "42" }),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 0);
  });
});

describe("Spec 5: persisted lifecycle store CONSUMED at open (stage + rollout)", () => {
  let captured: Captured;
  beforeEach(() => {
    captured = makeCaptured();
    enableAgenticForTest();
    _resetTutorLifecycleCacheForTest();
  });

  const open = (app: FastifyInstance) =>
    app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "nova", lessonRunId: "run-1", gradeBand: "3" },
    });

  const lifecycleRow = (stage: string, rolloutPercent: number) => ({
    tutorKey: "nova",
    stage,
    rolloutPercent,
    recertRequired: false,
    reason: "",
    updatedBy: "op",
    updatedAt: new Date(),
  });

  it("a persisted non-serving stage refuses agentic at open (tutor_stage_withheld)", async () => {
    for (const stage of ["disabled", "trained", "shadow"]) {
      _resetTutorLifecycleCacheForTest();
      const app = makeApp({
        sessionRow: null,
        captured,
        aiScript: [],
        lifecycleRows: [lifecycleRow(stage, 100)],
      });
      const res = await open(app);
      assert.equal(res.statusCode, 403, `stage ${stage} must refuse`);
      assert.equal(res.json().code, "AGENTIC_DISABLED_FOR_TUTOR");
      assert.equal(res.json().reasonCode, "tutor_stage_withheld");
    }
    assert.equal(captured.sessionInserts.length, 0, "no session minted while withheld");
  });

  it("rolloutPercent gates admission deterministically at the learner-hash boundary", async () => {
    // Derive this learner's real admission bucket from the shipped hash:
    // the smallest percent that admits it. Below → refused; at → admitted.
    const boundary = Array.from({ length: 101 }, (_, p) => p).find((p) =>
      rolloutAdmits(LEARNER, p),
    )!;
    assert.ok(boundary >= 1 && boundary <= 100);

    const refused = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      lifecycleRows: [lifecycleRow("canary", boundary - 1)],
    });
    const below = await open(refused);
    assert.equal(below.statusCode, 403);
    assert.equal(below.json().reasonCode, "rollout_not_admitted");
    assert.equal(captured.sessionInserts.length, 0);

    _resetTutorLifecycleCacheForTest();
    const admitted = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      lifecycleRows: [lifecycleRow("canary", boundary)],
    });
    const at = await open(admitted);
    assert.equal(at.statusCode, 200);
    assert.equal(at.json().tutorKey, "nova");
    assert.equal(captured.sessionInserts.length, 1);
  });

  it("production at 100% admits; absent row keeps the pre-store behavior", async () => {
    const production = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      lifecycleRows: [lifecycleRow("production", 100)],
    });
    assert.equal((await open(production)).statusCode, 200);

    _resetTutorLifecycleCacheForTest();
    const noRow = makeApp({ sessionRow: null, captured, aiScript: [], lifecycleRows: [] });
    assert.equal((await open(noRow)).statusCode, 200);
  });
});

describe("POST /api/tutor/agent/session/:sessionId/turn", () => {
  let captured: Captured;
  let sessionRow: Record<string, unknown>;
  beforeEach(() => {
    captured = makeCaptured();
    sessionRow = {
      id: SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorSku: "ADDON_TUTOR_MATH",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: "3" },
      agentState: {
        seq: 0,
        envelope: { limit: 8000, used: 0 },
        ladder: { rung: "full", latencies: [], consecutiveFailures: 0 },
        tutorKey: "nova",
        negotiatedLevel: "STANDARD",
        deliveryLevel: "3",
        lessonRunId: "run-1",
      },
      completedAt: null,
      startedAt: new Date(),
    };
  });

  it("returns the validated action and persists state + decision trace", async () => {
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [
        {
          kind: "action",
          action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
          rationale: "miss on the same skill",
          usage: { prompt_tokens: 200, completion_tokens: 20 },
        },
      ],
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: { learnerId: LEARNER, observation: OBSERVATION },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.kind, "action");
    assert.equal((body.action as { kind: string }).kind, "insert_scaffold");
    assert.equal(body.effect, "insert_beat");
    assert.equal(body.seq, 1);

    assert.equal(captured.sessionUpdates.length, 1);
    const saved = captured.sessionUpdates[0] as {
      agentState: { seq: number; envelope: { used: number } };
    };
    assert.equal(saved.agentState.seq, 1);
    assert.equal(saved.agentState.envelope.used, 220);

    assert.equal(captured.traceInserts.length, 1);
    const trace = captured.traceInserts[0] as {
      decision: string;
      sessionId: string;
      seq: number;
    };
    assert.equal(trace.decision, "accepted:insert_scaffold");
    assert.equal(trace.sessionId, SESSION);
    assert.equal(trace.seq, 1);
  });

  it("400s on a malformed observation without touching the orchestrator", async () => {
    const app = makeApp({ sessionRow, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: { learnerId: LEARNER, observation: { beatIndex: -1 } },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(captured.traceInserts.length, 0);
  });

  it("404s for a missing session and 403s for a learner mismatch", async () => {
    const appMissing = makeApp({ sessionRow: null, captured, aiScript: [] });
    const missing = await appMissing.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: { learnerId: LEARNER, observation: OBSERVATION },
    });
    assert.equal(missing.statusCode, 404);

    const appWrong = makeApp({ sessionRow, captured, aiScript: [] });
    const wrong = await appWrong.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: {
        learnerId: "44444444-4444-4444-8444-444444444444",
        observation: OBSERVATION,
      },
    });
    assert.equal(wrong.statusCode, 403);
  });
});

describe("POST /api/tutor/agent/session/:sessionId/close", () => {
  it("stamps completion once and is idempotent after", async () => {
    const captured: Captured = makeCaptured();
    const sessionRow: Record<string, unknown> = {
      id: SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionType: "agent_lesson",
      completedAt: null,
      startedAt: new Date(Date.now() - 5 * 60_000),
    };
    const app = makeApp({ sessionRow, captured, aiScript: [] });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.status, "closed");
    assert.ok(body.durationSeconds >= 299);
    assert.equal(captured.sessionUpdates.length, 1);
    assert.ok(captured.sessionUpdates[0].completedAt instanceof Date);

    sessionRow.completedAt = new Date();
    const again = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: {},
    });
    assert.equal(again.statusCode, 200);
    assert.equal((again.json() as { alreadyClosed?: boolean }).alreadyClosed, true);
    assert.equal(captured.sessionUpdates.length, 1, "no second update");
  });

  it("composes the parent note from the decision + evidence ledgers (S11)", async () => {
    const captured: Captured = makeCaptured();
    const composePayloads: Record<string, unknown>[] = [];
    const sessionRow: Record<string, unknown> = {
      id: SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionType: "agent_lesson",
      completedAt: null,
      startedAt: new Date(Date.now() - 8 * 60_000),
      agentState: {
        seq: 4,
        envelope: { limit: 8000, used: 1200 },
        ladder: { rung: "full", latencies: [], consecutiveFailures: 0 },
        tutorKey: "nova",
        negotiatedLevel: "STANDARD",
        deliveryLevel: "3",
        lessonRunId: "run-1",
        writes: { evidence: 1, proposals: 0, memories: 0 },
      },
    };
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [],
      traceRows: [
        { seq: 1, decision: "accepted:insert_scaffold" },
        { seq: 2, decision: "accepted:advance" },
        { seq: 3, decision: "accepted:offer_break" },
        { seq: 4, decision: "accepted:advance" },
      ],
      evidenceRows: [
        { note: "worked example helped on equal groups", skillId: "ccss.3.oa.a.1" },
      ],
      composeParentNote: async (payload) => {
        composePayloads.push(payload);
        return "Sky practised multiplication with Nova and a worked example helped.";
      },
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed", learnerFirstName: "Sky", checksCorrect: 2, checksTotal: 3 },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { parentNote: string | null };
    assert.equal(
      body.parentNote,
      "Sky practised multiplication with Nova and a worked example helped.",
    );
    assert.equal(composePayloads.length, 1);
    const digest = composePayloads[0].digest as {
      scaffolds_inserted: number;
      breaks_taken: number;
      checks_correct: number;
      evidence_notes: string[];
      focus_skills: string[];
    };
    assert.equal(digest.scaffolds_inserted, 1);
    assert.equal(digest.breaks_taken, 1);
    assert.equal(digest.checks_correct, 2);
    assert.deepEqual(digest.evidence_notes, ["worked example helped on equal groups"]);
    assert.deepEqual(digest.focus_skills, ["ccss.3.oa.a.1"]);
    assert.equal(composePayloads[0].learner_first_name, "Sky");
  });

  // ── F05 part B: transactional close with replay ─────────────────────────

  function activeSessionRow(): Record<string, unknown> {
    return {
      id: SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionType: "agent_lesson",
      completedAt: null,
      startedAt: new Date(Date.now() - 5 * 60_000),
      agentState: {
        seq: 2,
        envelope: { limit: 8000, used: 400 },
        ladder: { rung: "full", latencies: [], consecutiveFailures: 0 },
        tutorKey: "nova",
        negotiatedLevel: "STANDARD",
        deliveryLevel: "3",
        lessonRunId: "run-1",
        writes: { evidence: 0, proposals: 0, memories: 0 },
      },
    };
  }

  const closeTraces = [
    { seq: 1, decision: "accepted:insert_scaffold", latencyMs: 90, fallbackReason: null, profileVersion: "1.0.0" },
    { seq: 2, decision: "accepted:advance", latencyMs: 80, fallbackReason: null, profileVersion: "1.0.0" },
  ];

  it("a failed outcome-ledger insert aborts the close; the retry closes and writes exactly once", async () => {
    const captured: Captured = makeCaptured();
    const sessionRow = activeSessionRow();
    const failFlag = { remaining: 1 };
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [],
      traceRows: closeTraces,
      evidenceRows: [],
      failAgentOutcomeInserts: failFlag,
    });
    const crash = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(crash.statusCode, 500, "outcome-ledger failure must fail the close, not be swallowed");
    assert.equal(captured.agentOutcomeInserts.length, 0, "no outcome row on the failed attempt");
    // The tx aborted, so the session is still open (the fixture row was
    // never flipped) and the client retry redoes the whole close.
    assert.equal(sessionRow.completedAt, null);

    const retry = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal((retry.json() as { status: string }).status, "closed");
    assert.equal(captured.agentOutcomeInserts.length, 1, "exactly one outcome row after the retry");
  });

  it("a lost completion claim replays as alreadyClosed with zero outcome writes", async () => {
    const captured: Captured = makeCaptured();
    const app = makeApp({
      sessionRow: activeSessionRow(),
      captured,
      aiScript: [],
      traceRows: closeTraces,
      evidenceRows: [],
      claimRejects: true, // concurrent close won the completedAt IS NULL claim
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { alreadyClosed?: boolean }).alreadyClosed, true);
    assert.equal(captured.agentOutcomeInserts.length, 0);
    assert.equal(captured.outcomeRecordInserts.length, 0);
  });

  // ── F06c: outcome-at-close composes the minimal HONEST record ───────────

  function planDocFor(sessionRowIgnored?: unknown) {
    const state = buildAdaptiveStateV2({
      brainContext: {
        grade_band: "K",
        functioning_level_profile: { level: "STANDARD" },
        mastery_levels: {},
      },
      functioningLevel: "STANDARD",
      def: mathTutor,
      aiPersonalizationConsent: false,
      now: () => new Date("2026-09-01T12:00:00Z"),
    });
    let n = 0;
    return composeLearningPlan({
      tutorKey: "nova",
      def: mathTutor,
      pedagogyPack: novaPedagogyPack,
      contentPack: getStarterContentPack("nova")!,
      adaptiveState: state,
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorProfileVersion: "1.0.0",
      now: () => new Date("2026-09-01T12:00:00Z"),
      idFactory: () => `cp-${++n}`,
    });
  }

  it("close writes the minimal honest outcome record when a plan bound the session", async () => {
    const captured: Captured = makeCaptured();
    const plan = planDocFor();
    const app = makeApp({
      sessionRow: activeSessionRow(),
      captured,
      aiScript: [],
      traceRows: closeTraces,
      evidenceRows: [],
      planRows: [{ id: "plan-row-1", document: plan, status: "active", planVersion: 1 }],
      outcomeRecordRows: [],
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(captured.outcomeRecordInserts.length, 1);
    const row = captured.outcomeRecordInserts[0] as {
      planId: string;
      document: {
        masteryEvidence: unknown[];
        transferEvidence: unknown[];
        misconceptionEvidence: unknown[];
        supportsUsed: string[];
        retentionSchedule: { anchoredAt?: string };
      };
      nextReviewAt: Date | null;
    };
    assert.equal(row.planId, plan.planId);
    // No per-segment observations were on the wire, so NO correctness is
    // invented: the record carries only what really happened.
    assert.equal(row.document.masteryEvidence.length, 0);
    assert.equal(row.document.transferEvidence.length, 0);
    assert.deepEqual(row.document.supportsUsed, ["scaffold"]);
    assert.ok(row.document.retentionSchedule.anchoredAt, "retention schedule anchored");
    assert.ok(row.nextReviewAt instanceof Date, "review checkpoint scheduled");
  });

  it("close skips the outcome record when POST /outcome already wrote one", async () => {
    const captured: Captured = makeCaptured();
    const plan = planDocFor();
    const app = makeApp({
      sessionRow: activeSessionRow(),
      captured,
      aiScript: [],
      traceRows: closeTraces,
      evidenceRows: [],
      planRows: [{ id: "plan-row-1", document: plan, status: "active", planVersion: 1 }],
      outcomeRecordRows: [{ id: "existing-outcome", sessionId: SESSION }],
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.outcomeRecordInserts.length, 0, "receipt-backed record takes precedence");
    assert.equal(captured.agentOutcomeInserts.length, 1, "telemetry outcome still written");
  });

  it("a POST /outcome committing INSIDE the close's race window still yields exactly one record: the close defers", async () => {
    // The overlap the sequential test above cannot see: the close's
    // pre-tx existence read returns NOTHING (the outcome tx has not
    // committed yet), so the close composes its minimal record — and the
    // unique partial index (migration 0280) arbitrates the insert. The
    // minimal record loses, the close still completes, and the
    // receipt-backed record is the session's only one.
    const captured: Captured = makeCaptured();
    const plan = planDocFor();
    const app = makeApp({
      sessionRow: activeSessionRow(),
      captured,
      aiScript: [],
      traceRows: closeTraces,
      evidenceRows: [],
      planRows: [{ id: "plan-row-1", document: plan, status: "active", planVersion: 1 }],
      outcomeRecordRows: [], // race window: the concurrent commit is not visible yet
      outcomeInsertConflicts: true,
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/close`,
      payload: { reason: "completed" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { status: string; alreadyClosed?: boolean };
    assert.equal(body.status, "closed");
    assert.notEqual(body.alreadyClosed, true, "the close itself still wins its claim");
    assert.equal(
      captured.outcomeRecordInserts.length,
      0,
      "the minimal record lost the unique-index arbitration — zero duplicate rows",
    );
    assert.equal(
      captured.planStatusUpdates.length,
      0,
      "the loser defers plan completion to POST /outcome's write",
    );
    assert.equal(captured.agentOutcomeInserts.length, 1, "telemetry outcome still written");
  });
});
