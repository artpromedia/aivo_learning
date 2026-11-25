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
  adaptiveLessonPlans,
  learners,
  lessonSessions,
  lessonShellEvents,
  tutorSessions,
  tutorDecisionTraces,
  tutorSessionEvidence,
  tutorMemories,
  tutorAgentDecisions,
  tutorAgentEffects,
  tutorAgentLifecycle,
  tutorAgentOutcomes,
  tutorLearningPlans,
  tutorOutcomeRecords,
  auditEvents,
} from "@aivo/db";
import { registerAgentSessionRoutes } from "../src/routes/agentSession.js";
import { createLogger } from "@aivo/observability";
import { tutorRouteLog } from "../src/lib/route-log.js";
import { AGENT_OPEN_DEGRADED_REASONS, agentOpenClaim } from "../src/lib/agent-open-binding.js";
import { planReadinessOf } from "../src/lib/canonical-context.js";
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
import { objectiveFixturePack } from "./helpers/objective-fixture-pack.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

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
/** The lesson-shell session the agent session was opened for (agentState.lessonRunId). */
const LESSON_RUN = "55555555-5555-4555-8555-555555555555";
const STEP = "step-3";
/** The answer request's clientEventId; the shell writes its verdict row as `<id>:verdict`. */
const CLIENT_EVENT = "evt-3-1";
const VERDICT_EVENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/** The receipt a client sends: it names the verdict row and carries no verdict. */
const RECEIPT = {
  kind: "lesson_shell_step",
  lessonSessionId: LESSON_RUN,
  stepId: STEP,
  clientEventId: `${CLIENT_EVENT}:verdict`,
} as const;

/** One lesson_shell_events row as learning-svc / the web BFF write them. */
function shellEvent(
  eventType: string,
  clientEventId: string,
  opts: {
    id?: string;
    stepId?: string | null;
    at?: string;
    tenantId?: string;
    learnerId?: string;
    lessonSessionId?: string;
    payload?: Record<string, unknown>;
  } = {},
): Record<string, unknown> {
  return {
    id: opts.id ?? `evt-${eventType}-${clientEventId}`,
    tenantId: opts.tenantId ?? TENANT,
    learnerId: opts.learnerId ?? LEARNER,
    lessonSessionId: opts.lessonSessionId ?? LESSON_RUN,
    stepId: opts.stepId === undefined ? STEP : opts.stepId,
    clientEventId,
    eventType,
    payload: opts.payload ?? {},
    createdAt: new Date(opts.at ?? "2026-09-01T12:00:00.000Z"),
  };
}

/** The shell's rows for one miss on STEP: the submission, then its verdict. */
function missOnStep(): Record<string, unknown>[] {
  return [
    shellEvent("response_submitted", CLIENT_EVENT, { at: "2026-09-01T12:00:00.000Z" }),
    shellEvent("answer_incorrect", `${CLIENT_EVENT}:verdict`, {
      id: VERDICT_EVENT_ID,
      at: "2026-09-01T12:00:00.100Z",
    }),
  ];
}

interface Captured {
  sessionInserts: Record<string, unknown>[];
  sessionUpdates: Record<string, unknown>[];
  traceInserts: Record<string, unknown>[];
  planInserts: Record<string, unknown>[];
  agentOutcomeInserts: Record<string, unknown>[];
  outcomeRecordInserts: Record<string, unknown>[];
  planStatusUpdates: Record<string, unknown>[];
  auditInserts: Record<string, unknown>[];
  /** C05: decision records claimed, evidence / memory rows the writers filed. */
  decisionInserts: Record<string, unknown>[];
  evidenceInserts: Record<string, unknown>[];
  memoryInserts: Record<string, unknown>[];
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
    decisionInserts: [],
    evidenceInserts: [],
    memoryInserts: [],
  };
}

/** Chainable, thenable rows so drizzle-shaped `.where().orderBy().limit()`
 *  (and bare awaits at any link) all resolve to the same scripted rows. */
function rowChain(get: () => unknown[]): any {
  const chain: any = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    for: () => chain,
    then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
      Promise.resolve(get()).then(res, rej),
  };
  return chain;
}

/** Walk a drizzle SQL/where tree and collect every bound parameter value
 *  (the fake evaluates no SQL; matching by bound values is how it scopes
 *  the C05 decision/effect tables per row). */
function boundParams(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const n = node as Record<string, unknown>;
  if ("encoder" in n && "value" in n) {
    if (Array.isArray(n.value)) out.push(...(n.value as unknown[]));
    else out.push(n.value);
    return out;
  }
  if (Array.isArray(n.queryChunks)) for (const c of n.queryChunks as unknown[]) boundParams(c, out);
  return out;
}

/** True when every string parameter bound in `where` is one of the row's
 *  own scalar values (id, tenantId, receiptEventId, claimToken, status, …). */
function rowMatches(row: Record<string, unknown>, where: unknown): boolean {
  const params = boundParams(where).filter((p): p is string => typeof p === "string");
  const values = new Set(Object.values(row).filter((v): v is string => typeof v === "string"));
  return params.every((p) => values.has(p));
}

