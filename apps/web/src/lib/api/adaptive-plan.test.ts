import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTodayPlan, startPlanItem } from "./adaptive-plan";

afterEach(() => vi.unstubAllGlobals());

describe("Today plan resume read", () => {
  it("requests the bare plan route with the resume + lesson-studio opt-in headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "success",
      data: { state: "live", data: null },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await fetchTodayPlan(new AbortController().signal);
    // The URL stays the bare canonical path every earlier build (and the
    // browser-edge e2e contract mocks) address; the additive opt-ins ride
    // the headers the route equally accepts (see its Vary header).
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/learn/plan/today");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-aivo-today-resume": "1",
      "x-aivo-today-lesson-studio": "1",
    });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("builds the start mutation on the plain plan path (no query mid-path)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "success",
      data: { receipt: { id: "op", kind: "plan.item.start", actor: "learner", at: "2026-01-01T00:00:00.000Z" } },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await startPlanItem("plan_1", "review:rc1");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/learn/plan/today/items/review%3Arc1/start");
  });
});
