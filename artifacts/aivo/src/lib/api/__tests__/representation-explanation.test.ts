import { afterEach, describe, expect, it, vi } from "vitest";
import { getAdaptationExplanation, parseRepresentationExplanation } from "../explanations";

const section = {
  contractVersion: "representation-explanation.v1", asOf: "2026-10-30T12:00:00Z",
  profileFreshness: { status: "stale", asOf: null },
  deliveries: [{ requestId: "r1", stepId: "s1", objectiveLabel: "Fractions", kind: "plain_example", status: "applied", requestedBy: "learner", reasons: [{ code: "requested", label: "Learner asked for a plain example" }], failureCode: null, deliveredAt: "2026-10-30T12:00:00Z" }],
  missingEvidence: [{ code: "missing", label: "Recent profile update" }],
};
afterEach(() => vi.unstubAllGlobals());

describe("representation explanation", () => {
  it("accepts a complete section and an explicitly empty report", () => {
    expect(parseRepresentationExplanation(section)).toEqual(section);
    expect(parseRepresentationExplanation({ ...section, deliveries: [], missingEvidence: [] })?.deliveries).toEqual([]);
  });
  it.each([
    undefined, null, {}, { ...section, contractVersion: "representation-explanation.v2" },
    { ...section, asOf: "" }, { ...section, profileFreshness: { status: "fresh", asOf: null } },
    { ...section, deliveries: [{ ...section.deliveries[0], status: "done" }] },
    { ...section, deliveries: [{ ...section.deliveries[0], requestedBy: "teacher" }] },
    { ...section, deliveries: [{ ...section.deliveries[0], reasons: [{ code: "x", label: "" }] }] },
    { ...section, missingEvidence: [{ code: "x" }] }, { ...section, extra: true },
  ])("rejects absent or malformed sections", (value) => {
    expect(parseRepresentationExplanation(value)).toBeNull();
  });
  it("reads the additive top-level section from the existing route", async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ explanation: { decisionId: "d" }, representations: section }) });
    vi.stubGlobal("fetch", fetch);
    const result = await getAdaptationExplanation("learner/a", "session/b");
    expect(result.data?.representations).toEqual(section);
    expect(fetch.mock.calls[0][0]).toContain("/api/bff/learning/api/learning/learners/learner%2Fa/sessions/session%2Fb/adaptation-explanation");
    fetch.mockResolvedValue({ status: 200, ok: true, json: async () => ({ explanation: { decisionId: "d" }, representations: {} }) });
    expect((await getAdaptationExplanation("l", "s")).data?.representations).toBeNull();
    fetch.mockResolvedValue({ status: 200, ok: true, json: async () => ({ explanation: { decisionId: "d" } }) });
    expect((await getAdaptationExplanation("l", "s")).data?.representations).toBeNull();
    fetch.mockResolvedValue({ status: 404, ok: false, json: async () => ({ error: "no_decision_recorded" }) });
    expect(await getAdaptationExplanation("l", "s")).toEqual({ status: "success", data: null });
  });
});
