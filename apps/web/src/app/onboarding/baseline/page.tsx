import { notFound } from "next/navigation";
import { legacyBaselineAllowed } from "@/server/onboarding/baselinePolicy";
import LegacyBaselineClient from "./LegacyBaselineClient";

/**
 * Server guard for the LEGACY baseline route (P0 — no client-scored baseline in
 * a deployed environment).
 *
 * The legacy runner is a four-question quiz whose correctness flags live in the
 * client bundle and whose score is computed in the browser and POSTed as fact.
 * Routing away from it was previously handled only by the two client pages that
 * link to it, which left `/onboarding/baseline?learnerId=…` directly reachable
 * by URL in production — any learner, parent, or crawler could execute it and
 * write a bogus baseline result. Client-side routing is not a gate.
 *
 * This server component is the gate: in production and staging the route does
 * not exist at all (404), so there is no client-scored path to reach and no
 * silent downgrade. Deployed environments run the server-authoritative adaptive
 * baseline (/onboarding/baseline-adaptive) or show an honest error.
 *
 * `force-dynamic` keeps the decision on the request path — a build-time
 * prerender would bake one environment's answer into the static output.
 */
export const dynamic = "force-dynamic";

export default function BaselinePage() {
  if (!legacyBaselineAllowed()) notFound();
  return <LegacyBaselineClient />;
}
