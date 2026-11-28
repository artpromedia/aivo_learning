import * as React from "react";
import { View } from "react-native";
import { useNetworkState } from "expo-network";
import type { SourceEnvelope } from "@aivo/adaptive-states";
import type { TodayPlanApiVM } from "@/lib/api/adaptive-plan";
import { isLearnerPresentationProfile } from "@aivo/learner-ui/presentation";
import { fetchTodayPlan } from "@/lib/api/adaptive-plan";
import { Skeleton } from "@mobile/components/StateKit";
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { isPlanServable } from "@mobile/lib/todayPlan";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { TodayScreen } from "./TodayScreen";
import { ClassroomLearnerBanner } from "@mobile/components/learning-experience/ClassroomLearnerBanner";
import { useApp } from "@mobile/AppContext";
import { useLearnerStageFlag } from "@/hooks/useLearnerStageFlag";
import { peekOfflineMobileReserveEnvelope } from "@mobile/lib/offline";
import { TodayTasksEntry } from "./TodayTasksEntry";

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
 *
 * GL-F11 (design pack D02), matching the web gate: this consulted NOTHING
 * about the learner's support presentation, so every learner with a servable
 * plan got the same text-forward card list — and the cards inside it used a
 * fixed TARGET.min rather than the learner's own hit target, even though
 * tierTheme.ts has carried the 48→96px table all along. A pre-symbolic
 * learner now gets LearnerHome (one picture-first cause-and-effect action),
 * and so does a learner whose mode is not yet known: a read that has not
 * landed is not evidence that a learner needs less support.
 *
 * GL-F10: the plan read had no cancellation and no rejection path. Two
 * overlapping loads raced with the slower winning, and a throw left
 * `envelope` null forever — a permanent skeleton with no error and no retry.
 */
export function TodayGate({ tablet }: { tablet?: boolean }) {
  const { currentUser, role } = useApp();
  const { isConnected, isInternetReachable } = useNetworkState();
  const offline = isConnected === false || isInternetReachable === false;
  const learnerId = role === "learner" && currentUser?.role === "learner" ? currentUser.userId : undefined;
  const tenantId = currentUser?.tenantId;
  const identity = JSON.stringify([learnerId, tenantId]);
  const enabled = useLearnerStageFlag(false, identity);
  const [offlineIdentity, setOfflineIdentity] = React.useState<string | null>(null);
  React.useEffect(() => {
    setOfflineIdentity(null);
    if (enabled || !offline || !learnerId || !tenantId) return;
    let active = true;
    // The session provider binds the durable account in its mount effect.
    void Promise.resolve().then(() => peekOfflineMobileReserveEnvelope(learnerId, tenantId)).then(reserve => {
      if (active && reserve) setOfflineIdentity(identity);
    });
    return () => { active = false; };
  }, [enabled, identity, learnerId, offline, tenantId]);
  const canRestoreOffline = offline && offlineIdentity === identity;
  return (enabled || canRestoreOffline) && learnerId && tenantId
    ? <TodayTasksEntry scope={{ accountId: learnerId, tenantId, learnerId }} offline={offline} />
    : <LegacyTodayGate tablet={tablet} />;
}

function LegacyTodayGate({ tablet }: { tablet?: boolean }) {
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<TodayPlanApiVM> | null>(null);
  const { presentationMode, a11y } = useLearnerProfile();
  const generation = React.useRef(0);

  const load = React.useCallback(() => {
    const mine = ++generation.current;
    setEnvelope(null);
    void fetchTodayPlan().then(
      (next) => {
        // A response for a superseded generation belongs to a request nobody
        // is looking at any more.
        if (generation.current === mine) setEnvelope(next);
      },
      () => {
        if (generation.current !== mine) return;
        // Degraded with a reason fails isPlanServable below and falls back to
        // the real-state home, rather than stranding the learner on a
        // skeleton for a plan we could not read.
        setEnvelope({ state: "degraded", data: null, reason: "client-exception" });
      },
    );
  }, []);
  React.useEffect(() => {
    load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  // Composition first: a learner who is not shown the card list never needs
  // the plan read to finish before their home renders.
  const modeKnown = isLearnerPresentationProfile(presentationMode);
  if (!modeKnown || presentationMode === "pre_symbolic") {
    return <View><ClassroomLearnerBanner /><LearnerHome tablet={tablet} /></View>;
  }

  if (!envelope) {
    return (
      <View testID="today-skeleton" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ClassroomLearnerBanner />
        <Skeleton lines={4} />
      </View>
    );
  }

  if (!isPlanServable(envelope)) {
    return <View><ClassroomLearnerBanner /><LearnerHome tablet={tablet} /></View>;
  }

  return (
    <View>
      <ClassroomLearnerBanner />
      <TodayScreen
        envelope={{ ...envelope, data: envelope.data! }}
        reload={load}
        // The learner's REAL density, from the same tierTheme table the rest of
        // the app uses — not a fixed target constant.
        density={{ hitTarget: a11y.hitTarget, motionBudget: a11y.motionBudget }}
      />
    </View>
  );
}
