/**
 * M4 family surface flip — parent-dashboard learners → frontend Learner.
 */
import { describe, it, expect } from "vitest";
import { adaptLearners } from "@/lib/api/wire/family";

describe("adaptLearners (family-svc parent dashboard → Learner)", () => {
  it("parses the embedded grade band out of the name and scopes to the parent", () => {
    const out = adaptLearners(
      { learners: [{ id: "l-1", name: "Mia (K-5)" }], activities: [] },
      "parent-1",
    );
    expect(out[0]).toMatchObject({ id: "l-1", firstName: "Mia", gradeBand: "K-5", guardianIds: ["parent-1"] });
  });
  it("handles a plain name with no grade band", () => {
    const [l] = adaptLearners({ learners: [{ id: "x", name: "Sam Carter" }], activities: [] }, "p");
    expect(l.firstName).toBe("Sam");
    expect(l.lastName).toBe("Carter");
    expect(l.gradeBand).toBe("");
  });
  it("returns an empty list when the parent has no learners", () => {
    expect(adaptLearners({ learners: [], activities: [] }, "p")).toEqual([]);
  });
  it("D12: does not present the feed's missing level or IEP as facts", () => {
    const [l] = adaptLearners({ learners: [{ id: "x", name: "Sam Carter" }], activities: [] }, "p");
    // Never the densest screen for a level nobody told us (it was 1).
    expect(l.functioningLevel).toBe(2);
    expect(l.withheld).toEqual(["functioningLevel", "hasIep"]);
  });
});

import { buildIep } from "@/lib/api/wire/family";
describe("buildIep (family-svc progress+profile → IEP)", () => {
  it("maps progress goals + profile accommodations into the IEP", () => {
    const iep = buildIep("l-1",
      { goals: [{ goalId: "g1", goalText: "Read grade text", domain: "Reading", baseline: "62%", targetCriteria: "90%", progressPercent: 40, status: "active" }] },
      { accommodations: ["Extended time"], acceptedAccommodations: [], updatedAt: "2026-06-01" });
    expect(iep.learnerId).toBe("l-1");
    expect(iep.accommodations).toEqual(["Extended time"]);
    expect(iep.goals[0]).toMatchObject({ id: "g1", title: "Read grade text", area: "Reading", progressPct: 40, status: "on_track" });
  });
  it("marks a 100% goal completed and tolerates a missing profile", () => {
    const iep = buildIep("l-2", { goals: [{ goalId: "g", goalText: "x", domain: "Math", baseline: "", targetCriteria: "", progressPercent: 100, status: "active" }] }, null);
    expect(iep.goals[0].status).toBe("completed");
    expect(iep.accommodations).toEqual([]);
  });
});
