/**
 * Accessibility certification tests (PROMPT 4) — the engine contract for the 5 functioning levels +
 * VPAT coverage. Automated checks that run in CI (no browser needed); the manual AT matrix is
 * recorded in docs/phase3/A11Y.md.
 */
import { describe, it, expect } from "vitest";
import { LEVEL_CONTRACTS, TIERS, AT_MATRIX, WCAG22_NEW, vpatCoversWcag22New, motionReducedAtSupportLevels, type Tier } from "../services/trust/accessibility";
import { buildVpat } from "../services/trust/vpat";

describe("functioning-level UI contract (L1–L5)", () => {
  it("every level defines a contract with WCAG 2.2 AA target size (≥ 24px)", () => {
    for (const tier of TIERS) {
      const c = LEVEL_CONTRACTS[tier];
      expect(c).toBeTruthy();
      expect(c.minTargetPx).toBeGreaterThanOrEqual(24); // 2.5.8 Target Size (Minimum)
    }
  });
  it("emergent levels get larger targets + alternative access; independent levels get full motion", () => {
    expect(LEVEL_CONTRACTS.L1.minTargetPx).toBeGreaterThan(LEVEL_CONTRACTS.L5.minTargetPx);
    expect(LEVEL_CONTRACTS.L1.inputs).toContain("switch");
    expect(LEVEL_CONTRACTS.L1.scan).toBe(true);
    expect(LEVEL_CONTRACTS.L5.motion).toBe("full");
  });
  it("reduce-motion is honored at the most-supported levels", () => {
    expect(motionReducedAtSupportLevels()).toBe(true);
    expect(LEVEL_CONTRACTS.L1.motion).toBe("none");
  });
});

describe("assistive-tech matrix", () => {
  it("screen readers pass at every level; switch/gaze cover the emergent levels", () => {
    const sr = AT_MATRIX.filter((r) => r.method.startsWith("Screen reader"));
    expect(sr.length).toBe(3);
    for (const row of sr) for (const tier of TIERS) expect(row.levels[tier as Tier]).toBe("pass");
    const sw = AT_MATRIX.find((r) => r.method.startsWith("Switch"))!;
    expect(sw.levels.L1).toBe("pass");
  });
});

describe("VPAT (WCAG 2.2 AA) coverage", () => {
  it("covers every WCAG 2.2-new success criterion at Supports", () => {
    expect(vpatCoversWcag22New()).toBe(true);
    for (const id of WCAG22_NEW) expect(buildVpat().criteria.some((c) => c.id === id)).toBe(true);
  });
  it("the VPAT summary reports majority full support", () => {
    const v = buildVpat();
    expect(v.summary.supports).toBeGreaterThanOrEqual(Math.ceil(v.summary.total * 0.9));
  });
});