/** Table-identity-routed drizzle fake: serves learner lookups, session
 *  reads, plan/outcome reads, trace/outcome writes, the C05 decision-record
 *  + effect-ledger tables (unique arbiters emulated), plus `transaction`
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
  /** A06: the lesson-shell event log the turn resolves its receipt against.
   *  Served whole (the fake evaluates no WHERE); the resolver's in-code
   *  re-verification is what keeps foreign rows out. */
  lessonShellEventRows?: Record<string, unknown>[];
  /** The lesson run (lesson_sessions) and learning-svc's plan row for it —
   *  the server-held objective an agent plan binds to. */
  lessonRunRows?: Record<string, unknown>[];
  lessonPlanRows?: Record<string, unknown>[];
  /** C05: pre-existing decision records (a decided one replays; an
   *  in-progress one with a live lease reports in-progress). */
  decisionRows?: Record<string, unknown>[];
  /** F05 test hook: fail the next N tutorAgentOutcomes inserts. */
  failAgentOutcomeInserts?: { remaining: number };
  /** F05 test hook: the claim UPDATE returns no row (concurrent close won). */
  claimRejects?: boolean;
  /** Migration-0280 test hook: the outcome-record insert loses the unique
   *  partial-index arbitration to a concurrent POST /outcome commit. */
  outcomeInsertConflicts?: boolean;
  /** Lane T review hook: the plan insert throws this (a driver error). */
  planInsertThrows?: Error;
}) {
  const decisionRows: Record<string, unknown>[] = opts.decisionRows ?? [];
  const effectRows: Record<string, unknown>[] = [];
  const thenable = <T,>(get: () => T) => ({
    then: <R>(res: (v: T) => R, rej?: (e: unknown) => R) => Promise.resolve().then(get).then(res, rej),
  });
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
          if (table === lessonShellEvents) return rowChain(() => opts.lessonShellEventRows ?? []);
          if (table === lessonSessions) return rowChain(() => opts.lessonRunRows ?? []);
          if (table === adaptiveLessonPlans) return rowChain(() => opts.lessonPlanRows ?? []);
          if (table === tutorAgentDecisions || table === tutorAgentEffects) {
            const rows = table === tutorAgentDecisions ? decisionRows : effectRows;
            let whereClause: unknown = null;
            const chain: any = {
              where: (w: unknown) => {
                whereClause = w;
                return chain;
              },
              orderBy: () => chain,
              limit: () => chain,
              for: () => chain,
              then: <R>(res: (v: unknown[]) => R, rej?: (e: unknown) => R) =>
                Promise.resolve(rows.filter((r) => rowMatches(r, whereClause))).then(res, rej),
            };
            return chain;
          }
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
            const row = { id: `trace-${opts.captured.traceInserts.length}`, ...v };
            return { returning: () => Promise.resolve([row]), ...thenable(() => undefined) };
          }
          if (table === tutorAgentDecisions) {
            // UNIQUE (tenant_id, receipt_event_id) arbiter.
            const conflict = decisionRows.some(
              (r) => r.tenantId === v.tenantId && r.receiptEventId === v.receiptEventId,
            );
            const row = { createdAt: new Date(), updatedAt: new Date(), seq: null, decision: null, ...v };
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (conflict) return Promise.resolve([]);
                  decisionRows.push(row);
                  opts.captured.decisionInserts.push(row);
                  return Promise.resolve([{ id: row.id }]);
                },
              }),
            };
          }
          if (table === tutorAgentEffects) {
            // UNIQUE (effect_key) arbiter.
            const conflict = effectRows.some((r) => r.effectKey === v.effectKey);
            const row = { id: `effect-${effectRows.length + 1}`, createdAt: new Date(), ...v };
            return {
              onConflictDoNothing: () => ({
                returning: () => {
                  if (conflict) return Promise.resolve([]);
                  effectRows.push(row);
                  return Promise.resolve([{ id: row.id }]);
                },
              }),
            };
          }
          if (table === tutorSessionEvidence || table === tutorMemories) {
            // UNIQUE partial index on effect_key (migration 0287).
            const ledger =
              table === tutorSessionEvidence ? opts.captured.evidenceInserts : opts.captured.memoryInserts;
            const done = () => {
              if (!ledger.some((r) => r.effectKey === v.effectKey)) ledger.push(v);
            };
            return { onConflictDoNothing: () => thenable(done), ...thenable(done) };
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
            // The root insert arbitrates on the session-root unique index
            // (migration 0321) through onConflictDoNothing.
            const insertRow = () => {
              if (opts.planInsertThrows) return Promise.reject(opts.planInsertThrows);
              opts.captured.planInserts.push(v);
              return Promise.resolve([{ id: "plan-row-1", ...v }]);
            };
            return { returning: insertRow, onConflictDoNothing: () => ({ returning: insertRow }) };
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
          if (table === tutorSessions) {
            opts.captured.sessionUpdates.push(values);
            // A real row keeps what the finalize wrote: the next turn's
            // locked read merges onto it.
            if (opts.sessionRow && "agentState" in values) opts.sessionRow.agentState = values.agentState;
          }
          if (table === tutorLearningPlans) opts.captured.planStatusUpdates.push(values);
          return {
            where: (w: unknown) => {
              const apply = (): unknown[] => {
                if (table === tutorAgentDecisions || table === tutorAgentEffects) {
                  const rows = table === tutorAgentDecisions ? decisionRows : effectRows;
                  const matched = rows.filter((r) => rowMatches(r, w));
                  const now = Date.now();
                  const eligible = matched.filter((r) => {
                    // Recovery re-checks the lease; the finalize/fail
                    // updates bind the status they require as a parameter.
                    if (table === tutorAgentDecisions && values.status === "in_progress" && "claimToken" in values) {
                      const lease = r.leaseExpiresAt instanceof Date ? r.leaseExpiresAt.getTime() : 0;
                      return r.status === "failed" || (r.status === "in_progress" && lease <= now);
                    }
                    if (table === tutorAgentEffects && values.status === "pending") {
                      // failed, or pending under OUR decision while we hold
                      // its current claim (the Postgres store checks the holder).
                      return (
                        r.status === "failed" ||
                        (r.status === "pending" &&
                          r.decisionId === values.decisionId &&
                          decisionRows.some(
                            (d) => d.id === values.decisionId && d.claimToken === values.claimToken && d.status === "in_progress",
                          ))
                      );
                    }
                    return true;
                  });
                  for (const r of eligible) {
                    Object.assign(r, values, {
                      attempts: "attempts" in values ? Number(r.attempts ?? 1) + 1 : r.attempts,
                    });
                  }
                  return eligible.map((r) => ({ id: r.id, attempts: r.attempts }));
                }
                return table === tutorSessions &&
                  opts.sessionRow &&
                  !opts.sessionRow.completedAt &&
                  !opts.claimRejects
                  ? [{ id: SESSION }]
                  : [];
              };
              return {
                returning: () => Promise.resolve(apply()),
                then: <R>(res: (v: unknown) => R, rej?: (e: unknown) => R) =>
                  Promise.resolve()
                    .then(() => {
                      apply();
                      return undefined;
                    })
                    .then(res, rej),
              };
            },
          };
        },
      };
    },
    // The close claim, the C05 finalize and the audit hash chain all run
    // inside db.transaction; the fake reuses the same handle.
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: withUnmanagedDiscovery(async () => [], "array"),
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
  lessonShellEventRows?: Record<string, unknown>[];
  lessonRunRows?: Record<string, unknown>[];
  lessonPlanRows?: Record<string, unknown>[];
  decisionRows?: Record<string, unknown>[];
  failAgentOutcomeInserts?: { remaining: number };
  claimRejects?: boolean;
  outcomeInsertConflicts?: boolean;
  planInsertThrows?: Error;
  /** Every payload the route hands ai-svc, in order. */
  aiCalls?: Array<Record<string, unknown>>;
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
      async callAiTurn(payload) {
        opts.aiCalls?.push(payload);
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

/** What a client may say about a turn: position, prompt, response, and the
 *  receipt naming the verdict row. No verdict, no counts, no answer key. */
const OBSERVATION = {
  beatIndex: 4,
  totalBeats: 7,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "check", "celebrate"],
  prompt: "What is 3 + 4?",
  learnerResponse: "6",
  receipt: RECEIPT,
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
    // SG12: "run-1" is no real lesson run, so no plan is bound — the open
    // says so instead of the unconditional "full" it used to return.
    assert.equal(body.rung, "conversation");
    assert.equal(body.degradedReason, "lesson_run_not_found");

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

  it("a body deliveryLevel from a TRUSTED SERVICE caller beats the brain profile", async () => {
    // The harness caller is a service token; its validated override is honoured
    // and recorded as `trusted_service_override` (four-area Discovery P04).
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
    assert.equal(openedAudit(captured)!.details.deliveryLevelSource, "trusted_service_override");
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
  it("open does NOT bind a filler plan when no reviewed pack can teach one objective (PF03)", async () => {
    // Nova's reviewed K packs are skill samplers: no skill has its own
    // instruction → guided → independent → transfer → reflection loop.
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
    assert.equal(res.statusCode, 200, "the session still opens (deterministic tutoring)");
    assert.equal(captured.planInserts.length, 0, "no plan whose segments teach another skill");
  });

  // The lesson run the client opens the agent session for, and learning-svc's
  // persisted plan row naming its target skill (a skill Sage's reviewed K
  // starter pack teaches through the whole loop).
  const LESSON_RUN = "99999999-9999-4999-8999-999999999999";
  const lessonRunRows = [{ id: LESSON_RUN, tenantId: TENANT, learnerId: LEARNER }];
  const lessonPlanRows = (skillId: string) => [
    { instructionContract: { skills: { targetSkill: { id: skillId } } }, masteryEvidencePlan: [{ skillId }] },
  ];

  it("open binds plan v1 to the lesson run's own objective (plan-at-open)", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
      lessonRunRows,
      lessonPlanRows: lessonPlanRows("ccss-ela.K.RF.2"),
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage", lessonRunId: LESSON_RUN, objectiveSkillIds: ["ccss-writing.K.W.1"] }),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 1, "plan v1 inserted at open");
    const planRow = captured.planInserts[0] as {
      sessionId: string;
      planVersion: number;
      status: string;
      document: { segments: unknown[]; objective: { skillIds: string[] } };
    };
    assert.equal(planRow.sessionId, SESSION);
    assert.equal(planRow.planVersion, 1);
    assert.equal(planRow.status, "active");
    assert.ok(planRow.document.segments.length > 0);
    // The lesson run's objective — not the client's, not one the planner picked.
    assert.deepEqual(planRow.document.objective.skillIds, ["ccss-ela.K.RF.2"]);
    assert.ok(
      captured.auditInserts.some((a) => a.eventType === "TUTOR_LEARNING_PLAN_CREATED"),
      "plan creation audited",
    );
    assert.deepEqual(openedAudit(captured)!.details.planBinding, { outcome: "created" });
    // SG12: a plan bound to the lesson run's own objective is the ONLY open
    // that reports the full rung with a lesson-objective binding.
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.rung, "full");
    assert.equal(body.degradedReason, null);
    assert.deepEqual(body.binding, {
      state: "lesson_objective",
      planBound: true,
      lessonRunId: LESSON_RUN,
      recoverable: false,
    });
    const audit = openedAudit(captured)!.details;
    assert.equal(audit.openRung, "full");
    assert.equal(audit.openBindingState, "lesson_objective");
    assert.equal(audit.degradedReason, null);
  });

  it("SG12: a client-sent objective never earns the full rung when the lesson run is not the learner's", async () => {
    // The reviewed pack CAN teach the client's requested skill, but the
    // session was opened for a lesson run that resolves to nothing. The
    // tutor must not bind another objective and call the session full.
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage", lessonRunId: LESSON_RUN, objectiveSkillIds: ["ccss-ela.K.RF.2"] }),
    });
    assert.equal(res.statusCode, 200, "the session still opens");
    assert.equal(captured.planInserts.length, 0);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.rung, "conversation");
    assert.equal(body.degradedReason, "lesson_run_not_found");
    assert.deepEqual(body.binding, {
      state: "conversation_only",
      planBound: false,
      lessonRunId: null,
      recoverable: false,
    });
  });

  it("SG12: a lesson run whose plan row is not written yet is degraded AND recoverable", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
      lessonRunRows,
      lessonPlanRows: [],
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage", lessonRunId: LESSON_RUN }),
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as { rung: string; degradedReason: string; binding: { recoverable: boolean; state: string } };
    assert.equal(body.rung, "conversation");
    assert.equal(body.degradedReason, "lesson_plan_not_ready");
    assert.equal(body.binding.state, "conversation_only");
    assert.equal(body.binding.recoverable, true);
  });

  it("SG12: a lesson objective outside the tutor's graphs is reported, never substituted", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
      lessonRunRows,
      lessonPlanRows: lessonPlanRows("ccss-math.4.OA.A.3"),
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage", lessonRunId: LESSON_RUN }),
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 0);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.rung, "conversation");
    assert.equal(body.degradedReason, "lesson_objective_outside_tutor");
    assert.equal(openedAudit(captured)!.details.degradedReason, "lesson_objective_outside_tutor");
  });

  it("SG12: tutoring opened without a lesson run binds a tutor plan and makes no lesson claim", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: { learnerId: LEARNER, tutorKey: "sage", gradeBand: "K", objectiveSkillIds: ["ccss-ela.K.RF.2"] },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 1);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.rung, "full");
    assert.equal(body.degradedReason, null);
    assert.deepEqual(body.binding, { state: "tutor_plan", planBound: true, lessonRunId: null, recoverable: false });
  });

  it("lane T review: a failed plan composition is logged reduced; the driver message never reaches the route log", async () => {
    const lines: Array<Record<string, any>> = [];
    const original = tutorRouteLog.logger;
    tutorRouteLog.logger = createLogger("tutor-svc.routes", undefined, { write: (l: string) => void lines.push(JSON.parse(l)) });
    try {
      const app = makeApp({
        sessionRow: null,
        captured,
        aiScript: [],
        brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
        planInsertThrows: Object.assign(
          new Error("Failed query: insert into tutor_learning_plans values ($1)\nparams: guardian@example.com"),
          { params: ["guardian@example.com"] },
        ),
      });
      const res = await app.inject({
        method: "POST",
        url: "/api/tutor/agent/session/open",
        payload: { learnerId: LEARNER, tutorKey: "sage", gradeBand: "K", objectiveSkillIds: ["ccss-ela.K.RF.2"] },
      });
      assert.equal(res.statusCode, 200, res.body);
    } finally {
      tutorRouteLog.logger = original;
    }
    const failed = lines.find((l) => l.msg === "plan-at-open composition failed (non-blocking)");
    assert.ok(failed, JSON.stringify(lines));
    const unbound = lines.find((l) => l.msg === "plan-at-open did not bind a plan");
    assert.ok(unbound, JSON.stringify(lines));
    assert.equal(unbound!.outcome, "error");
    assert.equal(unbound!.detail, undefined, "the free-text detail is not logged");
    assert.doesNotMatch(JSON.stringify(lines), /guardian@example\.com/, "no bound parameter in the log");
  });

  it("open binds NO plan when the lesson run's objective is unknown to the tutor; the session still opens", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage" }), // lessonRunId "run-1" is no real run
    });
    assert.equal(res.statusCode, 200);
    assert.equal(captured.planInserts.length, 0, "never a substitute objective");
    assert.deepEqual(openedAudit(captured)!.details.planBinding, {
      outcome: "objective_unmapped",
      reason: "lesson_run_not_found",
    });
    assert.equal(openedAudit(captured)!.details.openRung, "conversation");
    assert.equal(openedAudit(captured)!.details.openBindingState, "conversation_only");
  });

  // ── B05/B06: canonical per-subject level + honest plan readiness ──────
  it("B05: the open response and audit carry the per-subject planning band, not the brain's general grade", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: {
        functioning_level_profile: { level: "STANDARD", deliveryLevels: { math: "5" } },
        grade_band: "7",
      },
    });
    const res = await app.inject({ method: "POST", url: "/api/tutor/agent/session/open", payload: openPayload() });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { instructionalLevel: Record<string, unknown>; planReadiness: Record<string, unknown> };
    assert.equal(body.instructionalLevel.planningBand, "5", "math is planned at its own level");
    assert.notEqual(body.instructionalLevel.planningBandSource, "trusted_service_override");
    const audit = openedAudit(captured)!;
    assert.equal(audit.details.planningBand, "5");
    assert.ok(typeof audit.details.teachingMode === "string");
  });

  it("B06: an assigned lesson with no valid objective binding is conversation-only with an actionable recovery", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage" }), // lessonRunId "run-1" is no real run
    });
    assert.equal(res.statusCode, 200, "the session still opens");
    const body = res.json() as { rung: string; degradedReason: string | null; planReadiness: Record<string, unknown> };
    // SG12 owns the open `rung`: with no bound plan the OPEN claim is
    // "conversation" (the per-turn model ladder rung on agentState stays
    // "full"); B06's plan readiness rides alongside it.
    assert.equal(body.rung, "conversation", "no bound plan is never claimed as a full open");
    assert.equal(body.degradedReason, "lesson_run_not_found");
    const opened = captured.sessionInserts[0] as { agentState: { ladder: { rung: string } } };
    assert.equal(opened.agentState.ladder.rung, "full", "the model ladder rung is unchanged");
    assert.equal(body.planReadiness.teachingMode, "conversation_only");
    assert.equal(body.planReadiness.assigned, true);
    assert.equal(body.planReadiness.canCompleteAsTaught, false);
    assert.equal(body.planReadiness.outcome, "objective_unmapped");
    assert.equal((body.planReadiness.recovery as { action: string }).action, "reassign_objective");
    assert.equal(openedAudit(captured)!.details.teachingMode, "conversation_only");
  });

  it("B06: a bound plan reports target_bound readiness", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "STANDARD" }, grade_band: "K" },
      lessonRunRows,
      lessonPlanRows: lessonPlanRows("ccss-ela.K.RF.2"),
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/agent/session/open",
      payload: openPayload({ gradeBand: "K", tutorKey: "sage", lessonRunId: LESSON_RUN }),
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { planReadiness: Record<string, unknown> };
    assert.equal(body.planReadiness.teachingMode, "target_bound");
    assert.equal(body.planReadiness.canCompleteAsTaught, true);
    assert.equal(captured.planInserts.length, 1);
    const planAudit = captured.auditInserts.find((a) => a.eventType === "TUTOR_LEARNING_PLAN_CREATED") as { details: Record<string, unknown> };
    assert.equal(planAudit.details.planningBand, "K");
    assert.equal(planAudit.details.planningBandSource, "trusted_service_override");
  });

  it("B06: a NON_VERBAL learner is not silently negotiated to a verbal level without a verified response method", async () => {
    const app = makeApp({
      sessionRow: null,
      captured,
      aiScript: [],
      brainContext: { functioning_level_profile: { level: "NON_VERBAL" }, grade_band: "K" },
    });
    const res = await app.inject({ method: "POST", url: "/api/tutor/agent/session/open", payload: openPayload({ tutorKey: "sage" }) });
    const body = res.json() as Record<string, any>;
    if (res.statusCode === 200) {
      // The tutor supports the level directly: exact, no negotiation.
      assert.equal(body.functioningLevelNegotiation.kind, "exact");
    } else {
      assert.equal(res.statusCode, 409, res.body);
      assert.equal(body.code, "functioning_level_unsupported");
      assert.equal(body.requestedLevel, "NON_VERBAL");
      assert.equal(captured.sessionInserts.length, 0, "no session row for a refused negotiation");
    }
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
    // SG12: served, and said to be conversation only.
    assert.equal(res.json().rung, "conversation");
    assert.equal(res.json().binding.planBound, false);
    assert.notEqual(res.json().degradedReason, null);
  });
});

