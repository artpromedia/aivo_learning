/**
 * Family learning-profile client — wire contract:
 *   • the read hits the BFF family-view path and resolves 404 (no revision
 *     yet) to success(null), an honest empty state;
 *   • acknowledge posts ONLY { decision, note? } — no levels can travel;
 *   • the typed failures: 409 revision_superseded (carrying the current
 *     revision facts) and 403 guardian-seat denial.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  acknowledgeFailure,
  acknowledgeProfileRevision,
  getFamilyLearningProfile,
} from "./family-learning-profile";
import type { Result } from "@/lib/contracts/types";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubFetch(responder: (url: string, init?: RequestInit) => { status: number; body: unknown }) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: unknown) => {
      const u = String(url);
      calls.push({ url: u, init: init as RequestInit });
      const { status, body } = responder(u, init as RequestInit);
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      } as unknown as Response;
    }),
  );
  return calls;
}

describe("getFamilyLearningProfile", () => {
  it("reads the BFF family-view path", async () => {
    const calls = stubFetch(() => ({
      status: 200,
      body: { learnerId: "l1", revisionId: "r1", profileVersion: 3, academicPlacements: [] },
    }));
    const r = await getFamilyLearningProfile("l1");
    expect(calls[0].url).toContain(
      "/api/bff/assessment/api/assessments/learner/l1/profile/family-view",
    );
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.revisionId).toBe("r1");
  });

  it("resolves 404 (no revision yet) to success(null) — an empty state, not an error", async () => {
    stubFetch(() => ({ status: 404, body: { error: "no_profile_revision" } }));
    const r = await getFamilyLearningProfile("l1");
    expect(r).toEqual({ status: "success", data: null });
  });

  it("keeps other failures as errors", async () => {
    stubFetch(() => ({ status: 500, body: {} }));
    const r = await getFamilyLearningProfile("l1");
    expect(r.status).toBe("error");
  });
});

describe("acknowledgeProfileRevision", () => {
  it("posts only the decision (and trimmed note) — never a placement", async () => {
    const calls = stubFetch(() => ({
      status: 200,
      body: {
        acknowledged: true,
        replayed: false,
        revisionId: "r1",
        profileVersion: 3,
        decision: "approved",
        guardianReviewStatus: "acknowledged",
      },
    }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(calls[0].url).toContain(
      "/api/bff/assessment/api/assessments/learner/l1/profile/revisions/r1/acknowledge",
    );
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ decision: "approved" });
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.guardianReviewStatus).toBe("acknowledged");

    await acknowledgeProfileRevision("l1", "r1", "changes_requested", "  the math level looks off  ");
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({
      decision: "changes_requested",
      note: "the math level looks off",
    });
    for (const call of calls) {
      const body = String(call.init?.body);
      expect(body).not.toContain("placement");
      expect(body).not.toContain("Level");
    }
  });

  it("percent-encodes ids", async () => {
    const calls = stubFetch(() => ({ status: 200, body: {} }));
    await acknowledgeProfileRevision("l 1", "r/1", "approved");
    expect(calls[0].url).toContain("/learner/l%201/profile/revisions/r%2F1/acknowledge");
  });
});

describe("acknowledgeFailure", () => {
  it("types the 409 revision_superseded conflict with the current revision facts", async () => {
    stubFetch(() => ({
      status: 409,
      body: { error: "revision_superseded", currentRevisionId: "r2", currentProfileVersion: 4 },
    }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(r.status).toBe("error");
    expect(acknowledgeFailure(r)).toEqual({
      kind: "superseded",
      currentRevisionId: "r2",
      currentProfileVersion: 4,
    });
  });

  it("types the 403 guardian-seat denial", async () => {
    stubFetch(() => ({ status: 403, body: { error: "guardian_seat_required" } }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(acknowledgeFailure(r)).toEqual({ kind: "seat_denied" });
  });

  it("returns null for success and for non-typed failures", async () => {
    const okResult: Result<null> = { status: "success", data: null };
    expect(acknowledgeFailure(okResult as never)).toBeNull();
    stubFetch(() => ({ status: 500, body: {} }));
    const r = await acknowledgeProfileRevision("l1", "r1", "approved");
    expect(acknowledgeFailure(r)).toBeNull();
  });
});
