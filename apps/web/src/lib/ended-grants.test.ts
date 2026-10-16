import { describe, it, expect } from "vitest";
import { endedAccessDecision } from "./ended-grants";

const grant = { learnerId: "L1", endedAt: "2026-01-01T00:00:00Z", reason: "revoked" as const };

describe("endedAccessDecision — empty vs ended gate", () => {
  it("active learner → active", () => {
    // L1 ended but L2 is still granted — the selected learner is active.
    expect(endedAccessDecision({ learners: [{ learnerId: "L2" }], endedGrants: [grant], selectedLearnerId: "L2" }).kind).toBe("active");
  });
  it("no learners + no ended → generic empty", () => {
    expect(endedAccessDecision({ learners: [], endedGrants: [], selectedLearnerId: null }).kind).toBe("empty");
  });
  it("no learners + an ended grant → ended", () => {
    const d = endedAccessDecision({ learners: [], endedGrants: [grant], selectedLearnerId: null });
    expect(d).toEqual({ kind: "ended", grant });
  });
  it("stored selection lives in endedGrants → ended (learners may still list others)", () => {
    const d = endedAccessDecision({ learners: [{ learnerId: "L2" }], endedGrants: [grant], selectedLearnerId: "L1" });
    expect(d).toEqual({ kind: "ended", grant });
  });
  it("other learners remain → active even with ended grants", () => {
    expect(endedAccessDecision({ learners: [{ learnerId: "L2" }], endedGrants: [grant], selectedLearnerId: "L2" }).kind).toBe("active");
  });
});
