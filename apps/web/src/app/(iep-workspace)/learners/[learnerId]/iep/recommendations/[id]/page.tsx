import { getLocale } from "next-intl/server";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import copy from "@/components/iep-canonical/proposal-copy.json";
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
  if (user.role !== "parent" && await oneProductIepEnabled()) {
    const locale = (await getLocale()).toLowerCase().split(/[-_]/)[0];
    const words = locale && Object.hasOwn(copy, locale) ? copy[locale as keyof typeof copy] : copy.en;
    return <RecommendationReview key={id} learnerId={learnerId} recommendationId={id} words={words} />;
  }
  return <RecommendationReview learnerId={learnerId} recommendationId={id} />;
}
