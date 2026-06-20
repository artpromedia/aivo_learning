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
});
