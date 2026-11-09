import { describe, it, expect, vi, beforeEach } from "vitest";

const jsonCall = vi.fn();
vi.mock("./lesson-shell", () => ({ jsonCall: (...a: unknown[]) => jsonCall(...a) }));

import { parseLearnerPlan, planResponseMethods, readAgentLearningPlan } from "./learner-plan";

const view = {
  status: "active",
  plan: {
    planId: "plan-1",
    planVersion: 2,
    goal: "Name the equal parts of a whole",
    contextAnchor: "Fractions starter",
    whyThis: "We start from what you already know.",
    stages: [
      { segmentId: "s1", stage: "learn", responseMethodOptions: ["selection", "aac_symbol", "telepathy"] },
      { segmentId: "s2", stage: "practice", responseMethodOptions: ["pointing", "selection"] },
      { segmentId: "s3", stage: "not_a_stage", responseMethodOptions: ["verbal"] },
    ],
  },
};

beforeEach(() => jsonCall.mockReset());

describe("parseLearnerPlan", () => {
  it("keeps only contract stages and response methods, verbatim goal/why", () => {
    const plan = parseLearnerPlan(view)!;
    expect(plan.goal).toBe("Name the equal parts of a whole");
    expect(plan.whyThis).toBe("We start from what you already know.");
    expect(plan.stages.map((s) => s.segmentId)).toEqual(["s1", "s2"]);
    expect(plan.stages[0]!.responseMethodOptions).toEqual(["selection", "aac_symbol"]);
    expect(planResponseMethods(plan)).toEqual(["selection", "pointing", "aac_symbol"]);
    expect(plan.status).toBe("active");
  });

  it("refuses an off-contract plan instead of inventing one", () => {
    expect(parseLearnerPlan(null)).toBeNull();
    expect(parseLearnerPlan({ plan: { ...view.plan, goal: "  " } })).toBeNull();
    expect(parseLearnerPlan({ plan: { ...view.plan, planVersion: 0 } })).toBeNull();
    expect(parseLearnerPlan({ plan: { ...view.plan, planId: "" } })).toBeNull();
    // The adult (full) document has no `goal`: it is not a learner view.
    expect(parseLearnerPlan({ plan: { planId: "p", planVersion: 1, objective: { statement: "x" } } })).toBeNull();
  });
});

describe("readAgentLearningPlan", () => {
  it("reads the server-advertised agent route + /<id>/plan through the tutor BFF", async () => {
    jsonCall.mockResolvedValue({ status: "success", data: view });
    const res = await readAgentLearningPlan("/api/tutor/agent/session", "agent-1");
    expect(jsonCall).toHaveBeenCalledWith("/api/bff/tutor/api/tutor/agent/session/agent-1/plan", undefined, "GET", "PLAN");
    expect(res.kind).toBe("ready");
  });

  it("only tutor-svc's 'no learning plan' 404 is none; every other failure is unavailable", async () => {
    jsonCall.mockResolvedValueOnce({ status: "error", error: { code: "SVC_404", message: "no learning plan for this session" } });
    expect(await readAgentLearningPlan("/api/tutor/agent/session", "a")).toEqual({ kind: "none" });
    jsonCall.mockResolvedValueOnce({ status: "error", error: { code: "SVC_404", message: "Agent session not found" } });
    expect((await readAgentLearningPlan("/api/tutor/agent/session", "a")).kind).toBe("unavailable");
    jsonCall.mockResolvedValueOnce({ status: "error", error: { code: "NOT_FOUND", message: "Not found" } });
    expect((await readAgentLearningPlan("/api/tutor/agent/session", "a")).kind).toBe("unavailable");
    jsonCall.mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "Network error" } });
    expect(await readAgentLearningPlan("/api/tutor/agent/session", "a")).toEqual({ kind: "unavailable", offline: true });
    jsonCall.mockResolvedValueOnce({ status: "success", data: { plan: { nope: true } } });
    expect((await readAgentLearningPlan("/api/tutor/agent/session", "a")).kind).toBe("unavailable");
  });

  it("refuses a route or id that is not a plain path segment, without a request", async () => {
    expect((await readAgentLearningPlan("https://evil.example/x", "a")).kind).toBe("unavailable");
    expect((await readAgentLearningPlan("/api/tutor/agent/session", "../../admin")).kind).toBe("unavailable");
    expect(jsonCall).not.toHaveBeenCalled();
  });
});