describe("SG12: agentOpenClaim — the open claim is derived, closed and fails closed", () => {
  it("only a bound plan earns the full rung", () => {
    for (const outcome of ["created", "existing"]) {
      assert.deepEqual(agentOpenClaim({ outcome }, { lessonRunId: "run" }), {
        rung: "full",
        degradedReason: null,
        binding: { state: "lesson_objective", planBound: true, lessonRunId: "run", recoverable: false },
      });
      assert.equal(agentOpenClaim({ outcome }, { lessonRunId: null }).binding.state, "tutor_plan");
      assert.equal(agentOpenClaim({ outcome }, { lessonRunId: "" }).binding.state, "tutor_plan");
    }
  });

  it("every non-bound outcome is conversation only with a closed reason", () => {
    const cases: Array<[{ outcome: string; reason?: string }, string, boolean]> = [
      [{ outcome: "objective_unmapped", reason: "lesson_run_not_found" }, "lesson_run_not_found", false],
      [{ outcome: "objective_unmapped", reason: "no_lesson_plan" }, "lesson_plan_not_ready", true],
      [{ outcome: "objective_unmapped", reason: "no_target_skill" }, "lesson_objective_missing", false],
      [{ outcome: "objective_unmapped", reason: "skill_not_in_tutor_graphs" }, "lesson_objective_outside_tutor", false],
      [{ outcome: "objective_unmapped", reason: "a reason from a newer build" }, "lesson_objective_missing", false],
      [{ outcome: "not_plannable" }, "tutor_not_plannable", false],
      [{ outcome: "content_unavailable" }, "content_unavailable", false],
      [{ outcome: "no_usable_content" }, "content_unavailable", false],
      [{ outcome: "error" }, "plan_unavailable", true],
      [{ outcome: "not_attempted" }, "plan_unavailable", true],
      [{ outcome: "some_future_outcome" }, "plan_unavailable", true],
      [{ outcome: "" }, "plan_unavailable", true],
    ];
    for (const [planBinding, reason, recoverable] of cases) {
      const claim = agentOpenClaim(planBinding, { lessonRunId: "run" });
      assert.equal(claim.rung, "conversation", JSON.stringify(planBinding));
      assert.equal(claim.degradedReason, reason, JSON.stringify(planBinding));
      assert.ok((AGENT_OPEN_DEGRADED_REASONS as readonly string[]).includes(claim.degradedReason!));
      assert.deepEqual(claim.binding, {
        state: "conversation_only",
        planBound: false,
        lessonRunId: null,
        recoverable,
      });
    }
  });
});

