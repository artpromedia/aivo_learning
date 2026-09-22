/**
 * Wave E (S9) — AgentOrchestrator unit tests with faked deps.
 *
 * The orchestrator must: gate on the ladder rung and the token envelope
 * BEFORE any model call, execute read-tool roundtrips, validate every
 * proposed action through the SessionMachine mirror, persist a decision
 * trace for every path (accepted / rejected / fallback / skipped), and
 * never throw for model or transport trouble.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  AgentOrchestrator,
  initialAgentState,
  observationDigest,
  buildMachineMirror,
  shouldRefetchSnapshot,
  type AgentSessionRow,
  type AgentSessionState,
  type AiTurnResult,
  type DecisionTraceInput,
  type LessonObservation,
} from "../src/agent/orchestrator.js";
// C05: unit harnesses keep their plain three-method fakes; the in-memory
// decision-record adapter supplies the claim / finalize / effect ledger.
import { memoryDecisionStore } from "../src/agent/decision-store.js";
import { parseObservation } from "../src/routes/agentSession.js";
import { getTutorDefinition } from "../src/modes/registry.js";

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

function makeHarness(stateOverrides: Partial<AgentSessionState> = {}): Harness {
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

async function turn(h: Harness, observation = makeObservation()) {
  return h.orchestrator.runTurn({
    sessionId: SESSION,
    learnerId: LEARNER,
    observation,
    getDefinition: getTutorDefinition,
  });
}

describe("AgentOrchestrator.runTurn", () => {
  let h: Harness;
  beforeEach(() => {
    h = makeHarness();
  });

  it("returns an accepted action, persists state + trace, charges the envelope", async () => {
    h.setAiScript([
      {
        kind: "action",
        action: { kind: "insert_scaffold", scaffold: "Try counting up from 3." },
        rationale: "two misses on the same skill",
        usage: { prompt_tokens: 400, completion_tokens: 30, model: "stub" },
      },
    ]);
    const result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");
    assert.equal(result.action?.kind, "insert_scaffold");
    assert.equal(result.effect, "insert_beat");
    assert.equal(result.seq, 1);
    assert.equal(result.rung, "full");

    assert.equal(h.savedStates.length, 1);
    assert.equal(h.savedStates[0].seq, 1);
    assert.equal(h.savedStates[0].envelope.used, 430);

    assert.equal(h.traces.length, 1);
    assert.equal(h.traces[0].decision, "accepted:insert_scaffold");
    assert.equal(h.traces[0].tutorKey, "nova");
    assert.equal(h.traces[0].observationDigest, observationDigest(makeObservation()));
    assert.deepEqual(h.traces[0].action, {
      kind: "insert_scaffold",
      scaffold: "Try counting up from 3.",
    });
  });

  it("restricts allowed_actions to the tutor's policy and offers only executable tools", async () => {
    h.setAiScript([
      { kind: "action", action: { kind: "advance" }, usage: {} },
    ]);
    await turn(h);
    assert.equal(h.aiCalls.length, 1);
    const call = h.aiCalls[0];
    // Nova STANDARD = full vocabulary (8 actions).
    assert.deepEqual(
      [...(call.allowed_actions as string[])].sort(),
      [
        "advance",
        "end_early",
        "insert_scaffold",
        "offer_break",
        "present_surface",
        "remediate",
        "say",
        "switch_modality",
      ],
    );
    // Nova declares read_math_work too, but its adapter lands in S10 —
    // the model must never be offered a tool we cannot execute.
    const toolNames = (call.allowed_tools as Array<{ name: string }>).map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "get_curriculum_context",
      "get_learner_snapshot",
      "get_skill_position",
    ]);
    assert.equal(call.model_tier, "decision");
    assert.equal(call.functioning_level, "STANDARD");
  });

  it("forwards the learner's stored instruction language as locale to ai-svc", async () => {
    const session = h.sessions.get(SESSION)!;
    session.brainContext = {
      ...(session.brainContext as Record<string, unknown>),
      language_profile: {
        preferred_instruction_language: "Spanish",
        primary_language: "English",
      },
    };
    h.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(h);
    assert.equal(h.aiCalls.length, 1);
    assert.equal(h.aiCalls[0].locale, "Spanish");
  });

  it("falls back to primary_language when no preferred instruction language is set", async () => {
    const session = h.sessions.get(SESSION)!;
    session.brainContext = {
      ...(session.brainContext as Record<string, unknown>),
      language_profile: { primary_language: "French" },
    };
    h.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(h);
    assert.equal(h.aiCalls[0].locale, "French");
  });

  it("omits locale when the learner has no stored language profile", async () => {
    h.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(h);
    assert.equal(h.aiCalls[0].locale, undefined);
  });

  it("executes a tool roundtrip and feeds results back to the model", async () => {
    h.setAiScript([
      {
        kind: "tool_request",
        tool_calls: [{ name: "get_skill_position", arguments: {} }],
        usage: { prompt_tokens: 300, completion_tokens: 15 },
      },
      {
        kind: "action",
        action: { kind: "remediate", focus: "making equal groups", approach: "worked_example" },
        usage: { prompt_tokens: 500, completion_tokens: 40 },
      },
    ]);
    const result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");
    assert.equal(result.action?.kind, "remediate");
    assert.equal(result.effect, "insert_beat");

    assert.equal(h.aiCalls.length, 2);
    assert.equal(h.aiCalls[0].roundtrip, 0);
    assert.equal(h.aiCalls[1].roundtrip, 1);
    const fedBack = h.aiCalls[1].tool_results as Array<{
      name: string;
      result: { skill_id: string; mastery: number | null; recent_miss_streak: number };
    }>;
    assert.equal(fedBack.length, 1);
    assert.equal(fedBack[0].name, "get_skill_position");
    assert.equal(fedBack[0].result.skill_id, "ccss.3.oa.a.1");
    assert.equal(fedBack[0].result.mastery, 0.35);
    assert.equal(fedBack[0].result.recent_miss_streak, 2);
    // Envelope charged for BOTH calls.
    assert.equal(h.savedStates[0].envelope.used, 300 + 15 + 500 + 40);
  });

  it("rejects an action the SessionMachine guard refuses (say below the floor)", async () => {
    h = makeHarness({ negotiatedLevel: "LOW_VERBAL" });
    // Simulate a misbehaving model that proposes free-text say anyway.
    h.setAiScript([
      { kind: "action", action: { kind: "say", text: "improvised prose" }, usage: {} },
    ]);
    const result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "deterministic");
    assert.equal(result.reason, "guard_say_below_floor");
    assert.equal(result.action, null);
    assert.equal(h.traces[0].decision, "rejected:say_below_floor");
    // And the policy sent to the model already excluded say.
    assert.ok(!(h.aiCalls[0].allowed_actions as string[]).includes("say"));
  });

  it("treats an ai-svc fallback as a failure and drops the rung after two in a row", async () => {
    const drops: string[] = [];
    // Two fallback turns → consecutive-failure drop full → checkpoint.
    h.setAiScript([{ kind: "fallback", fallback_reason: "validation_retries_exhausted" }]);
    let result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "deterministic");
    assert.equal(result.reason, "agent_fallback");
    assert.equal(result.rung, "full");

    h.setAiScript([{ kind: "fallback", fallback_reason: "gateway_error:Timeout" }]);
    result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.rung, "checkpoint");

    // On checkpoint, a guided (non-check) beat skips the model entirely.
    h.setAiScript([]);
    result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "deterministic");
    assert.equal(result.reason, "ladder_checkpoint");
    assert.equal(h.traces[2].decision, "skipped:rung_checkpoint");
    assert.equal(h.aiCalls.length, 2, "no model call on a skipped rung");
    void drops;
  });

  it("still consults on check beats at the checkpoint rung", async () => {
    h = makeHarness({
      ladder: { rung: "checkpoint", latencies: [], consecutiveFailures: 0 },
    });
    h.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    const result = await turn(h, makeObservation({ beatKind: "check", beatIndex: 6 }));
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");
    assert.equal(h.aiCalls.length, 1);
  });

  it("goes deterministic on transport errors without throwing", async () => {
    h.setAiScript([new Error("ECONNREFUSED")]);
    const result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "deterministic");
    assert.equal(result.reason, "ai_unreachable");
    assert.equal(h.traces[0].decision, "fallback:transport");
  });

  it("skips the model entirely once the token envelope is spent", async () => {
    h = makeHarness({ envelope: { limit: 8000, used: 7900 } });
    h.setAiScript([]);
    const result = await turn(h);
    assert.ok(!("error" in result));
    assert.equal(result.kind, "deterministic");
    assert.equal(result.reason, "envelope_exhausted");
    assert.equal(h.aiCalls.length, 0);
    // Envelope exhaustion is a hard drop to deterministic.
    assert.equal(result.rung, "deterministic");
  });

  it("validates session identity: unknown id, wrong learner, closed session", async () => {
    const missing = await h.orchestrator.runTurn({
      sessionId: "99999999-9999-4999-8999-999999999999",
      learnerId: LEARNER,
      observation: makeObservation(),
      getDefinition: getTutorDefinition,
    });
    assert.ok("error" in missing && missing.status === 404);

    const wrongLearner = await h.orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: "44444444-4444-4444-8444-444444444444",
      observation: makeObservation(),
      getDefinition: getTutorDefinition,
    });
    assert.ok("error" in wrongLearner && wrongLearner.status === 403);

    h.sessions.get(SESSION)!.completedAt = new Date();
    const closed = await turn(h);
    assert.ok("error" in closed && closed.status === 409);
  });
});

// ── Wave E (S10): domain tools + snapshot re-fetch triggers ────────────────

describe("domain tools (S10)", () => {
  it("offers a tutor's domain tools only when an adapter is wired, and executes through it", async () => {
    const domainCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const h = makeHarness();
    // Rebuild the orchestrator with a domain adapter injected.
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession(id) {
          const row = h.sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id, state) {
          const row = h.sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace(trace) {
          h.traces.push(trace);
        },
      }),
      callAiTurn: async (payload) => {
        h.aiCalls.push(payload);
        if (h.aiCalls.length === 1) {
          return {
            kind: "tool_request",
            tool_calls: [{ name: "read_math_work", arguments: { typed_work: "3+4=7" } }],
            usage: { prompt_tokens: 100, completion_tokens: 10 },
          };
        }
        return {
          kind: "action",
          action: { kind: "remediate", focus: "multiplication as groups" },
          usage: { prompt_tokens: 100, completion_tokens: 10 },
        };
      },
      fetchBrainContext: async () => ({}),
      getCurriculumFocus: async () => null,
      async runDomainTool(name, args) {
        domainCalls.push({ name, args });
        return { correctness: false, misconceptions: [{ label: "added instead" }] };
      },
    });

    const result = await orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: LEARNER,
      observation: makeObservation({ recentMissStreak: 0 }),
      getDefinition: getTutorDefinition,
    });
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");

    // Nova's read_math_work is now offered…
    const offered = (h.aiCalls[0].allowed_tools as Array<{ name: string }>).map((t) => t.name);
    assert.ok(offered.includes("read_math_work"));
    // …and executed through the injected adapter, fed back on call 2.
    assert.deepEqual(domainCalls, [{ name: "read_math_work", args: { typed_work: "3+4=7" } }]);
    const fedBack = h.aiCalls[1].tool_results as Array<{ name: string; result: unknown }>;
    assert.equal(fedBack[0].name, "read_math_work");
  });

  it("Spec 5: a tool disabled by a platform operator is skipped exactly as if it errored — the adapter never runs and the model takes the alternate path", async () => {
    const domainCalls: Array<{ name: string }> = [];
    const h = makeHarness();
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession(id) {
          const row = h.sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id, state) {
          const row = h.sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace(trace) {
          h.traces.push(trace);
        },
      }),
      callAiTurn: async (payload) => {
        h.aiCalls.push(payload);
        if (h.aiCalls.length === 1) {
          return {
            kind: "tool_request",
            tool_calls: [{ name: "read_math_work", arguments: { typed_work: "3+4=7" } }],
            usage: { prompt_tokens: 100, completion_tokens: 10 },
          };
        }
        // The model saw the tool refuse and decided WITHOUT it — the same
        // honest alternate path a flaky instrument produces.
        return {
          kind: "action",
          action: { kind: "remediate", focus: "walk through the work together" },
          usage: { prompt_tokens: 100, completion_tokens: 10 },
        };
      },
      fetchBrainContext: async () => ({}),
      getCurriculumFocus: async () => null,
      async runDomainTool(name) {
        domainCalls.push({ name });
        return { correctness: true };
      },
      // Operator kill switch engaged for nova's read_math_work.
      async isToolWithheld(tutorKey, toolId) {
        return tutorKey === "nova" && toolId === "read_math_work"
          ? { error: 'tool "read_math_work" is disabled by a platform operator — proceed without it' }
          : null;
      },
    });

    const result = await orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: LEARNER,
      observation: makeObservation({ recentMissStreak: 0 }),
      getDefinition: getTutorDefinition,
    });
    assert.ok(!("error" in result));
    assert.equal(result.kind, "action");

    // The adapter behind the switch NEVER executed…
    assert.deepEqual(domainCalls, []);
    // …and the model was fed the disabled-error payload as the tool result.
    const fedBack = h.aiCalls[1].tool_results as Array<{
      name: string;
      result: { error?: string };
    }>;
    assert.equal(fedBack[0].name, "read_math_work");
    assert.match(String(fedBack[0].result.error), /disabled by a platform operator/);
    // The turn still landed a real accepted action — the alternate served.
    assert.equal(h.traces.at(-1)?.decision, "accepted:remediate");
  });

  it("never offers domain tools without an adapter (S9 harness has none)", async () => {
    const h2 = makeHarness();
    h2.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(h2);
    const offered = (h2.aiCalls[0].allowed_tools as Array<{ name: string }>).map((t) => t.name);
    assert.ok(!offered.includes("read_math_work"));
  });
});

describe("write tools (S11): offering + per-session caps", () => {
  function makeWriteHarness(initialWrites: { evidence: number; proposals: number; memories: number }) {
    const h = makeHarness({ writes: initialWrites });
    const writeCalls: string[] = [];
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession(id) {
          const row = h.sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id, state) {
          h.savedStates.push(structuredClone(state));
          const row = h.sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace(trace) {
          h.traces.push(trace);
        },
      }),
      callAiTurn: async (payload) => {
        h.aiCalls.push(payload);
        if (h.aiCalls.length === 1) {
          return {
            kind: "tool_request",
            tool_calls: [
              { name: "file_evidence", arguments: { kind: "observation", note: "note one" } },
            ],
            usage: { prompt_tokens: 50, completion_tokens: 5 },
          };
        }
        return { kind: "action", action: { kind: "advance" }, usage: {} };
      },
      fetchBrainContext: async () => ({}),
      getCurriculumFocus: async () => null,
      async runWriteTool(name) {
        writeCalls.push(name);
        return name === "file_evidence" ? { filed: true } : { proposed: true };
      },
    });
    return { h, orchestrator, writeCalls };
  }

  it("offers write tools when wired, executes them, and persists the count", async () => {
    const { h, orchestrator, writeCalls } = makeWriteHarness({ evidence: 0, proposals: 0, memories: 0 });
    const result = await orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: LEARNER,
      observation: makeObservation({ recentMissStreak: 0 }),
      getDefinition: getTutorDefinition,
    });
    assert.ok(!("error" in result));
    const offered = (h.aiCalls[0].allowed_tools as Array<{ name: string }>).map((t) => t.name);
    assert.ok(offered.includes("file_evidence"));
    assert.ok(offered.includes("propose_recommendation"));
    assert.deepEqual(writeCalls, ["file_evidence"]);
    // The effective write is persisted in agent_state for the NEXT turn.
    assert.equal(h.savedStates.at(-1)?.writes.evidence, 1);
  });

  it("refuses past the evidence cap without calling the executor", async () => {
    const { orchestrator, writeCalls, h } = makeWriteHarness({ evidence: 5, proposals: 0, memories: 0 });
    await orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: LEARNER,
      observation: makeObservation({ recentMissStreak: 0 }),
      getDefinition: getTutorDefinition,
    });
    assert.deepEqual(writeCalls, [], "cap enforced before the executor");
    const fedBack = h.aiCalls[1].tool_results as Array<{
      name: string;
      result: { error?: string };
    }>;
    assert.ok(String(fedBack[0].result.error).includes("evidence cap reached"));
    assert.equal(h.savedStates.at(-1)?.writes.evidence, 5, "count unchanged");
  });

  it("never offers write tools without an executor wired", async () => {
    const plain = makeHarness();
    plain.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(plain);
    const offered = (plain.aiCalls[0].allowed_tools as Array<{ name: string }>).map(
      (t) => t.name,
    );
    assert.ok(!offered.includes("file_evidence"));
    assert.ok(!offered.includes("propose_recommendation"));
  });
});

describe("snapshot re-fetch triggers (S10)", () => {
  it("fires on frustration, a 2-miss streak, or a beat over 2x processing speed", () => {
    const calm = makeObservation({ recentMissStreak: 0, secondsOnBeat: 10 });
    assert.equal(shouldRefetchSnapshot(calm, {}), false);
    assert.equal(
      shouldRefetchSnapshot({ ...calm, frustrationEvent: true }, {}),
      true,
      "frustration",
    );
    assert.equal(
      shouldRefetchSnapshot({ ...calm, recentMissStreak: 2 }, {}),
      true,
      "miss streak",
    );
    assert.equal(
      shouldRefetchSnapshot(
        { ...calm, secondsOnBeat: 25 },
        { processing_speed_ms: 10_000 },
      ),
      true,
      "slow beat vs processing speed",
    );
    assert.equal(
      shouldRefetchSnapshot(
        { ...calm, secondsOnBeat: 15 },
        { processing_speed_ms: 10_000 },
      ),
      false,
      "within 2x budget",
    );
  });

  it("pre-seeds a fresh learner snapshot into the first model call", async () => {
    const h = makeHarness();
    h.setAiScript([{ kind: "action", action: { kind: "offer_break" }, usage: {} }]);
    await turn(h, makeObservation({ recentMissStreak: 0, frustrationEvent: true }));
    const seeded = h.aiCalls[0].tool_results as Array<{
      name: string;
      result: { grade_band?: string };
    }>;
    assert.equal(seeded.length, 1);
    assert.equal(seeded[0].name, "get_learner_snapshot");
    assert.equal(seeded[0].result.grade_band, "3", "fresh brain context merged in");
  });

  it("does not pre-seed on a calm turn", async () => {
    const h = makeHarness();
    h.setAiScript([{ kind: "action", action: { kind: "advance" }, usage: {} }]);
    await turn(h, makeObservation({ recentMissStreak: 0 }));
    assert.equal((h.aiCalls[0].tool_results as unknown[]).length, 0);
  });
});

describe("buildMachineMirror", () => {
  it("derives core phase on interaction beats and accepts structural moves", () => {
    const machine = buildMachineMirror(makeObservation(), "STANDARD");
    assert.equal(machine.proposeTransition({ kind: "insert_scaffold" }).accepted, true);
    assert.equal(machine.proposeTransition({ kind: "advance" }).accepted, true);
  });

  it("locks instruction during the celebration wind-down", () => {
    const obs = makeObservation({
      beatIndex: 7,
      beatKind: "check",
      beatKinds: [
        "welcome",
        "goal",
        "micro",
        "example",
        "guided",
        "guided",
        "check",
        "celebrate",
      ],
    });
    // Current beat index 7 = celebrate → remediation must be refused.
    const machine = buildMachineMirror(obs, "STANDARD");
    const verdict = machine.proposeTransition({ kind: "remediate" });
    assert.equal(verdict.accepted, false);
    assert.ok(!verdict.accepted && verdict.reason === "celebration_locked");
  });
});

describe("parseObservation", () => {
  const RECEIPT = {
    kind: "lesson_shell_step",
    lessonSessionId: "55555555-5555-4555-8555-555555555555",
    stepId: "step-3",
    clientEventId: "evt-3-1:verdict",
  };
  /** The wire shape: the client's fields plus a receipt, no verdict block. */
  function wireObservation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const {
      isCorrect: _c,
      attemptsOnBeat: _a,
      hintsUsed: _h,
      scaffoldsUsed: _s,
      recentMissStreak: _m,
      ...client
    } = makeObservation();
    return { ...client, receipt: RECEIPT, ...overrides };
  }
  const code = (raw: unknown) => {
    const parsed = parseObservation(raw);
    return parsed.ok ? "ok" : parsed.code;
  };

  it("accepts a well-formed observation, clamps text and separates the receipt", () => {
    const parsed = parseObservation(wireObservation({ prompt: "x".repeat(5_000) }));
    assert.ok(parsed.ok);
    assert.equal(parsed.observation.prompt.length, 2_000);
    assert.equal(parsed.observation.beatKind, "guided");
    assert.equal(parsed.observation.skillId, "ccss.3.oa.a.1");
    assert.deepEqual(parsed.receipt, RECEIPT);
    assert.ok(!("receipt" in parsed.observation));
    assert.ok(!("isCorrect" in parsed.observation), "the verdict is not the client's to give");
  });

  it("rejects malformed observations", () => {
    assert.equal(code(null), "invalid_observation");
    assert.equal(code({}), "invalid_observation");
    assert.equal(code(wireObservation({ beatIndex: -1 })), "invalid_observation");
    assert.equal(code(wireObservation({ beatIndex: 99 })), "invalid_observation");
    assert.equal(code(wireObservation({ beatKind: "welcome" })), "invalid_observation");
    // beatKinds, when present, must cover every beat.
    assert.equal(code(wireObservation({ beatKinds: ["guided"] })), "invalid_observation");
  });

  it("requires a lesson_shell_step receipt of the wire-contract shape", () => {
    assert.equal(code(wireObservation({ receipt: undefined })), "receipt_required");
    assert.equal(code(wireObservation({ receipt: { kind: "surface_submit", receiptId: "x" } })), "receipt_required");
    assert.equal(code(wireObservation({ receipt: { ...RECEIPT, clientEventId: "" } })), "receipt_required");
    assert.equal(code(wireObservation({ receipt: { ...RECEIPT, stepId: 3 } })), "receipt_required");
  });

  it("refuses any client-asserted verdict or verdict-derived signal (A06)", () => {
    for (const poison of [
      { isCorrect: true },
      { isCorrect: "yes" },
      { correct: false },
      { score: 0.5 },
      { hintsUsed: 1 },
      { scaffoldsUsed: 1 },
      { attemptsOnBeat: 2 },
      { recentMissStreak: 3 },
      { expectedAnswer: "7" },
    ]) {
      assert.equal(code(wireObservation(poison)), "client_scored_observation_rejected", JSON.stringify(poison));
    }
  });
});

