import { describe, expect, it } from "vitest";
import type { IepGoalMeasurementPlan, IepGoalObservation } from "@aivo/iep-contracts";
import { computeGoalProgress, expectedValueAt, slopePerWeek } from "./compute.js";

const PLAN_ID = "00000000-0000-4000-8000-0000000000a1";

function plan(overrides: Partial<IepGoalMeasurementPlan> = {}): IepGoalMeasurementPlan {
  return {
    id: PLAN_ID,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    planId: "p1",
    versionId: "v1",
    goalId: "g1",
    planVersion: 1,
    skillRefs: [{ skillGraphId: "ela", skillId: "inferential-comprehension" }],
    standardRefs: [],
    instrument: "CBM reading probe",
    metricType: "percent_correct",
    unit: "%",
    direction: "increase",
    baseline: { value: 45, asOf: "2026-09-01" },
    target: { value: 80, by: "2026-12-01" },
    expectedTrajectory: [],
    decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3, tolerance: 2 } },
    cadence: { period: "weekly", perPeriod: 1 },
    settings: ["resource room"],
    responsibleCollector: { role: "special_education_teacher" },
    minimumObservations: 4,
    channels: ["independent", "supported"],
    generalizationSettings: [],
    dataQualityRules: [],
    effectivePeriod: { start: "2026-09-01" },
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: "2026-09-01T00:00:00Z",
    createdBy: "u1",
    source: "human_entry",
    ...overrides,
  };
}

let seq = 0;
function obs(
  observedAt: string,
  raw: number,
  overrides: Partial<IepGoalObservation> = {},
): IepGoalObservation {
  seq += 1;
  return {
    id: `obs-${seq}`,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    planId: "p1",
    versionId: "v1",
    goalId: "g1",
    measurementPlanId: PLAN_ID,
    measurementPlanVersion: 1,
    sourceKind: "probe",
    instrument: "CBM reading probe",
    skillRefs: [],
    observerRole: "special_education_teacher",
    setting: "resource room",
    channel: "independent",
    accessBarriers: [],
    value: { raw },
    quality: "high",
    observedAt,
    sourceEventId: `evt-${seq}`,
    dataClassification: "iep_legal_record",
    retentionClass: "evidence_retention",
    createdAt: observedAt,
    createdBy: "u1",
    source: "human_entry",
    ...overrides,
  };
}

describe("computeGoalProgress — unlinked (null-link) observation rows", () => {
  it("a null-measurementPlanId/goalId/planId/versionId row is never included in computation (wave-3 nullable-observation-links)", () => {
    // `sped_goal_observations.goal_id`/`measurement_plan_id`/`plan_id`/
    // `version_id` are nullable so unlinked evidence can persist as a
    // literal row (lib/evidence-ingestion.ts) instead of only a task. This
    // proves the progress engine's exact-plan-id filter structurally
    // excludes such a row from ever entering a computation — a bare
    // `null` can never equal a uuid.
    const linked = [1, 2, 3, 4].map((d) => obs(`2026-09-0${d}T10:00:00Z`, 70));
    const unlinked = obs("2026-09-10T10:00:00Z", 999, {
      goalId: null as unknown as string,
      measurementPlanId: null as unknown as string,
      measurementPlanVersion: null as unknown as number,
      planId: null as unknown as string,
      versionId: null as unknown as string,
    });

    const withoutUnlinked = computeGoalProgress({ plan: plan(), observations: linked, asOf: "2026-10-01T00:00:00Z" });
    const withUnlinked = computeGoalProgress({ plan: plan(), observations: [...linked, unlinked], asOf: "2026-10-01T00:00:00Z" });

    expect(withUnlinked.observationCount).toBe(withoutUnlinked.observationCount);
    expect(withUnlinked.status).toBe(withoutUnlinked.status);
    expect(withUnlinked.includedObservationIds).not.toContain(unlinked.id);
    expect(withUnlinked.excludedObservationIds).not.toContain(unlinked.id);
    // The extreme value (999) on the unlinked row would have visibly moved
    // the current level/trend had it leaked in — it did not.
    expect(withUnlinked.currentLevel).toEqual(withoutUnlinked.currentLevel);
  });
});

