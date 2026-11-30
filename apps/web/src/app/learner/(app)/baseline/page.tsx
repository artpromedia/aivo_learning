import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PreparedBaseline } from "./PreparedBaseline";
import { LearnerBaselineClient } from "./LearnerBaselineClient";

/**
 * /learner/baseline — the learner-side entry to the baseline warm-up (design
 * handoff README §2; `Baseline Warm-up.dc.html`). The `baseline_required`
 * lesson gate points here so a signed-in learner runs the warm-up inside
 * their own shell; /onboarding/baseline-adaptive stays as-is for parents
 * (that whole route group is role-gated to them).
 *
 * The shared runner reads `learnerId`/`name` from the URL, so this server
 * component canonicalizes both from the learner session — the same sourcing
 * as the sibling learner pages (`user.id`), which means a learner can only
 * ever run their own warm-up and the copy greets them by their own first
 * name, never the parent-flow "your child" default.
 */
export default async function LearnerBaselinePage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string; name?: string; preparationSource?: string; preparationCycle?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId, name, preparationSource, preparationCycle } = await searchParams;
  const firstName = user.name.split(" ")[0] || user.name;
  if ((preparationSource === "family" || preparationSource === "district") && preparationCycle) {
    return <PreparedBaseline accountId={user.id} firstName={firstName} source={preparationSource}
      cycleId={preparationCycle} urlLearnerId={learnerId} urlName={name} />;
  }
  if (learnerId !== user.id || !name) {
    redirect("/learner/baseline?" + new URLSearchParams({ learnerId: user.id, name: firstName }).toString());
  }
  const discoveryPlayerEnabled = process.env.NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED === "true";
  return <>
    <p><a className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/discovery-preparation/${encodeURIComponent(user.id)}`}>My discovery readiness</a></p>
    <LearnerBaselineClient discoveryPlayerEnabled={discoveryPlayerEnabled} />
  </>;
}
