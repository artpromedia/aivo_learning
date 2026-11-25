import {
  discoveryFailure,
  isDiscoveryCheckUnavailable,
  isDiscoveryHold,
} from "@/lib/discovery-hold";

describe("native Discovery hold contract", () => {
  it("recognizes the exact 409 hold and Discovery-specific 503 forms", () => {
    expect(isDiscoveryHold(409, { error: "discovery_review_required" })).toBe(true);
    expect(isDiscoveryHold(503, { error: "discovery_review_required" })).toBe(false);
    expect(isDiscoveryCheckUnavailable(503, { code: "discovery_release_unavailable" })).toBe(true);
    expect(isDiscoveryCheckUnavailable(503, {
      error: "lesson_generation_unavailable",
      reason: "discovery_release_unavailable",
    })).toBe(true);
  });

  it("classifies service Results without exposing transport copy", () => {
    expect(discoveryFailure({
      code: "SVC_409",
      details: { error: "discovery_review_required" },
    })).toBe("hold");
  });
});