describe("computeGoalProgress", () => {
  it("returns insufficient_data below the plan's minimum observation count", () => {
    const r = computeGoalProgress({
      plan: plan(),
      observations: [obs("2026-09-08T10:00:00Z", 50)],
      asOf: "2026-10-01T00:00:00Z",
    });
    expect(r.status).toBe("insufficient_data");
    expect(r.sufficiency).toContain("at least 4");
  });

  it("supported-channel observations never satisfy the independent minimum", () => {
    const supported = [1, 2, 3, 4, 5].map((w) =>
      obs(`2026-09-0${w}T10:00:00Z`, 70, { channel: "supported" }),
    );
    const r = computeGoalProgress({
      plan: plan(),
      observations: supported,
      asOf: "2026-10-01T00:00:00Z",
    });
    expect(r.status).toBe("insufficient_data");
    expect(r.currentLevel.supported).toBeDefined();
    expect(r.currentLevel.independent).toBeUndefined();
  });

  it("flags below_expected when consecutive observations fall under the aim line", () => {
    // Aim line runs 45 → 80 over Sep–Dec; late-Oct expectation ≈ 64.
    const rows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-09-22T10:00:00Z", 50),
      obs("2026-10-13T10:00:00Z", 52),
      obs("2026-10-20T10:00:00Z", 53),
      obs("2026-10-27T10:00:00Z", 54),
    ];
    const r = computeGoalProgress({ plan: plan(), observations: rows, asOf: "2026-10-28T00:00:00Z" });
    expect(r.status).toBe("below_expected");
    expect(r.decisionTrace.fired).toContain("all-3-below-aimline");
  });

  it("stays on_track when observations ride the aim line", () => {
    const rows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-09-22T10:00:00Z", 54),
      obs("2026-10-06T10:00:00Z", 59),
      obs("2026-10-20T10:00:00Z", 65),
    ];
    const r = computeGoalProgress({ plan: plan(), observations: rows, asOf: "2026-10-21T00:00:00Z" });
    expect(["on_track", "accelerating"]).toContain(r.status);
  });

  it("handles decrease-direction metrics without inversion bugs", () => {
    const p = plan({
      metricType: "frequency",
      unit: "incidents/week",
      direction: "decrease",
      baseline: { value: 10, asOf: "2026-09-01" },
      target: { value: 2, by: "2026-12-01" },
      minimumObservations: 3,
    });
    const rows = [
      obs("2026-09-08T10:00:00Z", 9),
      obs("2026-09-22T10:00:00Z", 7),
      obs("2026-10-06T10:00:00Z", 5),
      obs("2026-10-20T10:00:00Z", 4),
    ];
    const r = computeGoalProgress({ plan: p, observations: rows, asOf: "2026-10-21T00:00:00Z" });
    expect(["on_track", "accelerating"]).toContain(r.status);
  });

  it("reports mastered on consecutive at-criterion observations", () => {
    const p = plan({
      decisionRule: { kind: "mastery_criterion", params: { criterionValue: 80, consecutiveAtCriterion: 3 } },
    });
    const rows = [
      obs("2026-10-06T10:00:00Z", 78),
      obs("2026-10-13T10:00:00Z", 82),
      obs("2026-10-20T10:00:00Z", 85),
      obs("2026-10-27T10:00:00Z", 83),
    ];
    const r = computeGoalProgress({ plan: p, observations: rows, asOf: "2026-10-28T00:00:00Z" });
    expect(r.status).toBe("mastered");
  });

  it("excluded observations stay visible but never count", () => {
    const rows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-09-15T10:00:00Z", 95, {
        excluded: { reason: "administered with full prompting", by: "u2", at: "2026-09-16T00:00:00Z" },
      }),
      obs("2026-09-22T10:00:00Z", 50),
      obs("2026-10-06T10:00:00Z", 52),
    ];
    const r = computeGoalProgress({ plan: plan(), observations: rows, asOf: "2026-10-07T00:00:00Z" });
    expect(r.excludedObservationIds).toHaveLength(1);
    expect(r.includedObservationIds).toHaveLength(3);
    expect(r.status).toBe("insufficient_data"); // 3 included < minimum 4
  });

  it("surfaces access_barrier when barriers dominate the recent window", () => {
    const rows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-10-06T10:00:00Z", 30, { accessBarriers: ["noise"] }),
      obs("2026-10-13T10:00:00Z", 28, { accessBarriers: ["noise"] }),
      obs("2026-10-20T10:00:00Z", 31, { accessBarriers: ["seating"] }),
    ];
    const r = computeGoalProgress({ plan: plan(), observations: rows, asOf: "2026-10-21T00:00:00Z" });
    expect(r.status).toBe("access_barrier");
    expect(r.sufficiency).toContain("access");
  });

  it("rejects unknown decision rules as measurement_plan_invalid", () => {
    const p = plan({ decisionRule: { kind: "fifty_eighty_percent", params: {} } });
    const r = computeGoalProgress({ plan: p, observations: [], asOf: "2026-10-01T00:00:00Z" });
    expect(r.status).toBe("measurement_plan_invalid");
  });

  it("ignores observations bound to another plan version", () => {
    const rows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-09-15T10:00:00Z", 50, { measurementPlanVersion: 2 }),
      obs("2026-09-22T10:00:00Z", 52),
      obs("2026-09-29T10:00:00Z", 53),
    ];
    const r = computeGoalProgress({ plan: plan(), observations: rows, asOf: "2026-10-01T00:00:00Z" });
    expect(r.includedObservationIds).toHaveLength(3);
  });

  it("normalizes trials to percent only for proportion metrics", () => {
    const rows = [
      obs("2026-09-08T10:00:00Z", 0, { value: { raw: 0, numerator: 9, denominator: 20 } }),
    ];
    const r = computeGoalProgress({ plan: plan({ minimumObservations: 1 }), observations: rows, asOf: "2026-09-09T00:00:00Z" });
    expect(r.currentLevel.independent?.value).toBe(45);
  });
});