describe("C05 (fix round 2): a recovered claim counts the crashed run's effects once — in-process adapter", () => {
  function makeCrashHarness() {
    const h = makeHarness({ writes: { evidence: 0, proposals: 0, memories: 0 } });
    const writeCalls: string[] = [];
    let script: AiTurnResult[] = [];
    let crashAtFinalize = false;
    const orchestrator = new AgentOrchestrator({
      store: memoryDecisionStore({
        async loadSession(id) {
          const row = h.sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id, state) {
          h.savedStates.push(structuredClone(state));
          const row = h.sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace(trace) {
          h.traces.push(trace);
        },
      }),
      callAiTurn: async (payload) => {
        h.aiCalls.push(payload);
        const next = script.shift();
        if (!next) throw new Error("ai script exhausted");
        return next;
      },
      fetchBrainContext: async () => ({}),
      getCurriculumFocus: async () => null,
      async runWriteTool(name) {
        writeCalls.push(name);
        return name === "file_evidence" ? { filed: true } : { proposed: true };
      },
      // The finalize reads the clock first: a throw there is a worker that
      // died after its tool effects and before the final save.
      now: () => {
        if (crashAtFinalize && h.aiCalls.length > 0) {
          crashAtFinalize = false;
          throw new Error("synthetic crash: worker died before the final save");
        }
        return Date.now();
      },
    });
    return {
      h,
      orchestrator,
      writeCalls,
      setScript: (s: AiTurnResult[]) => {
        script = [...s];
      },
      crashNext: () => {
        crashAtFinalize = true;
      },
    };
  }
  const evidenceCall: AiTurnResult = {
    kind: "tool_request",
    tool_calls: [{ name: "file_evidence", arguments: { kind: "observation", note: "note one" } }],
    usage: { prompt_tokens: 50, completion_tokens: 5 },
  };
  const advance: AiTurnResult = { kind: "action", action: { kind: "advance" }, usage: {} };
  const receipt = { source: "lesson_shell_step" as const, eventId: "verdict-c05-fix2" };
  const run = (x: ReturnType<typeof makeCrashHarness>) =>
    x.orchestrator.runTurn({
      sessionId: SESSION,
      learnerId: LEARNER,
      observation: makeObservation({ recentMissStreak: 0 }),
      receipt,
      getDefinition: getTutorDefinition,
    });

  it("retry that does not re-request the tool: the durable effect is seeded into the counters and shown to the model", async () => {
    const x = makeCrashHarness();
    x.setScript([evidenceCall, advance, advance]);
    x.crashNext();
    await assert.rejects(run(x), /synthetic crash/);
    assert.deepEqual(x.writeCalls, ["file_evidence"], "the effect landed before the crash");
    assert.equal(x.h.savedStates.length, 0, "nothing persisted");

    const result = await run(x);
    assert.ok(!("error" in result) && result.kind === "action", JSON.stringify(result));
    assert.equal(result.replayed, false);
    assert.equal(result.seq, 1);
    assert.deepEqual(x.writeCalls, ["file_evidence"], "the writer ran once across crash + retry");
    const recoveredCall = x.h.aiCalls.at(-1)!;
    const seeded = recoveredCall.tool_results as Array<{ name: string; result: Record<string, unknown> }>;
    assert.deepEqual(seeded, [
      { name: "file_evidence", result: { filed: true, idempotent_replay: true, applied_before_recovery: true } },
    ]);
    assert.ok(String(recoveredCall.persona_context).includes("Already filed and counted"));
    assert.equal(x.h.savedStates.at(-1)?.writes.evidence, 1, "counted exactly once");
    assert.equal(x.h.traces.length, 1);
  });

  it("retry that re-requests the same tool: replayed under the same identity, counted once, not twice", async () => {
    const x = makeCrashHarness();
    x.setScript([evidenceCall, advance, evidenceCall, advance]);
    x.crashNext();
    await assert.rejects(run(x), /synthetic crash/);
    const result = await run(x);
    assert.ok(!("error" in result) && result.kind === "action", JSON.stringify(result));
    assert.deepEqual(x.writeCalls, ["file_evidence"], "the idempotent identity was NOT re-run");
    const fedBack = x.h.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>;
    assert.equal(fedBack[0].result.idempotent_replay, true);
    assert.equal(x.h.savedStates.at(-1)?.writes.evidence, 1, "seeded once, replay not re-counted");
  });
});

describe("C05 (fix round 3): a worker whose claim was recovered runs no writer and stops with in_progress — in-process adapter", () => {
  const evidenceCall: AiTurnResult = {
    kind: "tool_request",
    tool_calls: [{ name: "file_evidence", arguments: { kind: "observation", note: "note one" } }],
    usage: { prompt_tokens: 50, completion_tokens: 5 },
  };
  const advance: AiTurnResult = { kind: "action", action: { kind: "advance" }, usage: {} };

  it("W1 in-process: the recoverer decides without tools; the late original asks for evidence, is refused, files nothing and answers in_progress", async () => {
    const h = makeHarness({ writes: { evidence: 0, proposals: 0, memories: 0 } });
    let clock = 1_000_000;
    const writeCalls: string[] = [];
    let gate: Promise<void> | null = null;
    let release!: () => void;
    // Per-worker scripts: A asks for evidence then advances; B advances at once.
    const scripts: Record<string, AiTurnResult[]> = { A: [evidenceCall, advance], B: [advance] };
    // ONE store (the shared truth) behind two workers of the same service.
    const store = memoryDecisionStore(
      {
        async loadSession(id) {
          const row = h.sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id, state) {
          h.savedStates.push(structuredClone(state));
          const row = h.sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace(trace) {
          h.traces.push(trace);
        },
      },
      { now: () => clock },
    );
    const worker = (label: string) =>
      new AgentOrchestrator({
        store,
        decisionLeaseMs: 1_000,
        callAiTurn: async (payload) => {
          h.aiCalls.push({ ...payload, worker: label });
          if (label === "A" && gate) await gate;
          const next = scripts[label]?.shift();
          if (!next) throw new Error("ai script exhausted");
          return next;
        },
        fetchBrainContext: async () => ({}),
        getCurriculumFocus: async () => null,
        async runWriteTool(name) {
          writeCalls.push(`${label}:${name}`);
          return { filed: true };
        },
        now: () => clock,
      });
    const receipt = { source: "lesson_shell_step" as const, eventId: "verdict-c05-fix3" };
    const run = (o: AgentOrchestrator) =>
      o.runTurn({
        sessionId: SESSION,
        learnerId: LEARNER,
        observation: makeObservation({ recentMissStreak: 0 }),
        receipt,
        getDefinition: getTutorDefinition,
      });

    gate = new Promise<void>((r) => (release = r));
    const a = run(worker("A"));
    await new Promise((r) => setImmediate(r));
    assert.equal(h.aiCalls.length, 1, "A is at the model");
    // A's lease lapses; the retry B recovers the claim and decides at once.
    clock += 2_000;
    const b = await run(worker("B"));
    assert.ok(!("error" in b) && b.kind === "action", JSON.stringify(b));
    assert.equal(b.seq, 1);
    assert.equal(h.traces.length, 1);
    // A wakes with a lost claim and asks for the evidence effect.
    release();
    const late = await a;
    assert.ok(!("error" in late), JSON.stringify(late));
    assert.equal(late.kind, "in_progress");
    assert.equal(late.decisionId, b.decisionId);
    assert.deepEqual(writeCalls, [], "the refused worker ran NO writer");
    assert.equal(h.aiCalls.length, 2, "A made no further model call after the refusal");
    assert.equal(h.savedStates.length, 1, "only B's state was persisted");
    assert.equal(h.traces.length, 1, "exactly one trace");
    assert.deepEqual(h.savedStates[0].writes, { evidence: 0, proposals: 0, memories: 0 });
    // A client retry replays B's decision verbatim.
    const replay = await run(worker("C"));
    assert.ok(!("error" in replay) && replay.kind === "action");
    assert.equal(replay.replayed, true);
    assert.equal(replay.decisionId, b.decisionId);
  });
});

describe("C05 (fix round 5): a transport-ambiguous external effect keeps its identity — in-process adapter", () => {
  const advance: AiTurnResult = { kind: "action", action: { kind: "advance" }, usage: {} };
  const proposeCall = (type: string): AiTurnResult => ({
    kind: "tool_request",
    tool_calls: [
      {
        name: "propose_recommendation",
        arguments: {
          type,
          title: "Use counting-on strategy",
          parent_summary: "Nova noticed a change would help this learner in the next session.",
          proposed_value: { note: type },
        },
      },
    ],
    usage: { prompt_tokens: 50, completion_tokens: 5 },
  });

  /** A write-tool executor standing in for `executeWriteTool` + the HTTP
   *  adapter: `outcomes` scripts what each POST does — `"ambiguous"` is the
   *  adapter throwing (the write-tool layer's `{ error, transport: true }`),
   *  `"rejected"` a structured policy refusal, `"ok"` a 201, and the fake
   *  service replays a key it already saw (200) like recommendation-svc. */
  function makeAmbiguityHarness(outcomes: Array<"ambiguous-landed" | "ambiguous-lost" | "rejected" | "ok">) {
    const h = makeHarness({ writes: { evidence: 0, proposals: 0, memories: 0 } });
    const sent: Array<{ effectKey: string; type: string }> = [];
    const landed = new Map<string, string>();
    let script: AiTurnResult[] = [];
    const store = memoryDecisionStore({
      async loadSession(id) {
        const row = h.sessions.get(id);
        return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
      },
      async saveAgentState(id, state) {
        h.savedStates.push(structuredClone(state));
        const row = h.sessions.get(id);
        if (row) row.agentState = structuredClone(state);
      },
      async insertTrace(trace) {
        h.traces.push(trace);
      },
    });
    const orchestrator = new AgentOrchestrator({
      store,
      callAiTurn: async (payload) => {
        h.aiCalls.push(payload);
        const next = script.shift();
        if (!next) throw new Error("ai script exhausted");
        return next;
      },
      fetchBrainContext: async () => ({}),
      getCurriculumFocus: async () => null,
      async runWriteTool(name, args, ctx) {
        sent.push({ effectKey: ctx.effectKey, type: String(args.type) });
        const replay = landed.get(ctx.effectKey);
        if (replay) return { proposed: true, recommendation_id: replay, status: "PENDING", idempotent_replay: true };
        const outcome = outcomes.shift() ?? "ok";
        if (outcome === "rejected") return { proposed: false, rejected: "cooldown", detail: "retry in 9 days" };
        if (outcome === "ambiguous-landed") {
          landed.set(ctx.effectKey, `rec-${landed.size + 1}`);
          return { error: "This operation was aborted", transport: true };
        }
        if (outcome === "ambiguous-lost") return { error: "fetch failed", transport: true };
        const id = `rec-${landed.size + 1}`;
        landed.set(ctx.effectKey, id);
        return { proposed: true, recommendation_id: id, status: "PENDING" };
      },
    });
    const run = (eventId: string, beatIndex = 4) =>
      orchestrator.runTurn({
        sessionId: SESSION,
        learnerId: LEARNER,
        observation: makeObservation({ recentMissStreak: 0, beatIndex }),
        receipt: { source: "lesson_shell_step", eventId },
        getDefinition: getTutorDefinition,
      });
    return { h, sent, landed, run, setScript: (s: AiTurnResult[]) => (script = [...s]) };
  }

  it("the re-request after an ambiguous (landed) outcome goes out under the SAME identity, resolves to the replay and is counted once", async () => {
    const x = makeAmbiguityHarness(["ambiguous-landed"]);
    x.setScript([proposeCall("tutor_strategy_change"), proposeCall("preferred_surface_change"), advance]);
    const result = await x.run("verdict-c05-fix5-a");
    assert.ok(!("error" in result) && result.kind === "action", JSON.stringify(result));
    assert.equal(x.sent.length, 2, "two outbound calls: the ambiguous one and its re-send");
    assert.equal(x.sent[1].effectKey, x.sent[0].effectKey, "the re-request re-sent the SAME idempotency identity");
    const first = (x.h.aiCalls[1].tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.equal(first.transport, true, "the model saw the ambiguous outcome flagged");
    assert.equal(typeof first.error, "string");
    const second = (x.h.aiCalls[2].tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.equal(second.proposed, true);
    assert.equal(second.idempotent_replay, true, "resolved to the record the service already held");
    assert.equal(second.recommendation_id, "rec-1");
    assert.equal(x.landed.size, 1, "ONE durable proposal");
    assert.equal(x.h.savedStates.at(-1)?.writes.proposals, 1, "counted exactly once");
  });

  it("the re-request after an ambiguous (nothing landed) outcome goes out under the SAME identity and files once", async () => {
    const x = makeAmbiguityHarness(["ambiguous-lost", "ok"]);
    x.setScript([proposeCall("tutor_strategy_change"), proposeCall("tutor_strategy_change"), advance]);
    const result = await x.run("verdict-c05-fix5-b");
    assert.ok(!("error" in result) && result.kind === "action", JSON.stringify(result));
    assert.equal(x.sent.length, 2);
    assert.equal(x.sent[1].effectKey, x.sent[0].effectKey);
    const second = (x.h.aiCalls[2].tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.deepEqual(second, { proposed: true, recommendation_id: "rec-1", status: "PENDING" });
    assert.equal(x.landed.size, 1);
    assert.equal(x.h.savedStates.at(-1)?.writes.proposals, 1);
  });

  it("a structured policy refusal is NOT ambiguous: nothing landed, the identity advances as before", async () => {
    const x = makeAmbiguityHarness(["rejected", "ok"]);
    x.setScript([proposeCall("tutor_strategy_change"), proposeCall("preferred_surface_change"), advance]);
    const result = await x.run("verdict-c05-fix5-c");
    assert.ok(!("error" in result) && result.kind === "action", JSON.stringify(result));
    assert.equal(x.sent.length, 2);
    assert.notEqual(x.sent[1].effectKey, x.sent[0].effectKey, "a refused identity is settled; the next call is a new one");
    assert.equal(x.h.savedStates.at(-1)?.writes.proposals, 1);
  });

  it("an ambiguous outcome the model never re-requests reserves the cap slot for later turns of the session (the next turn's proposal is refused at the fence, no second call goes out)", async () => {
    const x = makeAmbiguityHarness(["ambiguous-landed"]);
    x.setScript([proposeCall("tutor_strategy_change"), advance]);
    const t1 = await x.run("verdict-c05-fix5-d1", 4);
    assert.ok(!("error" in t1) && t1.kind === "action", JSON.stringify(t1));
    assert.equal(x.h.savedStates.at(-1)?.writes.proposals, 0, "nothing confirmed, nothing counted");
    assert.equal(x.sent.length, 1);

    x.setScript([proposeCall("preferred_surface_change"), advance]);
    const t2 = await x.run("verdict-c05-fix5-d2", 5);
    assert.ok(!("error" in t2) && t2.kind === "action", JSON.stringify(t2));
    assert.equal(x.sent.length, 1, "no second outbound proposal beside a possibly-landed one");
    const fedBack = (x.h.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.ok(String(fedBack.error).includes("proposal cap reached"), JSON.stringify(fedBack));
    assert.equal(x.h.savedStates.at(-1)?.writes.proposals, 0);
    assert.equal(x.landed.size, 1, "the one durable proposal stays the only one");
  });
});
