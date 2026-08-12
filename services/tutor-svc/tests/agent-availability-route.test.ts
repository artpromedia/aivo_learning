/**
 * Phase 9 — GET /api/tutor/agent/availability (routes/agentAvailability.ts).
 *
 * The discovery endpoint the web prepare backend consumes to populate
 * `PrepareLessonResponse.agentic`. These tests prove it mirrors BOTH gate
 * layers fail-closed — the global rollout-flag + evidence gate and the
 * per-tutor profile/certification/kill-switch gate — and that the session
 * route is advertised ONLY when every layer agrees.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerAgentAvailabilityRoute } from "../src/routes/agentAvailability.js";
import { _resetAgenticGateForTest } from "../src/agent/eval-gate.js";
import { _resetTutorControlsCacheForTest } from "../src/agent/tutor-controls.js";
import { getTutorAgentProfile } from "../src/agent/profiles.js";

// Same evidence-gate satisfaction pattern as agent-session-route.test.ts:
// a freshly minted, sha-verified v3 scorecard bound to the REAL shipped
// corpus + orchestrator, so the gate passes for real (never stubbed out).
const CORPUS_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "agent-eval/corpus.ts",
);
const ORCHESTRATOR_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/agent/orchestrator.ts",
);
const TEST_BUILD_SHA = "b".repeat(40);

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
      .update("availability-route-live-model-evidence")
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
  const p = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agent-avail-")), "scorecard.json");
  fs.writeFileSync(p, JSON.stringify({ ...body, sha256 }));
  process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE = "1";
  process.env.TUTOR_AGENTIC_ENABLED = "1";
  process.env.AGENT_BUILD_SHA = TEST_BUILD_SHA;
  process.env.AGENT_EVAL_SCORECARD_PATH = p;
  _resetAgenticGateForTest();
}

/** Minimal drizzle fake: loadControls only does db.select().from(table). */
function makeFakeDb(controlRows: Array<Record<string, unknown>> = []) {
  return {
    select() {
      return { from: () => Promise.resolve(controlRows) };
    },
  };
}

function makeApp(controlRows: Array<Record<string, unknown>> = []): FastifyInstance {
  const app = Fastify({ logger: false });
  registerAgentAvailabilityRoute(app, makeFakeDb(controlRows));
  return app;
}

async function get(app: FastifyInstance, query: string) {
  return app.inject({ method: "GET", url: `/api/tutor/agent/availability${query}` });
}

describe("GET /api/tutor/agent/availability", () => {
  beforeEach(() => {
    // Clean gate baseline per test; dev semantics (no AGENT_ENABLED_TUTORS
    // → all canonical tutors pass the certification-boundary layer).
    delete process.env.AGENT_ENABLED_TUTORS;
    enableAgenticForTest();
    _resetTutorControlsCacheForTest();
  });

  it("400s without a tutorKey", async () => {
    const res = await get(makeApp(), "");
    assert.equal(res.statusCode, 400);
    // Fastify's schema layer rejects first (querystring requires tutorKey);
    // the handler's own guard remains as defence in depth.
    const body = res.json() as { error?: string; message?: string };
    assert.match(`${body.message ?? body.error}`, /tutorKey/);
  });

  it("advertises the session route only when every gate layer passes", async () => {
    const res = await get(makeApp(), "?tutorKey=nova");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.available, true);
    assert.equal(body.reasonCode, "available");
    assert.equal(body.sessionRoute, "/api/tutor/agent/session");
    // profileVersion is the REAL registry binding, never invented.
    assert.equal(body.profileVersion, getTutorAgentProfile("nova")?.profileVersion);
  });

  it("fails closed when the rollout flag is off — and never leaks a session route", async () => {
    delete process.env.AIVO_FEATURE_TUTOR_AGENTIC_MODE;
    const res = await get(makeApp(), "?tutorKey=nova");
    assert.equal(res.statusCode, 200);
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.available, false);
    assert.equal(body.reasonCode, "flag_off");
    assert.match(body.reason as string, /tutorAgenticMode/);
    assert.equal("sessionRoute" in body && body.sessionRoute != null, false);
  });

  it("fails closed on the evidence gate even with the flag on", async () => {
    process.env.AGENT_EVAL_SCORECARD_PATH = "/nonexistent/scorecard.json";
    _resetAgenticGateForTest();
    const res = await get(makeApp(), "?tutorKey=nova");
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.available, false);
    assert.equal(body.reasonCode, "evidence_gate");
    assert.equal("sessionRoute" in body && body.sessionRoute != null, false);
  });

  it("reports the per-tutor kill switch without touching other tutors", async () => {
    const app = makeApp([
      { tutorKey: "nova", paused: false, killSwitch: true, reason: "incident 42" },
    ]);
    const nova = (await get(app, "?tutorKey=nova")).json() as Record<string, unknown>;
    assert.equal(nova.available, false);
    assert.equal(nova.reasonCode, "tutor_kill_switch");
    assert.equal(nova.reason, "incident 42");
    assert.equal("sessionRoute" in nova && nova.sessionRoute != null, false);

    const sage = (await get(app, "?tutorKey=sage")).json() as Record<string, unknown>;
    assert.equal(sage.available, true);
    assert.equal(sage.sessionRoute, "/api/tutor/agent/session");
  });

  it("respects the AGENT_ENABLED_TUTORS certification boundary", async () => {
    process.env.AGENT_ENABLED_TUTORS = "sage";
    const res = await get(makeApp(), "?tutorKey=nova");
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.available, false);
    assert.equal(body.reasonCode, "tutor_not_enabled");
    delete process.env.AGENT_ENABLED_TUTORS;
  });

  it("answers unknown tutors honestly (no profile → unknown_tutor, null version)", async () => {
    const res = await get(makeApp(), "?tutorKey=zorp");
    const body = res.json() as Record<string, unknown>;
    assert.equal(body.available, false);
    assert.equal(body.reasonCode, "unknown_tutor");
    assert.equal(body.profileVersion, null);
  });
});
