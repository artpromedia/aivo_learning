/**
 * Capability-registry adapter — defensive honesty rules (ADMIN-CAP-01).
 *
 * Pins:
 *   • an unrecognized wire document THROWS (→ unavailable), never an
 *     empty-but-plausible table;
 *   • an unknown/missing state value renders `not-run`, never a default;
 *   • a `live` claim WITHOUT a verification receipt (evidenceRef +
 *     lastVerifiedAt) is downgraded to `not-run`, visibly — "a route's
 *     existence never renders green";
 *   • missing optional fields stay null (absence, never invented values).
 */
import { describe, expect, it } from "vitest";
import {
  adaptCapabilityRegistry,
  adaptCapabilityRow,
  CAPABILITY_STATE_META,
  CAPABILITY_STATES,
  facetValues,
} from "../capability-shared";

const verifiedLive = {
  capability: "retrieval-check-scoring",
  surface: "learner-review",
  tutor: "spark",
  gradeBand: "3-5",
  locale: "en",
  modality: "text",
  worker: "web-local",
  state: "live",
  lastVerifiedAt: "2026-08-26T10:00:00Z",
  evidenceRef: "vr_9f3a12",
  fallback: "deterministic plan",
  owner: "adaptive-core",
  runbookRef: "RB-ADAPT-01",
};

describe("adaptCapabilityRegistry — document shape", () => {
  it("throws on an unrecognized document instead of returning an empty table", () => {
    expect(() => adaptCapabilityRegistry(null)).toThrow();
    expect(() => adaptCapabilityRegistry({})).toThrow();
    expect(() => adaptCapabilityRegistry({ capabilities: "nope" })).toThrow();
  });

  it("throws on a row without capability/surface identity", () => {
    expect(() => adaptCapabilityRegistry({ capabilities: [{ state: "live" }] })).toThrow();
  });

  it("accepts both `capabilities` and `rows` envelopes", () => {
    expect(adaptCapabilityRegistry({ capabilities: [verifiedLive] })).toHaveLength(1);
    expect(adaptCapabilityRegistry({ rows: [verifiedLive] })).toHaveLength(1);
  });
});

describe("never green-by-default", () => {
  it("a fully verified live row stays live", () => {
    const row = adaptCapabilityRow(verifiedLive);
    expect(row.state).toBe("live");
    expect(row.claimedState).toBeNull();
    expect(row.stateReason).toBeNull();
  });

  it("an unknown state value renders not-run, with the reason visible", () => {
    const row = adaptCapabilityRow({ ...verifiedLive, state: "healthy" });
    expect(row.state).toBe("not-run");
    expect(row.claimedState).toBe("healthy");
    expect(row.stateReason).toBe("state_unrecognized");
  });

  it("a missing state renders not-run — absence is not health", () => {
    const { state: _omit, ...rest } = verifiedLive;
    const row = adaptCapabilityRow(rest);
    expect(row.state).toBe("not-run");
    expect(row.stateReason).toBe("state_missing");
  });

  it("a live claim without a verification receipt is downgraded to not-run", () => {
    const noEvidence = adaptCapabilityRow({ ...verifiedLive, evidenceRef: null });
    expect(noEvidence.state).toBe("not-run");
    expect(noEvidence.claimedState).toBe("live");
    expect(noEvidence.stateReason).toBe("live_claim_without_verification_receipt");

    const noTimestamp = adaptCapabilityRow({ ...verifiedLive, lastVerifiedAt: undefined });
    expect(noTimestamp.state).toBe("not-run");
    expect(noTimestamp.claimedState).toBe("live");
  });

  it("non-green states pass through without needing a receipt (they claim nothing healthy)", () => {
    const row = adaptCapabilityRow({
      capability: "oral-reading",
      surface: "learner-studio",
      state: "unsupported",
    });
    expect(row.state).toBe("unsupported");
    expect(row.evidenceRef).toBeNull();
    expect(row.lastVerifiedAt).toBeNull();
  });

  it("missing optional fields stay null — never invented", () => {
    const row = adaptCapabilityRow({ capability: "x", surface: "y", state: "degraded" });
    expect(row.tutorSubject).toBeNull();
    expect(row.gradeBand).toBeNull();
    expect(row.locale).toBeNull();
    expect(row.modality).toBeNull();
    expect(row.worker).toBeNull();
    expect(row.fallback).toBeNull();
    expect(row.owner).toBeNull();
    expect(row.runbookRef).toBeNull();
  });
});

describe("console vocabulary", () => {
  it("every contract state has badge meta, and red is reserved for unavailable", () => {
    for (const state of CAPABILITY_STATES) {
      expect(CAPABILITY_STATE_META[state].word.length).toBeGreaterThan(0);
    }
    const danger = CAPABILITY_STATES.filter((s) => CAPABILITY_STATE_META[s].tone === "danger");
    expect(danger).toEqual(["unavailable"]);
  });

  it("facetValues collects distinct sorted values and skips nulls", () => {
    const rows = adaptCapabilityRegistry({
      capabilities: [
        verifiedLive,
        { capability: "b", surface: "teacher-map", state: "degraded", locale: "de" },
        { capability: "c", surface: "teacher-map", state: "degraded" },
      ],
    });
    expect(facetValues(rows, "surface")).toEqual(["learner-review", "teacher-map"]);
    expect(facetValues(rows, "locale")).toEqual(["de", "en"]);
  });
});
