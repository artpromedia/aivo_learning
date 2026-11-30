"use client";

/**
 * Learner-surface wrapper for the adaptive baseline warm-up runner (design
 * handoff README §2 places baseline at /learner/baseline; `Baseline
 * Warm-up.dc.html` is the learner-context flow feeding the
 * `baseline_required` lesson gate).
 *
 * The runner at /onboarding/baseline-adaptive is the single source of truth
 * for the warm-up — assent, access check, server-authoritative items
 * (ADR 0014), breaks, exit ticket, finalize — and is rendered here verbatim
 * rather than forked, so the two entry points can never drift. It was written
 * for the parent onboarding session though, so every exit it knows routes to
 * parent surfaces (/parent/home, /onboarding/brain-review, the legacy
 * /onboarding/baseline fallback), all of which are role-gated to parents and
 * would dead-end a learner session on RoleDenied.
 *
 * So this wrapper provides a scoped app router whose push/replace map each
 * parent-context destination to its learner-context equivalent — the tutor
 * shelf. `useRouter()` (next/navigation) is `useContext(AppRouterContext)`,
 * so the runner picks the mapped router up without any change to its own
 * code; useSearchParams/usePathname read different contexts and are
 * untouched. The context import is the same semi-public module Next's own
 * testing docs and next-router-mock rely on.
 *
 * Routing was only half the problem: the runner's COPY is parent-voice too
 * ("Parent part complete", "hand off the device", "See the plan"), which
 * makes no sense to the child holding the device. `context="learner"` swaps
 * exactly the keys that have a learner variant (see LEARNER_COPY_KEYS in the
 * runner) — the parent onboarding route keeps its copy untouched.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import AdaptiveBaselineRunner from "@/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner";

/**
 * Map a runner destination to the learner-context surface.
 *
 * - Completion ("See the plan") sends a parent to /onboarding/brain-review;
 *   a learner returns to Today, which re-reads readiness now that the
 *   baseline_required gate has lifted and serves the first launchable task.
 * - "Finish later" / "Not now" / error exits point at /parent/home; the
 *   learner returns to Today, which serves Resume when the paused session is
 *   eligible or an honest unavailable state.
 * - The legacy-quiz fallback (/onboarding/baseline, assessment-svc
 *   unreachable in a self-contained topology) is a parent-session surface;
 *   the learner's honest way back is Today, whose Discovery task offers
 *   the warm-up again.
 *
 * Kept as a prefix catch-all over /parent/* + /onboarding/* so a future
 * parent-surface exit added to the runner can never dead-end a child on a
 * RoleDenied screen.
 */
export function learnerDestination(href: string): string {
  if (href.startsWith("/parent/") || href.startsWith("/onboarding/")) {
    return "/learner";
  }
  return href;
}

export function LearnerBaselineClient({
  discoveryPlayerEnabled,
}: {
  discoveryPlayerEnabled?: boolean;
} = {}) {
  const appRouter = useRouter();
  const scopedRouter = React.useMemo<AppRouterInstance>(
    () => ({
      ...appRouter,
      push: (href, options) => appRouter.push(learnerDestination(href), options),
      replace: (href, options) => appRouter.replace(learnerDestination(href), options),
    }),
    [appRouter],
  );
  return (
    <AppRouterContext.Provider value={scopedRouter}>
      <AdaptiveBaselineRunner context="learner" discoveryPlayerEnabled={discoveryPlayerEnabled} />
    </AppRouterContext.Provider>
  );
}
