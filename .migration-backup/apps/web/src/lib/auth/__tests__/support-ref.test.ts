/**
 * Support reference derivation (design contract 03). The shared test vector
 * pins the web tier to identity-svc's implementation: both hash the SAME
 * x-request-id, so "AIVO-QVAB" printed to a user resolves BOTH tiers' logs.
 */
import { describe, it, expect } from "vitest";
import { supportRefFromRequestId } from "../support-ref";

describe("supportRefFromRequestId", () => {
  it("matches the cross-tier shared test vector", () => {
    expect(supportRefFromRequestId("test-request-id")).toBe("AIVO-QVAB");
  });

  it("is deterministic for the same request id", () => {
    expect(supportRefFromRequestId("req-abc-123")).toBe(supportRefFromRequestId("req-abc-123"));
  });

  it("emits AIVO- plus 4 Crockford base32 chars (no I/L/O/U)", () => {
    for (const id of ["test-request-id", "a", "", "550e8400-e29b-41d4-a716-446655440000"]) {
      expect(supportRefFromRequestId(id)).toMatch(/^AIVO-[0-9A-HJKMNP-TV-Z]{4}$/);
    }
  });

  it("distinct request ids fan out across refs (not a constant)", () => {
    const refs = new Set(Array.from({ length: 64 }, (_, i) => supportRefFromRequestId(`req-${i}`)));
    expect(refs.size).toBeGreaterThan(1);
  });
});
