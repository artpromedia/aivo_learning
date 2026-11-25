/**
 * Phase 11 — All-Tutors agent-session matrix (service level).
 *
 * Every one of the 14 canonical tutors must survive the full agent-session
 * lifecycle through the REAL route handlers: open (gates satisfied), a
 * model turn that round-trips the tutor's OWN domain tool, an accepted
 * action landing a fully version-bound decision trace, honest degradation
 * on model failure, a guard-rejected action, and close. The per-tutor
 * availability gates (kill switch, AGENT_ENABLED_TUTORS certification
 * boundary, production fail-closed) are proven once, not per tutor.
 *
 * Fakes follow tests/agent-session-route.test.ts: table-identity-routed
 * drizzle fake, scripted ai-svc, injected domain-tool recorder, and a
 * freshly minted valid scorecard bound to the real shipped corpus so the
 * evidence gate passes the same way production would.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  learners,
  lessonShellEvents,
  tutorSessions,
  tutorDecisionTraces,
  tutorSessionEvidence,
  tutorAgentControls,
  auditEvents,
} from "@aivo/db";
import type { TutorDefinition } from "@aivo/tutor-sdk";
import { registerAgentSessionRoutes } from "../src/routes/agentSession.js";
import { _resetAgenticGateForTest } from "../src/agent/eval-gate.js";
import { _resetTutorControlsCacheForTest } from "../src/agent/tutor-controls.js";
import { getTutorAgentProfile } from "../src/agent/profiles.js";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";
import type { AiTurnResult } from "../src/agent/orchestrator.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withDecisionTables } from "./agent-decision-fake-db.js";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

// ── Evidence gate (identical strategy to agent-session-route.test.ts):
// the open route demands a current, sha-verified live-model scorecard on
// top of the rollout flag; mint one bound to the REAL shipped corpus.
const CORPUS_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "agent-eval/corpus.ts",
);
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
      .update("all-tutors-matrix-live-model-evidence")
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
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agent-matrix-gate-")), "scorecard.json");
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256 }));
  process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "1";
  process.env.TUTOR_AGENTIC_ENABLED = "1";
  process.env.AGENT_BUILD_SHA = TEST_BUILD_SHA;
  process.env.AGENT_EVAL_SCORECARD_PATH = p;
  _resetAgenticGateForTest();
}

/** Dev-like baseline for the matrix: global gates satisfied, no per-tutor
 *  certification boundary, no stale operator-controls cache. The gate
 *  tests below flip these knobs deliberately, one at a time. */
function prepMatrixEnv(): void {
  enableAgenticForTest();
  delete process.env.AGENT_ENABLED_TUTORS;
  // A prod-like NODE_ENV would fail-close every tutor before the matrix
  // even starts — normalise, then the fail-closed test sets it explicitly.
  process.env.NODE_ENV = "test";
  delete process.env.ENV;
  _resetTutorControlsCacheForTest();
}

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const SESSION = "22222222-2222-4222-8222-222222222222";
/** The lesson-shell session every turn session below was opened for. */
const LESSON_RUN = "55555555-5555-4555-8555-555555555555";

/** A06: the shell's rows for one miss on step-3 — the verdict every turn
 *  observation below names through its receipt (the fake serves the table
 *  whole; the resolver re-verifies tenant/learner/session in code). */
const SHELL_EVENT_ROWS: Record<string, unknown>[] = [
  {
    id: "evt-submit-1",
    tenantId: TENANT,
    learnerId: LEARNER,
    lessonSessionId: LESSON_RUN,
    stepId: "step-3",
    clientEventId: "evt-3-1",
    eventType: "response_submitted",
    payload: {},
    createdAt: new Date("2026-09-01T12:00:00.000Z"),
  },
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    tenantId: TENANT,
    learnerId: LEARNER,
    lessonSessionId: LESSON_RUN,
    stepId: "step-3",
    clientEventId: "evt-3-1:verdict",
    eventType: "answer_incorrect",
    payload: {},
    createdAt: new Date("2026-09-01T12:00:00.100Z"),
  },
];

