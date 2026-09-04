import * as React from "react";
import { View } from "react-native";
import type { SourceEnvelope, TodayPlanVM } from "@aivo/adaptive-states";
import { fetchTodayPlan } from "@/lib/api/adaptive-plan";
import { Skeleton } from "@mobile/components/StateKit";
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { isPlanServable } from "@mobile/lib/todayPlan";
import { TodayScreen } from "./TodayScreen";

/**
 * Today gate — native twin of web TodayGate (LEARNER-TODAY-01). Decides
 * which learner home composition renders, honestly:
 *
 *   · plan envelope live/partial/degraded WITH items → the Day-One Today
 *     plan;
 *   · anything else (unavailable, empty plan, not-run, error) → the
 *     EXISTING LearnerHome screen, UNCHANGED — the deterministic safe
 *     fallback the Day-One design requires. Never a blank screen, never a
 *     fabricated plan.
 *
 * Mirrors the web deviation recorded in
 * design_handoff_aivo_day_one_intelligence/IMPLEMENTATION-STATUS.md: the
 * learner home is NOT replaced (it is the real W1 LearnerHome — support-level
 * presentation, pre-symbolic composition, AAC strip), so Today layers on top
 * and the existing home stays the fallback composition.
 */
export function TodayGate({ tablet }: { tablet?: boolean }) {
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<TodayPlanVM> | null>(null);

  const load = React.useCallback(() => {
    setEnvelope(null);
    void fetchTodayPlan().then(setEnvelope);
  }, []);
  React.useEffect(load, [load]);

  if (!envelope) {
    return (
      <View testID="today-skeleton" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Skeleton lines={4} />
      </View>
    );
  }

  if (!isPlanServable(envelope)) {
    return <LearnerHome tablet={tablet} />;
  }

  return <TodayScreen envelope={{ ...envelope, data: envelope.data! }} reload={load} />;
}
