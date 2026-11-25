/**
 * tutorAgenticMode rollout-flag wiring — the manifest flag
 * (AIVO_FEATURE_TUTOR_AGENTIC_MODE, packages/feature-flags) is the OPERATOR
 * ROLLOUT LAYER on top of the load-bearing evidence gate (agent/eval-gate.ts).
 *
 * Matrix proven here, against the real Fastify handlers:
 *
 *   flag OFF + gate PASS → plan response has NO agentic block; agent session
 *                          open refused with the distinct flag-off reason.
 *   flag ON  + gate FAIL → still dark, refused with the GATE's reason —
 *                          the flag can never bypass the evidence gate.
 *   flag ON  + gate PASS → plan advertises { agentic: { available, sessionRoute } }
 *                          and the agent session opens.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { learners, tutorSessions, auditEvents } from "@aivo/db";
import type { ContentPack } from "@aivo/content-pack";
import { registerTutorSessionRoutes } from "../src/routes/tutorSession.js";
import { registerAgentSessionRoutes } from "../src/routes/agentSession.js";
import { _resetAgenticGateForTest } from "../src/agent/eval-gate.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withUnmanagedDiscovery } from "./helpers/discovery-release.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = path.resolve(HERE, "agent-eval/corpus.ts");
const ORCHESTRATOR_PATH = path.resolve(HERE, "../src/agent/orchestrator.ts");
const TEST_BUILD_SHA = "b".repeat(40);

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "33333333-3333-4333-8333-333333333333";
const SESSION = "22222222-2222-4222-8222-222222222222";

/** Satisfy the EVIDENCE GATE only (mint a valid v3 live-model scorecard and
 *  set TUTOR_AGENTIC_ENABLED) — deliberately does NOT touch the manifest
 *  rollout flag, which each test controls independently. */
function satisfyEvidenceGate(): void {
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
      .update("flag-rollout-live-model-evidence")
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
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agent-flag-gate-")), "scorecard.json");
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256 }));
  process.env.TUTOR_AGENTIC_ENABLED = "1";
  process.env.AGENT_BUILD_SHA = TEST_BUILD_SHA;
  process.env.AGENT_EVAL_SCORECARD_PATH = p;
  _resetAgenticGateForTest();
}

/** Break the evidence gate (env flag set, scorecard missing). */
function breakEvidenceGate(): void {
  process.env.TUTOR_AGENTIC_ENABLED = "1";
  process.env.AGENT_BUILD_SHA = TEST_BUILD_SHA;
  process.env.AGENT_EVAL_SCORECARD_PATH = "/nonexistent/scorecard.json";
  _resetAgenticGateForTest();
}

function setRolloutFlag(on: boolean): void {
  if (on) process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "1";
  else delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
}

// ── deterministic plan route app (capability discovery surface) ────────────

function makePack(skillId: string): ContentPack {
  return {
    id: "test-pack",
    title: "Test Pack",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO" },
    license: "Proprietary",
    publishedAt: "2026-01-01T00:00:00Z",
    assets: [],
    activities: [
      {
        id: "a1",
        title: "Tap one",
        skillId,
        type: "tap",
        prompt: "Tap once.",
        difficulty: "intro",
        choices: [{ id: "ok", label: "OK", correct: true }],
      },
    ],
  };
}

// The plan route verifies family consent server-side in the caller's tenant
// scope; this non-production suite grants it through the dev allow-list.
const PLAN_TENANT = "t-agentic-plan";

function makePlanApp(): FastifyInstance {
  const app = Fastify({ logger: false });
  // Service-token caller: scope + entitlement gates are enforced upstream,
  // keeping the flag/gate capability decision the assertion under test.
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: PLAN_TENANT, serviceName: "web-bff" };
  });
  registerTutorSessionRoutes(app, {} as any);
  return app;
}

async function injectPlan(app: FastifyInstance) {
  const priorDevConsents = process.env.TUTOR_DEV_CONSENTS;
  process.env.TUTOR_DEV_CONSENTS = `${PLAN_TENANT}:l1:c1`;
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutors/nova/plan",
      payload: {
        learnerId: "l1",
        consentRecordId: "c1",
        contentPack: makePack("ccss.math.k.cc.a.1"),
      },
    });
    assert.equal(res.statusCode, 200, "deterministic plan must always serve");
    return res.json() as Record<string, unknown>;
  } finally {
    if (priorDevConsents === undefined) delete process.env.TUTOR_DEV_CONSENTS;
    else process.env.TUTOR_DEV_CONSENTS = priorDevConsents;
  }
}

// ── agent session open app ──────────────────────────────────────────────────

function makeAgentDb() {
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              const rows = table === learners ? [{ tenantId: TENANT }] : [];
              // The governed-profile lookup chains orderBy/limit: no revision
              // and no consent row on file → `none_on_file` (the gate under
              // test is the flag/evidence decision, not the profile).
              const result = Promise.resolve(rows) as Promise<unknown[]> & { orderBy: () => unknown; limit: () => unknown };
              result.orderBy = () => ({ limit: () => Promise.resolve(rows) });
              result.limit = () => Promise.resolve(rows);
              return result;
            },
          };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: Record<string, unknown>) {
          if (table === tutorSessions) {
            return { returning: () => Promise.resolve([{ id: SESSION, ...v }]) };
          }
          if (table === auditEvents) {
            return { returning: () => Promise.resolve([{ id: "audit-1", ...v }]) };
          }
          return { returning: () => Promise.resolve([v]) };
        },
      };
    },
    update() {
      return { set: () => ({ where: () => Promise.resolve(undefined) }) };
    },
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => ({ rows: [] })),
  };
}

