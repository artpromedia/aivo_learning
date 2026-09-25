import { describe, expect, it, vi } from "vitest";
import type { DiscoveryBundle, FamilyAcademicPlacementV2 } from "@/lib/api/family-learning-profile.v2";
import { areaTiles, asDisplay, discoveryCoverageCount, elaSubdomainRows, isStale, legacyAreaTiles, precisionFor } from "@/lib/family/learning-profile-model.v2";

const base = (over: Partial<FamilyAcademicPlacementV2> & Record<string, unknown>): FamilyAcademicPlacementV2 =>
  ({ subjectKey: "math", targetGrade: 7, calibration: "band", bandLabel: "4-6", ...over }) as unknown as FamilyAcademicPlacementV2;

describe("precisionFor — invariant 5", () => {
  it("renders a point only with calibration=point + finite uncertainty + artifact", () => {
    const p = base({ calibration: "point", exactGradeEquivalent: 5.5, estimate: { uncertainty: 0.4, independentCount: 14, supportedCount: 3, evidenceCount: 17 }, calibrationArtifact: { artifactId: "cal-2026-09-test", scope: "test_only" } });
    expect(precisionFor(p)).toEqual({ kind: "point", value: 5.5, uncertainty: 0.4, testOnly: true });
  });
  it("degrades a point without uncertainty to the band, never prints the exact value", () => {
    const p = base({ calibration: "point", exactGradeEquivalent: 3.7, bandLabel: "3-5" });
    const r = precisionFor(p);
    expect(r.kind).toBe("band");
    expect(JSON.stringify(r)).not.toContain("3.7");
  });
  it("degrades a point without an artifact even when uncertainty exists", () => {
    const p = base({ calibration: "point", exactGradeEquivalent: 5.5, estimate: { uncertainty: 0.4, independentCount: 1, supportedCount: 0, evidenceCount: 1 }, bandLabel: undefined });
    expect(precisionFor(p)).toEqual({ kind: "none" });
  });
  it("production artifact requires approvedAt", () => {
    const p = base({ calibration: "point", exactGradeEquivalent: 5.5, estimate: { uncertainty: 0.4, independentCount: 1, supportedCount: 0, evidenceCount: 1 }, calibrationArtifact: { artifactId: "x", scope: "production" } });
    expect(precisionFor(p).kind).not.toBe("point");
  });
  it("never guesses for null / empty band", () => {
    expect(precisionFor(null)).toEqual({ kind: "none" });
    expect(precisionFor(base({ bandLabel: "  " }))).toEqual({ kind: "none" });
  });
  it("numbers render only as point-scale values", () => {
    expect(asDisplay(4.2, { kind: "band", label: "3-5" })).toBeNull();
    expect(asDisplay(4.2, { kind: "point", value: 4.2, uncertainty: 0.5, testOnly: true })).toBe("4.2");
    expect(asDisplay("Grade 5 skills", { kind: "none" })).toBe("Grade 5 skills");
  });
});

describe("areaTiles — invariant 7", () => {
  const discovery: DiscoveryBundle = { bundleId: "b", blueprintVersion: "1", status: "complete", resumable: false, breaksTaken: 2, areas: [
    { key: "sel", state: "sufficient" }, { key: "math", state: "sufficient" }, { key: "science" as never, state: "sufficient" }, { key: "ela", state: "provisional" },
  ] };
  it("returns exactly four tiles in fixed order and drops science", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tiles = areaTiles(discovery);
    expect(tiles.map((a) => a.key)).toEqual(["math", "ela", "speech", "sel"]);
    expect(tiles[2].state).toBe("not_started");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("science"));
    warn.mockRestore();
  });
  it("coverage count ignores non-baseline areas and unknowns", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(discoveryCoverageCount(discovery)).toBe(3);
    expect(discoveryCoverageCount(null)).toBe(0);
  });
  it("legacy tiles never mark speech/sel complete", () => {
    const tiles = legacyAreaTiles({ academicPlacements: [base({ subjectKey: "math" }), base({ subjectKey: "reading" })] });
    expect(tiles.map((a) => a.state)).toEqual(["provisional", "provisional", "not_started", "not_started"]);
  });
});

describe("elaSubdomainRows — invariant 6", () => {
  it("keeps writing null when only reading exists", () => {
    const rows = elaSubdomainRows({ academicPlacements: [base({ subjectKey: "reading", calibration: "point", exactGradeEquivalent: 4.2 })] });
    expect(rows.map((r) => r.key)).toEqual(["reading", "writing"]);
    expect(rows[1].placement).toBeNull();
  });
});

describe("isStale — invariant 8", () => {
  it("is a server flag, not a date computation", () => {
    expect(isStale(base({ evidence: { stale: true, staleSince: "2025-07-14" } }))).toBe(true);
    expect(isStale(base({ evidence: { stale: false, assessedAt: "2019-01-01" } }))).toBe(false);
    expect(isStale(base({}))).toBe(false);
  });
});
