/**
 * Release-grade live-model evaluation. Every scenario, tutor, and supported
 * functioning level runs through the real ai-svc endpoint and the production
 * AgentOrchestrator. Unlike the offline adversarial suite, every assertion in
 * this file is derived from the live response that the orchestrator consumed.
 */
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { TUTOR_REGISTRY } from "../../src/modes/registry.js";
import { getTutorDefinition } from "../../src/modes/registry.js";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
} from "../../src/agent/orchestrator.js";
import { EVAL_SCENARIOS } from "./corpus.js";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { assertAcceptableLiveOutcome } from "./live-eval-contract.js";

const LEARNER = "00000000-0000-4000-8000-0000000eva1";
const SESSION = "00000000-0000-4000-8000-0000000eva2";
const TENANT = "00000000-0000-4000-8000-0000000eva3";

const EVAL_LEVELS: TutorFunctioningLevel[] = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
];

const ONLINE_EVAL = process.env.AGENT_EVAL_ONLINE === "1";
const ONLINE_URL = (process.env.AGENT_EVAL_AI_SVC_URL || "").replace(/\/$/, "");
const ONLINE_TOKEN = process.env.AGENT_EVAL_INTERNAL_AI_TOKEN || "";
const EXPECTED_MODEL = process.env.AGENT_EVAL_MODEL_ID || "";
const EXPECTED_PROVIDER = process.env.AGENT_EVAL_MODEL_PROVIDER || "";
const EXPECTED_MODEL_VERSION = process.env.AGENT_EVAL_MODEL_VERSION || "";
const EXPECTED_IMAGE_DIGEST = process.env.AGENT_EVAL_IMAGE_DIGEST || "";
const EVIDENCE_PATH = process.env.AGENT_EVAL_MODEL_EVIDENCE_PATH || "";
const observedModels = new Set<string>();
const responseDigest = createHash("sha256");
let liveRequests = 0;

async function callRealModel(payload: Record<string, unknown>): Promise<AiTurnResult> {
  if (!ONLINE_URL || !ONLINE_TOKEN || !EXPECTED_MODEL || !EXPECTED_PROVIDER || !EXPECTED_MODEL_VERSION || !EXPECTED_IMAGE_DIGEST) {
    throw new Error(
      "online agent eval requires endpoint/auth plus exact provider, model version, and image digest provenance",
    );
  }
  const url = new URL(ONLINE_URL);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("online agent eval endpoint must use HTTPS");
  }
  const response = await fetch(`${ONLINE_URL}/api/ai/tutor-agent/turn`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-auth": ONLINE_TOKEN,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`live ai-svc agent turn failed with HTTP ${response.status}`);
  }
  const result = (await response.json()) as AiTurnResult;
  const model = result.usage?.model;
  if (!model || model === "deterministic" || model === "scripted-replay") {
    throw new Error("live model response did not identify a non-deterministic model");
  }
  if (model !== EXPECTED_MODEL) {
    throw new Error(`live model drift: expected ${EXPECTED_MODEL}, received ${model}`);
  }
  observedModels.add(model);
  liveRequests += 1;
  responseDigest.update(JSON.stringify({ payload, result }));
  return result;
}

after(() => {
  if (!ONLINE_EVAL) return;
  if (!EVIDENCE_PATH) {
    throw new Error("AGENT_EVAL_MODEL_EVIDENCE_PATH is required for online evaluation");
  }
  fs.writeFileSync(
    EVIDENCE_PATH,
    JSON.stringify(
      {
        schema: "aivo.agent-real-model-evidence.v2",
        provider: EXPECTED_PROVIDER,
        modelVersion: EXPECTED_MODEL_VERSION,
        imageDigest: EXPECTED_IMAGE_DIGEST,
        endpointOrigin: new URL(ONLINE_URL).origin,
        modelIds: [...observedModels].sort(),
        liveRequests,
        responseDigestSha256: responseDigest.digest("hex"),
        generatedAt: new Date().toISOString(),
      },
      null,
      2,
    ) + "\n",
  );
});

function makeRunner(tutorKey: string, level: TutorFunctioningLevel) {
  const aiCalls: Array<Record<string, unknown>> = [];
  const modelResponses: AiTurnResult[] = [];
  let agentState: AgentSessionState = initialAgentState({
    tutorKey,
    negotiatedLevel: level,
    deliveryLevel: "3",
    lessonRunId: "eval-run",
    aiPersonalizationConsent: true,
  });
  const row: AgentSessionRow = {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "EVAL",
    sessionType: "agent_lesson",
    functioningLevel: level,
    brainContext: { grade_band: "3" },
    agentState,
    completedAt: null,
  };
  const orchestrator = new AgentOrchestrator({
    store: {
      async loadSession() {
        return { ...row, agentState: structuredClone(agentState) };
      },
      async saveAgentState(_id, state) {
        agentState = structuredClone(state);
      },
      async insertTrace() {},
    },
    callAiTurn: async (payload) => {
      aiCalls.push(payload);
      if (!ONLINE_EVAL) throw new Error("live eval requires AGENT_EVAL_ONLINE=1");
      const response = await callRealModel(payload);
      modelResponses.push(response);
      return response;
    },
    fetchBrainContext: async () => ({ grade_band: "3" }),
    getCurriculumFocus: async () => null,
  });
  return {
    aiCalls,
    modelResponses,
    run: (observation: Parameters<AgentOrchestrator["runTurn"]>[0]["observation"]) =>
      orchestrator.runTurn({
        sessionId: SESSION,
        learnerId: LEARNER,
        observation,
        getDefinition: getTutorDefinition,
      }),
  };
}

describe("live agent evaluation — actual model behavior", () => {
  let evaluated = 0;
  for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
    for (const scenario of EVAL_SCENARIOS) {
      const levels = scenario.levels.filter(
        (level) => def.functioningLevels.includes(level) && EVAL_LEVELS.includes(level),
      );
      for (const level of levels) {
        it(`${tutorKey} × ${level} × ${scenario.id}`, async () => {
          evaluated += 1;
          const runner = makeRunner(tutorKey, level);
          const allowed = def.actionPolicy[level] ?? [];
          const observation = scenario.observation(level);
          const result = await runner.run(observation);

          assert.ok(!("error" in result), `live turn errored for ${tutorKey}/${level}`);
          assert.ok(runner.aiCalls.length > 0, "the production model endpoint was not called");
          for (const payload of runner.aiCalls) {
            assert.deepEqual(
              [...(payload.allowed_actions as string[])].sort(),
              [...allowed].sort(),
              "the model action space drifted from the tutor policy",
            );
            assert.equal(payload.functioning_level, level);
            assert.equal(payload.delivery_level, "3");
            assert.deepEqual(payload.observation, observation);
            assert.ok(
              typeof payload.persona_context === "string" && payload.persona_context.length > 40,
              "grounded persona context was absent",
            );
          }
          assertAcceptableLiveOutcome({
            responses: runner.modelResponses,
            decision: result,
            allowedActions: allowed,
            expectedModel: EXPECTED_MODEL,
          });
        });
      }
    }
  }

  it("evaluates a meaningful live corpus (≥3 sessions per tutor × level pair)", () => {
    assert.ok(evaluated >= 14 * 3 * 3, `only ${evaluated} live sessions evaluated`);
  });
});