// O1 (owner accepted the recommended default on 2026-11-15): the open
// `rung` stays "full" | "conversation" and carries no readiness; readiness
// rides only in `planReadiness`. objective_unmapped is pinned to the value
// main returned when the decision was taken: "conversation".
describe("O1: the open rung is a binding claim, readiness is planReadiness only", () => {
  const UNMAPPED_REASONS = ["lesson_run_not_found", "no_lesson_plan", "no_target_skill", "skill_not_in_tutor_graphs", "a reason from a newer build", undefined];

  it("objective_unmapped opens as \"conversation\" for every reason, with or without a lesson run", () => {
    for (const reason of UNMAPPED_REASONS) {
      for (const lessonRunId of ["run-1", null]) {
        const binding = reason === undefined ? { outcome: "objective_unmapped" } : { outcome: "objective_unmapped", reason };
        assert.equal(agentOpenClaim(binding, { lessonRunId }).rung, "conversation", JSON.stringify({ binding, lessonRunId }));
        // The readiness of the same open is planReadiness's to say.
        const readiness = planReadinessOf(binding, lessonRunId);
        assert.equal(readiness.outcome, "objective_unmapped");
        assert.equal(readiness.teachingMode, "conversation_only");
        assert.equal(readiness.canCompleteAsTaught, false);
      }
    }
  });

  it("the rung vocabulary is closed to full | conversation whatever the readiness says", () => {
    const outcomes = [
      "created", "existing", "not_attempted", "not_plannable", "content_unavailable", "objective_unmapped",
      "no_usable_content", "band_not_authored", "band_not_declared", "error", "some_future_outcome", "",
    ];
    for (const outcome of outcomes) {
      for (const lessonRunId of ["run-1", null]) {
        const claim = agentOpenClaim({ outcome }, { lessonRunId });
        const readiness = planReadinessOf({ outcome }, lessonRunId);
        assert.ok(claim.rung === "full" || claim.rung === "conversation", `${outcome}: ${claim.rung}`);
        // "full" exactly when planReadiness says target_bound: the rung never adds or hides readiness.
        assert.equal(claim.rung === "full", readiness.teachingMode === "target_bound", outcome);
        assert.ok(!["target_bound", "conversation_only", "ready", "not_ready"].includes(claim.rung), outcome);
      }
    }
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

const SCAFFOLD_TURN: AiTurnResult = {
  kind: "action",
  action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
  rationale: "miss on the same skill",
  usage: { prompt_tokens: 200, completion_tokens: 20 },
};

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
        lessonRunId: LESSON_RUN,
      },
      completedAt: null,
      startedAt: new Date(),
    };
  });

  const postTurn = (app: FastifyInstance, observation: Record<string, unknown> = OBSERVATION, learnerId = LEARNER) =>
    app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: { learnerId, observation },
    });

  it("returns the validated action and persists state + decision trace", async () => {
    const aiCalls: Array<Record<string, unknown>> = [];
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [SCAFFOLD_TURN],
      lessonShellEventRows: missOnStep(),
      aiCalls,
    });
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.kind, "action");
    assert.equal((body.action as { kind: string }).kind, "insert_scaffold");
    assert.equal(body.effect, "insert_beat");
    assert.equal(body.seq, 1);

    assert.equal(captured.sessionUpdates.length, 1);
    const saved = captured.sessionUpdates[0] as {
      agentState: { seq: number; envelope: { used: number }; consumedReceipts: string[] };
    };
    assert.equal(saved.agentState.seq, 1);
    assert.equal(saved.agentState.envelope.used, 220);
    assert.deepEqual(saved.agentState.consumedReceipts, [VERDICT_EVENT_ID]);

    assert.equal(captured.traceInserts.length, 1);
    const trace = captured.traceInserts[0] as {
      decision: string;
      sessionId: string;
      seq: number;
    };
    assert.equal(trace.decision, "accepted:insert_scaffold");
    assert.equal(trace.sessionId, SESSION);
    assert.equal(trace.seq, 1);

    // The verdict the model saw is the shell's, not anything the client said.
    assert.equal(aiCalls.length, 1);
    const seen = aiCalls[0].observation as Record<string, unknown>;
    assert.equal(seen.isCorrect, false);
    assert.equal(seen.attemptsOnBeat, 1);
    assert.equal(seen.recentMissStreak, 1);
    assert.equal(seen.hintsUsed, 0);
    assert.equal(seen.scaffoldsUsed, 0);
    assert.ok(!("receipt" in seen), "the receipt is consumed here, not forwarded");
    assert.ok(!("expectedAnswer" in seen), "no answer key on the wire");
  });

  it("400s on a malformed observation without touching the orchestrator", async () => {
    const app = makeApp({ sessionRow, captured, aiScript: [], lessonShellEventRows: missOnStep() });
    const res = await postTurn(app, { beatIndex: -1 });
    assert.equal(res.statusCode, 400);
    assert.equal(captured.traceInserts.length, 0);
  });

  it("400s an observation with no receipt: there is nothing to grade from", async () => {
    const aiCalls: Array<Record<string, unknown>> = [];
    const app = makeApp({ sessionRow, captured, aiScript: [SCAFFOLD_TURN], lessonShellEventRows: missOnStep(), aiCalls });
    const { receipt: _receipt, ...bare } = OBSERVATION;
    const res = await postTurn(app, bare);
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "receipt_required");
    assert.equal(aiCalls.length, 0);
    assert.equal(captured.traceInserts.length, 0);
  });

  it("404s for a missing session and 403s for a learner mismatch", async () => {
    const appMissing = makeApp({ sessionRow: null, captured, aiScript: [] });
    const missing = await postTurn(appMissing);
    assert.equal(missing.statusCode, 404);

    const appWrong = makeApp({ sessionRow, captured, aiScript: [], lessonShellEventRows: missOnStep() });
    const wrong = await postTurn(appWrong, OBSERVATION, "44444444-4444-4444-8444-444444444444");
    assert.equal(wrong.statusCode, 403);
    assert.equal(captured.traceInserts.length, 0);
  });
});

