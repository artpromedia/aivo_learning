/**
 * Lesson Explainers ops summary (ADR 0017) — pure derivation tests.
 * Absent families → present:false (the console says "not exported", it
 * never invents a zero); rates derive only from real labelled samples.
 */
import { describe, expect, it } from "vitest";
import { isExplainerFamily, parsePrometheusText, pickExplainerSummary } from "../parse";

const METRICS = `
# TYPE lesson_explainer_serves_total counter
lesson_explainer_serves_total{outcome="ready",tutor="nova",cache="miss"} 3
lesson_explainer_serves_total{outcome="ready",tutor="nova",cache="hit"} 9
lesson_explainer_serves_total{outcome="retired_cell",tutor="sage",cache="hit"} 1
# TYPE lesson_explainer_compose_failures_total counter
lesson_explainer_compose_failures_total{reason="forbidden_vocabulary"} 2
# TYPE lesson_explainer_playback_total counter
lesson_explainer_playback_total{event="explainer_played",surface="web"} 7
lesson_explainer_playback_total{event="explainer_completed",surface="web"} 4
lesson_explainer_playback_total{event="explainer_skipped",surface="phone"} 2
# TYPE lesson_generation_total counter
lesson_generation_total{source_mode="authored",model="none",tutor="nova"} 5
`;

describe("pickExplainerSummary", () => {
  it("derives serving + engagement numbers from real samples only", () => {
    const summary = pickExplainerSummary(parsePrometheusText(METRICS));
    expect(summary.present).toBe(true);
    expect(summary.serves).toBe(13);
    expect(summary.cacheHitRate).toBeCloseTo(10 / 13);
    expect(summary.retiredCellServes).toBe(1);
    expect(summary.composeFailures).toEqual([{ label: "forbidden_vocabulary", value: 2 }]);
    expect(summary.playbackByEvent[0]).toEqual({ label: "explainer_played", value: 7 });
    expect(summary.playbackBySurface).toEqual([
      { label: "web", value: 11 },
      { label: "phone", value: 2 },
    ]);
  });

  it("absent families report present:false with NO invented numbers", () => {
    const summary = pickExplainerSummary(parsePrometheusText("lesson_generation_total 5\n"));
    expect(summary.present).toBe(false);
    expect(summary.serves).toBe(0);
    expect(summary.cacheHitRate).toBeNull();
    expect(summary.composeFailures).toEqual([]);
  });

  it("isExplainerFamily matches only the explainer families", () => {
    expect(isExplainerFamily("lesson_explainer_serves_total")).toBe(true);
    expect(isExplainerFamily("lesson_generation_total")).toBe(false);
  });
});