/** Each tutor's OWN domain instrument (the spec of Phase 11): the model
 *  must be offered it, and never a sibling tutor's tool. */
const DOMAIN_TOOL_BY_TUTOR: Record<string, string> = {
  nova: "read_math_work",
  sage: "analyze_writing",
  spark: "evaluate_science_answer",
  chrono: "inspect_historical_source",
  pixel: "run_code",
  echo: "score_pronunciation",
  harmony: "select_regulation_activity",
  atlas: "lookup_geography_fact",
  cadence: "analyze_rhythm_pattern",
  vigor: "adapt_movement_activity",
  lingua: "get_language_activity",
  forge: "run_engineering_calc",
  compass: "break_down_task",
  muse: "critique_artwork_composition",
};

/** The serving receipt the fake ai-svc attaches to model-served answers. */
const HOSTED_SERVING = {
  mode: "hosted_fallback",
  model: "claude-haiku-4-5",
  prompt_version: "agent-turn/test",
} as const;

const BEAT_KINDS = ["welcome", "goal", "micro", "example", "guided", "check", "celebrate"] as const;

/** Mid-lesson observation (core phase): structural moves are legal here.
 *  The verdict is the server's (SHELL_EVENT_ROWS), named by the receipt. */
const CORE_OBSERVATION = {
  beatIndex: 4,
  totalBeats: 7,
  beatKind: "guided",
  beatKinds: [...BEAT_KINDS],
  prompt: "What is 3 + 4?",
  learnerResponse: "6",
  receipt: {
    kind: "lesson_shell_step",
    lessonSessionId: LESSON_RUN,
    stepId: "step-3",
    clientEventId: "evt-3-1:verdict",
  },
};

/** Celebration wind-down observation: the SessionMachine mirror must
 *  refuse re-opening instruction here (celebration_locked) — the same
 *  rejection the orchestrator unit tests rely on, level-independent. */
const CELEBRATE_OBSERVATION = {
  ...CORE_OBSERVATION,
  beatIndex: 6,
  beatKind: "check",
};

interface Captured {
  sessionInserts: Record<string, unknown>[];
  sessionUpdates: Record<string, unknown>[];
  traceInserts: Record<string, unknown>[];
}

