import { afterEach, describe, expect, it, vi } from "vitest";
import { getLearnerSupportCases } from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("learner support case API", () => {
  it("encodes the learner id and returns only the approved case projection", async () => {
    const payload = {
      cases: [{
        id: "case-1",
        category: "academic_support",
        status: "open",
        signalCount: 2,
        evidenceRefs: { findingIds: ["finding-secret"], observationCount: 3, recommendationIds: [] },
        createdAt: "2026-10-20T10:00:00.000Z",
        ownerUserId: "private-owner",
        narrative: "private narrative",
      }],
      source: { service: "recommendation-svc" },
      asOf: "2026-10-20T12:00:00.000Z",
    };
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        calls.push(String(url));
        return { ok: true, status: 200, json: async () => payload } as Response;
      }),
    );

    const result = await getLearnerSupportCases("learner/one");

    expect(calls[0]).toContain(
      "/api/bff/recommendations/api/support-cases/learners/learner%2Fone",
    );
    expect(result).toEqual({
      status: "success",
      data: {
        cases: [{
          id: "case-1",
          category: "academic_support",
          status: "open",
          signalCount: 2,
          evidenceRefs: { findingCount: 1, observationCount: 3, recommendationCount: 0 },
          lastSignalAt: undefined,
          createdAt: "2026-10-20T10:00:00.000Z",
          updatedAt: undefined,
          assignedAt: undefined,
          acknowledgedAt: undefined,
          nextActionDueAt: undefined,
          reviewDeadlineAt: undefined,
          resolvedAt: undefined,
          closedAt: undefined,
        }],
      },
    });
  });
});
