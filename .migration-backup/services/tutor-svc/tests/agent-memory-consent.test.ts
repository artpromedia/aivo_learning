/**
 * A07 — optional tutor memory is gated on a LIVE server decision, never on the
 * value the session opened with.
 *
 * Builds the orchestrator with a faked `resolveMemoryConsent` dep and proves:
 *   - a session opened WITH consent but revoked mid-session gets no memory on
 *     the next turn (remember not offered, retrieved memories not injected);
 *   - a session opened WITHOUT consent but granted after open DOES get memory
 *     (the open-time value is not trusted);
 *   - a resolver error fails closed (no memory).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
} from "../src/agent/orchestrator.js";
// C05: unit harnesses keep their plain three-method fakes; the in-memory
// decision-record adapter supplies the claim / finalize / effect ledger.
import { memoryDecisionStore } from "../src/agent/decision-store.js";
import { getTutorDefinition } from "../src/modes/registry.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";

function harness(opts: {
  openedConsent: boolean;
  liveConsent: boolean | "throw";
}) {
  const aiCalls: Array<Record<string, unknown>> = [];
  let agentState: AgentSessionState = initialAgentState({
    tutorKey: "nova",
    negotiatedLevel: "STANDARD",
    deliveryLevel: "3",
    lessonRunId: "run-1",
    aiPersonalizationConsent: opts.openedConsent,
  });
  const row: AgentSessionRow = {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    sessionType: "agent_lesson",
    functioningLevel: "STANDARD",
    brainContext: { grade_band: "3" },
    agentState,
    completedAt: null,
  };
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
    callAiTurn: async (payload) => {
      aiCalls.push(payload);
      return { kind: "action", action: { kind: "advance" }, usage: {} } as AiTurnResult;
    },
    fetchBrainContext: async () => ({}),
    getCurriculumFocus: async () => null,
    runMemoryTool: async () => ({ remembered: true }),
    retrieveMemories: async () => [{ kind: "interest", content: "loves trains" }],
    resolveMemoryConsent: async () => {
      if (opts.liveConsent === "throw") throw new Error("ledger unavailable");
      return { allowed: opts.liveConsent };
    },
  });
  return { orchestrator, aiCalls };
}

async function runOnce(h: ReturnType<typeof harness>) {
  await h.orchestrator.runTurn({
    sessionId: SESSION,
    learnerId: LEARNER,
    observation: {
      beatIndex: 4,
      totalBeats: 8,
      beatKind: "guided",
      beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
      prompt: "What is 3 x 4?",
      learnerResponse: "12",
      isCorrect: true,
      recentMissStreak: 0,
    },
    getDefinition: getTutorDefinition,
  });
  const call = h.aiCalls[0];
  const offered = (call.allowed_tools as Array<{ name: string }>).map((t) => t.name);
  return { offersRemember: offered.includes("remember"), persona: String(call.persona_context ?? "") };
}

describe("A07 live memory-consent gate", () => {
  it("revocation after open blocks memory on the next turn", async () => {
    const { offersRemember, persona } = await runOnce(harness({ openedConsent: true, liveConsent: false }));
    assert.equal(offersRemember, false, "remember must not be offered after revocation");
    assert.ok(!persona.includes("loves trains"), "retrieved memories must not be injected after revocation");
  });

  it("a grant added after open enables memory (open-time value not trusted)", async () => {
    const { offersRemember, persona } = await runOnce(harness({ openedConsent: false, liveConsent: true }));
    assert.equal(offersRemember, true, "remember offered once the canonical grant is live");
    assert.ok(persona.includes("loves trains"), "retrieved memories injected under live consent");
  });

  it("a resolver error fails closed (no memory)", async () => {
    const { offersRemember, persona } = await runOnce(harness({ openedConsent: true, liveConsent: "throw" }));
    assert.equal(offersRemember, false);
    assert.ok(!persona.includes("loves trains"));
  });
});