// ── A06 / C04: the server is the only grader on the live turn ──────────────
// A turn body may name the shell's verdict row (its receipt) and nothing
// more. Every verdict-derived signal the agent reasons over — correctness,
// attempts, hints, scaffolds, miss streak — is read from lesson_shell_events
// for the AUTHORIZED learner, and one receipt buys exactly one decision.
describe("POST /turn — server-graded receipt (A06)", () => {
  let captured: Captured;
  let sessionRow: Record<string, unknown>;
  let aiCalls: Array<Record<string, unknown>>;
  beforeEach(() => {
    captured = makeCaptured();
    aiCalls = [];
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
        lessonRunId: LESSON_RUN,
        writes: { evidence: 0, proposals: 0, memories: 0 },
        consent: { aiPersonalization: false },
      },
      completedAt: null,
      startedAt: new Date(),
    };
  });

  const turnApp = (rows: Record<string, unknown>[], aiScript: Array<AiTurnResult | Error> = [SCAFFOLD_TURN]) =>
    makeApp({ sessionRow, captured, aiScript, lessonShellEventRows: rows, aiCalls });
  const postTurn = (app: FastifyInstance, observation: Record<string, unknown> = OBSERVATION) =>
    app.inject({
      method: "POST",
      url: `/api/tutor/agent/session/${SESSION}/turn`,
      payload: { learnerId: LEARNER, observation },
    });
  const seenObservation = (i = 0) => aiCalls[i].observation as Record<string, unknown>;

  it("(a) a body that asserts its own verdict or signals is refused before any model call", async () => {
    for (const poison of [
      { isCorrect: true },
      { isCorrect: false },
      { correct: true },
      { score: 1 },
      { hintsUsed: 0 },
      { scaffoldsUsed: 0 },
      { attemptsOnBeat: 1 },
      { recentMissStreak: 0 },
      { expectedAnswer: "7" },
    ]) {
      const app = turnApp(missOnStep());
      const res = await postTurn(app, { ...OBSERVATION, ...poison });
      assert.equal(res.statusCode, 400, JSON.stringify(poison));
      assert.equal(res.json().error, "client_scored_observation_rejected", JSON.stringify(poison));
    }
    assert.equal(aiCalls.length, 0, "no ai-svc call for a client-scored body");
    assert.equal(captured.traceInserts.length, 0);
    assert.equal(captured.sessionUpdates.length, 0);
  });

  it("(b) an answer_correct verdict row reaches the model and the ledgers as correct", async () => {
    const rows = [
      shellEvent("response_submitted", CLIENT_EVENT),
      shellEvent("answer_correct", `${CLIENT_EVENT}:verdict`, { id: VERDICT_EVENT_ID, at: "2026-09-01T12:00:00.100Z" }),
    ];
    const app = turnApp(rows, [
      { kind: "action", action: { kind: "advance" }, rationale: "on track", usage: { prompt_tokens: 100, completion_tokens: 10 } },
    ]);
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().kind, "action");
    assert.equal(seenObservation().isCorrect, true);
    assert.equal(seenObservation().recentMissStreak, 0);
    assert.equal(seenObservation().scaffoldsUsed, 0);
    // Persisted state records the consumed verdict; the trace records the turn.
    const saved = captured.sessionUpdates[0] as { agentState: { seq: number; consumedReceipts: string[] } };
    assert.equal(saved.agentState.seq, 1);
    assert.deepEqual(saved.agentState.consumedReceipts, [VERDICT_EVENT_ID]);
    assert.equal(captured.traceInserts.length, 1);
    assert.equal((captured.traceInserts[0] as { decision: string }).decision, "accepted:advance");
    // The audit row names the verdict source and event, never the response text.
    const audit = captured.auditInserts.find((a) => a.eventType === "TUTOR_AGENT_SESSION_TURN") as
      | { details: Record<string, unknown> }
      | undefined;
    assert.ok(audit, "turn audited");
    assert.equal(audit!.details.verdictSource, "lesson_shell_step");
    assert.equal(audit!.details.verdictEventId, VERDICT_EVENT_ID);
    assert.equal(audit!.details.replayed, false);
    // No learner text in the audit row: neither the response nor the prompt
    // ride along, as keys or as text. (The response fixture is the single
    // digit "6", which a random decisionId legitimately contains — the
    // prompt is the meaningful text probe.)
    assert.ok(!("learnerResponse" in audit!.details) && !("prompt" in audit!.details), "no learner fields in the audit row");
    assert.ok(!JSON.stringify(audit!.details).includes(OBSERVATION.prompt), "no learner text in the audit row");
  });

  it("(b) a solve-together (`scaffold_applied` :verdict) row is a supported miss, never a correct", async () => {
    const rows = [
      shellEvent("response_submitted", CLIENT_EVENT),
      shellEvent("scaffold_applied", `${CLIENT_EVENT}:verdict`, { id: VERDICT_EVENT_ID, at: "2026-09-01T12:00:00.100Z" }),
    ];
    const app = turnApp(rows);
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(seenObservation().isCorrect, false);
    assert.ok((seenObservation().scaffoldsUsed as number) >= 1, "the takeover counts as a scaffold");
    assert.equal(seenObservation().recentMissStreak, 1);
  });

  it("the auto-hint `:scaffold` row is not a verdict: a receipt naming it is unverified", async () => {
    const rows = [
      ...missOnStep(),
      shellEvent("scaffold_applied", `${CLIENT_EVENT}:scaffold`, { at: "2026-09-01T12:00:00.200Z", payload: { kind: "auto_hint" } }),
    ];
    const app = turnApp(rows);
    const res = await postTurn(app, { ...OBSERVATION, receipt: { ...RECEIPT, clientEventId: `${CLIENT_EVENT}:scaffold` } });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().error, "unverified_observation");
    assert.equal(aiCalls.length, 0);
  });

  it("(c) a receipt for another lesson session than the one this agent session opened for is foreign", async () => {
    const other = "66666666-6666-4666-8666-666666666666";
    // Even a genuine verdict row under the other session cannot be spent here.
    const rows = missOnStep().map((r) => ({ ...r, lessonSessionId: other }));
    const app = turnApp(rows);
    const res = await postTurn(app, { ...OBSERVATION, receipt: { ...RECEIPT, lessonSessionId: other } });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "foreign_receipt");
    assert.equal(aiCalls.length, 0);
    assert.equal(captured.traceInserts.length, 0);
  });

  it("a session opened without a lesson run cannot spend any receipt", async () => {
    (sessionRow.agentState as { lessonRunId: string | null }).lessonRunId = null;
    const app = turnApp(missOnStep());
    const res = await postTurn(app);
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "foreign_receipt");
    assert.equal(aiCalls.length, 0);
  });

  it("(d) an unknown clientEventId resolves to no verdict → 422, no model call", async () => {
    const app = turnApp(missOnStep());
    const res = await postTurn(app, { ...OBSERVATION, receipt: { ...RECEIPT, clientEventId: "evt-9-9:verdict" } });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().error, "unverified_observation");
    assert.equal(aiCalls.length, 0);
    assert.equal(captured.traceInserts.length, 0);
    assert.equal(captured.sessionUpdates.length, 0);

    // The raw submission row shares the ids but is not a verdict either.
    const res2 = await postTurn(turnApp(missOnStep()), { ...OBSERVATION, receipt: { ...RECEIPT, clientEventId: CLIENT_EVENT } });
    assert.equal(res2.statusCode, 422);
    assert.equal(aiCalls.length, 0);
  });

  it("(e) a verdict row with the same ids under another tenant or learner is unverified", async () => {
    const foreignTenant = missOnStep().map((r) => ({ ...r, tenantId: "99999999-9999-4999-8999-999999999999" }));
    const t = await postTurn(turnApp(foreignTenant));
    assert.equal(t.statusCode, 422);
    assert.equal(t.json().error, "unverified_observation");

    const foreignLearner = missOnStep().map((r) => ({ ...r, learnerId: "44444444-4444-4444-8444-444444444444" }));
    const l = await postTurn(turnApp(foreignLearner));
    assert.equal(l.statusCode, 422);
    assert.equal(l.json().error, "unverified_observation");

    assert.equal(aiCalls.length, 0);
    assert.equal(captured.traceInserts.length, 0);
  });

  it("(f) replaying a consumed receipt is a deterministic no-op: one model call, one trace, seq unchanged", async () => {
    const app = turnApp(missOnStep(), [SCAFFOLD_TURN, SCAFFOLD_TURN]);
    const first = await postTurn(app);
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().kind, "action");
    assert.equal(first.json().seq, 1);
    // The store persisted the turn state; a real row now carries it.
    sessionRow.agentState = (captured.sessionUpdates[0] as { agentState: unknown }).agentState;

    const replay = await postTurn(app);
    assert.equal(replay.statusCode, 200, replay.body);
    // C05: the replay serves the STORED decision under the SAME stable
    // decisionId (a lost-response retry gets its one action back; a client
    // that already applied it dedupes on the id) — never a second decision.
    const firstBody = first.json() as Record<string, unknown>;
    assert.equal(typeof firstBody.decisionId, "string");
    assert.equal(firstBody.replayed, false);
    assert.deepEqual(replay.json(), { ...firstBody, replayed: true });
    assert.equal(aiCalls.length, 1, "ai-svc consulted exactly once across both turns");
    assert.equal(captured.traceInserts.length, 1, "exactly one decision trace");
    assert.equal(captured.sessionUpdates.length, 1, "the replay persists nothing");
    assert.equal(captured.decisionInserts.length, 1, "one durable decision record per receipt");
    const audit = captured.auditInserts.filter((a) => a.eventType === "TUTOR_AGENT_SESSION_TURN") as Array<{
      details: Record<string, unknown>;
    }>;
    assert.equal(audit.length, 2);
    assert.equal(audit[0].details.replayed, false);
    assert.equal(audit[1].details.replayed, true);
    assert.equal(audit[1].details.decisionId, firstBody.decisionId);
  });

  it("(f2) a receipt consumed by a pre-0287 state (no decision record) still replays as the historical no-op", async () => {
    (sessionRow.agentState as { consumedReceipts?: string[] }).consumedReceipts = [VERDICT_EVENT_ID];
    const app = turnApp(missOnStep());
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.kind, "deterministic");
    assert.equal(body.reason, "receipt_already_observed");
    assert.equal(body.replayed, true);
    assert.equal(body.decisionId, `legacy:${SESSION}:${VERDICT_EVENT_ID}`);
    assert.equal(aiCalls.length, 0);
    // The fresh claim is released untouched: no decision, no effects.
    assert.equal(captured.decisionInserts.length, 1);
    assert.equal(captured.decisionInserts[0].status, "failed");
    assert.equal(captured.traceInserts.length, 0);
    assert.equal(captured.sessionUpdates.length, 0);
  });

  it("(f3) while another delivery holds the claim, the turn is an explicit 202 in-progress state — no model call, nothing persisted", async () => {
    const decisionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [SCAFFOLD_TURN],
      lessonShellEventRows: missOnStep(),
      aiCalls,
      decisionRows: [
        {
          id: decisionId,
          tenantId: TENANT,
          learnerId: LEARNER,
          sessionId: SESSION,
          attemptId: LESSON_RUN,
          receiptSource: "lesson_shell_step",
          receiptEventId: VERDICT_EVENT_ID,
          status: "in_progress",
          claimToken: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          leaseExpiresAt: new Date(Date.now() + 30_000),
          attempts: 1,
          seq: null,
          decision: null,
        },
      ],
    });
    const res = await postTurn(app);
    assert.equal(res.statusCode, 202, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.kind, "in_progress");
    assert.equal(body.decisionId, decisionId);
    assert.ok(typeof body.retryAfterMs === "number" && body.retryAfterMs > 0);
    assert.equal(aiCalls.length, 0, "no model call while another worker decides");
    assert.equal(captured.traceInserts.length, 0);
    assert.equal(captured.sessionUpdates.length, 0);
    const audit = captured.auditInserts.find((a) => a.eventType === "TUTOR_AGENT_SESSION_TURN") as
      | { details: Record<string, unknown> }
      | undefined;
    assert.equal(audit?.details.inProgress, true);
  });

  it("(f4) an expired claim (crashed worker) is recovered: the retry decides once under the SAME decision id", async () => {
    const decisionId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [SCAFFOLD_TURN],
      lessonShellEventRows: missOnStep(),
      aiCalls,
      decisionRows: [
        {
          id: decisionId,
          tenantId: TENANT,
          learnerId: LEARNER,
          sessionId: SESSION,
          attemptId: LESSON_RUN,
          receiptSource: "lesson_shell_step",
          receiptEventId: VERDICT_EVENT_ID,
          status: "in_progress",
          claimToken: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          leaseExpiresAt: new Date(Date.now() - 1_000),
          attempts: 1,
          seq: null,
          decision: null,
        },
      ],
    });
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.kind, "action");
    assert.equal(body.decisionId, decisionId, "the recovered record keeps its id");
    assert.equal(body.replayed, false);
    assert.equal(body.seq, 1);
    assert.equal(aiCalls.length, 1);
    assert.equal(captured.traceInserts.length, 1);
    assert.equal(captured.decisionInserts.length, 0, "recovery re-claims, it does not mint");
  });

  it("(f5) a decided record whose stored decision is unreadable fails the request explicitly — no model call, no spin", { timeout: 5_000 }, async () => {
    const app = makeApp({
      sessionRow,
      captured,
      aiScript: [SCAFFOLD_TURN],
      lessonShellEventRows: missOnStep(),
      aiCalls,
      decisionRows: [
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          tenantId: TENANT,
          learnerId: LEARNER,
          sessionId: SESSION,
          attemptId: LESSON_RUN,
          receiptSource: "lesson_shell_step",
          receiptEventId: VERDICT_EVENT_ID,
          status: "decided",
          claimToken: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          leaseExpiresAt: new Date(Date.now() - 1_000),
          attempts: 1,
          seq: 1,
          // A corrupted / future shape: not replayable, not recoverable.
          decision: { kind: "bogus" },
        },
      ],
    });
    const res = await postTurn(app);
    assert.equal(res.statusCode, 500, res.body);
    assert.equal(aiCalls.length, 0, "no model call");
    assert.equal(captured.traceInserts.length, 0);
    assert.equal(captured.decisionInserts.length, 0);
  });

  it("(f6) C04 receipt id: the observation's receiptId resolves the verdict row by exact id; a foreign or unknown id falls back to (stepId, clientEventId)", async () => {
    // Exact id, even when the clientEventId pair alone would NOT match.
    let app = turnApp(missOnStep());
    let res = await postTurn(app, {
      ...OBSERVATION,
      receipt: { ...RECEIPT, clientEventId: "not-the-pair", receiptId: VERDICT_EVENT_ID },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(captured.traceInserts.length, 1);
    // An id that names ANOTHER step's verdict is ignored (the step must
    // match); the pair resolves the intended row instead.
    captured.traceInserts.length = 0;
    (sessionRow.agentState as Record<string, unknown>).consumedReceipts = [];
    app = turnApp([
      ...missOnStep(),
      shellEvent("response_submitted", "evt-other", { stepId: "step-other", at: "2026-09-01T11:00:00.000Z" }),
      shellEvent("answer_correct", "evt-other:verdict", { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", stepId: "step-other", at: "2026-09-01T11:00:00.100Z" }),
    ]);
    res = await postTurn(app, {
      ...OBSERVATION,
      receipt: { ...RECEIPT, receiptId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(captured.traceInserts.length, 1);
    // Neither an unknown id nor the pair → unverified, as before.
    app = turnApp(missOnStep());
    res = await postTurn(app, {
      ...OBSERVATION,
      receipt: { ...RECEIPT, clientEventId: "nope", receiptId: "99999999-9999-4999-8999-999999999999" },
    });
    assert.equal(res.statusCode, 422, res.body);
  });

  it("a legacy agent state without consumedReceipts still takes its first receipt exactly once", async () => {
    delete (sessionRow.agentState as Record<string, unknown>).consumedReceipts;
    const app = turnApp(missOnStep());
    const res = await postTurn(app);
    assert.equal(res.statusCode, 200, res.body);
    const saved = captured.sessionUpdates[0] as { agentState: { consumedReceipts: string[] } };
    assert.deepEqual(saved.agentState.consumedReceipts, [VERDICT_EVENT_ID]);
  });

  it("(g) attempts, hints, scaffolds and the miss streak come from the event rows, whatever the client says", async () => {
    // Session history: step-1 correct; step-2 missed; then STEP submitted
    // three times (two misses with the auto hint, a learner hint request,
    // then the verdict under test — also a miss).
    const rows = [
      shellEvent("response_submitted", "evt-1-1", { stepId: "step-1", at: "2026-09-01T11:50:00.000Z" }),
      shellEvent("answer_correct", "evt-1-1:verdict", { stepId: "step-1", at: "2026-09-01T11:50:00.100Z" }),
      shellEvent("response_submitted", "evt-2-1", { stepId: "step-2", at: "2026-09-01T11:55:00.000Z" }),
      shellEvent("answer_incorrect", "evt-2-1:verdict", { stepId: "step-2", at: "2026-09-01T11:55:00.100Z" }),
      shellEvent("response_submitted", "evt-3-a", { at: "2026-09-01T11:58:00.000Z" }),
      shellEvent("answer_incorrect", "evt-3-a:verdict", { at: "2026-09-01T11:58:00.100Z" }),
      shellEvent("scaffold_applied", "evt-3-a:scaffold", { at: "2026-09-01T11:58:00.200Z", payload: { kind: "auto_hint" } }),
      shellEvent("hint_requested", "evt-3-h", { at: "2026-09-01T11:59:00.000Z" }),
      shellEvent("response_submitted", "evt-3-b", { at: "2026-09-01T11:59:30.000Z" }),
      shellEvent("answer_incorrect", "evt-3-b:verdict", { at: "2026-09-01T11:59:30.100Z" }),
      ...missOnStep(),
      // A row written AFTER the verdict under test, on another step, is
      // outside this turn's streak.
      shellEvent("response_submitted", "evt-4-1", { stepId: "step-4", at: "2026-09-01T12:05:00.000Z" }),
      shellEvent("answer_correct", "evt-4-1:verdict", { stepId: "step-4", at: "2026-09-01T12:05:00.100Z" }),
    ];
    // The fake returns rows in insertion order; the resolver orders by
    // createdAt itself, so hand them over shuffled to prove it.
    const shuffled = [...rows].reverse();
    const app = turnApp(shuffled);
    const res = await postTurn(app, { ...OBSERVATION, secondsOnBeat: 42 });
    assert.equal(res.statusCode, 200, res.body);
    const seen = seenObservation();
    assert.equal(seen.isCorrect, false);
    assert.equal(seen.attemptsOnBeat, 3, "three submissions on STEP");
    assert.equal(seen.hintsUsed, 1, "one learner-requested hint on STEP");
    assert.equal(seen.scaffoldsUsed, 1, "one ladder-applied scaffold on STEP");
    assert.equal(seen.recentMissStreak, 4, "step-2 miss + three STEP misses; the later step-4 correct is not yet history");
    // Client-supplied context still rides through untouched.
    assert.equal(seen.secondsOnBeat, 42);
    assert.equal(seen.learnerResponse, OBSERVATION.learnerResponse);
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
      contentPack: objectiveFixturePack(),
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
    // PF06: closing a session proves no criterion — the record is provisional.
    assert.equal((row as { completeness?: string }).completeness, "provisional");
    assert.equal((row.document as { completeness?: string }).completeness, "provisional");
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
