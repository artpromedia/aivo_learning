import { describe, expect, it } from "vitest";
import {
  discoveryAwaitingApproval,
  discoveryFailure,
  isDiscoveryCheckUnavailable,
  isDiscoveryHold,
} from "./discovery-hold";

describe("Discovery hold errors", () => {
  it("matches only the reviewed 409 hold body", () => {
    expect(isDiscoveryHold(409, { error: "discovery_review_required" })).toBe(true);
    expect(isDiscoveryHold(503, { error: "discovery_review_required" })).toBe(false);
    expect(isDiscoveryHold(409, { code: "discovery_review_required" })).toBe(false);
  });

  it("classifies the Discovery service outage forms, including Studio generation", () => {
    expect(isDiscoveryCheckUnavailable(503, { code: "discovery_release_unavailable" })).toBe(true);
    expect(
      isDiscoveryCheckUnavailable(503, {
        error: "lesson_generation_unavailable",
        reason: "discovery_release_unavailable",
      }),
    ).toBe(true);
    expect(isDiscoveryCheckUnavailable(503, { code: "lesson_generation_unavailable" })).toBe(false);
    expect(isDiscoveryCheckUnavailable(409, { code: "discovery_release_unavailable" })).toBe(false);
  });

  it("extracts the typed hold from the service Result envelope", () => {
    expect(
      discoveryFailure({
        code: "SVC_409",
        details: { error: "discovery_review_required" },
      }),
    ).toBe("hold");
  });

  it("requires both completed Discovery and a server approval-pending source", () => {
    const awaitingReview = [{ type: "learner_baseline", status: "awaiting_review" }];
    expect(discoveryAwaitingApproval({ learnerDiscovery: { state: "complete" } }, awaitingReview)).toBe(true);
    expect(discoveryAwaitingApproval({ learnerDiscovery: { state: "in_progress" } }, awaitingReview)).toBe(false);
    expect(discoveryAwaitingApproval({ learnerDiscovery: { state: "complete" } }, [])).toBe(false);
  });
});
