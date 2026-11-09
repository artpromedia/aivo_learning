import type { ExplainerOpsSummary, MetricFamily } from "@/lib/generation-health/parse";

export function explainerCacheRate(
  evidence: ReturnType<typeof explainerMetricEvidence>,
  summary: ExplainerOpsSummary | null,
): "no_serves" | number | null {
  if (!evidence.serves || !summary?.present) return null;
  if (summary.serves === 0) return "no_serves";
  return evidence.cache && summary.cacheHitRate != null && Number.isFinite(summary.cacheHitRate) ? summary.cacheHitRate : null;
}

export function explainerMetricEvidence(families: readonly MetricFamily[], reachable: boolean) {
  const serves = reachable ? families.find((family) => family.name === "lesson_explainer_serves_total") : undefined;
  return {
    serves: Boolean(serves),
    playback: reachable && families.some((family) => family.name === "lesson_explainer_playback_total"),
    retired: Boolean(serves?.samples.some((sample) => sample.labels.outcome === "retired_cell")),
    cache: Boolean(serves?.samples.some((sample) => sample.labels.cache === "hit") && serves.samples.some((sample) => sample.labels.cache === "miss")),
  };
}
