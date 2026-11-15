/**
 * D2 (owner accepted the recommended default on 2026-11-15): listCalendarEvents
 * sends a real YYYY-MM month to family-svc and reads the month object; any
 * other value keeps the old bare-array read (no month sent).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubFetch(data: unknown): { urls: string[] } {
  const urls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      urls.push(String(input));
      return { ok: true, status: 200, json: async () => data } as unknown as Response;
    }),
  );
  return { urls };
}

const EVENT = { id: "s1", learnerId: "l1", title: "math session", kind: "ai_lesson", startsAt: "2026-03-02T10:00:00.000Z", endsAt: null, color: "#6366f1" };

describe("listCalendarEvents month query", () => {
  it("sends month=YYYY-MM and reads the events of the month object", async () => {
    const { urls } = stubFetch({ month: "2026-03", events: [EVENT], truncated: false });
    const r = await api.listCalendarEvents("l1", "2026-03");
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("/api/family/learners/l1/calendar?month=2026-03");
    expect(r.status).toBe("success");
    expect(r.data).toEqual([EVENT]);
  });

  it("a non-month value sends no month and reads the bare array (old contract)", async () => {
    const { urls } = stubFetch([EVENT]);
    const r = await api.listCalendarEvents("l1", "current");
    expect(urls[0]).toMatch(/\/api\/family\/learners\/l1\/calendar$/);
    expect(r.data).toEqual([EVENT]);
  });
});
