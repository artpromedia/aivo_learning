"use client";

/**
 * Staff-proctored Discovery client wrapper (`/discovery/[learnerId]`).
 *
 * Mirrors `LearnerBaselineClient.tsx`: renders the single canonical
 * `AdaptiveBaselineRunner` in `context="school_proctor"` inside a scoped
 * `AppRouterContext.Provider` so any fallback exit inside the shared runner
 * always returns the educator to their learner detail screen (`returnHref`),
 * never a parent-gated `/parent/*` or `/onboarding/*` route.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import AdaptiveBaselineRunner from "@/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner";

function staffDestination(href: string, returnHref: string): string {
  if (href.startsWith("/parent/") || href.startsWith("/onboarding/")) {
    return returnHref;
  }
  return href;
}

export interface StaffProctorBaselineClientProps {
  learnerId: string;
  learnerName: string;
  staffName: string;
  returnHref: string;
  resume?: boolean;
  canOpenTeamPreparation?: boolean;
  discoveryPlayerEnabled?: boolean;
}

export function StaffProctorBaselineClient({
  learnerId,
  learnerName,
  staffName,
  returnHref,
  resume = false,
  canOpenTeamPreparation = false,
  discoveryPlayerEnabled,
}: StaffProctorBaselineClientProps) {
  const appRouter = useRouter();
  const scopedRouter = React.useMemo<AppRouterInstance>(
    () => ({
      ...appRouter,
      push: (href, options) => appRouter.push(staffDestination(href, returnHref), options),
      replace: (href, options) => appRouter.replace(staffDestination(href, returnHref), options),
    }),
    [appRouter, returnHref],
  );

  return (
    <AppRouterContext.Provider value={scopedRouter}>
      <AdaptiveBaselineRunner
        context="school_proctor"
        canOpenTeamPreparation={canOpenTeamPreparation}
        facilitatorName={staffName}
        learnerIdOverride={learnerId}
        learnerNameOverride={learnerName}
        exitHref={returnHref}
        autoResume={resume}
        discoveryPlayerEnabled={discoveryPlayerEnabled}
      />
    </AppRouterContext.Provider>
  );
}
