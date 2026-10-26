import { describe, it, expect } from "vitest";
import type { AffiliationCandidate } from "@/lib/api";
import { districtChoiceOf, normalizeCountry, normalizeUsZip } from "./zip";

const cand = (districtId: string, confidence: number): AffiliationCandidate => ({
  districtId, districtName: `District ${districtId}`, schoolId: null, schoolName: null, region: "CA", confidence, evidence: [], source: "zip",
});
const result = (candidates: AffiliationCandidate[], requiresConfirmation = false) => ({
  requiresConfirmation, queryKind: "zip" as const, candidates, frameworkFallback: { framework: null, status: "none", jurisdiction: null },
});

describe("FX10 ZIP validation", () => {
  it("accepts US five-digit and ZIP+4, normalized to five digits", () => {
    expect(normalizeUsZip("94110")).toBe("94110");
    expect(normalizeUsZip(" 94110-1234 ")).toBe("94110");
  });
  it.each(["", "9411", "941100", "ABCDE", "94110-12"])("rejects %j", (z) => {
    expect(normalizeUsZip(z)).toBeNull();
  });
  it("outside the US records a two-letter country, never US", () => {
    expect(normalizeCountry("ca")).toBe("CA");
    expect(normalizeCountry("US")).toBeNull();
    expect(normalizeCountry("Canada")).toBeNull();
  });
});

describe("FX10 split-ZIP district choice", () => {
  it("several districts → ranked picker in server confidence order", () => {
    const c = districtChoiceOf(result([cand("b", 0.3), cand("a", 0.7)]));
    expect(c.kind).toBe("pick");
    expect(c.kind === "pick" && c.candidates.map((x) => x.districtId)).toEqual(["a", "b"]);
  });
  it("one district the server wants confirmed (PO box) → confirm card", () => {
    expect(districtChoiceOf(result([cand("a", 0.5)], true))).toMatchObject({ kind: "confirm", candidate: { districtId: "a" } });
  });
  it("one confident district, none, or a failed lookup → nothing to ask", () => {
    expect(districtChoiceOf(result([cand("a", 0.95)]))).toEqual({ kind: "none" });
    expect(districtChoiceOf(result([]))).toEqual({ kind: "none" });
    expect(districtChoiceOf(null)).toEqual({ kind: "none" });
  });
});