describe("expectedValueAt", () => {
  it("interpolates the aim line between baseline and target", () => {
    const p = plan();
    const mid = Date.parse("2026-10-16"); // ~midpoint of Sep 1 → Dec 1
    const v = expectedValueAt(p, mid)!;
    expect(v).toBeGreaterThan(60);
    expect(v).toBeLessThan(65);
  });

  it("clamps outside the plan window", () => {
    const p = plan();
    expect(expectedValueAt(p, Date.parse("2026-01-01"))).toBe(45);
    expect(expectedValueAt(p, Date.parse("2027-06-01"))).toBe(80);
  });
});

describe("slopePerWeek", () => {
  it("computes least-squares slope in units per week", () => {
    const points = [0, 1, 2, 3].map((w) => ({
      t: Date.parse("2026-09-01") + w * 7 * 24 * 3600 * 1000,
      v: 40 + 5 * w,
      id: String(w),
    }));
    expect(slopePerWeek(points)).toBeCloseTo(5, 5);
  });

  it("returns null for degenerate inputs", () => {
    expect(slopePerWeek([])).toBeNull();
    expect(slopePerWeek([{ t: 1, v: 1, id: "a" }])).toBeNull();
  });
});

import { isSnapshotReusable } from "../../routes/progress.js";
import { isCompatibleMasteryMeasurement } from "../../lib/evidence-ingestion.js";

describe("IEP-04 / IEP-05 / IEP-10 regression invariants", () => {
  it("IEP-04: excludes observations recorded after historical asOf cutoff", () => {
    const pastRows = [
      obs("2026-09-08T10:00:00Z", 48),
      obs("2026-09-15T10:00:00Z", 50),
      obs("2026-09-22T10:00:00Z", 52),
      obs("2026-09-29T10:00:00Z", 53),
    ];
    const futureRows = [
      obs("2026-10-15T10:00:00Z", 92),
      obs("2026-10-22T10:00:00Z", 95),
      obs("2026-10-29T10:00:00Z", 98),
    ];
    const historicalAsOf = "2026-10-01T00:00:00.000Z";
    const rHistorical = computeGoalProgress({
      plan: plan(),
      observations: [...pastRows, ...futureRows],
      asOf: historicalAsOf,
    });
    const rBaselineOnly = computeGoalProgress({
      plan: plan(),
      observations: pastRows,
      asOf: historicalAsOf,
    });

    expect(rHistorical.observationCount).toBe(4);
    expect(rHistorical.includedObservationIds).toEqual(rBaselineOnly.includedObservationIds);
    expect(rHistorical.currentLevel).toEqual(rBaselineOnly.currentLevel);
    expect(rHistorical.status).toBe(rBaselineOnly.status);
  });

  it("IEP-05: isSnapshotReusable rejects reuse when an observation is corrected at the same timestamp", () => {
    const original = [
      obs("2026-09-08T10:00:00Z", 48, { id: "obs-a" }),
      obs("2026-09-15T10:00:00Z", 50, { id: "obs-b" }),
      obs("2026-09-22T10:00:00Z", 52, { id: "obs-c" }),
      obs("2026-09-29T10:00:00Z", 55, { id: "obs-d" }),
    ];
    const asOf = "2026-10-01T00:00:00.000Z";
    const firstComp = computeGoalProgress({ plan: plan(), observations: original, asOf });
    const storedSnapshot = {
      id: "snap-1",
      measurementPlanId: PLAN_ID,
      measurementPlanVersion: 1,
      status: firstComp.status,
      observationCount: firstComp.observationCount,
      currentLevel: firstComp.currentLevel,
      trend: firstComp.trend,
      expectedValueNow: firstComp.expectedValueNow ?? null,
      includedObservationIds: firstComp.includedObservationIds,
      excludedObservationIds: firstComp.excludedObservationIds,
      dataFreshAsOf: new Date(firstComp.dataFreshAsOf),
    } as any;

    expect(isSnapshotReusable(storedSnapshot, PLAN_ID, 1, firstComp, asOf)).toBe(true);

    // Correct obs-d at the exact same timestamp (55 -> 56), keeping status & count identical:
    const corrected = [
      original[0]!,
      original[1]!,
      original[2]!,
      obs("2026-09-29T10:00:00Z", 55, {
        id: "obs-d",
        excluded: { reason: "superseded_by_correction", by: "u1", at: "2026-09-30T00:00:00Z" },
      }),
      obs("2026-09-29T10:00:00Z", 56, { id: "obs-d-corrected" }),
    ];
    const secondComp = computeGoalProgress({ plan: plan(), observations: corrected, asOf });
    expect(secondComp.observationCount).toBe(firstComp.observationCount);
    expect(secondComp.status).toBe(firstComp.status);
    expect(isSnapshotReusable(storedSnapshot, PLAN_ID, 1, secondComp, asOf)).toBe(false);
  });

  it("IEP-10: isCompatibleMasteryMeasurement blocks 0..1 probabilities from percent/wcpm/frequency goals", () => {
    expect(
      isCompatibleMasteryMeasurement(
        { sourceKind: "mastery_evidence", measurementScale: "probability_0_1", measurementUnit: "mastery_probability" },
        { unit: "%" },
      ),
    ).toBe(false);
    expect(
      isCompatibleMasteryMeasurement(
        { sourceKind: "mastery_evidence", measurementScale: "probability_0_1", measurementUnit: "mastery_probability" },
        { unit: "wcpm" },
      ),
    ).toBe(false);
    expect(
      isCompatibleMasteryMeasurement(
        { sourceKind: "mastery_evidence" },
        { unit: "percent" },
      ),
    ).toBe(false);
    expect(
      isCompatibleMasteryMeasurement(
        { sourceKind: "mastery_evidence", measurementScale: "validated_measure", measurementUnit: "percent" },
        { unit: "percent" },
      ),
    ).toBe(true);
    expect(
      isCompatibleMasteryMeasurement(
        { sourceKind: "probe" },
        { unit: "%" },
      ),
    ).toBe(true);
  });
});

