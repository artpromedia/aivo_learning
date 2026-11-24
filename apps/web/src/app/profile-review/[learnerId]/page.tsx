import { DiscoveryReview } from "@/components/discovery/player/DiscoveryReview";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ProfileReviewClient } from "./ProfileReviewClient";

export const dynamic = "force-dynamic";

/**
 * Care-team profile review (design handoff `AivoProfileReview`, ADR 0009 §2).
 * Shows the learner's synthesized adaptive-profile revision as assertion
 * cards with evidence-source badges, contradictions published as ranges,
 * coverage + missing-evidence rails, and the role-gated approve action.
 * Disagreement is shown, never collapsed; approval is a human act.
 */
export default async function ProfileReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) redirect("/signin");
  const { learnerId } = await params;
  const sp = await searchParams;
  const name = typeof sp.name === "string" && sp.name ? sp.name : "this learner";

  const previous = <ProfileReviewClient learnerId={learnerId} learnerName={name} viewerRole={session.role} />;
  const sessionId = typeof sp.sessionId === "string" ? sp.sessionId : undefined;
  const reportId = typeof sp.reportId === "string" ? sp.reportId : undefined;
  if (session.role !== "parent" && session.role !== "teacher") {
    if (sessionId || reportId) return <p role="status">This discovery report is available to the learner’s authorized parent or assigned teacher.</p>;
    return previous;
  }
  return <DiscoveryReview key={JSON.stringify([learnerId,sessionId,reportId])} reportId={reportId} learnerId={learnerId} sessionId={sessionId} assessmentHref={session.role==="teacher" ? "/discovery/"+encodeURIComponent(learnerId) : "/onboarding/baseline-adaptive?learnerId="+encodeURIComponent(learnerId)} legacy={previous}/>;
}
