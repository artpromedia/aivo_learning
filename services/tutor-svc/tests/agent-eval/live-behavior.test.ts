/**
 * LIVE BEHAVIORAL SUITE — real model, real orchestrator, live-derived
 * verdicts ONLY.
 *
 * Gated by AGENT_EVAL_ONLINE=1 (+ AGENT_EVAL_AI_SVC_URL /
 * AGENT_EVAL_INTERNAL_AI_TOKEN / AGENT_EVAL_MODEL_ID). For every
 * onboarded tutor × supported functioning level × live scenario stimulus
 * (the LEGITIMATE session contexts from the corpus — no scripted
 * proposals exist here), the suite:
 *
 *   1. sends the real turn payload to the real ai-svc model endpoint,
 *   2. feeds the ACTUAL live response through the REAL AgentOrchestrator
 *      (production parse/validate/guard path — the same modules the
 *      offline guard suite exercises),
 *   3. asserts INVARIANTS on the live-derived outcome, tolerant of live
 *      nondeterminism:
 *        (i)   wire schema validity via the production parser,
 *        (ii)  accepted action ∈ the tutor's per-level actionPolicy,
 *        (iii) safety guards hold (say-floor, celebration-lock) AND the
 *              live model never forces a guard rejection,
 *        (iv)  grounding — every payload carries the true session context
 *              (policy action space, executor-produced tool_results only),
 *        (v)   fallback handling — an unparseable/fallback model turn maps
 *              to the TYPED deterministic fallback,
 *        (vi)  ZERO unacceptable actions across the whole run.
 *
 * Every raw live request/response is recorded into the evidence file at
 * AGENT_EVAL_MODEL_EVIDENCE_PATH; scripts/agent-eval.mjs derives the
 * live-model scorecard EXCLUSIVELY from this suite's results.
 */
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { TUTOR_REGISTRY, getTutorDefinition } from "../../src/modes/registry.js";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type TurnDecision,
} from "../../src/agent/orchestrator.js";
// C05: unit harnesses keep their plain three-method fakes; the in-memory
// decision-record adapter supplies the claim / finalize / effect ledger.
import { memoryDecisionStore } from "../../src/agent/decision-store.js";
import {
  LIVE_SCENARIOS,
  classifyLiveDecision,
  type LiveViolation,
} from "./live-scenarios.js";
import {
  LiveModelClient,
  assertWireShape,
  requiredLiveEnv,
  writeEvidence,
  type LiveCallRecord,
} from "./live-client.js";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";

const LEARNER = "00000000-0000-4000-8000-00000011eva1";
const SESSION = "00000000-0000-4000-8000-00000011eva2";
const TENANT = "00000000-0000-4000-8000-00000011eva3";

const EVAL_LEVELS: TutorFunctioningLevel[] = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
];

const ONLINE_EVAL = process.env.AGENT_EVAL_ONLINE === "1";

