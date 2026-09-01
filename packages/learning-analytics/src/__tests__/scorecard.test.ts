import { describe, it, expect } from "vitest";
import { evaluateMetric, buildScorecard, type MetricEvaluation } from "../scorecard.js";
import { OVERALL_CELL, cellResult, type MetricAggregate } from "../aggregate.js";
import { SUPPRESSED_TOKEN, type CohortDimensions } from "../cohorts.js";

const CELL_A: CohortDimensions = {
  ageBand: "k2",
  profile: "pre_symbolic",
  inputMethod: "switch",
  locale: "en",
  deviceClass: "ios_tablet",
  context: "home",
};

function agg(metricId: string, overall: number | typeof SUPPRESSED_TOKEN | null, cells: { cohort: CohortDimensions; num: number; den: number; learners: number }[]): MetricAggregate {
  return {
    metricId,
    overall: {
      cell: OVERALL_CELL,
      cellKey: "overall",
      numerator: 0,
      denominator: overall === null ? 0 : 100,
      distinctLearners: overall === SUPPRESSED_TOKEN ? 1 : 100,
      value: overall,
      suppressed: overall === SUPPRESSED_TOKEN,
    },
    cells: cells.map((c) => cellResult(c.cohort, c.num, c.den, c.learners)),
    latestServerAt: "2026-08-01T00:00:00.000Z",
  };
}

describe("evaluateMetric — insufficient-data wins over a verdict", () => {
  it("too few weeks → insufficient-data even when the value is green", () => {
    const a = agg("M2", 0.9, [{ cohort: CELL_A, num: 9, den: 10, learners: 10 }]);
    const ev = evaluateMetric(a, { weeksObserved: 1, hasRecruitableSuppressedCell: false });
    expect(ev.status).toBe("insufficient-data");
  });

  it("a recruitable-but-suppressed cell → insufficient-data, never green", () => {
    const a = agg("M2", 0.9, [{ cohort: CELL_A, num: 9, den: 10, learners: 10 }]);
    const ev = evaluateMetric(a, { weeksObserved: 8, hasRecruitableSuppressedCell: true });
    expect(ev.status).toBe("insufficient-data");
  });

  it("a suppressed overall value → insufficient-data", () => {
    const a = agg("M2", SUPPRESSED_TOKEN, []);
    const ev = evaluateMetric(a, { weeksObserved: 8, hasRecruitableSuppressedCell: false });
    expect(ev.status).toBe("insufficient-data");
  });
});

describe("evaluateMetric — per-cell weakest and overall bar", () => {
  it("M2 fails on its weakest cell below the 50% per-cell floor, names the cell", () => {
    const weak = { ...CELL_A, profile: "non_verbal" as const };
    const a = agg("M2", 0.8, [
      { cohort: CELL_A, num: 9, den: 10, learners: 12 },
      { cohort: weak, num: 4, den: 10, learners: 12 }, // 0.4 < 0.5 floor
    ]);
    const ev = evaluateMetric(a, { weeksObserved: 8, hasRecruitableSuppressedCell: false });
    expect(ev.status).toBe("red");
    expect(ev.weakestCell).toContain("non_verbal");
  });

  it("M2 green when every cell clears 50% and overall clears 70%", () => {
    const a = agg("M2", 0.8, [
      { cohort: CELL_A, num: 8, den: 10, learners: 12 },
      { cohort: { ...CELL_A, profile: "standard" }, num: 9, den: 10, learners: 12 },
    ]);
    const ev = evaluateMetric(a, { weeksObserved: 8, hasRecruitableSuppressedCell: false });
    expect(ev.status).toBe("green");
  });
});

describe("buildScorecard — charter override paths", () => {
  const green = (id: string, gate: MetricEvaluation["gate"]): MetricEvaluation => ({
    metricId: id,
    title: id,
    gate,
    status: "green",
    value: 1,
    threshold: "",
    weakestCell: null,
    weeksObserved: 8,
    hasRecruitableSuppressedCell: false,
  });

  it("any open sev-0 forces overall red regardless of green gates", () => {
    const evals = [green("M1", "G1"), green("M2", "G1"), green("M13", "G3")];
    const card = buildScorecard(evals, { openSev0: 1, openSev1: 0 });
    expect(card.overall).toBe("red");
    expect(card.verdict).toBe("Not evidenced");
  });

  it("G3 red forces overall red and Not evidenced", () => {
    const evals = [green("M1", "G1"), { ...green("M13", "G3"), status: "red" as const }];
    const card = buildScorecard(evals, { openSev0: 0, openSev1: 0 });
    expect(card.overall).toBe("red");
    expect(card.verdict).toBe("Not evidenced");
  });

  it("all gates green + no defects → PMF-evidenced", () => {
    const evals = ["G1", "G2", "G3", "G4", "G5", "G6"].map((g, i) => green(`M${i}`, g as MetricEvaluation["gate"]));
    const card = buildScorecard(evals, { openSev0: 0, openSev1: 0 });
    expect(card.overall).toBe("green");
    expect(card.verdict).toBe("PMF-evidenced");
  });
});
