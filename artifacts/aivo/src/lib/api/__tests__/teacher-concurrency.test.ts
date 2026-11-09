/**
 * Teacher-parity optimistic concurrency at the transport seam (AC-10):
 *
 *   1. `opts.ifMatch` on updateQuiz / deleteQuiz / updateGradeCategory /
 *      updateGradeAssignment rides the If-Match request header (additive
 *      viaServiceWrite headers) — and absent opts sends NO If-Match header
 *      (legacy unconditional write stays unconditional).
 *   2. A 412 {error:"version_conflict", serverRecord, serverUpdatedAt} maps
 *      to code VERSION_CONFLICT with the full body in details — the
 *      ConflictResolver's contract.
 *   3. A 409 {error:"state_changed", status} maps to code STATE_CHANGED.
 *   4. Other structured errors keep falling through to SVC_<status>.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as api from "@/lib/api";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("teacher writes: If-Match pass-through + conflict code mapping", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const headerOf = (call: number, name: string): string | undefined => {
    const init = fetchMock.mock.calls[call][1] as RequestInit;
    return (init.headers as Record<string, string>)[name];
  };

  it("sends If-Match on all four versioned writes and omits it without opts", async () => {
    // Fresh Response per call — a Response body is single-use.
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, { quiz: {}, category: {}, assignment: {}, deleted: true })));
    const v = "2026-07-31T10:00:00.000Z";
    await api.updateQuiz("q1", { title: "T" }, { ifMatch: v });
    await api.deleteQuiz("q1", { ifMatch: v });
    await api.updateGradeCategory("c1", { weight: 2 }, { ifMatch: v });
    await api.updateGradeAssignment("a1", { maxPoints: 50 }, { ifMatch: v });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (let i = 0; i < 4; i++) expect(headerOf(i, "if-match")).toBe(v);
    // The additive header never displaces the base headers.
    expect(headerOf(0, "content-type")).toBe("application/json");

    await api.updateQuiz("q1", { title: "T" });
    await api.deleteQuiz("q1");
    expect(headerOf(4, "if-match")).toBeUndefined();
    expect(headerOf(5, "if-match")).toBeUndefined();
  });

  it("maps 412 version_conflict → VERSION_CONFLICT with serverRecord in details", async () => {
    const serverRecord = { category: { id: "c1", name: "Labs", weight: 40, updatedAt: "2026-07-31T11:00:00.000Z" } };
    fetchMock.mockResolvedValue(
      jsonResponse(412, { error: "version_conflict", serverRecord, serverUpdatedAt: "2026-07-31T11:00:00.000Z" }),
    );
    const r = await api.updateGradeCategory("c1", { weight: 55 }, { ifMatch: "stale" });
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("VERSION_CONFLICT");
    expect(r.error?.details?.serverRecord).toEqual(serverRecord);
    expect(r.error?.details?.serverUpdatedAt).toBe("2026-07-31T11:00:00.000Z");
  });

  it("maps 409 state_changed → STATE_CHANGED (delete gate re-runs)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: "state_changed", status: "published" }));
    const r = await api.deleteQuiz("q1", { ifMatch: "v" });
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("STATE_CHANGED");
    expect(r.error?.details?.status).toBe("published");
  });

  it("keeps other structured errors on the SVC_<status> path (no over-mapping)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, { error: "assignment_closed" }));
    const r = await api.saveAssignmentScores("a1", [{ learnerId: "l1", pointsEarned: 5 }]);
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SVC_403");
    expect(r.error?.details?.error).toBe("assignment_closed");
    // A 412 WITHOUT the version_conflict marker also stays generic.
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(412, { error: "some_other_precondition" })));
    const r2 = await api.updateQuiz("q1", { title: "x" }, { ifMatch: "v" });
    expect(r2.error?.code).toBe("SVC_412");
  });

  it("getQuizImpact returns the wire payload untouched (gate renders server truth only)", async () => {
    const impact = {
      canDelete: false, reason: "published", status: "published", questionCount: 3,
      submissionCount: 2, learnerCount: 2, shareLinkActive: true,
      updatedAt: "2026-07-31T09:00:00.000Z", version: "2026-07-31T09:00:00.000Z",
    };
    fetchMock.mockResolvedValue(jsonResponse(200, impact));
    const r = await api.getQuizImpact("q1");
    expect(r.status).toBe("success");
    expect(r.data).toEqual(impact);
    const [url] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/bff/family/api/family/teacher/quizzes/q1/impact");
  });

  it("getGradePolicy returns the server policy verbatim", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { weightMode: "relative", source: "default" }));
    const r = await api.getGradePolicy();
    expect(r.status).toBe("success");
    expect(r.data).toEqual({ weightMode: "relative", source: "default" });
  });
});
