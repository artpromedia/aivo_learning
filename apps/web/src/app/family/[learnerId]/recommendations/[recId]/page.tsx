import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { RecommendationDecisionFamily } from "@/components/family-iep/engage/RecommendationDecisionFamily";

/**
 * `/family/:learnerId/recommendations/:recId` — W5 §6.6 "Recommendation
 * decision", family view.
 *
 * The canonical plane exposes NO family-authorized recommendation read
 * (`GET /recommendations/:id` is staff-only) and no family decide call
 * (`POST /recommendations/:id/decision` requires team `canApprove`
 * authority), and the family overview read carries no recommendations. So
 * this route renders the honest state: what recommendations mean, the REAL
 * pending-consent facts from the guardian-authorized overview read, and the
 * governed-agent entry — never an invented recommendation record or a dead
 * agree/decline button. See RecommendationDecisionFamily's doc comment and
 * backend-dependency-ledger.md.
 */
export default async function FamilyRecommendationDecisionPage({
  params,
}: {
  params: Promise<{ learnerId: string; recId: string }>;
}) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to view this page."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <RecommendationDecisionFamily learnerId={learnerId} />;
}
