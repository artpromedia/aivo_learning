/**
 * Accessibility certification tests (PROMPT 4) — the engine contract for the 5 functioning levels +
 * VPAT coverage. Automated checks that run in CI (no browser needed); the manual AT matrix is
 * recorded in docs/phase3/A11Y.md.
 */
import { describe, it, expect } from "vitest";
import {
  LEVEL_CONTRACTS,
  TIERS,
  AT_MATRIX,
  WCAG22_NEW,
  atMatrixHasOnlyDatedPasses,
  vpatCoversWcag22New,
  motionReducedAtSupportLevels,
  type Tier,
} from "../services/trust/accessibility";
import { buildVpat } from "../services/trust/vpat";

describe("functioning-level UI contract (L1–L5)", () => {
  it("every level defines a contract with WCAG 2.2 AA target size (≥ 24px)", () => {
    for (const tier of TIERS) {
      const c = LEVEL_CONTRACTS[tier];
      expect(c).toBeTruthy();
      expect(c.minTargetPx).toBeGreaterThanOrEqual(24); // 2.5.8 Target Size (Minimum)
      expect(["Mulberry", "none"]).toContain(c.symbolSet);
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

describe("assistive-tech matrix (HC1 / AG3)", () => {
  it("never claims pass without a dated evidence record", () => {
    expect(atMatrixHasOnlyDatedPasses()).toBe(true);
    expect(
      atMatrixHasOnlyDatedPasses([
        {
          method: "Synthetic unbacked",
          levels: { L1: "pass", L2: "n/a", L3: "n/a", L4: "n/a", L5: "n/a" },
          verifiedOn: null,
          evidence: null,
        },
      ]),
    ).toBe(false);
  });

  it("reports VoiceOver, TalkBack, NVDA and eye-gaze honestly without unbacked pass claims", () => {
    const sr = AT_MATRIX.filter((r) => r.method.startsWith("Screen reader"));
    expect(sr.length).toBe(3);
    for (const row of sr) {
      for (const tier of TIERS) {
        expect(row.levels[tier as Tier]).not.toBe("pass");
      }
    }
    const gaze = AT_MATRIX.find((r) => r.method.includes("Eye-gaze"))!;
    expect(gaze.levels.L1).toBe("not_implemented");
  });
});

describe("VPAT (WCAG 2.2 AA) coverage", () => {
  it("covers every WCAG 2.2-new success criterion at Supports without unbacked AT or symbol-licence claims", () => {
    expect(vpatCoversWcag22New()).toBe(true);
    const v = buildVpat();
    for (const id of WCAG22_NEW) expect(v.criteria.some((c) => c.id === id)).toBe(true);
    const remarks = v.criteria.map((c) => c.remarks).join(" ");
    expect(remarks).not.toMatch(/PCS|SymbolStix|ARASAAC|Tobii|tested with VoiceOver/i);
  });
  it("the VPAT summary reports majority full support", () => {
    const v = buildVpat();
    expect(v.summary.supports).toBeGreaterThanOrEqual(Math.ceil(v.summary.total * 0.9));
  });
});
