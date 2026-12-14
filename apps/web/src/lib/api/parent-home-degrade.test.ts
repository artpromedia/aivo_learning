import { describe, it, expect, vi, afterEach } from "vitest";
import { getLearnerDashboard, getIEPForLearner } from "./index";

/**
 * Regression coverage for the AIVO-5XX-home failure class on /parent/home.
 *
 * A valid parent whose learner exists in the web BFF but not (yet) in
 * family-svc used to get a full-page dashboard crash: family-svc's ownership
 * check answers 401/403/404 for such learners, and the composite dashboard +
 * IEP reads surfaced those as hard errors. Same for a configured-but-down
 * family-svc (BFF 502). All of these are setup/degraded states — the home must
 * render empty instead of ErrorState ref AIVO-5XX-home. True service failures
 * (500) still surface as errors.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

function respond(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(handler: (url: string) => Response): { calls: string[] } {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
    const url = String(input);
    calls.push(url);
    return handler(url);
  }));
  return { calls };
}

describe("getLearnerDashboard degrades to an empty dashboard (never AIVO-5XX-home)", () => {
  const EMPTY_SHAPE = {
    engagement: expect.objectContaining({ learnerId: "L1" }),
    mastery: expect.objectContaining({ learnerId: "L1" }),
    lessonRuns: [],
  };

  it.each([
    [403, { error: "Access denied" }],
    [404, { error: "Learner not found" }],
  ])("family-svc %s (learner unknown / grant not synced) → empty success", async (status, body) => {
    stubFetch(() => respond(status, body));
    const res = await getLearnerDashboard("L1");
    expect(res.status).toBe("success");
    if (res.status === "success") expect(res.data).toEqual(expect.objectContaining(EMPTY_SHAPE));
  });

  it("family-svc 401 (expired session) → surfaces error (D15 S3 Finding 19)", async () => {
    stubFetch(() => respond(401, { error: "Unauthorized" }));
    const res = await getLearnerDashboard("L1");
    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SVC_401");
  });

  it("BFF 503 SERVICE_UNCONFIGURED → empty success", async () => {
    stubFetch(() => respond(503, { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "no url" } }));
    const res = await getLearnerDashboard("L1");
    expect(res.status).toBe("success");
  });

  it("BFF 502 SERVICE_UNREACHABLE → surfaces error (D15 S3: never empty on outage)", async () => {
    stubFetch(() => respond(502, { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } }));
    const res = await getLearnerDashboard("L1");
    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SERVICE_UNREACHABLE");
  });

  it("family-svc 500 (true failure) still surfaces an error", async () => {
    stubFetch(() => respond(500, { error: "boom" }));
    const res = await getLearnerDashboard("L1");
    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SVC_500");
  });
});

describe("getIEPForLearner degrades to an empty IEP (card-level, never page-level failure)", () => {
  it.each([[403], [404]])(
    "family-svc IEP setup read %s → empty IEP success",
    async (status) => {
      stubFetch(() => respond(status, { error: "unavailable" }));
      const res = await getIEPForLearner("L1");
      expect(res.status).toBe("success");
      if (res.status === "success" && res.data) {
        expect(res.data.learnerId).toBe("L1");
        expect(res.data.goals).toEqual([]);
        expect(res.data.accommodations).toEqual([]);
      }
    },
  );

  it("family-svc IEP 401 (expired session) → surfaces error (D15 S3 Finding 19)", async () => {
    stubFetch(() => respond(401, { error: "Unauthorized" }));
    const res = await getIEPForLearner("L1");
    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SVC_401");
  });

  it.each([[502], [503]])(
    "family-svc IEP outage %s → surfaces error (D15 S3: never empty on outage)",
    async (status) => {
      stubFetch(() => respond(status, { error: "unavailable" }));
      const res = await getIEPForLearner("L1");
      expect(res.status).toBe("error");
    },
  );

  it("family-svc IEP read 500 (true failure) still surfaces an error", async () => {
    stubFetch(() => respond(500, { error: "boom" }));
    const res = await getIEPForLearner("L1");
    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SVC_500");
  });

  it("profile read failing while progress succeeds still yields a usable IEP", async () => {
    stubFetch((url) =>
      url.includes("/profile")
        ? respond(500, { error: "profile down" })
        : respond(200, { goals: [] }),
    );
    const res = await getIEPForLearner("L1");
    expect(res.status).toBe("success");
  });
});
