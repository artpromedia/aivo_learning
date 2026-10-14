import { describe, expect, it } from "vitest";
import {
  A11Y_MATRIX,
  bindingComplete,
  cellCoverage,
  isStale,
  matrixCoverageForSha,
  matrixProblems,
  requiredCombos,
  type MatrixResult,
} from "./matrix.js";

const SHA = "a".repeat(40);
const RECENT = "2026-08-20"; // within 6 weeks of ASOF
const OLD = "2026-01-01"; // far outside 6 weeks
const ASOF = "2026-08-31T00:00:00.000Z";

function mrow(over: Partial<MatrixResult>): MatrixResult {
  return {
    config: "voiceover",
    surface: "s2_learner_home",
    product: "mobile",
    os: "iOS 19",
    device: "iPhone 15",
    browser: null,
    assistiveTechnology: "VoiceOver",
    atVersion: "19",
    journey: "learner home",
    appVersion: "3.4.0",
    gitSha: SHA,
    signedBuildId: "ios-2026-08-3400",
    result: "passes",
    issueRefs: [],
    evaluator: "external-firm",
    evaluatedAt: RECENT,
    evidenceRef: "acr-run-2026-08-vo-home",
    ...over,
  };
}

describe("matrix binding completeness", () => {
  it("a passes row missing ANY binding field is not binding-complete", () => {
    expect(bindingComplete(mrow({}))).toBe(true);
    for (const missing of ["appVersion", "gitSha", "signedBuildId", "evaluator", "evidenceRef"] as const) {
      expect(bindingComplete(mrow({ [missing]: "" }) as MatrixResult), missing).toBe(false);
    }
    expect(bindingComplete(mrow({ evaluatedAt: null }))).toBe(false);
    // a partial with no issue refs is not complete
    expect(bindingComplete(mrow({ result: "partial", issueRefs: [] }))).toBe(false);
    expect(bindingComplete(mrow({ result: "partial", issueRefs: ["x"] }))).toBe(true);
  });
});

describe("cell coverage — absence is never a pass", () => {
  it("a passing row cannot hide a failed or malformed same-candidate row", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({}), mrow({ result: "fails" })])).toBe("untested");
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({}), mrow({ device: "" })])).toBe("untested");
  });

  it("future and normalized invalid dates cannot qualify", () => {
    for (const evaluatedAt of ["2026-09-01", "2026-02-30", "2099-01-01"]) {
      expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({ evaluatedAt })])).not.toBe("tested");
    }
  });

  it("a short candidate SHA or whitespace identity is not a binding", () => {
    expect(bindingComplete(mrow({ gitSha: "abcdef" }))).toBe(false);
    expect(bindingComplete(mrow({ evaluator: "   " }))).toBe(false);
  });
  it("no row at the SHA → untested", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [])).toBe("untested");
  });

  it("a row at a DIFFERENT sha does not count for this sha", () => {
    const rows = [mrow({ gitSha: "b".repeat(40) })];
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, rows)).toBe("untested");
  });

  it("a fresh binding-complete passing row → tested", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({})])).toBe("tested");
  });

  it("a stale row → stale, never tested", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({ evaluatedAt: OLD })])).toBe("stale");
    expect(isStale(mrow({ evaluatedAt: OLD }), ASOF)).toBe(true);
  });

  it("a partial row → partial, never rounded up to tested", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({ result: "partial", issueRefs: ["a11y-123"] })])).toBe("partial");
  });

  it("a fails row → untested (a fail is not coverage)", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({ result: "fails" })])).toBe("untested");
  });

  it("an incomplete-binding passing row → untested (cannot claim a cell green without provenance)", () => {
    expect(cellCoverage("voiceover", "s2_learner_home", SHA, ASOF, [mrow({ signedBuildId: "" })])).toBe("untested");
  });
});

describe("matrix coverage for a release SHA", () => {
  it("ships EMPTY, so every required combo is untested and coverage is incomplete", () => {
    expect(A11Y_MATRIX.results).toEqual([]);
    const report = matrixCoverageForSha(SHA, ASOF);
    expect(report.total).toBe(requiredCombos().length);
    expect(report.satisfied).toBe(0);
    expect(report.complete).toBe(false);
    expect(report.unsatisfied.every((u) => u.status === "untested")).toBe(true);
  });

  it("is complete only when EVERY required combo has a fresh, bound, passing row", () => {
    const rows = requiredCombos().map((c) => mrow({ config: c.config, surface: c.surface }));
    const report = matrixCoverageForSha(SHA, ASOF, rows);
    expect(report.complete).toBe(true);
    expect(report.satisfied).toBe(report.total);

    // Knock one combo stale → no longer complete.
    rows[0] = mrow({ config: rows[0].config, surface: rows[0].surface, evaluatedAt: OLD });
    const degraded = matrixCoverageForSha(SHA, ASOF, rows);
    expect(degraded.complete).toBe(false);
    expect(degraded.unsatisfied[0].status).toBe("stale");
  });
});

describe("matrix store honesty", () => {
  it("the shipped (empty) matrix has no structural problems", () => {
    expect(matrixProblems()).toEqual([]);
  });

  it("flags a passes row that lacks full binding", () => {
    expect(matrixProblems([mrow({ evidenceRef: "" })]).length).toBeGreaterThan(0);
  });

  it("flags an untested row that carries a date", () => {
    expect(matrixProblems([mrow({ result: "not_yet_tested", evaluatedAt: RECENT })]).length).toBeGreaterThan(0);
  });
});
