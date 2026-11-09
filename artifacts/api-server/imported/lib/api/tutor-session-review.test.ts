/**
 * Tutor session-review client (Spec 4 — Design: AIVO Parent Educator Review).
 *
 * Pins the wire contract with a faked fetch: exact BFF tutor-proxy URLs
 * (no other transport — the agent surface has NO local fallback), Result
 * mapping for the bare tutor-svc payloads, honest error Results for the
 * quiet-surface codes, and the quiet classifier the panels use to render an
 * honest absence (unwired topology, or a session that never had an agent).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isTutorReviewQuiet,
  listTutorSessionActions,
  listTutorSessionEvidence,
} from "./tutor-session-review";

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

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listTutorSessionActions", () => {
  it("GETs the BFF tutor proxy path and maps the bare payload", async () => {
    const body = {
      sessionId: "agent-1",
      tutorKey: "nova",
      profileVersion: "1.2.0",
      servedTier: "full",
      count: 1,
      actions: [{ seq: 1, kind: "advance", what: "", at: null, tier: "full", fallback: false }],
    };
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 200, body })));
    const result = await listTutorSessionActions("lesson-1");
    expect(result.status).toBe("success");
    expect(result.status === "success" && result.data).toEqual(body);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/sessions/lesson-1/actions");
    expect(calls[0].init.method).toBe("GET");
  });

  it("maps upstream failures to typed SVC_ codes and network death to NETWORK", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 503, body: { error: "unconfigured" } })));
    const svc = await listTutorSessionActions("lesson-1");
    expect(svc.status).toBe("error");
    expect(svc.status === "error" && svc.error?.code).toBe("SVC_503");

    vi.stubGlobal("fetch", fakeFetch(() => new Error("dead")));
    const net = await listTutorSessionActions("lesson-1");
    expect(net.status === "error" && net.error?.code).toBe("NETWORK");
  });
});

describe("listTutorSessionEvidence", () => {
  it("GETs the BFF tutor proxy evidence path", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({ status: 200, body: { sessionId: "agent-1", count: 0, evidence: [] } })),
    );
    const result = await listTutorSessionEvidence("lesson-1");
    expect(result.status).toBe("success");
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/sessions/lesson-1/evidence");
  });
});

describe("isTutorReviewQuiet", () => {
  it("classifies unwired-topology codes AND the typed no-agent 404 as quiet", () => {
    for (const code of ["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503", "SVC_404", "NOT_FOUND"]) {
      expect(isTutorReviewQuiet({ code })).toBe(true);
    }
    expect(isTutorReviewQuiet({ code: "SVC_500" })).toBe(false);
    expect(isTutorReviewQuiet({ code: "NETWORK" })).toBe(false);
    expect(isTutorReviewQuiet(undefined)).toBe(false);
  });
});
