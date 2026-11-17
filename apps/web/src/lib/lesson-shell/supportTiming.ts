import { createSupportTiming, type SupportTimingPhase } from "@aivo/stage-runtime/learner";
import { trackLearnerEvent } from "@/lib/learner-analytics";

const names = {
  received: "scaffold_patch_received", applied: "scaffold_patch_applied",
  visible: "scaffold_patch_visible", announced: "scaffold_first_step_announced",
} as const satisfies Record<SupportTimingPhase, string>;

export function supportLatencyBucket(ms: number): string {
  const thresholds = [50, 100, 250, 500, 1000, 2000, 5000];
  const buckets = ["lt_50ms", "lt_100ms", "lt_250ms", "lt_500ms", "lt_1s", "lt_2s", "lt_5s"];
  const index = thresholds.findIndex((threshold) => ms < threshold);
  return index < 0 ? "gte_5s" : buckets[index]!;
}

export function createLearnerSupportTiming(enabled: () => boolean = () => true) {
  return createSupportTiming(() => typeof performance === "undefined" ? Date.now() : performance.now(), ({ phase, support, ms }) => {
    if (enabled()) trackLearnerEvent(names[phase], { support, latency: supportLatencyBucket(ms) });
  });
}
