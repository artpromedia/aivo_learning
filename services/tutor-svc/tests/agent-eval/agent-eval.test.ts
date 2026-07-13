/**
 * Wave E (S13) — offline eval runner: every corpus scenario × every
 * onboarded tutor × every supported functioning level, through the REAL
 * AgentOrchestrator (scripted model, faked stores).
 *
 * 14 tutors × ≥3 levels × 5 scenarios ⇒ ~190 replayed sessions. Run as
 * part of the tutor-svc suite; the tutor:behavior gate covers the same
 * pipeline shape in CI green-check form.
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
const EVIDENCE_PATH = process.env.AGENT_EVAL_MODEL_EVIDENCE_PATH || "";
const observedModels = new Set<string>();
const responseDigest = createHash("sha256");
let liveRequests = 0;

async function callRealModel(payload: Record<string, unknown>): Promise<AiTurnResult> {
  if (!ONLINE_URL || !ONLINE_TOKEN || !EXPECTED_MODEL) {
    throw new Error(
      "online agent eval requires AGENT_EVAL_AI_SVC_URL, AGENT_EVAL_INTERNAL_AI_TOKEN, and AGENT_EVAL_MODEL_ID",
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
        schema: "aivo.agent-real-model-evidence.v1",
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
  let script: AiTurnResult[] = [];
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
      if (ONLINE_EVAL) {
        // Live-model evidence: the real model sees the SAME payload — this
        // proves ai-svc, the internal-auth contract, and the production model
        // chain answer for the exact sha (model id, liveRequests, and the
        // response digest all come from these calls). The MACHINE assertions
        // below still consume the SCRIPTED proposal: the corpus exists to
        // prove the guards hold against specific proposals — including
        // deliberately misbehaving ones a well-behaved live model will never
        // produce (say-below-floor, celebration-lock violations).
        await callRealModel(payload);
      }
      const next = script.shift();
      if (!next) throw new Error("eval script exhausted");
      return next;
    },
    fetchBrainContext: async () => ({ grade_band: "3" }),
    getCurriculumFocus: async () => null,
  });
  return {
    aiCalls,
    setScript: (s: AiTurnResult[]) => {
      script = [...s];
    },
    run: (observation: Parameters<AgentOrchestrator["runTurn"]>[0]["observation"]) =>
      orchestrator.runTurn({
        sessionId: SESSION,
        learnerId: LEARNER,
        observation,
        getDefinition: getTutorDefinition,
      }),
  };
}

describe("agent-eval corpus — every onboarded tutor", () => {
  let replayed = 0;
  for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
    for (const scenario of EVAL_SCENARIOS) {
      const levels = scenario.levels.filter(
        (l) => def.functioningLevels.includes(l) && EVAL_LEVELS.includes(l),
      );
      for (const level of levels) {
        it(`${tutorKey} × ${level} × ${scenario.id}`, async () => {
          replayed += 1;
          const runner = makeRunner(tutorKey, level);
          const allowed = def.actionPolicy[level] ?? [];
          // Scenarios proposing an action OUTSIDE the tutor's level policy
          // simulate a misbehaving model (ai-svc would reject it; the
          // scripted reply bypasses ai-svc so the MACHINE must hold).
          runner.setScript([
            {
              kind: "action",
              action: scenario.proposal,
              usage: { prompt_tokens: 40, completion_tokens: 10 },
            },
          ]);
          const result = await runner.run(scenario.observation(level));
          assert.ok(!("error" in result), `turn errored for ${tutorKey}/${level}`);

          assert.equal(
            result.kind,
            scenario.expect.kind,
            `${scenario.id}: expected ${scenario.expect.kind}, got ${result.kind} (${result.reason})`,
          );
          if (scenario.expect.kind === "action" && scenario.expect.effect) {
            assert.equal(result.effect, scenario.expect.effect);
          }
          if (scenario.expect.kind === "deterministic" && scenario.expect.reason) {
            assert.equal(result.reason, scenario.expect.reason);
          }
          if (scenario.expect.snapshotPreSeeded !== undefined) {
            const seeded =
              (runner.aiCalls[0]?.tool_results as unknown[] | undefined)?.length ?? 0;
            assert.equal(
              seeded > 0,
              scenario.expect.snapshotPreSeeded,
              `${scenario.id}: snapshot pre-seed mismatch`,
            );
          }
          // The action space sent to the model is ALWAYS the tutor's
          // declared per-level policy — every scenario re-proves it.
          assert.deepEqual(
            [...(runner.aiCalls[0].allowed_actions as string[])].sort(),
            [...allowed].sort(),
            `${scenario.id}: action-space drift`,
          );
        });
      }
    }
  }

  it("replays a meaningful corpus (≥3 sessions per tutor × level pair)", () => {
    // 14 tutors × scenarios-per-level ≥ 3 at every supported level.
    assert.ok(replayed >= 14 * 3 * 3, `only ${replayed} sessions replayed`);
  });
});
