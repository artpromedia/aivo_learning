/**
 * Phase 9 — agent-session API layer (lib/api/lesson-shell.ts).
 *
 * The canonical agent path is reached ONLY through the server-advertised
 * `sessionRoute` (PrepareLessonResponse.agentic) via the BFF tutor proxy.
 * These tests pin the wire shape with a faked fetch: exact BFF URLs, JSON
 * bodies, honest error Results on refusal/transport failure (never a
 * fabricated session), and the route-shape guard that keeps a malformed
 * server value from becoming an arbitrary fetch target.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeAgentSession,
  openAgentSession,
  sendAgentObservation,
  type AgentObservationInput,
} from "@/lib/api/lesson-shell";

const ROUTE = "/api/tutor/agent/session";

type Call = { url: string; init: RequestInit };
let calls: Call[];

function fakeFetch(handler: (url: string) => { status: number; body: unknown } | Error) {
  return vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const out = handler(url);
    if (out instanceof Error) throw out;
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      json: async () => out.body,
    } as Response;
  });
}

const OBSERVATION: AgentObservationInput = {
  beatIndex: 3,
  totalBeats: 8,
  beatKind: "check",
  prompt: "What is 3/4 of 8?",
  learnerResponse: "6",
  secondsOnBeat: 21,
  // The verdict travels as a receipt the server resolves itself (A06).
  receipt: {
    kind: "lesson_shell_step",
    lessonSessionId: "sess-1",
    stepId: "s-check",
    clientEventId: "evt-9:verdict",
  },
};

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("openAgentSession", () => {
  it("POSTs the open body to the BFF tutor proxy at the server-advertised route", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({ status: 200, body: { sessionId: "agent-1", tutorKey: "nova", rung: "full" } })),
    );
    const result = await openAgentSession(ROUTE, {
      learnerId: "l1",
      tutorKey: "nova",
      lessonRunId: "shell-9",
    });
    expect(result.status).toBe("success");
    expect(result.data?.sessionId).toBe("agent-1");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/session/open");
    expect(calls[0].init.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      learnerId: "l1",
      tutorKey: "nova",
      lessonRunId: "shell-9",
    });
  });

  it("F06c: optional context fields serialize ONLY when provided — never fabricated", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({ status: 200, body: { sessionId: "agent-2", tutorKey: "nova" } })),
    );
    // A caller that genuinely HOLDS the facts can declare them…
    await openAgentSession(ROUTE, {
      learnerId: "l1",
      tutorKey: "nova",
      lessonRunId: "shell-9",
      deliveryLevel: "5",
      gradeBand: "5",
      consents: { aiPersonalization: true },
    });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      learnerId: "l1",
      tutorKey: "nova",
      lessonRunId: "shell-9",
      deliveryLevel: "5",
      gradeBand: "5",
      consents: { aiPersonalization: true },
    });
    // …and a caller that does not know sends NOTHING extra: absent keys are
    // absent on the wire (the server's fail-closed consent default stands).
    await openAgentSession(ROUTE, { learnerId: "l1", tutorKey: "nova", lessonRunId: "shell-9" });
    const bare = JSON.parse(String(calls[1].init.body)) as Record<string, unknown>;
    expect(bare).toEqual({ learnerId: "l1", tutorKey: "nova", lessonRunId: "shell-9" });
    expect("consents" in bare).toBe(false);
    expect("deliveryLevel" in bare).toBe(false);
    expect("gradeBand" in bare).toBe(false);
  });

  it("F06a: the open result carries the server's typed profileState through", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({
        status: 200,
        body: { sessionId: "agent-3", tutorKey: "nova", profileState: "not_assessed" },
      })),
    );
    const result = await openAgentSession(ROUTE, { learnerId: "l1", tutorKey: "nova" });
    expect(result.status).toBe("success");
    expect(result.data?.profileState).toBe("not_assessed");
  });

  it("returns the server's refusal as an honest error Result (403 gate)", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({
        status: 403,
        body: { error: "agentic mode is not enabled: flag off", code: "AGENTIC_DISABLED" },
      })),
    );
    const result = await openAgentSession(ROUTE, { learnerId: "l1", tutorKey: "nova" });
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("SVC_403");
    expect(result.error?.message).toMatch(/agentic mode is not enabled/);
  });

  it("maps a transport failure to a NETWORK error, never a fake session", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => new Error("boom")));
    const result = await openAgentSession(ROUTE, { learnerId: "l1", tutorKey: "nova" });
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("NETWORK");
  });

  it("rejects a malformed server route WITHOUT fetching (shape guard)", async () => {
    const spy = fakeFetch(() => ({ status: 200, body: {} }));
    vi.stubGlobal("fetch", spy);
    for (const bad of ["https://evil.example/x", "api/tutor/agent/session", "/a b", ""]) {
      const result = await openAgentSession(bad, { learnerId: "l1", tutorKey: "nova" });
      expect(result.status).toBe("error");
      expect(result.error?.code).toBe("AGENT_ROUTE_INVALID");
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("sendAgentObservation", () => {
  it("POSTs the typed observation to {route}/{id}/turn and returns the decision", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({
        status: 200,
        body: {
          kind: "action",
          action: { kind: "say", text: "Nice thinking!" },
          effect: "non_structural",
          reason: null,
          rung: "full",
          seq: 1,
          latencyMs: 40,
        },
      })),
    );
    const result = await sendAgentObservation(ROUTE, "agent 1", {
      learnerId: "l1",
      observation: OBSERVATION,
    });
    expect(result.status).toBe("success");
    expect(result.data?.kind).toBe("action");
    expect(result.data?.action?.kind).toBe("say");
    // Session id is URL-encoded into the path.
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/session/agent%201/turn");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      learnerId: "l1",
      observation: OBSERVATION,
    });
  });
});

describe("closeAgentSession", () => {
  it("POSTs the close reason to {route}/{id}/close", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({ status: 200, body: { status: "closed", sessionId: "agent-1" } })),
    );
    const result = await closeAgentSession(ROUTE, "agent-1", { reason: "player_done" });
    expect(result.status).toBe("success");
    expect(result.data?.status).toBe("closed");
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/session/agent-1/close");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ reason: "player_done" });
  });

  it("close failures surface as errors the caller can swallow (best-effort)", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => new Error("offline")));
    const result = await closeAgentSession(ROUTE, "agent-1");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("NETWORK");
  });
});
