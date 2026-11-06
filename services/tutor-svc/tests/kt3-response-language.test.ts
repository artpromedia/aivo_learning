/**
 * K-T3 — response language for learner-facing model calls in tutor-svc.
 *
 *  - A response language named on the request is forwarded to ai-svc as
 *    `response_language` only when it is not English: with no language or
 *    English the ai-svc payload is exactly today's.
 *  - The learner-visible reply is checked deterministically and the verdict
 *    logged; the reply itself is never changed.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AgentOrchestrator,
  initialAgentState,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
  type DecisionTraceInput,
  type LessonObservation,
} from "../src/agent/orchestrator.js";
import { memoryDecisionStore } from "../src/agent/decision-store.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { checkReplyLanguage, namedResponseLanguage, responseLanguageField } from "../src/lib/response-language.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const SESSION = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";

function makeObservation(overrides: Partial<LessonObservation> = {}): LessonObservation {
  return {
    beatIndex: 5,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "What is 3 + 4?",
    learnerResponse: "6",
    isCorrect: false,
    attemptsOnBeat: 2,
    hintsUsed: 1,
    recentMissStreak: 2,
    skillId: "ccss.3.oa.a.1",
    ...overrides,
  };
}

interface Harness {
  orchestrator: AgentOrchestrator;
  sessions: Map<string, AgentSessionRow>;
  savedStates: AgentSessionState[];
  traces: DecisionTraceInput[];
  aiCalls: Array<Record<string, unknown>>;
  setAiScript(script: Array<AiTurnResult | Error>): void;
}

function makeHarness(stateOverrides: Partial<AgentSessionState> = {}, onModelCall?: () => void): Harness {
  const sessions = new Map<string, AgentSessionRow>();
  const savedStates: AgentSessionState[] = [];
  const traces: DecisionTraceInput[] = [];
  const aiCalls: Array<Record<string, unknown>> = [];
  let script: Array<AiTurnResult | Error> = [];

  const agentState: AgentSessionState = {
    ...initialAgentState({
      tutorKey: "nova",
      negotiatedLevel: "STANDARD",
      deliveryLevel: "3",
      lessonRunId: "lesson-run-1",
    }),
    ...stateOverrides,
  };
  sessions.set(SESSION, {
    id: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    tutorSku: "ADDON_TUTOR_MATH",
    sessionType: "agent_lesson",
    functioningLevel: agentState.negotiatedLevel,
    brainContext: {
      grade_band: "3",
      mastery_levels: { "ccss.3.oa.a.1": 0.35 },
      curriculum_focus: { title: "Multiplication as groups" },
    },
    agentState,
    completedAt: null,
  });

  const orchestrator = new AgentOrchestrator({
    store: memoryDecisionStore({
      async loadSession(id) {
        const row = sessions.get(id);
        if (!row) return null;
        // Deep-ish copy so the orchestrator can't mutate the fixture row.
        return { ...row, agentState: row.agentState ? structuredClone(row.agentState) : null };
      },
      async saveAgentState(id, state) {
        savedStates.push(structuredClone(state));
        const row = sessions.get(id);
        if (row) row.agentState = structuredClone(state);
      },
      async insertTrace(trace) {
        traces.push(trace);
      },
    }),
    async callAiTurn(payload) {
      aiCalls.push(payload);
      onModelCall?.();
      const next = script.shift();
      if (!next) throw new Error("ai script exhausted");
      if (next instanceof Error) throw next;
      return next;
    },
    async fetchBrainContext() {
      return { grade_band: "3", mastery_levels: { "ccss.3.oa.a.1": 0.35 } };
    },
    async getCurriculumFocus() {
      return { title: "Multiplication as groups", topics: ["equal groups"] };
    },
  });

  return {
    orchestrator,
    sessions,
    savedStates,
    traces,
    aiCalls,
    setAiScript(s) {
      script = [...s];
    },
  };
}


async function turnWith(h: Harness, responseLanguage?: "en" | "de" | "ar" | null) {
  return h.orchestrator.runTurn({
    sessionId: SESSION,
    learnerId: LEARNER,
    observation: makeObservation(),
    getDefinition: getTutorDefinition,
    ...(responseLanguage !== undefined ? { responseLanguage } : {}),
  });
}

const SCAFFOLD: AiTurnResult = {
  kind: "action",
  action: { kind: "insert_scaffold", scaffold: "Zähl die Gruppen noch einmal und sag mir, wie viele es sind." },
  rationale: "two misses",
  usage: { prompt_tokens: 10, completion_tokens: 5, model: "stub" },
};

describe("response language helpers", () => {
  it("honours only supported locales named on the request", () => {
    assert.equal(namedResponseLanguage({ responseLanguage: "de-DE" }), "de");
    assert.equal(namedResponseLanguage({ responseLanguage: "xx" }), null);
    assert.equal(namedResponseLanguage({ responseLanguage: 3 }), null);
    assert.equal(namedResponseLanguage({}), null);
    assert.equal(namedResponseLanguage(null), null);
  });

  it("adds the ai-svc field only for a non-English language", () => {
    assert.deepEqual(responseLanguageField(null), {});
    assert.deepEqual(responseLanguageField("en"), {});
    assert.deepEqual(responseLanguageField("ar"), { response_language: "ar" });
  });

  it("logs the verdict only when a language was named, and never changes the text", () => {
    const events: Array<Record<string, unknown>> = [];
    const log = (e: Record<string, unknown>) => events.push(e);
    assert.equal(checkReplyLanguage(log, "tutor_chat", null, "Hello there, let us count the apples together."), null);
    assert.equal(events.length, 0);
    const check = checkReplyLanguage(log, "tutor_chat", "de", "Hello there, let us count the apples together now.");
    assert.equal(check?.verdict, "mismatch");
    assert.equal(events.length, 1);
    assert.equal(events[0]!.event, "model_response_language");
    assert.equal(events[0]!.surface, "tutor_chat");
    assert.equal(events[0]!.verdict, "mismatch");
    assert.equal(events[0]!.expected, "de");
  });
});

describe("agent turn: response_language reaches ai-svc behind the language input", () => {
  it("sends today's exact payload with no language or English (pin)", async () => {
    const plain = makeHarness();
    plain.setAiScript([SCAFFOLD]);
    await turnWith(plain);
    const english = makeHarness();
    english.setAiScript([SCAFFOLD]);
    await turnWith(english, "en");
    assert.equal("response_language" in plain.aiCalls[0]!, false);
    assert.deepEqual(Object.keys(english.aiCalls[0]!), Object.keys(plain.aiCalls[0]!));
    assert.equal(english.aiCalls[0]!.locale, plain.aiCalls[0]!.locale);
  });

  it("forwards a non-English response language and keeps the reply unchanged", async () => {
    const h = makeHarness();
    h.setAiScript([SCAFFOLD]);
    const result = await turnWith(h, "de");
    assert.equal(h.aiCalls[0]!.response_language, "de");
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");
    assert.deepEqual(result.action, SCAFFOLD.action);
  });
});
