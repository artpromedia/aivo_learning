/**
 * TAP-15 — the web-embedded agentic chat loop honors per-tutor operator
 * governance (tutor-svc pause/kill switch) WITHOUT breaking default chat.
 *
 *  - killed/paused tutor → NO model call; the localized canned floor answers;
 *    the decision trace records an honest deterministic_fallback receipt.
 *  - probe outage / no TUTOR_SVC_URL / available:true → embedded, unchanged
 *    (fail-open: a governance-probe outage must never take chat down).
 *  - verdicts are cached in-process (15s per tutorKey) so a chatty learner
 *    costs one probe per window, not one per turn.
 *  - serving-receipt parity: LLM-served turns stamp hosted_fallback + the
 *    opaque `hosted` family and the central routing receipt (CC-06 — the web
 *    never holds a vendor model id); canned turns stamp deterministic_fallback
 *    + why.
 *
 * All probes use a fake fetch — never a live call.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";

const generateMock = vi.fn(
  async (_opts: { system: string; prompt: string; maxTokens: number }) => ({
    text: "A fraction is one part of a whole, like one slice of a pizza.",
    grounded: false,
    model: "hosted",
    // Central routing receipt (CC-06) — a CONTRACT-VALID hosted-fallback answer, exactly as
    // brain/llm.ts would return it: the opaque `hosted` family (never a vendor id) and NO
    // version hash (a hosted answer carries none). aiSvcClient.parseAttribution accepts this shape.
    attribution: {
      route: "hosted-fallback" as const,
      requestId: "req-mock",
      schemaVersion: "aivo.brain-generate.v1",
      receiptId: "55555555-5555-4555-8555-555555555555",
      modelFamily: "hosted",
      modelVersionHash: null,
      promptVersion: "web-brain/v1",
      fallbackClass: "self_hosted_unconfigured" as const,
      fallbackReasonHash: null,
      servingStage: null,
      cacheHit: false,
      tenantAuthorization: "verified-learner-scope" as const,
    },
  }),
);

vi.mock("../brain/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../brain/llm")>();
  return {
    ...actual,
    hasModelAccess: () => true,
    generate: (opts: { system: string; prompt: string; maxTokens: number }) => generateMock(opts),
  };
});

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { decisionTraces } from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { runTutorTurn } from "../brain/orchestrator";
import { cannedUtterance } from "../brain/canned";
import type { AgentAction } from "../brain/tutors";
import {
  resolveTutorGovernance,
  __resetTutorGovernanceCache,
} from "../brain/agentGovernance";

const ENV = {
  TUTOR_SVC_URL: "http://tutor.internal:3002",
  INTERNAL_SERVICE_TOKEN: "internal-test-token",
  NODE_ENV: "test",
};

function availabilityFetch(status: number, body: unknown) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })) as unknown as typeof fetch;
}

const KILLED_BODY = {
  available: false,
  reason: 'tutor "nova" is disabled by an operator kill switch',
  reasonCode: "tutor_kill_switch",
  profileVersion: "nova-agent-v1",
};
const PAUSED_BODY = {
  available: false,
  reason: 'tutor "nova" is paused by an operator',
  reasonCode: "tutor_paused",
  profileVersion: "nova-agent-v1",
};
const AVAILABLE_BODY = {
  available: true,
  reason: "tutor agent available",
  reasonCode: "available",
  profileVersion: "nova-agent-v1",
  sessionRoute: "/api/tutor/agent/session",
};

// ─────────────────────────────────────────────────────────────────────────────
// Unit — resolveTutorGovernance (deps injected; no globals touched)
// ─────────────────────────────────────────────────────────────────────────────

describe("resolveTutorGovernance", () => {
  beforeEach(() => __resetTutorGovernanceCache());

  it("no TUTOR_SVC_URL → embedded with NO probe at all (default topology unchanged)", async () => {
    const fetchImpl = availabilityFetch(200, KILLED_BODY);
    const g = await resolveTutorGovernance("nova", { fetchImpl, env: { INTERNAL_SERVICE_TOKEN: "t" } });
    expect(g).toEqual({ mode: "embedded" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("probes the availability endpoint with the service token", async () => {
    const fetchImpl = availabilityFetch(200, AVAILABLE_BODY);
    await resolveTutorGovernance("nova", { fetchImpl, env: ENV });
    const [url, init] = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://tutor.internal:3002/api/tutor/agent/availability?tutorKey=nova");
    expect((init.headers as Record<string, string>)["x-service-token"]).toBe("internal-test-token");
  });

  it("maps tutor_kill_switch → tutor-killed with the operator reason", async () => {
    const g = await resolveTutorGovernance("nova", { fetchImpl: availabilityFetch(200, KILLED_BODY), env: ENV });
    expect(g).toEqual({
      mode: "tutor-killed",
      reason: 'tutor "nova" is disabled by an operator kill switch',
      profileVersion: "nova-agent-v1",
    });
  });

  it("maps tutor_paused → tutor-paused", async () => {
    const g = await resolveTutorGovernance("nova", { fetchImpl: availabilityFetch(200, PAUSED_BODY), env: ENV });
    expect(g.mode).toBe("tutor-paused");
    expect(g.reason).toMatch(/paused/);
  });

  it("available:true and gate-off reasons all stay embedded (those codes govern the agent-session path)", async () => {
    for (const body of [
      AVAILABLE_BODY,
      { available: false, reason: "rollout flag off", reasonCode: "flag_off" },
      { available: false, reason: "no verified scorecard", reasonCode: "evidence_gate" },
      { available: false, reason: "no active profile", reasonCode: "no_profile" },
    ]) {
      __resetTutorGovernanceCache();
      const g = await resolveTutorGovernance("nova", { fetchImpl: availabilityFetch(200, body), env: ENV });
      expect(g.mode).toBe("embedded");
    }
  });

  it("fails OPEN to embedded on non-2xx, malformed bodies and transport errors", async () => {
    for (const fetchImpl of [
      availabilityFetch(503, { error: "nope" }),
      availabilityFetch(200, null),
      vi.fn(async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch,
      vi.fn(async () => { throw Object.assign(new Error("timeout"), { name: "TimeoutError" }); }) as unknown as typeof fetch,
    ]) {
      __resetTutorGovernanceCache();
      const g = await resolveTutorGovernance("nova", { fetchImpl, env: ENV });
      expect(g.mode).toBe("embedded");
    }
  });

  it("caches the verdict per tutorKey for 15s, then re-probes", async () => {
    let t = 0;
    const now = () => t;
    const fetchImpl = availabilityFetch(200, PAUSED_BODY);
    expect((await resolveTutorGovernance("nova", { fetchImpl, env: ENV, now })).mode).toBe("tutor-paused");
    t = 10_000; // within TTL → cache hit, no re-probe
    expect((await resolveTutorGovernance("nova", { fetchImpl, env: ENV, now })).mode).toBe("tutor-paused");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // A different tutor is a different cache line.
    await resolveTutorGovernance("sage", { fetchImpl, env: ENV, now });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    t = 15_001; // nova's entry expired → re-probe
    await resolveTutorGovernance("nova", { fetchImpl, env: ENV, now });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Integration — the orchestrator turn path honors the verdict
// ─────────────────────────────────────────────────────────────────────────────

describe("runTutorTurn — TAP-15 governance gate + serving receipt", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  beforeEach(() => {
    __resetTutorGovernanceCache();
    generateMock.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.TUTOR_SVC_URL;
    delete process.env.INTERNAL_SERVICE_TOKEN;
  });

  const turnInput = (message: string) => ({
    tenantId: T,
    learnerId: "liam",
    learnerName: "Liam",
    goal: { skillId: "oa.7", subject: "math", targetMastery: 0.8 }, // math → nova
    observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false },
    learnerMessage: message,
  });

  async function outcomeOf(traceId: string): Promise<Record<string, unknown>> {
    const [row] = await db.select().from(decisionTraces).where(eq(decisionTraces.id, traceId));
    return row.outcome as Record<string, unknown>;
  }

  it("killed tutor → no model call, the canned floor answers, honest deterministic receipt", async () => {
    process.env.TUTOR_SVC_URL = ENV.TUTOR_SVC_URL;
    const probe = availabilityFetch(200, KILLED_BODY);
    vi.stubGlobal("fetch", probe);

    const d = await runTutorTurn(db, turnInput("what is a fraction?"));

    expect(generateMock).not.toHaveBeenCalled();
    expect(probe).toHaveBeenCalledTimes(1);
    // The existing localized canned floor, verbatim — chat still answers.
    expect(d.utterance).toBe(cannedUtterance("en", d.action as AgentAction, "Liam"));
    expect(d.rung).toBe("deterministic");

    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("deterministic_fallback");
    expect(outcome.servingReason).toBe("tutor_kill_switch");
    expect(outcome.governance).toMatchObject({
      mode: "tutor-killed",
      reason: 'tutor "nova" is disabled by an operator kill switch',
      profileVersion: "nova-agent-v1",
    });
  });

  it("paused tutor → likewise, with the paused reason", async () => {
    process.env.TUTOR_SVC_URL = ENV.TUTOR_SVC_URL;
    vi.stubGlobal("fetch", availabilityFetch(200, PAUSED_BODY));

    const d = await runTutorTurn(db, turnInput("can you help me?"));

    expect(generateMock).not.toHaveBeenCalled();
    expect(d.utterance).toBe(cannedUtterance("en", d.action as AgentAction, "Liam"));

    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("deterministic_fallback");
    expect(outcome.servingReason).toBe("tutor_paused");
    expect(outcome.governance).toMatchObject({ mode: "tutor-paused" });
  });

  it("probe timeout/error → fail-open embedded; the model serves as before", async () => {
    process.env.TUTOR_SVC_URL = ENV.TUTOR_SVC_URL;
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));

    const d = await runTutorTurn(db, turnInput("what is a fraction?"));

    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(d.utterance).toContain("fraction");
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("hosted_fallback");
    expect(outcome.servingModel).toBe("hosted");
  });

  it("no TUTOR_SVC_URL → no probe at all; LLM-served turn stamps hosted_fallback + model id", async () => {
    const probe = vi.fn(async () => { throw new Error("must not be called"); });
    vi.stubGlobal("fetch", probe);

    const d = await runTutorTurn(db, turnInput("what is a fraction?"));

    expect(probe).not.toHaveBeenCalled(); // default topology: nothing to probe
    expect(generateMock).toHaveBeenCalledTimes(1);
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("hosted_fallback");
    expect(outcome.servingModel).toBe("hosted");
    // The central routing receipt rides on the decision trace — opaque family, receipt id, no version hash.
    expect(outcome.routing).toMatchObject({
      route: "hosted-fallback",
      modelFamily: "hosted",
      receiptId: "55555555-5555-4555-8555-555555555555",
      requestId: "req-mock",
      fallbackClass: "self_hosted_unconfigured",
      modelVersionHash: null,
    });
    expect(JSON.stringify(outcome)).not.toContain("mock-model");
    expect(outcome.governance).toBeUndefined();
  });

  it("available:true → embedded, behavior unchanged", async () => {
    process.env.TUTOR_SVC_URL = ENV.TUTOR_SVC_URL;
    const probe = availabilityFetch(200, AVAILABLE_BODY);
    vi.stubGlobal("fetch", probe);

    const d = await runTutorTurn(db, turnInput("what is a fraction?"));

    expect(probe).toHaveBeenCalledTimes(1);
    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(d.utterance).toContain("fraction");
    expect((await outcomeOf(d.traceId)).servingMode).toBe("hosted_fallback");
  });

  it("cache honored — a second turn within 15s does not re-probe", async () => {
    process.env.TUTOR_SVC_URL = ENV.TUTOR_SVC_URL;
    const probe = availabilityFetch(200, KILLED_BODY);
    vi.stubGlobal("fetch", probe);

    const first = await runTutorTurn(db, turnInput("first question"));
    const second = await runTutorTurn(db, turnInput("second question"));

    expect(probe).toHaveBeenCalledTimes(1); // one probe window, two turns
    expect(generateMock).not.toHaveBeenCalled();
    expect((await outcomeOf(first.traceId)).servingReason).toBe("tutor_kill_switch");
    expect((await outcomeOf(second.traceId)).servingReason).toBe("tutor_kill_switch");
  });
});
