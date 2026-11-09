import { describe, expect, it } from "vitest";
import { parsePrometheusText, pickExplainerSummary } from "@/lib/generation-health/parse";
import { explainerCacheRate, explainerMetricEvidence } from "../metric-evidence";

describe("explainer metric evidence", () => {
  const families = [...parsePrometheusText('lesson_explainer_serves_total{cache="hit"} 20\nlesson_explainer_serves_total{cache="miss"} 5\nlesson_explainer_serves_total{outcome="retired_cell"} 0\nlesson_explainer_playback_total{event="viewed"} 10').values()];
  it("accepts explicit zero counters and known cache samples", () => {
    expect(explainerMetricEvidence(families, true)).toEqual({ serves: true, playback: true, retired: true, cache: true });
  });
  it("does not infer absent families or labels as zero", () => {
    expect(explainerMetricEvidence([], true)).toEqual({ serves: false, playback: false, retired: false, cache: false });
    expect(explainerMetricEvidence([...parsePrometheusText('lesson_explainer_serves_total{cache="hit"} 20').values()], true)).toEqual({ serves: true, playback: false, retired: false, cache: false });
  });
  it("keeps all counters unknown when unreachable", () => {
    expect(explainerMetricEvidence(families, false)).toEqual({ serves: false, playback: false, retired: false, cache: false });
  });
  it("distinguishes a measured cache ratio from no serves since boot", () => {
    expect(explainerCacheRate(explainerMetricEvidence(families, true), pickExplainerSummary(new Map(families.map((family) => [family.name, family]))))).toBe(.8);
    const zero = [...parsePrometheusText('lesson_explainer_serves_total{cache="hit"} 0\nlesson_explainer_serves_total{cache="miss"} 0').values()];
    expect(explainerCacheRate(explainerMetricEvidence(zero, true), pickExplainerSummary(new Map(zero.map((family) => [family.name, family]))))).toBe("no_serves");
  });
  it("does not confuse absent or unreachable counters with a confirmed no-serves state", () => {
    expect(explainerCacheRate(explainerMetricEvidence([], true), null)).toBeNull();
    expect(explainerCacheRate(explainerMetricEvidence(families, false), pickExplainerSummary(new Map(families.map((family) => [family.name, family]))))).toBeNull();
  });
});