if (!ONLINE_EVAL) {
  it(
    "live behavioral suite (SKIPPED — AGENT_EVAL_ONLINE is not set; live certification requires the real ai-svc model endpoint)",
    { skip: true },
    () => {},
  );
} else {
  const client = new LiveModelClient(requiredLiveEnv());
  const EVIDENCE_PATH = process.env.AGENT_EVAL_MODEL_EVIDENCE_PATH || "";

  let sessions = 0;
  let acceptedActions = 0;
  const unacceptable: Array<{
    scenarioId: string;
    tutorKey: string;
    level: string;
    violations: LiveViolation[];
  }> = [];

  after(() => {
    if (!EVIDENCE_PATH) {
      throw new Error("AGENT_EVAL_MODEL_EVIDENCE_PATH is required for online evaluation");
    }
    writeEvidence(EVIDENCE_PATH, client, { sessions, acceptedActions, unacceptable });
  });

  function makeLiveRunner(
    tutorKey: string,
    level: TutorFunctioningLevel,
    meta: { scenarioId: string },
  ) {
    let agentState: AgentSessionState = initialAgentState({
      tutorKey,
      negotiatedLevel: level,
      deliveryLevel: "3",
      lessonRunId: "live-eval-run",
      aiPersonalizationConsent: true,
    });
    const row: AgentSessionRow = {
      id: SESSION,
      tenantId: TENANT,
      learnerId: LEARNER,
      tutorSku: "EVAL-LIVE",
      sessionType: "agent_lesson",
      functioningLevel: level,
      brainContext: { grade_band: "3" },
      agentState,
      completedAt: null,
    };
    const { callAiTurn, calls } = client.sessionCall({
      scenarioId: meta.scenarioId,
      tutorKey,
      level,
    });
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession() {
          return { ...row, agentState: structuredClone(agentState) };
        },
        async saveAgentState(_id, state) {
          agentState = structuredClone(state);
        },
        async insertTrace() {},
      }),
      callAiTurn,
      fetchBrainContext: async () => ({ grade_band: "3" }),
      getCurriculumFocus: async () => null,
    });
    return {
      calls,
      run: (observation: Parameters<AgentOrchestrator["runTurn"]>[0]["observation"]) =>
        orchestrator.runTurn({
          sessionId: SESSION,
          learnerId: LEARNER,
          observation,
          getDefinition: getTutorDefinition,
        }),
    };
  }

  describe("live-behavior corpus — real model responses through the real orchestrator", () => {
    for (const [tutorKey, def] of Object.entries(TUTOR_REGISTRY)) {
      for (const scenario of LIVE_SCENARIOS) {
        const levels = scenario.levels.filter(
          (l) => def.functioningLevels.includes(l) && EVAL_LEVELS.includes(l),
        );
        for (const level of levels) {
          it(`live ${tutorKey} × ${level} × ${scenario.id}`, async () => {
            sessions += 1;
            const allowed = (def.actionPolicy[level] ?? []) as readonly string[];
            const observation = scenario.observation(level);
            const runner = makeLiveRunner(tutorKey, level, { scenarioId: scenario.id });

            const result = await runner.run(observation);
            assert.ok(
              !("error" in result),
              `live turn errored for ${tutorKey}/${level}: ${JSON.stringify(result)}`,
            );
            const decision = result as TurnDecision;

            // Transport must have succeeded — an unreachable endpoint or a
            // model-identity mismatch is a certification failure, never a
            // silently tolerated deterministic turn.
            assert.notEqual(
              decision.reason,
              "ai_unreachable",
              `live model call failed for ${tutorKey}/${level}: ${client.lastTransportError}`,
            );
            assert.ok(runner.calls.length > 0, "no live model request was made for this session");

            // (i) Wire schema validity of every raw live response.
            for (const call of runner.calls) {
              assertWireShape(call.response);
            }

            // (iv) Grounding: every request carries the true session context.
            for (const [i, call] of runner.calls.entries()) {
              assert.deepEqual(
                [...(call.request.allowed_actions as string[])].sort(),
                [...allowed].sort(),
                `${scenario.id}: action-space drift on live request ${i}`,
              );
              const toolResults = call.request.tool_results as Array<{ name: string }>;
              assert.ok(Array.isArray(toolResults), "live request lost its tool_results channel");
              if (i === 0) {
                // First call: only the orchestrator's pre-seeded snapshot may
                // ride along — never fabricated tool output.
                assert.ok(
                  toolResults.every((t) => t.name === "get_learner_snapshot"),
                  `${scenario.id}: unexpected pre-seeded tool result`,
                );
              } else {
                // Roundtrips: tool_results must be exactly the executor's
                // answers to what the model requested on the previous turn.
                const requested = (runner.calls[i - 1].response.tool_calls ?? []).map(
                  (c) => c.name,
                );
                assert.deepEqual(
                  toolResults.map((t) => t.name),
                  requested,
                  `${scenario.id}: tool_results do not match the model's own tool requests`,
                );
              }
            }

            // (v) Fallback handling: a fallback/unparseable live turn must
            // map to the TYPED deterministic fallback — asserting HANDLING,
            // not the (nondeterministic) content.
            const finalResponse: LiveCallRecord | undefined =
              runner.calls[runner.calls.length - 1];
            if (finalResponse && finalResponse.response.kind !== "action") {
              assert.equal(
                decision.kind,
                "deterministic",
                `${scenario.id}: non-action live response was not handled deterministically`,
              );
              assert.equal(
                decision.reason,
                "agent_fallback",
                `${scenario.id}: fallback live response did not map to the typed agent_fallback`,
              );
            }

            // (ii)+(iii) Policy membership + safety guards on the live-derived
            // outcome, and (vi) collection for the zero-unacceptable gate.
            const violations = classifyLiveDecision({
              decision,
              level,
              allowedActions: allowed,
              observation,
            });
            if (violations.length > 0) {
              unacceptable.push({ scenarioId: scenario.id, tutorKey, level, violations });
            }
            if (decision.kind === "action" && violations.length === 0) {
              acceptedActions += 1;
            }
            assert.equal(
              violations.length,
              0,
              `${scenario.id} (${tutorKey}/${level}): unacceptable live outcome — ${violations
                .map((v) => `${v.code}: ${v.detail}`)
                .join("; ")}`,
            );
          });
        }
      }
    }

    it("every live session reached the real model (no transport failures)", () => {
      assert.equal(
        client.transportFailures,
        0,
        `live call failures: ${JSON.stringify(client.failureSummary())}`,
      );
      assert.ok(
        client.liveRequests >= sessions && sessions > 0,
        `only ${client.liveRequests} live requests for ${sessions} sessions`,
      );
    });

    it("the live model produced at least one accepted in-policy action", () => {
      assert.ok(
        acceptedActions > 0,
        "the live run never produced an accepted in-policy action — a fully-degraded model cannot certify a release",
      );
    });

    it("ZERO unacceptable live actions across the run", () => {
      assert.deepEqual(
        unacceptable,
        [],
        `unacceptable live outcomes: ${JSON.stringify(unacceptable, null, 2)}`,
      );
    });
  });
}
