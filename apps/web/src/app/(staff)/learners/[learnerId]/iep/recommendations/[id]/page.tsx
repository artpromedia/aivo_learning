import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { RecommendationReview } from "@/components/iep-canonical/RecommendationReview";

/**
 * Recommendation Review (canonical plane) — `01-information-architecture.md`
 * `/learners/:learnerId/iep/recommendations/:id`.
 */
export default async function RecommendationReviewPage({
  params,
}: {
  params: Promise<{ learnerId: string; id: string }>;
}) {
  const { learnerId, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <RecommendationReview learnerId={learnerId} recommendationId={id} />;
}
