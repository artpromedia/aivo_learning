"use client";

/**
 * K4 mount for the parent learner pages: renders `KParentProgress` for a
 * Kindergarten learner (placement `measuredBand === "K"`, K1) with
 * `subjects` from K4, `prek` only for a learner who came up from PreK, and
 * the K5 try-at-home tasks. Renders nothing for every other learner, and
 * nothing while the placement is unknown — a non-K child never sees a K
 * panel flash.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getBaselinePlacements } from "@/lib/api/baseline-new";
import { ackKTryAtHome, getKProgress, getPrekObservations, listKTryAtHome } from "@/lib/api/k-progress";
import { kPlacementSwitch, kPrekResult, kSubjectsResult, kTryAtHomeResult } from "@/lib/api/k-parent-progress";
import { toKResult } from "@/lib/api/k-review";
import { useResult } from "@/lib/api/useResult";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { KParentProgress, type KProgressSection } from "@/components/learner/kindergarten/KParentProgress";

export function KParentProgressMount({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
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
    <div data-testid="k-parent-progress-mount">
      <KParentProgress
        learnerName={learnerName}
        subjects={kSubjectsResult(progress)}
        prek={sw.transitionedFromPreK && prek.status !== "loading" ? kPrekResult(prek, (s) => subjectDisplayName(s, tsn)) : null}
        tryAtHome={tryAtHome.status !== "loading" ? kTryAtHomeResult(tryAtHome) : null}
        onTryAtHome={async (taskId, outcome) => toKResult(await ackKTryAtHome(learnerId, { taskId, outcome }))}
        onRetry={onRetry}
      />
    </div>
  );
}
