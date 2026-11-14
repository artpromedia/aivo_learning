import * as React from "react";
import { View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { useResult } from "@/lib/api/useResult";
import { getBaselinePlacements } from "@/lib/api/baseline-new";
import { ackKTryAtHome, getKProgress, getPrekObservations, listKTryAtHome } from "@/lib/api/k-progress";
import { kPlacementSwitch, kPrekResult, kSubjectsResult, kTryAtHomeResult } from "@/lib/api/k-parent-progress";
import { toKResult } from "@/lib/api/k-review";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { KParentProgressNative, type KProgressSection } from "./KParentProgressNative";

/**
 * K4 mount for the native learner profile (parity with the web
 * `KParentProgressMount`): `KParentProgressNative` for a Kindergarten learner
 * (placement `measuredBand === "K"`), subjects from K4, PreK statuses only
 * for a learner who came up from PreK, try-at-home tasks from K5. Nothing
 * renders for any other learner or while the placement is unknown.
 */
export function KParentProgressMountNative({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const tsn = useTranslations("subjectNames");
  const placements = useResult(() => getBaselinePlacements(learnerId), [learnerId]);
  const sw = kPlacementSwitch(placements.status === "success" ? placements.data : null);
  const progress = useResult(() => getKProgress(learnerId), [learnerId], { enabled: sw.isK });
  const prek = useResult(() => getPrekObservations(learnerId), [learnerId], { enabled: sw.isK && sw.transitionedFromPreK });
  const tryAtHome = useResult(() => listKTryAtHome(learnerId), [learnerId], { enabled: sw.isK });

  if (placements.status !== "success" || !sw.isK) return null;
  if (progress.status === "loading") return null;

  const onRetry = (section: KProgressSection) => {
    if (section === "subjects") progress.reload();
    else if (section === "prek") prek.reload();
    else tryAtHome.reload();
  };

  return (
    <View testID="k-parent-progress-mount">
      <KParentProgressNative
        learnerName={learnerName}
        subjects={kSubjectsResult(progress)}
        prek={sw.transitionedFromPreK && prek.status !== "loading" ? kPrekResult(prek, (s) => subjectDisplayName(s, tsn)) : null}
        tryAtHome={tryAtHome.status !== "loading" ? kTryAtHomeResult(tryAtHome) : null}
        onTryAtHome={async (taskId, outcome) => toKResult(await ackKTryAtHome(learnerId, { taskId, outcome }))}
        onRetry={onRetry}
      />
    </View>
  );
}