describe("legacy decision-rule names on signed plans (DV2 / TM1)", () => {
  const weekly = (values: number[]) =>
    values.map((v, i) => obs(`2026-11-${String(2 + i * 7).padStart(2, "0")}T15:00:00Z`, v, { id: `obs-legacy-${i}` }));

  it.each(["three_consecutive_below_aimline", "three_consecutive_above_aimline"])(
    "%s reads as consecutive_vs_aimline with consecutive 3",
    (legacy) => {
      const observations = weekly([20, 21, 22, 23]);
      const legacyResult = computeGoalProgress({
        plan: plan({ decisionRule: { kind: legacy, params: {} } }),
        observations,
        asOf: "2026-11-30T00:00:00Z",
      });
      const canonical = computeGoalProgress({
        plan: plan({ decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3 } } }),
        observations,
        asOf: "2026-11-30T00:00:00Z",
      });
      expect(legacyResult.status).toBe(canonical.status);
      expect(legacyResult.status).not.toBe("measurement_plan_invalid");
      expect(legacyResult.status).not.toBe("insufficient_data");
      expect(legacyResult.decisionTrace.fired).toContain("rule:consecutive_vs_aimline");
      expect(legacyResult.decisionTrace.rule).toBe("consecutive_vs_aimline");
      expect(legacyResult.decisionTrace.fired[0]).toBe(`legacy-decision-rule-alias:${legacy}`);
    },
  );

  it("keeps the team's own params over the alias default", () => {
    const r = computeGoalProgress({
      plan: plan({ decisionRule: { kind: "three_consecutive_below_aimline", params: { consecutive: 5 } } }),
      observations: weekly([20, 21, 22, 23]),
      asOf: "2026-11-30T00:00:00Z",
    });
    expect(r.decisionTrace.fired).toContain("window-incomplete");
  });

  it.each(["four_point_trend", "custom"])("%s asks the case manager to choose a canonical rule", (legacy) => {
    const r = computeGoalProgress({
      plan: plan({ decisionRule: { kind: legacy, params: {} } }),
      observations: weekly([20, 21, 22, 23]),
      asOf: "2026-11-30T00:00:00Z",
    });
    expect(r.status).toBe("measurement_plan_invalid");
    expect(r.decisionRuleChoiceRequired).toEqual({
      legacyKind: legacy,
      options: ["consecutive_vs_aimline", "trend_vs_aimline", "mastery_criterion", "gas_scale"],
    });
    expect(r.sufficiency).toContain("case manager");
    expect(r.sufficiency).toContain(legacy);
  });
});
