import AdaptiveBaselineRunner from "./AdaptiveBaselineRunner";

/**
 * Parent onboarding entry for the adaptive baseline.
 *
 * The runner itself lives in `AdaptiveBaselineRunner.tsx` rather than here
 * because it takes a `context` prop ("parent" | "learner") and the learner
 * surface (`/learner/baseline`) renders the SAME component with
 * `context="learner"`. An App Router page may only accept `PageProps`
 * (params/searchParams), so a page component cannot carry that prop — Next's
 * generated route types reject it at build time. Keeping the runner in its
 * own module lets both routes share one implementation, unforked.
 *
 * This route keeps the default parent context, so its copy is unchanged.
 */
export const dynamic = "force-dynamic";

export default function AdaptiveBaselinePage() {
  const discoveryPlayerEnabled = process.env.NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED === "true";
  return <AdaptiveBaselineRunner discoveryPlayerEnabled={discoveryPlayerEnabled} />;
}