function makeAgentApp(): FastifyInstance {
  const app = Fastify({ logger: false });
  // Service caller with valid delegation: named service + tenant scope
  // covering the learner (lib/scope.ts checkServiceDelegation).
  app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: TENANT, serviceName: "web-bff" };
  });
  registerAgentSessionRoutes(app, makeAgentDb(), {
    async fetchBrainContext() {
      return { functioning_level_profile: { level: "STANDARD" }, grade_band: "3" };
    },
    async getCurriculumFocus() {
      return null;
    },
  });
  return app;
}

async function injectOpen(app: FastifyInstance) {
  return app.inject({
    method: "POST",
    url: "/api/tutor/agent/session/open",
    payload: { learnerId: LEARNER, tutorKey: "nova", lessonRunId: "run-1", gradeBand: "3" },
  });
}

// ── the matrix ──────────────────────────────────────────────────────────────

describe("tutorAgenticMode rollout flag × evidence gate", () => {
  beforeEach(() => {
    // Every test starts from a clean, explicit state.
    setRolloutFlag(false);
    breakEvidenceGate();
  });

  it("flag OFF + gate PASS → plan carries no agentic block", async () => {
    satisfyEvidenceGate();
    setRolloutFlag(false);
    const plan = await injectPlan(makePlanApp());
    assert.equal(plan.agentic, undefined, "agentic capability must be absent when the flag is off");
  });

  it("flag OFF + gate PASS → agent session open is refused with the flag-off reason", async () => {
    satisfyEvidenceGate();
    setRolloutFlag(false);
    const res = await injectOpen(makeAgentApp());
    assert.equal(res.statusCode, 403);
    const body = res.json() as { error: string; code: string };
    assert.equal(body.code, "AGENTIC_DISABLED");
    assert.match(body.error, /tutorAgenticMode flag off/);
    assert.match(body.error, /AIVO_FEATURE_TUTOR_AGENTIC_MODE/);
  });

  it("flag ON + gate FAIL → plan carries no agentic block", async () => {
    breakEvidenceGate();
    setRolloutFlag(true);
    const plan = await injectPlan(makePlanApp());
    assert.equal(plan.agentic, undefined, "agentic capability must be absent when the gate fails");
  });

  it("flag ON + gate FAIL → open is refused with the GATE's reason (flag cannot bypass)", async () => {
    breakEvidenceGate();
    setRolloutFlag(true);
    const res = await injectOpen(makeAgentApp());
    assert.equal(res.statusCode, 403);
    const body = res.json() as { error: string; code: string };
    assert.equal(body.code, "AGENTIC_DISABLED");
    assert.match(body.error, /scorecard/, "refusal must carry the evidence-gate reason");
    assert.doesNotMatch(
      body.error,
      /tutorAgenticMode flag off/,
      "flag-off reason must not mask the gate reason when the flag is on",
    );
  });

  it("flag ON alone (TUTOR_AGENTIC_ENABLED unset) can never enable agentic mode", async () => {
    delete process.env.TUTOR_AGENTIC_ENABLED;
    _resetAgenticGateForTest();
    setRolloutFlag(true);
    const res = await injectOpen(makeAgentApp());
    assert.equal(res.statusCode, 403);
    const body = res.json() as { error: string; code: string };
    assert.equal(body.code, "AGENTIC_DISABLED");
    assert.match(body.error, /TUTOR_AGENTIC_ENABLED/);
    const plan = await injectPlan(makePlanApp());
    assert.equal(plan.agentic, undefined);
  });

  it("flag ON + gate PASS → plan advertises the agentic capability with the session route", async () => {
    satisfyEvidenceGate();
    setRolloutFlag(true);
    const plan = await injectPlan(makePlanApp());
    assert.deepEqual(plan.agentic, {
      available: true,
      sessionRoute: "/api/tutor/agent/session",
    });
    // The deterministic plan itself is unchanged by the capability block.
    assert.equal(plan.tutorDefinitionId, "math-coach@1.0.0");
    assert.ok(Array.isArray(plan.activities) && (plan.activities as unknown[]).length > 0);
  });

  it("flag ON + gate PASS → agent session opens", async () => {
    satisfyEvidenceGate();
    setRolloutFlag(true);
    const res = await injectOpen(makeAgentApp());
    assert.equal(res.statusCode, 200);
    const body = res.json() as { sessionId: string; tutorKey: string };
    assert.equal(body.sessionId, SESSION);
    assert.equal(body.tutorKey, "nova");
  });

  it("turning the flag OFF withdraws an available surface without touching gate env", async () => {
    satisfyEvidenceGate();
    setRolloutFlag(true);
    const before = await injectPlan(makePlanApp());
    assert.ok(before.agentic, "precondition: surface available");
    setRolloutFlag(false); // operator kill: flag only, gate env untouched
    const after = await injectPlan(makePlanApp());
    assert.equal(after.agentic, undefined);
    const open = await injectOpen(makeAgentApp());
    assert.equal(open.statusCode, 403);
    assert.match((open.json() as { error: string }).error, /tutorAgenticMode flag off/);
  });
});
