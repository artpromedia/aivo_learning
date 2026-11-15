import { afterEach, describe, expect, it, vi } from "vitest";
import { listLearnersForParent } from "../index";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
describe("D10 authoritative roster (fetch fixtures, existing family endpoint)", () => {
  it.each([401, 403, 404, 500])("keeps HTTP %i as failure without falling back to an empty local roster", async (status) => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "unavailable" }), { status }));
    vi.stubGlobal("fetch", fetch);
    const result = await listLearnersForParent("parent-a", { authoritative: true });
    expect(result.status).toBe("error"); expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain("/api/bff/family/api/family/activity-feed/parent-a");
  });
  it.each([null, {}, { learners: null }, { learners: [{ id: "a" }] }])("does not call a malformed roster empty: %j", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body))));
    expect((await listLearnersForParent("a", { authoritative: true })).error?.code).toBe("SVC_PARSE");
  });
  it("accepts a verified empty roster", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ learners: [] }))));
    expect(await listLearnersForParent("a", { authoritative: true })).toEqual({ status: "success", data: [] });
  });
  it("adapts the canonical roster using the initiating parent", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ learners: [{ id: "a", name: "Sam Sample (K-5)" }] }))));
    const result = await listLearnersForParent("parent-a", { authoritative: true });
    expect(result.data?.[0]).toMatchObject({ id: "a", firstName: "Sam", lastName: "Sample", guardianIds: ["parent-a"] });
  });
  it("keeps family-svc's typed roster-read failure a failure, even with fixture fallback on", async () => {
    vi.useFakeTimers(); vi.stubEnv("NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK", "true");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: "temporarily_unavailable", code: "temporarily_unavailable", source: "learner_roster", retryable: true,
    }), { status: 503 })));
    const pending = listLearnersForParent("parent-a", { authoritative: true });
    await vi.advanceTimersByTimeAsync(600);
    const result = await pending;
    expect(result.status).toBe("error");
    expect(result.data).toBeUndefined();
  });
  it("keeps unavailable fixture fallback honest", async () => {
    vi.useFakeTimers(); vi.stubEnv("NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK", "true");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "SERVICE_UNCONFIGURED" } }), { status: 503 })));
    const pending = listLearnersForParent("a", { authoritative: true });
    await vi.advanceTimersByTimeAsync(600);
    expect((await pending).status).toBe("error");
  });
});

describe("parent BFF roster", () => {
  it("returns ROSTER_UNAVAILABLE instead of re-reading family-svc with an empty parent id", async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(
      JSON.stringify({ status: "error", error: { code: "ROSTER_UNAVAILABLE", message: "down" } }), { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const result = await listLearnersForParent("");
    expect(result.status).toBe("error");
    expect(result.error?.code).toBe("ROSTER_UNAVAILABLE");
    expect(fetch.mock.calls.some(([url]) => String(url).includes("activity-feed"))).toBe(false);
  });
});
