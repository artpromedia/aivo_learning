import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";

const { canRead, persist } = vi.hoisted(() => ({ canRead: vi.fn(), persist: vi.fn() }));
vi.mock("@/server/core/http", () => ({
  guard: (run: () => Promise<Response>) => run(),
  authorize: async () => ({ actor: { tenantId: "school" } }),
  fail: (code: string, message: string, status: number) => NextResponse.json({ code, message }, { status }),
  ok: (data: unknown) => NextResponse.json(data),
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/core/scope", () => ({ assertCanReadLearner: canRead }));
vi.mock("@/server/services/iep/ingestion", () => ({ persistDraftFromAccepted: persist }));
vi.mock("@/server/services/iep/cutover", () => ({ assertLegacyIepWritesAllowed: async () => {} }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ accessToken: "test" }) }));
vi.mock("@/lib/services/registry", () => ({ serviceBaseUrl: () => "https://assessment.invalid" }));
vi.mock("@/lib/services/auth", () => ({ mintServiceToken: vi.fn() }));

const params = Promise.resolve({ ingestionId: "00000000-0000-4000-8000-000000000001" });
const read = (decision: string, draftProfileId?: string) => Response.json({
  learnerId: "learner", reviewToken: "a".repeat(64), draftProfileId,
  items: [{ id: "keep", decision: "accepted" }, { id: "other", decision }],
});
const run = () => POST(new Request("https://app.invalid", {
  method: "POST", body: JSON.stringify({ reviewDate: "2027-01-20" }),
}), { params });

beforeEach(() => {
  canRead.mockResolvedValue(true);
  persist.mockImplementation(async (_db, _actor, _input, finalize) => {
    await finalize();
    return { profileId: "saved" };
  });
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe("IEP import review boundary", () => {
  it.each(["pending", "unknown"])("refuses a %s item before a draft write", async (decision) => {
    vi.mocked(fetch).mockResolvedValueOnce(read(decision));
    const response = await run();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "REVIEW_INCOMPLETE" });
    expect(persist).not.toHaveBeenCalled();
  });
  it("checks learner access before revealing the review state", async () => {
    canRead.mockResolvedValue(false);
    vi.mocked(fetch).mockResolvedValueOnce(read("pending"));
    expect((await run()).status).toBe(403);
    expect(persist).not.toHaveBeenCalled();
  });
  it.each([["review_changed", "REVIEW_CHANGED"], ["review_incomplete", "REVIEW_INCOMPLETE"]])(
    "keeps the service conflict %s distinct", async (code, publicCode) => {
      vi.mocked(fetch).mockResolvedValueOnce(read("rejected"))
        .mockResolvedValueOnce(Response.json({ code }, { status: 409 }));
      const response = await run();
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: publicCode });
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );
  it("forwards the exact token and excludes rejected claims, then replays the pointer", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(read("rejected"))
      .mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(read("rejected", "saved"));
    expect((await run()).status).toBe(200);
    expect(persist.mock.calls[0]![2].acceptedItems).toEqual([{ id: "keep", decision: "accepted" }]);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1]![1]?.body))).toEqual({ expectedReview: "a".repeat(64) });
    expect((await run()).status).toBe(200);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
