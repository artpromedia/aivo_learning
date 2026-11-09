/**
 * Tutor-memories client (Design: AIVO Parent Educator Review spec §1).
 *
 * Pins the wire contract with a faked fetch: exact BFF tutor-proxy URLs
 * (no other transport — the surface has NO local fallback), Result mapping
 * for the bare tutor-svc payloads, honest error Results for the
 * quiet-surface setup codes, and the unavailability classifier the page
 * uses to choose its honest empty state.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteTutorMemory,
  isMemorySurfaceUnavailable,
  listTutorMemories,
} from "./tutor-memories";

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

describe("listTutorMemories", () => {
  it("GETs the BFF tutor proxy path and maps the bare payload", async () => {
    const memories = [
      {
        id: "m1",
        tutorKey: "nova",
        kind: "strategy_preference",
        content: "Fraction bars help",
        createdAt: "2026-08-01T10:00:00.000Z",
        expiresAt: "2027-01-28T10:00:00.000Z",
      },
    ];
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 200, body: { memories } })));
    const result = await listTutorMemories("learner-1");
    expect(result.status).toBe("success");
    expect(result.data?.memories).toEqual(memories);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/memories/learner-1");
    expect(calls[0].init.method).toBe("GET");
  });

  it("percent-encodes the learner id", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 200, body: { memories: [] } })));
    await listTutorMemories("l/1?x");
    expect(calls[0].url).toContain("l%2F1%3Fx");
  });

  it("passes the BFF's SERVICE_UNCONFIGURED envelope through without any fallback fetch", async () => {
    vi.stubGlobal(
      "fetch",
      fakeFetch(() => ({
        status: 503,
        body: { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "no url" } },
      })),
    );
    const result = await listTutorMemories("l1");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("SERVICE_UNCONFIGURED");
    // Quiet-surface contract: the ONE call is the BFF; nothing else is tried
    // and no fabricated memory list appears.
    expect(calls).toHaveLength(1);
  });

  it("returns an honest NETWORK error when the transport dies", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => new Error("boom")));
    const result = await listTutorMemories("l1");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("NETWORK");
  });
});

describe("deleteTutorMemory", () => {
  it("DELETEs the exact row path and maps { deleted, id }", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 200, body: { deleted: true, id: "m1" } })));
    const result = await deleteTutorMemory("learner-1", "m1");
    expect(result.status).toBe("success");
    expect(result.data).toEqual({ deleted: true, id: "m1" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/bff/tutor/api/tutor/agent/memories/learner-1/m1");
    expect(calls[0].init.method).toBe("DELETE");
    expect(calls[0].init.body).toBeUndefined();
  });

  it("maps a tutor-svc 404 to an honest SVC_404 error (no fake deletion)", async () => {
    vi.stubGlobal("fetch", fakeFetch(() => ({ status: 404, body: { error: "Memory not found" } })));
    const result = await deleteTutorMemory("l1", "gone");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("SVC_404");
    expect(result.error?.message).toBe("Memory not found");
  });
});

describe("isMemorySurfaceUnavailable", () => {
  it("classifies exactly the setup-degrade codes as quiet-surface", () => {
    for (const code of ["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]) {
      expect(isMemorySurfaceUnavailable({ code })).toBe(true);
    }
    expect(isMemorySurfaceUnavailable({ code: "SVC_404" })).toBe(false);
    expect(isMemorySurfaceUnavailable({ code: "NETWORK" })).toBe(false);
    expect(isMemorySurfaceUnavailable(undefined)).toBe(false);
  });
});
