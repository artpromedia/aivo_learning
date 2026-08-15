import { describe, expect, it } from "vitest";
import {
  ACCESSIBILITY_EVIDENCE,
  ACR_APPROVALS,
  acrConformanceCell,
  acrPublishAllowed,
  deriveCoverageStatus,
  publishedResultLabel,
  publishedTestedLabel,
  storeProblems,
  WCAG22_AA_CRITERIA,
  type A11yResult,
} from "./index.js";

describe("accessibility evidence store integrity", () => {
  it("has no structural problems", () => {
    expect(storeProblems()).toEqual([]);
  });

  it("loads the six product-approved rows from the design handoff", () => {
    expect(ACCESSIBILITY_EVIDENCE.results).toHaveLength(6);
    expect(ACCESSIBILITY_EVIDENCE.note).toBe("design-handoff-2026-08-15");
    expect(ACCESSIBILITY_EVIDENCE.results.map((r) => r.assistiveTechnology)).toEqual([
      "NVDA",
      "JAWS",
      "VoiceOver",
      "TalkBack",
      "Switch scanning (2-switch)",
      "Dragon voice control",
    ]);
    for (const r of ACCESSIBILITY_EVIDENCE.results) {
      expect(r.evaluator).toBe("internal-a11y-testing");
    }
  });

  it("every passes/partial claim carries evaluator + date provenance", () => {
    for (const r of ACCESSIBILITY_EVIDENCE.results) {
      if (r.result === "passes" || r.result === "partial") {
        expect(r.evaluator.length, r.assistiveTechnology).toBeGreaterThan(0);
        expect(r.evaluatedAt, r.assistiveTechnology).toMatch(/^\d{4}-\d{2}$/);
      }
    }
  });

  it("Dragon is honestly not_yet_tested with no test date", () => {
    const dragon = ACCESSIBILITY_EVIDENCE.results.find((r) => r.assistiveTechnology === "Dragon voice control")!;
    expect(dragon.result).toBe("not_yet_tested");
    expect(dragon.evaluatedAt).toBeNull();
    expect(publishedResultLabel(dragon)).toBe("Not yet tested");
    expect(publishedTestedLabel(dragon)).toBe("Not yet tested");
  });

  it("TalkBack is partial with its known issue referenced", () => {
    const talkback = ACCESSIBILITY_EVIDENCE.results.find((r) => r.assistiveTechnology === "TalkBack")!;
    expect(talkback.result).toBe("partial");
    expect(talkback.issueRefs).toHaveLength(1);
    expect(publishedResultLabel(talkback)).toBe("Partial, one known issue");
  });

  it("required manual coverage lists every mandated AT with a derived status", () => {
    const byTech = new Map(ACCESSIBILITY_EVIDENCE.requiredManualCoverage.map((c) => [c.assistiveTechnology, c]));
    expect([...byTech.keys()]).toEqual([
      "VoiceOver",
      "TalkBack",
      "NVDA",
      "JAWS",
      "Switch access",
      "AAC devices",
      "Eye-gaze systems",
    ]);
    expect(byTech.get("TalkBack")!.currentStatus).toBe("partial");
    expect(byTech.get("AAC devices")!.currentStatus).toBe("not_yet_tested");
    expect(byTech.get("Eye-gaze systems")!.currentStatus).toBe("not_yet_tested");
    for (const c of ACCESSIBILITY_EVIDENCE.requiredManualCoverage) {
      expect(deriveCoverageStatus(c.resultRefs)).toBe(c.currentStatus);
    }
  });
});

describe("ACR publication gate", () => {
  it("ships with zero approvals, so acrPublishAllowed() is false", () => {
    expect(ACR_APPROVALS.approvals).toEqual([]);
    expect(acrPublishAllowed()).toBe(false);
  });
});

describe("ACR row mapping (generator honesty)", () => {
  const row = (overrides: Partial<A11yResult>): A11yResult => ({
    product: "web",
    version: "2026.07",
    sha: "3feaa4928fec75d38be25d75d99e91175a7c93a8",
    surface: "core journeys",
    os: "Windows 11",
    browser: "Chrome 128",
    assistiveTechnology: "NVDA",
    atVersion: "2026.1",
    journey: "core journeys",
    criterion: "2.4.7",
    result: "passes",
    issueRefs: [],
    evaluator: "internal-a11y-testing",
    evaluatedAt: "2026-07",
    ...overrides,
  });

  it('a criterion with no evidence maps to "Not evaluated" — never "Supports"', () => {
    expect(acrConformanceCell("2.4.7", []).conformance).toBe("Not evaluated");
    // not_yet_tested rows are not evidence either.
    expect(acrConformanceCell("2.4.7", [row({ result: "not_yet_tested", evaluatedAt: null })]).conformance).toBe(
      "Not evaluated",
    );
  });

  it('refuses to render "Supports" from a row missing evaluator/evaluatedAt provenance', () => {
    expect(() => acrConformanceCell("2.4.7", [row({ evaluatedAt: null })])).toThrow(/provenance/);
    expect(() => acrConformanceCell("2.4.7", [row({ evaluator: "" })])).toThrow(/provenance/);
  });

  it("maps provenanced evidence to the correct conformance, never softer than the rows", () => {
    expect(acrConformanceCell("2.4.7", [row({})]).conformance).toBe("Supports");
    expect(acrConformanceCell("2.4.7", [row({}), row({ result: "partial", issueRefs: ["x"] })]).conformance).toBe(
      "Partially supports",
    );
    expect(acrConformanceCell("2.4.7", [row({}), row({ result: "fails" })]).conformance).toBe("Does not support");
  });

  it("the seeded store has journey-level evidence only, so every WCAG criterion is Not evaluated", () => {
    for (const c of WCAG22_AA_CRITERIA) {
      expect(acrConformanceCell(c.id).conformance).toBe("Not evaluated");
    }
  });
});
