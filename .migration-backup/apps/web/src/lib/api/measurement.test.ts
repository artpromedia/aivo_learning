import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getLearnerMeasurementParticipation,
  getMeasurementProtocolExport,
  getMeasurementProtocols,
  withdrawLearnerMeasurementParticipation,
} from "./index";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(body: unknown) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return { ok: true, status: 200, json: async () => body } as Response;
    }),
  );
  return calls;
}

describe("measurement API", () => {
  it("sends typed protocol filters to the research BFF", async () => {
    const calls = stubFetch({ protocols: [] });
    const result = await getMeasurementProtocols({
      status: "active",
      purpose: "research_study",
    });
    expect(calls[0].url).toContain(
      "/api/bff/research/api/research/measurement/protocols?status=active&purpose=research_study",
    );
    expect(result).toEqual({ status: "success", data: { protocols: [] } });
  });

  it("returns aggregate export values without converting suppressed cells or unknown denominators", async () => {
    const payload = {
      export: {
        id: "e-1",
        denominators: { invited: "unknown" },
        results: [{ mean: "suppressed", sd: "suppressed" }],
      },
    };
    stubFetch(payload);
    const result = await getMeasurementProtocolExport("p/1", "e 1");
    expect(result).toEqual({ status: "success", data: payload.export });
  });

  it("loads learner participation and posts withdrawal without inventing a version or consent field", async () => {
    const calls = stubFetch({ participants: [] });
    const participation = await getLearnerMeasurementParticipation("learner/1");
    expect(calls[0].url).toContain(
      "/api/bff/research/api/research/measurement/learners/learner%2F1/participation",
    );
    expect(participation).toEqual({ status: "success", data: { participants: [] } });

    const writeCalls = stubFetch({ participant: { id: "part-1", exit: "withdrawn" } });
    const withdrawal = await withdrawLearnerMeasurementParticipation("learner/1", "part-1");
    expect(writeCalls[0].url).toContain(
      "/api/bff/research/api/research/measurement/learners/learner%2F1/participation/part-1/withdraw",
    );
    expect(writeCalls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(writeCalls[0].init?.body))).toEqual({});
    expect(withdrawal).toEqual({
      status: "success",
      data: { participant: { id: "part-1", exit: "withdrawn" } },
    });
  });
});
