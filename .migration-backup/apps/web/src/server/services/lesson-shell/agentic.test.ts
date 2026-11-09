/**
 * Phase 9 — resolveAgenticForPrepare (server-side availability resolution).
 *
 * The prepare path must NEVER break or lie because of the agent: an
 * unconfigured TUTOR_SVC_URL, a dead service, a non-2xx, or a malformed
 * body all resolve to the honest { available: false, reason: "tutor-svc
 * unreachable" } (or the server's own withheld reason) — and only an
 * explicit server `available: true` with a usable route ever advertises
 * the agentic path.
 */
import { describe, expect, it, vi } from "vitest";
import { resolveAgenticForPrepare } from "./agentic";

const ENV = {
  TUTOR_SVC_URL: "http://tutor.internal:3002",
  INTERNAL_SERVICE_TOKEN: "internal-test-token",
  NODE_ENV: "test",
};

function fetchReturning(status: number, body: unknown) {
  return vi.fn(async () => ({ ok: status >= 200 && status < 300, status, json: async () => body })) as unknown as typeof fetch;
}

describe("resolveAgenticForPrepare", () => {
  it("is honestly unavailable when TUTOR_SVC_URL is not configured (no fetch attempted)", async () => {
    const fetchImpl = fetchReturning(200, {});
    const result = await resolveAgenticForPrepare("nova", {
      fetchImpl,
      env: { INTERNAL_SERVICE_TOKEN: "t" },
    });
    expect(result).toEqual({ available: false, reason: "tutor-svc unreachable" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("asks tutor-svc with the service token and maps an available answer", async () => {
    const fetchImpl = fetchReturning(200, {
      available: true,
      reason: "tutor agent available",
      reasonCode: "available",
      profileVersion: "nova-agent-v1",
      sessionRoute: "/api/tutor/agent/session",
    });
    const result = await resolveAgenticForPrepare("nova", { fetchImpl, env: ENV });
    expect(result).toEqual({
      available: true,
      sessionRoute: "/api/tutor/agent/session",
      profileVersion: "nova-agent-v1",
    });
    const [url, init] = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://tutor.internal:3002/api/tutor/agent/availability?tutorKey=nova");
    expect((init.headers as Record<string, string>)["x-service-token"]).toBe("internal-test-token");
  });

  it("carries the server's honest withheld reason through", async () => {
    const fetchImpl = fetchReturning(200, {
      available: false,
      reason: 'tutor "nova" is paused by an operator',
      reasonCode: "tutor_paused",
      profileVersion: "nova-agent-v1",
    });
    const result = await resolveAgenticForPrepare("nova", { fetchImpl, env: ENV });
    expect(result).toEqual({ available: false, reason: 'tutor "nova" is paused by an operator' });
  });

  it("treats non-2xx, malformed bodies and thrown fetches as unreachable — never available", async () => {
    for (const fetchImpl of [
      fetchReturning(503, { error: "nope" }),
      fetchReturning(200, null),
      // available:true but no usable route → NOT advertised (fail-closed).
      fetchReturning(200, { available: true }),
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }) as unknown as typeof fetch,
    ]) {
      const result = await resolveAgenticForPrepare("nova", { fetchImpl, env: ENV });
      expect(result.available).toBe(false);
      expect("sessionRoute" in result).toBe(false);
    }
  });
});
