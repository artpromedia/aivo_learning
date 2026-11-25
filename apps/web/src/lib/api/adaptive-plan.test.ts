import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTodayPlan } from "./adaptive-plan";

afterEach(() => vi.unstubAllGlobals());

describe("Today plan resume read", () => {
  it("requests the client-facing plan route with resume enabled", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "success",
      data: { state: "live", data: null },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await fetchTodayPlan(new AbortController().signal);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/learn/plan/today?resume=1&lessonStudio=1");
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