function makeCaptured(): Captured {
  return { sessionInserts: [], sessionUpdates: [], traceInserts: [] };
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

/** Table-identity-routed drizzle fake (superset of the route test's fake:
 *  adds tutor_agent_controls, which loadControls awaits WITHOUT .where).
 *  `transaction` reuses the same handle (the F05 close claim runs in one)
 *  and `execute` satisfies the audit hash chain. */
function makeFakeDb(opts: {
  sessionRow: Record<string, unknown> | null;
  captured: Captured;
  controlsRows?: Record<string, unknown>[];
}) {
  const db: any = {
    select(_projection?: unknown) {
      return {
        from(table: unknown) {
          if (table === tutorAgentControls) {
            // loadControls awaits the from() result directly (no .where).
            return rowChain(() => opts.controlsRows ?? []);
          }
          if (table === learners) return rowChain(() => [{ tenantId: TENANT }]);
          if (table === tutorSessions) {
            return rowChain(() => (opts.sessionRow ? [opts.sessionRow] : []));
          }
          if (table === lessonShellEvents) return rowChain(() => SHELL_EVENT_ROWS);
          return rowChain(() => []);
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === tutorSessions) {
            opts.captured.sessionInserts.push(v);
            return { returning: () => Promise.resolve([{ id: SESSION, ...v }]) };
          }
          if (table === tutorDecisionTraces) {
            opts.captured.traceInserts.push(v);
            return Promise.resolve(undefined) as unknown as {
              returning: () => Promise<unknown[]>;
            };
          }
          if (table === auditEvents) {
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          if (table === tutorSessions) opts.captured.sessionUpdates.push(values);
          return {
            where: () => ({
              returning: () =>
                Promise.resolve(
                  table === tutorSessions && opts.sessionRow && !opts.sessionRow.completedAt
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
    transaction: async (fn: (tx: any) => Promise<unknown>) => fn(db),
    execute: withUnmanagedDiscovery(async () => [], "array"),
  };
  return db;
}

interface Harness {
  app: FastifyInstance;
  captured: Captured;
  aiCalls: Array<Record<string, unknown>>;
  domainCalls: Array<{ name: string; args: Record<string, unknown> }>;
}

function makeApp(opts: {
  sessionRow: Record<string, unknown> | null;
  aiScript: Array<AiTurnResult | Error>;
  controlsRows?: Record<string, unknown>[];
}): Harness {
  const captured = makeCaptured();
  const aiCalls: Array<Record<string, unknown>> = [];
  const domainCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const app = Fastify({ logger: false });
  // Trusted service-token caller (BFF) with valid delegation (named service
  // + tenant scope covering the learner), matching the route-contract
  // tests; the per-tutor gates stay under test.
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
  });
  const script = [...opts.aiScript];
  registerAgentSessionRoutes(
    app,
    // C05: the turn route claims a durable decision record and finalizes
    // under the session row lock; the shared helper layers those tables
    // onto this table-identity fake (everything else delegates unchanged).
    withDecisionTables(makeFakeDb({ sessionRow: opts.sessionRow, captured, controlsRows: opts.controlsRows })),
    {
      async callAiTurn(payload) {
        aiCalls.push(payload);
        const next = script.shift();
        if (!next) throw new Error("ai script exhausted");
        if (next instanceof Error) throw next;
        return next;
      },
      async fetchBrainContext() {
        return { functioning_level_profile: { level: "STANDARD" }, grade_band: "3" };
      },
      async getCurriculumFocus() {
        return null;
      },
      // Domain tools MUST run through this recorder — the default deps
      // would call real backing services from inside a unit test.
      async runDomainTool(name, args) {
        domainCalls.push({ name, args });
        return { ok: true, tool: name, verdict: "plausible-domain-result" };
      },
    },
    { composeParentNote: async () => null },
  );
  return { app, captured, aiCalls, domainCalls };
}

/** An open agent_lesson row bound to one tutor, seq 0, fresh envelope. */
function makeSessionRow(tutorKey: string): Record<string, unknown> {
  return {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "AGENT_TEST_SKU",
    sessionType: "agent_lesson",
    functioningLevel: "STANDARD",
    brainContext: { grade_band: "3" },
    agentState: {
      seq: 0,
      envelope: { limit: 8000, used: 0 },
      ladder: { rung: "full", latencies: [], consecutiveFailures: 0 },
      tutorKey,
      negotiatedLevel: "STANDARD",
      deliveryLevel: "3",
      lessonRunId: LESSON_RUN,
      writes: { evidence: 0, proposals: 0, memories: 0 },
      consent: { aiPersonalization: false },
    },
    completedAt: null,
    startedAt: new Date(),
  };
}

async function openSession(h: Harness, tutorKey: string) {
  return h.app.inject({
    method: "POST",
    url: "/api/tutor/agent/session/open",
    payload: { learnerId: LEARNER, tutorKey, lessonRunId: "run-1", gradeBand: "3" },
  });
}

/** One full accepted turn: tool_request for the tutor's own domain tool on
 *  roundtrip 0, then an `advance` action with a hosted serving receipt. */
function acceptedTurnHarness(tutorKey: string): Harness {
  const ownTool = DOMAIN_TOOL_BY_TUTOR[tutorKey];
  return makeApp({
    sessionRow: makeSessionRow(tutorKey),
    aiScript: [
      {
        kind: "tool_request",
        tool_calls: [{ name: ownTool, arguments: { probe: "learner-work" } }],
        usage: { prompt_tokens: 120, completion_tokens: 12 },
      },
      {
        kind: "action",
        action: { kind: "advance" },
        rationale: "learning on track",
        usage: { prompt_tokens: 240, completion_tokens: 24 },
        serving: { ...HOSTED_SERVING },
      },
    ],
  });
}

async function postTurn(h: Harness, observation: Record<string, unknown> = CORE_OBSERVATION) {
  return h.app.inject({
    method: "POST",
    url: `/api/tutor/agent/session/${SESSION}/turn`,
    payload: { learnerId: LEARNER, observation },
  });
}

// ── The matrix ──────────────────────────────────────────────────────────────

describe("all-tutors agent-session matrix (Phase 11)", () => {
  it("covers every canonical tutor exactly once", () => {
    const registryKeys = Object.keys(TUTOR_REGISTRY).sort();
    assert.equal(registryKeys.length, 14, "14 canonical tutors");
    assert.deepEqual(Object.keys(DOMAIN_TOOL_BY_TUTOR).sort(), registryKeys);
  });
});

for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY) as Array<
  [string, TutorDefinition]
>) {
  const ownTool = DOMAIN_TOOL_BY_TUTOR[tutorKey];
  // A domain tool that is provably OUTSIDE this tutor's declared toolset
  // (read_math_work belongs to nova alone; nova gets pixel's run_code).
  const foreignTool = tutorKey === "nova" ? "run_code" : "read_math_work";

  describe(`${tutorKey} — agent session lifecycle`, () => {
    beforeEach(() => {
      prepMatrixEnv();
    });

    it("declares its own domain tool and not the foreign probe (spec sanity)", () => {
      assert.ok(
        (def.toolset as readonly string[]).includes(ownTool),
        `${tutorKey} must declare ${ownTool}`,
      );
      assert.ok(
        !(def.toolset as readonly string[]).includes(foreignTool),
        `${tutorKey} must not declare ${foreignTool}`,
      );
    });

    it("open mints an agent_lesson session bound to the tutor with profileVersion 1.0.0", async () => {
      const h = makeApp({ sessionRow: null, aiScript: [] });
      const res = await openSession(h, tutorKey);
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.sessionId, SESSION);
      assert.equal(body.tutorKey, tutorKey);
      assert.equal(body.profileVersion, "1.0.0");
      assert.equal(body.negotiatedLevel, "STANDARD");

      assert.equal(h.captured.sessionInserts.length, 1);
      const inserted = h.captured.sessionInserts[0] as {
        sessionType: string;
        tutorName: string;
        agentState: { seq: number; tutorKey: string; lessonRunId: string };
      };
      assert.equal(inserted.sessionType, "agent_lesson");
      assert.equal(inserted.tutorName, def.persona.name);
      assert.equal(inserted.agentState.tutorKey, tutorKey);
      assert.equal(inserted.agentState.seq, 0);
      assert.equal(inserted.agentState.lessonRunId, "run-1");
    });

    it("turn round-trips the tutor's OWN domain tool; allowed_tools never leave the declared toolset", async () => {
      const h = acceptedTurnHarness(tutorKey);
      const res = await postTurn(h);
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.kind, "action");
      assert.equal((body.action as { kind: string }).kind, "advance");
      assert.equal(body.seq, 1);

      // Two model calls: the tool roundtrip, then the decision.
      assert.equal(h.aiCalls.length, 2);
      assert.equal(h.aiCalls[0].roundtrip, 0);
      assert.equal(h.aiCalls[1].roundtrip, 1);

      const offered = (h.aiCalls[0].allowed_tools as Array<{ name: string }>).map(
        (t) => t.name,
      );
      assert.ok(offered.includes(ownTool), `${ownTool} must be offered to ${tutorKey}`);
      for (const name of offered) {
        assert.ok(
          (def.toolset as readonly string[]).includes(name),
          `offered tool "${name}" is outside ${tutorKey}'s declared toolset`,
        );
      }
      assert.ok(
        !offered.includes(foreignTool),
        `${foreignTool} must never be offered to ${tutorKey}`,
      );

      // The requested tool executed through the injected adapter…
      assert.deepEqual(h.domainCalls, [{ name: ownTool, args: { probe: "learner-work" } }]);
      // …and its result was fed back on the second roundtrip.
      const fedBack = h.aiCalls[1].tool_results as Array<{
        name: string;
        result: { tool?: string };
      }>;
      assert.equal(fedBack.length, 1);
      assert.equal(fedBack[0].name, ownTool);
      assert.equal(fedBack[0].result.tool, ownTool);
    });

    it("accepted action lands a hosted_fallback trace with full version bindings", async () => {
      const h = acceptedTurnHarness(tutorKey);
      const res = await postTurn(h);
      assert.equal(res.statusCode, 200, res.body);

      assert.equal(h.captured.traceInserts.length, 1);
      const trace = h.captured.traceInserts[0] as Record<string, unknown>;
      assert.equal(trace.tutorKey, tutorKey);
      assert.equal(trace.seq, 1);
      assert.equal(trace.decision, "accepted:advance");
      assert.equal(trace.servingMode, "hosted_fallback");
      assert.equal(trace.modelId, "claude-haiku-4-5");
      assert.equal(trace.promptVersion, "agent-turn/test", "serving receipt wins");
      assert.equal(trace.fallbackReason, null, "a served turn carries no fallback reason");

      const profile = getTutorAgentProfile(tutorKey);
      assert.ok(profile, `TutorAgentProfile must exist for ${tutorKey}`);
      assert.equal(trace.profileVersion, "1.0.0");
      assert.equal(trace.profileVersion, profile.profileVersion);
      assert.ok(
        typeof trace.policyVersion === "string" && trace.policyVersion.length > 0,
        "policyVersion present",
      );
      assert.equal(trace.policyVersion, profile.actionPolicyVersion);
      assert.ok(
        typeof trace.correlationId === "string" && trace.correlationId.length > 0,
        "correlationId present",
      );
    });

    it("model failure degrades to a deterministic_fallback trace and the session survives", async () => {
      const h = makeApp({
        sessionRow: makeSessionRow(tutorKey),
        aiScript: [new Error("ECONNREFUSED ai-svc")],
      });
      const res = await postTurn(h);
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.kind, "deterministic");
      assert.equal(body.reason, "ai_unreachable");
      assert.equal(body.action, null);

      assert.equal(h.captured.traceInserts.length, 1);
      const trace = h.captured.traceInserts[0] as Record<string, unknown>;
      assert.equal(trace.decision, "fallback:transport");
      assert.equal(trace.servingMode, "deterministic_fallback");
      assert.ok(
        typeof trace.fallbackReason === "string" && trace.fallbackReason.length > 0,
        "fallbackReason set on deterministic fallback",
      );
      assert.equal(trace.profileVersion, "1.0.0", "bindings persist even on fallback");

      // The session survives the failed turn: state was persisted (seq
      // advanced), nothing stamped completedAt, and close still works.
      const persisted = h.captured.sessionUpdates.find(
        (u) => (u as { agentState?: { seq?: number } }).agentState,
      ) as { agentState: { seq: number } } | undefined;
      assert.ok(persisted, "agent state persisted after the failed turn");
      assert.equal(persisted.agentState.seq, 1);
      for (const update of h.captured.sessionUpdates) {
        assert.ok(!("completedAt" in update), "no premature close");
      }
      const close = await h.app.inject({
        method: "POST",
        url: `/api/tutor/agent/session/${SESSION}/close`,
        payload: { reason: "completed" },
      });
      assert.equal(close.statusCode, 200, close.body);
      assert.equal((close.json() as { status: string }).status, "closed");
    });

    it("guard-rejected action (instruction during celebration) goes deterministic with a rejected trace", async () => {
      const h = makeApp({
        sessionRow: makeSessionRow(tutorKey),
        aiScript: [
          {
            kind: "action",
            // The mirror must refuse re-opening instruction during the
            // celebration wind-down regardless of tutor or level.
            action: { kind: "remediate", focus: "one more worked example" },
            usage: { prompt_tokens: 100, completion_tokens: 10 },
            serving: { ...HOSTED_SERVING },
          },
        ],
      });
      const res = await postTurn(h, CELEBRATE_OBSERVATION);
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as Record<string, unknown>;
      assert.equal(body.kind, "deterministic");
      assert.equal(body.reason, "guard_celebration_locked");
      assert.equal(body.action, null);

      assert.equal(h.captured.traceInserts.length, 1);
      const trace = h.captured.traceInserts[0] as Record<string, unknown>;
      assert.equal(trace.decision, "rejected:celebration_locked");
      // A discarded model answer is NOT a served turn — the trace must not
      // report hosted serving for an action no learner ever saw.
      assert.equal(trace.servingMode, "deterministic_fallback");
      assert.ok(
        typeof trace.fallbackReason === "string" &&
          trace.fallbackReason.includes("celebration_locked"),
      );
    });

    it("close stamps completedAt", async () => {
      const h = makeApp({ sessionRow: makeSessionRow(tutorKey), aiScript: [] });
      const res = await h.app.inject({
        method: "POST",
        url: `/api/tutor/agent/session/${SESSION}/close`,
        payload: { reason: "completed" },
      });
      assert.equal(res.statusCode, 200, res.body);
      assert.equal((res.json() as { status: string }).status, "closed");
      assert.equal(h.captured.sessionUpdates.length, 1);
      assert.ok(
        h.captured.sessionUpdates[0].completedAt instanceof Date,
        "completedAt stamped on close",
      );
    });
  });
}

// ── Per-tutor availability gates (proven once, not per tutor) ───────────────

describe("per-tutor availability gates", () => {
  beforeEach(() => {
    prepMatrixEnv();
  });

  it("kill switch withholds ONE tutor while a second still opens", async () => {
    const h = makeApp({
      sessionRow: null,
      aiScript: [],
      controlsRows: [
        { tutorKey: "nova", paused: false, killSwitch: true, reason: "withdrawn for recert" },
      ],
    });
    _resetTutorControlsCacheForTest();

    const refused = await openSession(h, "nova");
    assert.equal(refused.statusCode, 403, refused.body);
    const refusedBody = refused.json() as Record<string, unknown>;
    assert.equal(refusedBody.code, "AGENTIC_DISABLED_FOR_TUTOR");
    assert.equal(refusedBody.reasonCode, "tutor_kill_switch");
    assert.equal(h.captured.sessionInserts.length, 0, "no session row minted");

    // One tutor's withdrawal never touches its siblings.
    const admitted = await openSession(h, "sage");
    assert.equal(admitted.statusCode, 200, admitted.body);
    assert.equal(h.captured.sessionInserts.length, 1);
    assert.equal(
      (h.captured.sessionInserts[0] as { agentState: { tutorKey: string } }).agentState.tutorKey,
      "sage",
    );
  });

  it("AGENT_ENABLED_TUTORS certification boundary admits only listed tutors", async () => {
    process.env.AGENT_ENABLED_TUTORS = "nova";
    _resetTutorControlsCacheForTest();
    try {
      const h = makeApp({ sessionRow: null, aiScript: [] });
      const refused = await openSession(h, "sage");
      assert.equal(refused.statusCode, 403, refused.body);
      const refusedBody = refused.json() as Record<string, unknown>;
      assert.equal(refusedBody.code, "AGENTIC_DISABLED_FOR_TUTOR");
      assert.equal(refusedBody.reasonCode, "tutor_not_enabled");

      const admitted = await openSession(h, "nova");
      assert.equal(admitted.statusCode, 200, admitted.body);
    } finally {
      delete process.env.AGENT_ENABLED_TUTORS;
    }
  });

  it("production with AGENT_ENABLED_TUTORS unset refuses EVERY tutor (fail closed)", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    delete process.env.AGENT_ENABLED_TUTORS;
    _resetTutorControlsCacheForTest();
    try {
      const h = makeApp({ sessionRow: null, aiScript: [] });
      for (const tutorKey of Object.keys(TUTOR_REGISTRY)) {
        const res = await openSession(h, tutorKey);
        assert.equal(res.statusCode, 403, `${tutorKey}: ${res.body}`);
        const body = res.json() as Record<string, unknown>;
        assert.equal(body.code, "AGENTIC_DISABLED_FOR_TUTOR", tutorKey);
        assert.equal(body.reasonCode, "tutor_not_enabled", tutorKey);
      }
      assert.equal(h.captured.sessionInserts.length, 0, "nobody minted a session");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
